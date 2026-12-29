import json
import os
import sys
import tempfile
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
from app.db.session import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models.wearable import WearableLinkToken  # noqa: E402


class WearableV1ConnectorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.email_a = f"v1_a_{os.getpid()}@fittrack.ai"
        cls.email_b = f"v1_b_{os.getpid()}@fittrack.ai"

        def _auth(email, name):
            res = cls.client.post(
                "/api/auth/register",
                json={
                    "full_name": name,
                    "email": email,
                    "password": "password123",
                    "confirm_password": "password123",
                    "age": 25,
                    "gender": "Male",
                    "height": 175.0,
                    "weight": 72.0,
                    "fitness_goal": "General Fitness",
                },
            )
            if res.status_code == 400:
                res = cls.client.post(
                    "/api/auth/login",
                    json={"email": email, "password": "password123"},
                )
            assert res.status_code == 200, res.text
            return {"Authorization": f"Bearer {res.json()['access_token']}"}

        cls.jwt_a = _auth(cls.email_a, "Android User A")
        cls.jwt_b = _auth(cls.email_b, "Android User B")

    def test_01_qr_link_exchange_replay_expiry_and_isolation(self):
        # Reject invalid api_base
        bad_base = self.client.post(
            "/api/v1/wearables/link-token",
            headers=self.jwt_a,
            json={"api_base": "not-a-url"},
        )
        self.assertEqual(bad_base.status_code, 400)

        # Generate QR token with default USB ADB reverse base URL
        r_tok = self.client.post("/api/v1/wearables/link-token", headers=self.jwt_a, json={})
        self.assertEqual(r_tok.status_code, 200, r_tok.text)
        tok_body = r_tok.json()
        qr_obj = json.loads(tok_body["qr_json"])
        self.assertEqual(qr_obj["v"], 1)
        self.assertEqual(qr_obj["api_base"], "http://127.0.0.1:8000/")
        self.assertGreaterEqual(len(qr_obj["link_token"]), 16)
        for forbidden in ("password", "access_token", "refresh_token", "device_token"):
            self.assertNotIn(forbidden, qr_obj)

        # Unknown token -> 404
        r_404 = self.client.post(
            "/api/v1/wearables/link",
            json={
                "link_token": "does-not-exist-token-000000",
                "device_label": "Pixel Test",
                "app_version": "0.6.0-phase6-dev",
                "os_version": "15",
            },
        )
        self.assertEqual(r_404.status_code, 404)

        # Valid exchange (unauthenticated, just like Android APK)
        r_link = self.client.post(
            "/api/v1/wearables/link",
            json={
                "link_token": qr_obj["link_token"],
                "device_label": "OnePlus 12R",
                "app_version": "0.6.0-phase6-dev",
                "os_version": "15",
            },
        )
        self.assertEqual(r_link.status_code, 200, r_link.text)
        link_data = r_link.json()
        self.assertTrue(link_data["device_token"].startswith("ftd_"))
        self.assertEqual(link_data["token_type"], "bearer")
        self.assertIsInstance(link_data["connection_id"], int)
        self.assertIn("Android User A", link_data["account_label"])

        # Replay same one-time link_token -> 409
        r_replay = self.client.post(
            "/api/v1/wearables/link",
            json={
                "link_token": qr_obj["link_token"],
                "device_label": "Attacker Phone",
                "app_version": "0.6.0",
                "os_version": "15",
            },
        )
        self.assertEqual(r_replay.status_code, 409)

        # Device token cannot mint new link tokens or list website connections
        dev_headers = {"Authorization": f"Bearer {link_data['device_token']}"}
        self.assertEqual(
            self.client.post("/api/v1/wearables/link-token", headers=dev_headers, json={}).status_code,
            401,
        )
        self.assertEqual(
            self.client.get("/api/v1/wearables/connections", headers=dev_headers).status_code,
            401,
        )

        # User B cannot revoke User A's connection
        conn_id = link_data["connection_id"]
        self.assertEqual(
            self.client.post(f"/api/v1/wearables/connections/{conn_id}/revoke", headers=self.jwt_b).status_code,
            403,
        )

        # Expired token -> 401
        r_exp_gen = self.client.post("/api/v1/wearables/link-token", headers=self.jwt_a, json={})
        exp_tok = r_exp_gen.json()["link_token"]
        exp_id = r_exp_gen.json()["id"]
        db = SessionLocal()
        try:
            row = db.query(WearableLinkToken).filter(WearableLinkToken.id == exp_id).first()
            row.expires_at = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(minutes=1)
            db.commit()
        finally:
            db.close()

        r_exp = self.client.post(
            "/api/v1/wearables/link",
            json={"link_token": exp_tok, "device_label": "Late Phone"},
        )
        self.assertEqual(r_exp.status_code, 401)

        self.__class__.dev_headers = dev_headers
        self.__class__.conn_id = conn_id

    def test_02_device_upsert_list_and_delete(self):
        dev_payload = {
            "device_name": "STORMCALL3_E995",
            "manufacturer": "boAt",
            "device_identifier": "AA:BB:CC:DD:EE:FF",
            "connection_method": "ble",
            "gatt_summary_json": json.dumps({"services": ["0x180D", "0x180F"]}),
            "last_connected_at": "2026-12-27T17:30:00Z",
        }
        r1 = self.client.post("/api/v1/wearables/devices", headers=self.dev_headers, json=dev_payload)
        self.assertEqual(r1.status_code, 200, r1.text)
        dev_id = r1.json()["id"]
        self.assertEqual(r1.json()["connection_id"], self.conn_id)

        # Re-registering same device updates idempotently (matching APK behavior)
        dev_payload["device_name"] = "boAt Storm Call 3"
        r2 = self.client.post("/api/v1/wearables/devices", headers=self.dev_headers, json=dev_payload)
        self.assertEqual(r2.status_code, 200, r2.text)
        self.assertEqual(r2.json()["id"], dev_id)
        self.assertEqual(r2.json()["device_name"], "boAt Storm Call 3")

        # GET /api/v1/wearables/devices must return a bare JSON array
        r_list = self.client.get("/api/v1/wearables/devices", headers=self.dev_headers)
        self.assertEqual(r_list.status_code, 200)
        self.assertIsInstance(r_list.json(), list)
        self.assertEqual(len(r_list.json()), 1)

        # Cross-user delete blocked
        self.assertEqual(
            self.client.delete(f"/api/v1/wearables/devices/{dev_id}", headers=self.jwt_b).status_code,
            403,
        )

        # Delete temp device -> 204
        r_tmp = self.client.post(
            "/api/v1/wearables/devices",
            headers=self.dev_headers,
            json={
                "device_name": "Temp Band",
                "device_identifier": "11:22:33:44:55:66",
                "connection_method": "health_connect",
            },
        )
        tmp_id = r_tmp.json()["id"]
        r_del = self.client.delete(f"/api/v1/wearables/devices/{tmp_id}", headers=self.dev_headers)
        self.assertEqual(r_del.status_code, 204)

        self.__class__.dev_id = dev_id

    def test_03_health_sync_validation_idempotency_dedup_and_dashboard(self):
        ist = timezone(timedelta(hours=5, minutes=30))
        now_ist = datetime.now(ist)
        today_midnight = datetime(now_ist.year, now_ist.month, now_ist.day, 0, 0, tzinfo=ist)
        t0 = max(today_midnight + timedelta(minutes=1), now_ist - timedelta(hours=2)).astimezone(timezone.utc)
        t1 = max(today_midnight + timedelta(minutes=2), now_ist - timedelta(hours=1)).astimezone(timezone.utc)
        t_latest = max(today_midnight + timedelta(minutes=3), now_ist - timedelta(minutes=2)).astimezone(timezone.utc)
        t_sleep_start = (now_ist - timedelta(hours=8)).astimezone(timezone.utc)

        def iso(dt):
            return dt.strftime("%Y-%m-%dT%H:%M:%SZ")

        batch_1 = {
            "device": {
                "remote_device_id": str(self.dev_id),
                "device_name": "boAt Storm Call 3",
                "manufacturer": "boAt",
                "device_identifier": "AA:BB:CC:DD:EE:FF",
                "connection_method": "health_connect",
            },
            "sync": {"sync_id": "sync-batch-001", "synced_at": iso(t_latest)},
            "metrics": [
                # Valid HR boundary values: 1 and 260 must be ACCEPTED
                {
                    "client_record_id": "cid-hr-low",
                    "type": "heart_rate",
                    "value": 1.0,
                    "unit": "bpm",
                    "recorded_at": iso(t0),
                    "timezone_offset": "+05:30",
                    "source": "fittrack_ble",
                    "source_label": "Direct BLE",
                },
                {
                    "client_record_id": "cid-hr-high",
                    "type": "heart_rate",
                    "value": 260.0,
                    "unit": "bpm",
                    "recorded_at": iso(t1),
                    "timezone_offset": "+05:30",
                    "source": "fittrack_ble",
                    "source_label": "Direct BLE",
                },
                {
                    "client_record_id": "cid-hr-latest",
                    "type": "heart_rate",
                    "value": 76.0,
                    "unit": "bpm",
                    "recorded_at": iso(t_latest),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                    "source_record_id": "hc-hr-1",
                },
                {
                    "client_record_id": "cid-spo2-1",
                    "type": "spo2",
                    "value": 98.5,
                    "unit": "percent",
                    "recorded_at": iso(t_latest),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                },
                # Steps from two sources: boAt Crest sums 3000+2000=5000; Google Fit=4200 -> max=5000 (no double count)
                {
                    "client_record_id": "cid-steps-boat-1",
                    "type": "steps",
                    "value": 3000.0,
                    "unit": "count",
                    "recorded_at": iso(t0),
                    "start_time": iso(t0 - timedelta(minutes=30)),
                    "end_time": iso(t0),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                },
                {
                    "client_record_id": "cid-steps-boat-2",
                    "type": "steps",
                    "value": 2000.0,
                    "unit": "count",
                    "recorded_at": iso(t1),
                    "start_time": iso(t1 - timedelta(minutes=30)),
                    "end_time": iso(t1),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                },
                {
                    "client_record_id": "cid-steps-gfit",
                    "type": "steps",
                    "value": 4200.0,
                    "unit": "count",
                    "recorded_at": iso(t1),
                    "start_time": iso(t0),
                    "end_time": iso(t1),
                    "timezone_offset": "+05:30",
                    "source": "com.google.android.apps.fitness",
                    "source_label": "Google Fit",
                },
                {
                    "client_record_id": "cid-act-cal",
                    "type": "active_calories",
                    "value": 340.5,
                    "unit": "kcal",
                    "recorded_at": iso(t1),
                    "start_time": iso(t0),
                    "end_time": iso(t1),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                },
                {
                    "client_record_id": "cid-tot-cal",
                    "type": "total_calories",
                    "value": 1820.0,
                    "unit": "kcal",
                    "recorded_at": iso(t1),
                    "start_time": iso(t0),
                    "end_time": iso(t1),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                },
                {
                    "client_record_id": "cid-sleep-1",
                    "type": "sleep_session",
                    "value": 450.0,  # 7.5 hrs
                    "unit": "minutes",
                    "recorded_at": iso(t0),
                    "start_time": iso(t_sleep_start),
                    "end_time": iso(t0),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                    "metadata_json": json.dumps(
                        {"stages": [{"stage": "DEEP", "start_time": iso(t_sleep_start), "end_time": iso(t0)}]}
                    ),
                },
                {
                    "client_record_id": "cid-bat-1",
                    "type": "battery_level",
                    "value": 84.0,
                    "unit": "percent",
                    "recorded_at": iso(t_latest),
                    "timezone_offset": "+05:30",
                    "source": "fittrack_ble",
                    "source_label": "Direct BLE",
                },
                # Invalid records: must be reported in rejected_items without failing batch
                {
                    "client_record_id": "cid-bad-hr-0",
                    "type": "heart_rate",
                    "value": 0.0,
                    "unit": "bpm",
                    "recorded_at": iso(t_latest),
                    "source": "fittrack_ble",
                },
                {
                    "client_record_id": "cid-bad-hr-261",
                    "type": "heart_rate",
                    "value": 261.0,
                    "unit": "bpm",
                    "recorded_at": iso(t_latest),
                    "source": "fittrack_ble",
                },
                {
                    "client_record_id": "cid-bad-spo2",
                    "type": "spo2",
                    "value": 105.0,
                    "unit": "percent",
                    "recorded_at": iso(t_latest),
                    "source": "fittrack_ble",
                },
                {
                    "client_record_id": "cid-bad-type",
                    "type": "blood_pressure",
                    "value": 120.0,
                    "unit": "mmhg",
                    "recorded_at": iso(t_latest),
                    "source": "fittrack_ble",
                },
                {
                    "client_record_id": "cid-bad-meta",
                    "type": "sleep_session",
                    "value": 60.0,
                    "unit": "minutes",
                    "recorded_at": iso(t0),
                    "metadata_json": "{broken-json",
                    "source": "com.coveiot.android.boat",
                },
            ],
        }

        r_sync = self.client.post(
            "/api/v1/health-sync",
            headers={**self.dev_headers, "Idempotency-Key": "idem-001"},
            json=batch_1,
        )
        self.assertEqual(r_sync.status_code, 200, r_sync.text)
        body = r_sync.json()
        self.assertFalse(body["idempotent_replay"])
        self.assertEqual(body["status"], "partial")
        self.assertEqual(body["accepted"], 11)
        self.assertEqual(body["duplicate"], 0)
        self.assertEqual(body["rejected"], 5)
        self.assertIn("cid-hr-low", body["accepted_client_record_ids"])
        self.assertIn("cid-hr-high", body["accepted_client_record_ids"])
        self.assertIn("cid-spo2-1", body["accepted_client_record_ids"])
        self.assertEqual(
            {i["client_record_id"] for i in body["rejected_items"]},
            {"cid-bad-hr-0", "cid-bad-hr-261", "cid-bad-spo2", "cid-bad-type", "cid-bad-meta"},
        )

        # Exact Idempotency-Key replay returns stored response with idempotent_replay=True
        r_idem = self.client.post(
            "/api/v1/health-sync",
            headers={**self.dev_headers, "Idempotency-Key": "idem-001"},
            json=batch_1,
        )
        self.assertEqual(r_idem.status_code, 200)
        self.assertTrue(r_idem.json()["idempotent_replay"])
        self.assertEqual(r_idem.json()["accepted"], 11)

        # New idempotency key with duplicate client_record_id & logical duplicate
        r_dup = self.client.post(
            "/api/v1/health-sync",
            headers={**self.dev_headers, "Idempotency-Key": "idem-002"},
            json={
                "device": batch_1["device"],
                "sync": {"sync_id": "sync-batch-002", "synced_at": iso(t_latest)},
                "metrics": [
                    batch_1["metrics"][3],  # exact duplicate client_record_id (cid-spo2-1)
                    {
                        # logical duplicate (different client_record_id, same source_record_id + recorded_at)
                        "client_record_id": "cid-hr-logical-dup",
                        "type": "heart_rate",
                        "value": 76.0,
                        "unit": "bpm",
                        "recorded_at": iso(t_latest),
                        "timezone_offset": "+05:30",
                        "source": "com.coveiot.android.boat",
                        "source_label": "boAt Crest",
                        "source_record_id": "hc-hr-1",
                    },
                ],
            },
        )
        self.assertEqual(r_dup.status_code, 200, r_dup.text)
        self.assertEqual(r_dup.json()["status"], "completed")
        self.assertEqual(r_dup.json()["accepted"], 0)
        self.assertEqual(r_dup.json()["duplicate"], 2)
        self.assertEqual(
            set(r_dup.json()["duplicate_client_record_ids"]),
            {"cid-spo2-1", "cid-hr-logical-dup"},
        )

        # Status & history endpoints
        st = self.client.get("/api/v1/health-sync/status", headers=self.dev_headers).json()
        self.assertEqual(st["active_connections"], 1)
        self.assertEqual(st["linked_devices"], 1)
        self.assertEqual(st["total_metrics_stored"], 11)
        self.assertEqual(st["metrics_by_type"]["heart_rate"], 3)
        self.assertEqual(st["metrics_by_type"]["spo2"], 1)
        self.assertIn("boAt Crest", st["sources"])
        self.assertIn("Direct BLE", st["sources"])

        hist = self.client.get("/api/v1/health-sync/history?limit=10&offset=0", headers=self.dev_headers).json()
        self.assertEqual(hist["total"], 2)
        self.assertEqual(len(hist["items"]), 2)

        # Website Dashboard summary integration check
        dash = self.client.get("/api/progress/summary?days=7", headers=self.jwt_a).json()
        hs = dash["health_snapshot"]
        self.assertEqual(hs["heart_rate"]["value"], 76)
        self.assertEqual(hs["heart_rate"]["provenance"], "synchronized")
        self.assertEqual(hs["spo2"]["value"], 98.5)
        self.assertEqual(hs["steps"]["value"], 5000)  # max(3000+2000, 4200) -> no double-counting
        self.assertEqual(hs["active_calories"]["value"], 340)
        self.assertEqual(hs["total_calories"]["value"], 1820)
        self.assertEqual(hs["sleep"]["value"], 7.5)
        self.assertEqual(hs["battery_level"]["value"], 84)
        self.assertEqual(dash["wearable_status"]["active_connections"], 1)
        self.assertEqual(dash["wearable_status"]["battery_level_pct"], 84)
        self.assertEqual(dash["wearable_status"]["total_metrics_stored"], 11)

        # Health vitals panel entries include synchronized records
        vitals = self.client.get("/api/progress/health-metrics?days=14", headers=self.jwt_a).json()
        self.assertTrue(any(e["provenance"] == "synchronized" and e["metric_type"] == "spo2" for e in vitals["entries"]))

    def test_04_unlink_revokes_device_token(self):
        r_unlink = self.client.post("/api/v1/wearables/unlink", headers=self.dev_headers)
        self.assertEqual(r_unlink.status_code, 200, r_unlink.text)
        self.assertEqual(r_unlink.json()["status"], "unlinked")
        self.assertEqual(r_unlink.json()["revoked_count"], 1)

        # Subsequent sync with revoked token MUST return 401
        r_after = self.client.get("/api/v1/health-sync/status", headers=self.dev_headers)
        self.assertEqual(r_after.status_code, 401)

    def test_05_sleep_sync_overnight_stages_dedup_validation_and_visibility(self):
        # Link a fresh device token for User B so test_04 revocation stays verified
        r_tok = self.client.post("/api/v1/wearables/link-token", headers=self.jwt_b, json={})
        self.assertEqual(r_tok.status_code, 200, r_tok.text)
        r_link = self.client.post(
            "/api/v1/wearables/link",
            json={
                "link_token": r_tok.json()["link_token"],
                "device_label": "vivo V2351 Test",
                "app_version": "0.6.0-phase6-dev",
                "os_version": "16",
            },
        )
        self.assertEqual(r_link.status_code, 200, r_link.text)
        sleep_headers = {"Authorization": f"Bearer {r_link.json()['device_token']}"}

        ist = timezone(timedelta(hours=5, minutes=30))
        today_ist = datetime.now(ist).date()
        prev_day_ist = today_ist - timedelta(days=1)
        two_days_ago_ist = today_ist - timedelta(days=2)

        def utc_iso(dt_local: datetime) -> str:
            return dt_local.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

        # Overnight sleep crossing UTC and IST midnight:
        # 23:30 IST yesterday -> 07:15 IST today (465 min = 7.75 hrs, local_date = today)
        overnight_start = datetime(prev_day_ist.year, prev_day_ist.month, prev_day_ist.day, 23, 30, tzinfo=ist)
        overnight_end = datetime(today_ist.year, today_ist.month, today_ist.day, 7, 15, tzinfo=ist)
        stage_mid = datetime(today_ist.year, today_ist.month, today_ist.day, 2, 0, tzinfo=ist)

        # Overnight sleep crossing UTC midnight 2 days ago (will sit behind >150 steps/calories rows)
        older_start = datetime(
            (two_days_ago_ist - timedelta(days=1)).year,
            (two_days_ago_ist - timedelta(days=1)).month,
            (two_days_ago_ist - timedelta(days=1)).day,
            23,
            0,
            tzinfo=ist,
        )
        older_end = datetime(two_days_ago_ist.year, two_days_ago_ist.month, two_days_ago_ist.day, 6, 0, tzinfo=ist)

        # Daytime nap on today_ist (45 min) -> total today for boAt Crest = 465 + 45 = 510 min (8.5 hrs)
        nap_start = datetime(today_ist.year, today_ist.month, today_ist.day, 14, 0, tzinfo=ist)
        nap_end = datetime(today_ist.year, today_ist.month, today_ist.day, 14, 45, tzinfo=ist)

        sleep_payload = {
            "device": {
                "device_name": "STORMCALL3_E995",
                "manufacturer": "KaHa Pte Ltd",
                "device_identifier": "CC:DD:EE:FF:00:11",
                "connection_method": "health_connect",
            },
            "sync": {"sync_id": "sleep-reg-001", "synced_at": utc_iso(nap_end)},
            "metrics": [
                {
                    "client_record_id": "sleep-overnight-boat",
                    "type": "sleep_session",
                    "value": 465.0,
                    "unit": "minutes",
                    "recorded_at": utc_iso(overnight_end),
                    "start_time": utc_iso(overnight_start),
                    "end_time": utc_iso(overnight_end),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                    "source_record_id": "hc-sleep-overnight-1",
                    "metadata_json": json.dumps(
                        {
                            "stages": [
                                {
                                    "stage": "DEEP",
                                    "start_time": utc_iso(overnight_start),
                                    "end_time": utc_iso(stage_mid),
                                },
                                {
                                    "stage": "REM",
                                    "start_time": utc_iso(stage_mid),
                                    "end_time": utc_iso(overnight_end),
                                },
                            ]
                        }
                    ),
                },
                # Competing shorter session from Google Fit on same date (must NOT double-count)
                {
                    "client_record_id": "sleep-overnight-gfit",
                    "type": "sleep_session",
                    "value": 420.0,
                    "unit": "minutes",
                    "recorded_at": utc_iso(overnight_end),
                    "start_time": utc_iso(overnight_start),
                    "end_time": utc_iso(overnight_end),
                    "timezone_offset": "+05:30",
                    "source": "com.google.android.apps.fitness",
                    "source_label": "Google Fit",
                    "source_record_id": "hc-sleep-gfit-1",
                    "metadata_json": None,
                },
                # Nap with null metadata_json (stages empty on Android -> metadataJson = null)
                {
                    "client_record_id": "sleep-nap-boat",
                    "type": "sleep_session",
                    "value": 45.0,
                    "unit": "minutes",
                    "recorded_at": utc_iso(nap_end),
                    "start_time": utc_iso(nap_start),
                    "end_time": utc_iso(nap_end),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                    "source_record_id": "hc-sleep-nap-1",
                    "metadata_json": None,
                },
                # Older sleep session (420 min = 7.0 hrs on two_days_ago_ist)
                {
                    "client_record_id": "sleep-older-boat",
                    "type": "sleep_session",
                    "value": 420.0,
                    "unit": "minutes",
                    "recorded_at": utc_iso(older_end),
                    "start_time": utc_iso(older_start),
                    "end_time": utc_iso(older_end),
                    "timezone_offset": "+05:30",
                    "source": "com.coveiot.android.boat",
                    "source_label": "boAt Crest",
                    "source_record_id": "hc-sleep-older-1",
                    "metadata_json": json.dumps({"stages": []}),
                },
                # Invalid sleep payloads that must be rejected cleanly
                {
                    "client_record_id": "sleep-bad-zero",
                    "type": "sleep_session",
                    "value": 0.0,
                    "unit": "minutes",
                    "recorded_at": utc_iso(overnight_end),
                    "source": "com.coveiot.android.boat",
                },
                {
                    "client_record_id": "sleep-bad-over24h",
                    "type": "sleep_session",
                    "value": 1441.0,
                    "unit": "minutes",
                    "recorded_at": utc_iso(overnight_end),
                    "source": "com.coveiot.android.boat",
                },
                {
                    "client_record_id": "sleep-bad-range",
                    "type": "sleep_session",
                    "value": 60.0,
                    "unit": "minutes",
                    "recorded_at": utc_iso(overnight_end),
                    "start_time": utc_iso(overnight_end),
                    "end_time": utc_iso(overnight_start),
                    "source": "com.coveiot.android.boat",
                },
            ],
        }

        r_sync = self.client.post(
            "/api/v1/health-sync",
            headers={**sleep_headers, "Idempotency-Key": "sleep-idem-001"},
            json=sleep_payload,
        )
        self.assertEqual(r_sync.status_code, 200, r_sync.text)
        body = r_sync.json()
        self.assertEqual(body["status"], "partial")
        self.assertEqual(body["accepted"], 4)
        self.assertEqual(body["duplicate"], 0)
        self.assertEqual(body["rejected"], 3)
        self.assertEqual(
            {i["client_record_id"] for i in body["rejected_items"]},
            {"sleep-bad-zero", "sleep-bad-over24h", "sleep-bad-range"},
        )

        # Duplicate detection: exact client_record_id and logical (source_record_id + recorded_at)
        r_dup = self.client.post(
            "/api/v1/health-sync",
            headers={**sleep_headers, "Idempotency-Key": "sleep-idem-002"},
            json={
                "device": sleep_payload["device"],
                "sync": {"sync_id": "sleep-reg-002", "synced_at": utc_iso(nap_end)},
                "metrics": [
                    sleep_payload["metrics"][0],
                    {
                        **sleep_payload["metrics"][0],
                        "client_record_id": "sleep-overnight-boat-logical-dup",
                    },
                ],
            },
        )
        self.assertEqual(r_dup.status_code, 200, r_dup.text)
        self.assertEqual(r_dup.json()["accepted"], 0)
        self.assertEqual(r_dup.json()["duplicate"], 2)

        # Flood 160 newer steps rows (simulating real Health Connect density)
        step_base = datetime(today_ist.year, today_ist.month, today_ist.day, 15, 0, tzinfo=ist)
        flood_metrics = [
            {
                "client_record_id": f"flood-step-{i}",
                "type": "steps",
                "value": 10.0,
                "unit": "count",
                "recorded_at": utc_iso(step_base + timedelta(minutes=i)),
                "start_time": utc_iso(step_base + timedelta(minutes=i - 1)),
                "end_time": utc_iso(step_base + timedelta(minutes=i)),
                "timezone_offset": "+05:30",
                "source": "com.android.healthconnect.phone.test",
            }
            for i in range(160)
        ]
        r_flood = self.client.post(
            "/api/v1/health-sync",
            headers={**sleep_headers, "Idempotency-Key": "sleep-idem-flood"},
            json={
                "device": sleep_payload["device"],
                "sync": {"sync_id": "sleep-reg-flood", "synced_at": utc_iso(step_base + timedelta(hours=3))},
                "metrics": flood_metrics,
            },
        )
        self.assertEqual(r_flood.status_code, 200, r_flood.text)
        self.assertEqual(r_flood.json()["accepted"], 160)

        # Sync status reports sleep_session count accurately
        st = self.client.get("/api/v1/health-sync/status", headers=sleep_headers).json()
        self.assertEqual(st["metrics_by_type"]["sleep_session"], 4)

        # Dashboard summary exposes overnight+nap total without double-counting Google Fit
        dash = self.client.get("/api/progress/summary?days=7", headers=self.jwt_b).json()
        self.assertEqual(dash["health_snapshot"]["sleep"]["value"], 8.5)
        self.assertEqual(dash["health_snapshot"]["sleep"]["provenance"], "synchronized")
        self.assertEqual(dash["health_snapshot"]["sleep"]["source_name"], "boAt Crest")
        self.assertEqual(dash["health_snapshot"]["sleep"]["date"], today_ist.isoformat())
        weekly_by_date = {d["date"]: d for d in dash["weekly_progress"]}
        self.assertEqual(weekly_by_date[today_ist.isoformat()]["sleep_hrs"], 8.5)
        self.assertEqual(weekly_by_date[two_days_ago_ist.isoformat()]["sleep_hrs"], 7.0)
        self.assertEqual(dash["health_snapshot"]["steps"]["value"], 1600)

        # Health-metrics entries MUST still include sleep despite 160 newer steps rows
        vitals = self.client.get("/api/progress/health-metrics?days=14", headers=self.jwt_b).json()
        self.assertEqual(vitals["snapshot"]["sleep"]["value"], 8.5)
        sleep_entries = [e for e in vitals["entries"] if e["metric_type"] == "sleep"]
        self.assertGreaterEqual(len(sleep_entries), 3)
        self.assertTrue(any(e["date"] == two_days_ago_ist.isoformat() and e["value"] == 7.0 for e in sleep_entries))

        # Filtered query also works
        sleep_only = self.client.get("/api/progress/health-metrics?days=14&metric_type=sleep", headers=self.jwt_b).json()
        self.assertEqual(len(sleep_only["entries"]), 4)


if __name__ == "__main__":
    unittest.main()
