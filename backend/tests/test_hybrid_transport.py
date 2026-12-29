import json
import os
import socket
import sqlite3
import struct
import sys
import tempfile
import threading
import unittest
from datetime import datetime, timedelta, timezone

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

if "DATABASE_URL" not in os.environ:
    _TEST_DB_FD, _TEST_DB_PATH = tempfile.mkstemp(suffix=".db")
    os.close(_TEST_DB_FD)
    os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH}"

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402

from app.db.session import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.services.bt_rfcomm_receiver import (  # noqa: E402
    BluetoothRfcommReceiver,
    MAX_FRAME_BYTES,
    encode_frame,
    handle_framed_stream,
    read_frame,
)
from app.services.hybrid_transport import (  # noqa: E402
    enable_usb_adb_reverse,
    ensure_wearable_transport_upgrades,
    get_usb_adb_status,
    infer_http_transport,
    parse_adb_devices,
    parse_adb_reverse_list,
)


def _send_framed_rpc(envelope: dict, db_factory=SessionLocal) -> dict:
    """Run one framed Bluetooth envelope across a real loopback socket pair."""
    srv, cli = socket.socketpair()
    srv_err: list[Exception] = []

    def _serve():
        try:
            handle_framed_stream(srv, db_factory=db_factory, max_frames=1)
        except Exception as exc:  # pragma: no cover - surfaced in test assertion
            srv_err.append(exc)
        finally:
            srv.close()

    t = threading.Thread(target=_serve, daemon=True)
    t.start()
    try:
        cli.sendall(encode_frame(envelope))
        raw, err = read_frame(cli)
        assert err is None and raw is not None, f"Unexpected frame error: {err}"
        return json.loads(raw.decode("utf-8"))
    finally:
        cli.close()
        t.join(timeout=3.0)
        assert not srv_err, srv_err[0]


class HybridTransportTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.email = f"hybrid_{os.getpid()}@fittrack.ai"
        res = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Hybrid User",
                "email": cls.email,
                "password": "password123",
                "confirm_password": "password123",
                "age": 26,
                "gender": "Male",
                "height": 176.0,
                "weight": 73.0,
                "fitness_goal": "General Fitness",
            },
        )
        if res.status_code == 400:
            res = cls.client.post("/api/auth/login", json={"email": cls.email, "password": "password123"})
        assert res.status_code == 200, res.text
        cls.jwt_headers = {"Authorization": f"Bearer {res.json()['access_token']}"}

    def test_01_transport_inference_and_ping(self):
        # Unit checks for precedence: header > body > loopback(usb) > private IP(wifi) > http
        self.assertEqual(infer_http_transport("wifi", "usb", "127.0.0.1", "127.0.0.1:8000"), "wifi")
        self.assertEqual(infer_http_transport(None, "bluetooth", "127.0.0.1", "127.0.0.1:8000"), "bluetooth")
        self.assertEqual(infer_http_transport(None, None, "127.0.0.1", "127.0.0.1:8000"), "usb")
        self.assertEqual(infer_http_transport(None, None, "10.192.23.15", "10.192.23.68:8000"), "wifi")
        self.assertEqual(infer_http_transport(None, None, "192.168.137.40", "192.168.137.67:8000"), "wifi")
        self.assertEqual(infer_http_transport(None, None, "testclient", "testserver"), "http")

        # Unauthenticated ping exposes no secrets
        r_ping = self.client.get("/api/v1/transport/ping", headers={"X-FitTrack-Transport": "wifi"})
        self.assertEqual(r_ping.status_code, 200, r_ping.text)
        body = r_ping.json()
        self.assertEqual(body["status"], "ok")
        self.assertEqual(body["transport"], "wifi")
        self.assertNotIn("token", body)

        # Status requires auth
        self.assertEqual(self.client.get("/api/v1/transport/status").status_code, 401)
        r_stat = self.client.get("/api/v1/transport/status", headers=self.jwt_headers)
        self.assertEqual(r_stat.status_code, 200, r_stat.text)
        self.assertEqual(r_stat.json()["priority_order"], ["wifi", "usb", "bluetooth"])
        self.assertEqual(r_stat.json()["usb_base"], "http://127.0.0.1:8000/")

    def test_02_qr_link_supports_wifi_and_usb_preserving_v1_contract(self):
        # Custom Wi-Fi IPv4 (example from user request)
        r_wifi = self.client.post(
            "/api/v1/wearables/link-token",
            headers=self.jwt_headers,
            json={"api_base": "http://10.192.23.68:8000"},
        )
        self.assertEqual(r_wifi.status_code, 200, r_wifi.text)
        data = r_wifi.json()
        self.assertEqual(data["api_base"], "http://10.192.23.68:8000/")
        # Default QR must remain strictly {v, api_base, link_token} for installed v0.6.0 APK
        self.assertEqual(set(data["qr_payload"].keys()), {"v", "api_base", "link_token"})
        # Hybrid QR carries transport list without permanent credentials
        hybrid = data["hybrid_qr_payload"]
        self.assertEqual([t["method"] for t in hybrid["transports"]], ["wifi", "usb", "bluetooth"])
        self.assertEqual(hybrid["transports"][0]["api_base"], "http://10.192.23.68:8000/")
        for forbidden in ("password", "access_token", "refresh_token", "device_token"):
            self.assertNotIn(forbidden, hybrid)

        # Link phone over Wi-Fi header
        r_link = self.client.post(
            "/api/v1/wearables/link",
            headers={"X-FitTrack-Transport": "wifi"},
            json={
                "link_token": data["link_token"],
                "device_label": "Hybrid Test Phone",
                "app_version": "0.6.0-phase6-dev",
                "os_version": "16",
            },
        )
        self.assertEqual(r_link.status_code, 200, r_link.text)
        self.__class__.dev_token = r_link.json()["device_token"]
        self.__class__.dev_headers = {"Authorization": f"Bearer {self.__class__.dev_token}"}

    def test_03_transport_switching_wifi_usb_bluetooth_prevents_duplicates(self):
        ist = timezone(timedelta(hours=5, minutes=30))
        now_ist = datetime.now(ist)
        today_mid = datetime(now_ist.year, now_ist.month, now_ist.day, 0, 0, tzinfo=ist)
        t_wifi = max(today_mid + timedelta(minutes=1), now_ist - timedelta(minutes=10)).astimezone(timezone.utc)
        t_bt = max(today_mid + timedelta(minutes=2), now_ist - timedelta(minutes=5)).astimezone(timezone.utc)

        def iso(dt):
            return dt.strftime("%Y-%m-%dT%H:%M:%SZ")

        device_block = {
            "device_name": "STORMCALL3_TEST",
            "manufacturer": "KaHa Pte Ltd",
            "device_identifier": "AA:11:22:33:44:55",
            "connection_method": "ble",
        }
        wifi_batch = {
            "device": device_block,
            "sync": {"sync_id": "hyb-sync-1", "synced_at": iso(t_wifi), "transport": "wifi"},
            "metrics": [
                {
                    "client_record_id": "hyb-hr-1",
                    "type": "heart_rate",
                    "value": 74.0,
                    "unit": "bpm",
                    "recorded_at": iso(t_wifi),
                    "timezone_offset": "+05:30",
                    "source": "fittrack_ble",
                    "source_label": "Direct BLE",
                    "source_record_id": "src-hr-1",
                },
                {
                    "client_record_id": "hyb-sleep-1",
                    "type": "sleep_session",
                    "value": 420.0,
                    "unit": "minutes",
                    "recorded_at": iso(t_wifi),
                    "start_time": iso(t_wifi - timedelta(hours=7)),
                    "end_time": iso(t_wifi),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                    "source_record_id": "src-sleep-1",
                },
            ],
        }

        # 1. Sync over Wi-Fi
        r_wifi = self.client.post(
            "/api/v1/health-sync",
            headers={**self.dev_headers, "Idempotency-Key": "hyb-idem-1", "X-FitTrack-Transport": "wifi"},
            json=wifi_batch,
        )
        self.assertEqual(r_wifi.status_code, 200, r_wifi.text)
        self.assertEqual(r_wifi.json()["accepted"], 2)
        self.assertEqual(r_wifi.json()["transport"], "wifi")

        # 2. Fall back to USB and replay exact Idempotency-Key -> zero duplicates
        r_usb_replay = self.client.post(
            "/api/v1/health-sync",
            headers={**self.dev_headers, "Idempotency-Key": "hyb-idem-1", "X-FitTrack-Transport": "usb"},
            json=wifi_batch,
        )
        self.assertEqual(r_usb_replay.status_code, 200)
        self.assertTrue(r_usb_replay.json()["idempotent_replay"])
        self.assertEqual(r_usb_replay.json()["accepted"], 2)

        # 3. Switch to USB with new Idempotency-Key containing same client_record_id & logical dup
        r_usb_dup = self.client.post(
            "/api/v1/health-sync",
            headers={**self.dev_headers, "Idempotency-Key": "hyb-idem-2", "X-FitTrack-Transport": "usb"},
            json={
                "device": device_block,
                "sync": {"sync_id": "hyb-sync-2", "synced_at": iso(t_wifi)},
                "metrics": [
                    wifi_batch["metrics"][0],
                    {**wifi_batch["metrics"][1], "client_record_id": "hyb-sleep-1-logical-dup"},
                ],
            },
        )
        self.assertEqual(r_usb_dup.status_code, 200, r_usb_dup.text)
        self.assertEqual(r_usb_dup.json()["accepted"], 0)
        self.assertEqual(r_usb_dup.json()["duplicate"], 2)
        self.assertEqual(r_usb_dup.json()["transport"], "usb")

        # 4. Sync new reading via Bluetooth RFCOMM framed transport
        bt_ping = _send_framed_rpc({"type": "ping"})
        self.assertTrue(bt_ping["ok"])
        self.assertEqual(bt_ping["transport"], "bluetooth")

        bt_reg = _send_framed_rpc(
            {
                "type": "register_device",
                "token": self.dev_token,
                "payload": {
                    "device_name": "STORMCALL3_TEST",
                    "manufacturer": "KaHa Pte Ltd",
                    "device_identifier": "AA:11:22:33:44:55",
                    "connection_method": "ble",
                },
            }
        )
        self.assertTrue(bt_reg["ok"], bt_reg)

        bt_sync = _send_framed_rpc(
            {
                "type": "health_sync",
                "token": self.dev_token,
                "idempotency_key": "hyb-idem-bt-1",
                "payload": {
                    "device": device_block,
                    "sync": {"sync_id": "hyb-sync-bt-1", "synced_at": iso(t_bt)},
                    "metrics": [
                        {
                            "client_record_id": "hyb-spo2-bt-1",
                            "type": "spo2",
                            "value": 98.0,
                            "unit": "percent",
                            "recorded_at": iso(t_bt),
                            "timezone_offset": "+05:30",
                            "source": "fittrack_ble",
                            "source_label": "Direct BLE",
                            "source_record_id": "src-spo2-bt-1",
                        },
                        # Duplicate of Wi-Fi HR record sent over Bluetooth -> must be deduplicated
                        wifi_batch["metrics"][0],
                    ],
                },
            }
        )
        self.assertTrue(bt_sync["ok"], bt_sync)
        self.assertEqual(bt_sync["data"]["accepted"], 1)
        self.assertEqual(bt_sync["data"]["duplicate"], 1)
        self.assertEqual(bt_sync["data"]["transport"], "bluetooth")

        # 5. Recover back to Wi-Fi and verify transport breakdown + dashboard status
        r_status = self.client.get("/api/v1/transport/status", headers=self.jwt_headers).json()
        self.assertEqual(r_status["last_transport"], "bluetooth")
        self.assertEqual(r_status["transport_counts"].get("wifi"), 2)
        self.assertEqual(r_status["transport_counts"].get("bluetooth"), 1)

        r_dash = self.client.get("/api/progress/summary?days=7", headers=self.jwt_headers).json()
        self.assertEqual(r_dash["wearable_status"]["last_transport"], "bluetooth")
        self.assertEqual(r_dash["wearable_status"]["total_metrics_stored"], 3)

    def test_04_bluetooth_security_framing_and_revocation(self):
        # Unauthenticated data request -> 401
        r_no_tok = _send_framed_rpc({"type": "status"})
        self.assertFalse(r_no_tok["ok"])
        self.assertEqual(r_no_tok["status"], 401)

        # Malformed JSON envelope -> 400
        srv, cli = socket.socketpair()
        t = threading.Thread(target=lambda: (handle_framed_stream(srv, max_frames=1), srv.close()), daemon=True)
        t.start()
        bad = b"{bad-json"
        cli.sendall(struct.pack("!I", len(bad)) + bad)
        raw, err = read_frame(cli)
        cli.close()
        t.join(timeout=2.0)
        self.assertIsNone(err)
        self.assertEqual(json.loads(raw.decode("utf-8"))["status"], 400)

        # Oversize frame header -> 413
        srv2, cli2 = socket.socketpair()
        t2 = threading.Thread(target=lambda: (handle_framed_stream(srv2, max_frames=1), srv2.close()), daemon=True)
        t2.start()
        cli2.sendall(struct.pack("!I", MAX_FRAME_BYTES + 1))
        raw2, err2 = read_frame(cli2)
        cli2.close()
        t2.join(timeout=2.0)
        self.assertIsNone(err2)
        self.assertEqual(json.loads(raw2.decode("utf-8"))["status"], 413)

        # Unlink over Bluetooth revokes token across ALL transports
        r_unlink = _send_framed_rpc({"type": "unlink", "token": self.dev_token})
        self.assertTrue(r_unlink["ok"])
        self.assertEqual(r_unlink["data"]["revoked_count"], 1)

        self.assertEqual(
            self.client.get("/api/v1/health-sync/status", headers=self.dev_headers).status_code,
            401,
        )
        r_bt_after = _send_framed_rpc({"type": "status", "token": self.dev_token})
        self.assertFalse(r_bt_after["ok"])
        self.assertEqual(r_bt_after["status"], 401)

    def test_05_rfcomm_receiver_lifecycle_and_additive_migration(self):
        # Verify Windows RFCOMM receiver start/stop lifecycle if hardware supports AF_BLUETOOTH
        if BluetoothRfcommReceiver.is_supported():
            rx = BluetoothRfcommReceiver(db_factory=SessionLocal, channel=9)
            try:
                st = rx.start()
                self.assertTrue(st["running"])
                self.assertEqual(st["channel"], 9)
            except RuntimeError:
                pass  # Adapter disabled or channel busy in CI/headless environment
            finally:
                st_stopped = rx.stop()
                self.assertFalse(st_stopped["running"])

        # Additive schema migration preserves pre-existing rows on legacy schema DB
        fd, legacy_db = tempfile.mkstemp(suffix=".db")
        os.close(fd)
        try:
            con = sqlite3.connect(legacy_db)
            con.executescript(
                """
                CREATE TABLE wearable_account_links (id INTEGER PRIMARY KEY, user_id INTEGER, device_label TEXT);
                INSERT INTO wearable_account_links (id, user_id, device_label) VALUES (1, 2, 'vivo V2351');
                CREATE TABLE wearable_health_records (id INTEGER PRIMARY KEY, metric_type TEXT, value REAL);
                INSERT INTO wearable_health_records (id, metric_type, value) VALUES (1, 'steps', 500.0);
                CREATE TABLE wearable_sync_logs (id INTEGER PRIMARY KEY, sync_id TEXT, status TEXT);
                INSERT INTO wearable_sync_logs (id, sync_id, status) VALUES (1, 's-1', 'completed');
                """
            )
            con.commit()
            con.close()

            eng = create_engine(f"sqlite:///{legacy_db}")
            ensure_wearable_transport_upgrades(eng)
            ensure_wearable_transport_upgrades(eng)  # idempotent second pass
            eng.dispose()

            con2 = sqlite3.connect(legacy_db)
            cols_links = {r[1] for r in con2.execute("PRAGMA table_info(wearable_account_links)")}
            cols_rec = {r[1] for r in con2.execute("PRAGMA table_info(wearable_health_records)")}
            cols_log = {r[1] for r in con2.execute("PRAGMA table_info(wearable_sync_logs)")}
            self.assertIn("last_transport", cols_links)
            self.assertIn("transport", cols_rec)
            self.assertIn("transport", cols_log)
            self.assertEqual(con2.execute("SELECT COUNT(*) FROM wearable_health_records").fetchone()[0], 1)
            con2.close()
        finally:
            try:
                os.remove(legacy_db)
            except OSError:
                pass


    def test_06_usb_adb_status_enable_and_auth(self):
        # Parsing adb devices output
        devs = parse_adb_devices(
            "List of devices attached\n"
            "* daemon started successfully\n"
            "10ME8NF4D30003B\tunauthorized product:V2346i model:V2351 device:V2346 transport_id:1\n"
            "EMULATOR123\tdevice product:sdk model:Pixel_8 transport_id:2\n"
        )
        self.assertEqual(len(devs), 2)
        self.assertEqual(devs[0]["state"], "unauthorized")
        self.assertEqual(devs[0]["model"], "V2351")
        self.assertEqual(devs[1]["state"], "device")

        # Parsing adb reverse --list output
        self.assertFalse(parse_adb_reverse_list("", port=8000)["active"])
        self.assertFalse(parse_adb_reverse_list("UsbFfs tcp:3000 tcp:3000\n", port=8000)["active"])
        self.assertTrue(parse_adb_reverse_list("UsbFfs tcp:8000 tcp:8000\n", port=8000)["active"])

        class _FakeProc:
            def __init__(self, returncode, stdout="", stderr=""):
                self.returncode = returncode
                self.stdout = stdout
                self.stderr = stderr

        # Missing adb
        st_missing = get_usb_adb_status(port=8000, adb_path="", runner=lambda *a, **k: _FakeProc(0))
        self.assertEqual(st_missing["state"], "adb_missing")
        self.assertFalse(st_missing["ready"])

        # Unauthorized phone
        st_unauth = get_usb_adb_status(
            port=8000,
            adb_path="adb",
            runner=lambda args, **k: _FakeProc(
                0,
                "List of devices attached\n10ME8NF4D30003B unauthorized model:V2351 transport_id:1\n",
            ),
        )
        self.assertEqual(st_unauth["state"], "unauthorized")
        self.assertFalse(st_unauth["ready"])
        self.assertIn("Allow", st_unauth["message"])

        # Authorized phone missing reverse -> enable sets reverse and verifies active
        reverse_enabled = {"on": False}

        def _fake_runner(cmd, **kwargs):
            if cmd[1] == "devices":
                return _FakeProc(0, "List of devices attached\n10ME8NF4D30003B device model:V2351 transport_id:1\n")
            if cmd[3:] == ["reverse", "--list"]:
                return _FakeProc(0, "UsbFfs tcp:8000 tcp:8000\n" if reverse_enabled["on"] else "")
            if cmd[3:] == ["reverse", "tcp:8000", "tcp:8000"]:
                reverse_enabled["on"] = True
                return _FakeProc(0, "8000\n")
            return _FakeProc(1, stderr=f"Unexpected command: {cmd}")

        st_no_rev = get_usb_adb_status(port=8000, adb_path="adb", runner=_fake_runner)
        self.assertEqual(st_no_rev["state"], "no_reverse")
        self.assertFalse(st_no_rev["ready"])

        st_enabled = enable_usb_adb_reverse(port=8000, adb_path="adb", runner=_fake_runner)
        self.assertEqual(st_enabled["state"], "ready")
        self.assertTrue(st_enabled["ready"])
        self.assertTrue(st_enabled["reverse_active"])

        # Endpoints must require JWT auth
        self.assertEqual(self.client.get("/api/v1/transport/usb/status").status_code, 401)
        self.assertEqual(self.client.post("/api/v1/transport/usb/enable").status_code, 401)
        # Device token cannot invoke host ADB controls either
        r_tok = self.client.post("/api/v1/wearables/link-token", headers=self.jwt_headers, json={}).json()
        r_link = self.client.post(
            "/api/v1/wearables/link",
            json={"link_token": r_tok["link_token"], "device_label": "USB Auth Test Phone"},
        ).json()
        dev_hdr = {"Authorization": f"Bearer {r_link['device_token']}"}
        self.assertEqual(self.client.get("/api/v1/transport/usb/status", headers=dev_hdr).status_code, 401)
        self.assertEqual(self.client.post("/api/v1/transport/usb/enable", headers=dev_hdr).status_code, 401)
        # Check transport/status exposes adb metadata without calling adb subprocess
        r_stat = self.client.get("/api/v1/transport/status", headers=self.jwt_headers)
        self.assertEqual(r_stat.status_code, 200)
        self.assertIn("adb_available", r_stat.json())
        self.assertIn("adb_reverse_command", r_stat.json())


if __name__ == "__main__":
    unittest.main()
