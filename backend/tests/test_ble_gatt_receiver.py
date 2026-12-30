"""
Integration & unit tests for the FitTrack AI Windows BLE GATT protocol,
chunk reassembler, strict validation, authentication, deduplication,
transfer history audit log, API endpoints, and existing dashboard integration.

Uses ONLY clearly marked simulated test payloads in an isolated temporary SQLite DB.
Never touches any real user database and never claims a physical Android device test.
"""

from __future__ import annotations

import json
import os
import tempfile
import unittest
import zlib

_TMP_DIR = tempfile.mkdtemp(prefix="fittrack_ble_gatt_test_")
os.environ["DATABASE_URL"] = f"sqlite:///{os.path.join(_TMP_DIR, 'test_ble_gatt.db').replace(os.sep, '/')}"
os.environ["SECRET_KEY"] = "ble-gatt-test-secret-key-32-chars-minimum"
os.environ["ENVIRONMENT"] = "development"

from fastapi.testclient import TestClient  # noqa: E402
from app.db.session import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models.wearable import BleGattTransferLog, WearableHealthRecord  # noqa: E402
from app.services.ble_gatt_protocol import (  # noqa: E402
    BLE_GATT_CHAR_ACK_UUID,
    BLE_GATT_CHAR_DEVICE_INFO_UUID,
    BLE_GATT_CHAR_HEALTH_DATA_WRITE_UUID,
    BLE_GATT_CHAR_TRANSFER_STATUS_UUID,
    BLE_GATT_PROTOCOL_VERSION,
    BLE_GATT_SERVICE_UUID,
    CHUNK_HEADER_STRUCT,
    ERR_CHUNK_CONFLICT,
    ERR_CRC_MISMATCH,
    ERR_INVALID_JSON,
    ERR_INVALID_SEQ,
    ERR_MALFORMED_HEADER,
    ERR_PAYLOAD_TOO_LARGE,
    ERR_TOKEN_REVOKED,
    ERR_UNAUTHORIZED,
    ERR_UNSUPPORTED_VERSION,
    ERR_VALIDATION,
    ChunkReassembler,
    encode_chunks,
    mask_bt_address,
    process_ble_gatt_envelope,
)
from app.services.ble_gatt_server import probe_windows_bt_adapter  # noqa: E402


class BleGattReceiverTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Base.metadata.create_all(bind=engine)
        cls.client = TestClient(app)
        reg = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "BLE Test Athlete",
                "email": "ble_test_athlete@fittrack.ai",
                "password": "password123",
                "confirm_password": "password123",
                "age": 27,
                "gender": "Male",
                "height": 175.0,
                "weight": 72.0,
                "fitness_goal": "General Fitness",
            },
        )
        assert reg.status_code == 200, reg.text
        cls.jwt_headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

        # Second isolated user for authorization/scoping verification
        reg2 = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "BLE Other User",
                "email": "ble_other_user@fittrack.ai",
                "password": "password123",
                "confirm_password": "password123",
                "age": 29,
                "gender": "Female",
                "height": 165.0,
                "weight": 60.0,
                "fitness_goal": "General Fitness",
            },
        )
        assert reg2.status_code == 200, reg2.text
        cls.jwt_headers_b = {"Authorization": f"Bearer {reg2.json()['access_token']}"}

        # Link simulated Android device via the exact existing QR pairing flow
        lt = cls.client.post("/api/v1/wearables/link-token", headers=cls.jwt_headers, json={"api_base": "http://127.0.0.1:8000/"})
        assert lt.status_code == 200, lt.text
        ex = cls.client.post(
            "/api/v1/wearables/link",
            json={
                "link_token": lt.json()["link_token"],
                "device_label": "Simulated-Android-BLE-Test",
                "app_version": "0.7.0-sim",
                "os_version": "15",
            },
        )
        assert ex.status_code == 200, ex.text
        cls.device_token = ex.json()["device_token"]
        cls.connection_id = ex.json()["connection_id"]

    @classmethod
    def tearDownClass(cls):
        engine.dispose()

    def _run_chunked_transfer(
        self,
        envelope: dict,
        *,
        transfer_id: int,
        chunk_size: int = 120,
        reverse_order: bool = False,
        client_key: str = "20:6B:D5:D8:CD:03",
        reassembler: ChunkReassembler | None = None,
    ) -> dict:
        ra = reassembler or ChunkReassembler()
        raw = json.dumps(envelope, separators=(",", ":")).encode("utf-8")
        chunks = encode_chunks(raw, transfer_id=transfer_id, max_chunk_payload=chunk_size)
        seq_chunks = list(reversed(chunks)) if reverse_order else chunks
        last_res = None
        for ch in seq_chunks:
            last_res = ra.ingest_chunk(client_key, ch)
        assert last_res is not None and last_res.kind == "complete", f"Expected complete, got {last_res}"
        return process_ble_gatt_envelope(
            last_res.payload_bytes,
            client_key=client_key,
            transfer_id=transfer_id,
            total_chunks=last_res.total_chunks,
            received_chunks=last_res.received_chunks,
            duplicate_chunks=last_res.duplicate_chunks,
            duration_ms=last_res.duration_ms,
            db_factory=SessionLocal,
        )

    def test_01_uuids_adapter_probe_and_masking(self):
        self.assertEqual(BLE_GATT_PROTOCOL_VERSION, 1)
        uuids = {
            BLE_GATT_SERVICE_UUID,
            BLE_GATT_CHAR_HEALTH_DATA_WRITE_UUID,
            BLE_GATT_CHAR_DEVICE_INFO_UUID,
            BLE_GATT_CHAR_TRANSFER_STATUS_UUID,
            BLE_GATT_CHAR_ACK_UUID,
        }
        self.assertEqual(len(uuids), 5)
        self.assertEqual(mask_bt_address("20:6B:D5:D8:CD:03"), "20:6B:**:**:CD:03")

        # Real adapter capability probe (safe read-only check on host OS)
        probe = probe_windows_bt_adapter()
        self.assertIn("adapter_available", probe)
        self.assertIn("peripheral_role_supported", probe)
        self.assertIn("radio_state", probe)

    def test_02_chunk_reassembly_out_of_order_duplicates_conflicts_crc_and_timeout(self):
        fake_time = [100.0]
        ra = ChunkReassembler(max_payload_bytes=1024, timeout_sec=10.0, clock=lambda: fake_time[0])
        payload = json.dumps({"v": 1, "type": "ping", "pad": "x" * 260}).encode("utf-8")
        chunks = encode_chunks(payload, transfer_id=11, max_chunk_payload=90)
        self.assertGreaterEqual(len(chunks), 3)

        # Malformed header & unsupported version & invalid seq
        self.assertEqual(ra.ingest_chunk("c1", b"short").error_code, ERR_MALFORMED_HEADER)
        bad_ver = CHUNK_HEADER_STRUCT.pack(9, 0, 1, 0, 0, 1) + b"a"
        self.assertEqual(ra.ingest_chunk("c1", bad_ver).error_code, ERR_UNSUPPORTED_VERSION)
        bad_seq = CHUNK_HEADER_STRUCT.pack(1, 0, 1, 0, 2, 2) + b"a"
        self.assertEqual(ra.ingest_chunk("c1", bad_seq).error_code, ERR_INVALID_SEQ)

        # Out-of-order reception + missing_seqs reporting + idempotent duplicate chunk
        r_last = ra.ingest_chunk("c1", chunks[-1])
        self.assertEqual(r_last.kind, "chunk_ok")
        self.assertIn(0, r_last.missing_seqs)

        r_dup = ra.ingest_chunk("c1", chunks[-1])
        self.assertTrue(r_dup.duplicate_chunk)
        self.assertEqual(r_dup.kind, "chunk_ok")

        # Conflicting duplicate chunk (same seq, altered body)
        tampered_dup = chunks[-1][:-1] + (b"Z" if chunks[-1][-1:] != b"Z" else b"Y")
        r_conflict = ra.ingest_chunk("c1", tampered_dup)
        self.assertEqual(r_conflict.error_code, ERR_CHUNK_CONFLICT)

        # Complete interrupted transfer by sending remaining missing chunks
        res = None
        for seq in r_last.missing_seqs:
            res = ra.ingest_chunk("c1", chunks[seq])
        self.assertEqual(res.kind, "complete")
        self.assertEqual(res.payload_bytes, payload)

        # Bad CRC32 rejection
        bad_crc = zlib.crc32(b"wrong") & 0xFFFFFFFF
        bad_crc_frame = CHUNK_HEADER_STRUCT.pack(1, 1, 12, bad_crc, 0, 1) + b'{"v":1,"type":"ping"}'
        self.assertEqual(ra.ingest_chunk("c1", bad_crc_frame).error_code, ERR_CRC_MISMATCH)

        # Payload too large rejection
        oversized = CHUNK_HEADER_STRUCT.pack(1, 1, 13, 0, 0, 1) + (b"a" * 1025)
        self.assertEqual(ra.ingest_chunk("c1", oversized).error_code, ERR_PAYLOAD_TOO_LARGE)

        # Timeout expiry sweep
        half_chunks = encode_chunks(payload, transfer_id=14, max_chunk_payload=90)
        ra.ingest_chunk("c1", half_chunks[0])
        self.assertEqual(ra.pending_summary()["pending_transfers"], 1)
        fake_time[0] = 111.0
        expired = ra.expire_stale()
        self.assertEqual(len(expired), 1)
        self.assertEqual(expired[0]["transfer_id"], 14)
        self.assertEqual(ra.pending_summary()["pending_transfers"], 0)

    def test_03_ping_auth_and_invalid_payloads(self):
        # Unauthenticated ping allowed (no user data returned)
        ping_ack = self._run_chunked_transfer({"v": 1, "type": "ping"}, transfer_id=20)
        self.assertEqual(ping_ack["status"], "ok")
        self.assertEqual(ping_ack["data"]["service_uuid"], BLE_GATT_SERVICE_UUID)

        # Malformed JSON
        bad_json_ack = process_ble_gatt_envelope(b"{not-json", client_key="c2", transfer_id=21, db_factory=SessionLocal)
        self.assertEqual(bad_json_ack["error_code"], ERR_INVALID_JSON)

        # Missing token rejected
        unauth_ack = self._run_chunked_transfer({"v": 1, "type": "status"}, transfer_id=22)
        self.assertEqual(unauth_ack["error_code"], ERR_UNAUTHORIZED)

        # Unknown token rejected
        bad_tok_ack = self._run_chunked_transfer({"v": 1, "type": "status", "token": "ftd_bogus"}, transfer_id=23)
        self.assertEqual(bad_tok_ack["error_code"], ERR_UNAUTHORIZED)

        # Unsupported version in inner JSON
        bad_ver_ack = self._run_chunked_transfer({"v": 99, "type": "ping"}, transfer_id=24)
        self.assertEqual(bad_ver_ack["error_code"], ERR_UNSUPPORTED_VERSION)

        # Auth check with valid linked token succeeds
        ok_auth = self._run_chunked_transfer(
            {"v": 1, "type": "auth_check", "token": self.device_token},
            transfer_id=25,
        )
        self.assertEqual(ok_auth["status"], "ok")

    def test_04_register_device_multimetric_sync_timestamps_dedupe_and_dashboard(self):
        # Register simulated watch over BLE GATT
        dev_ack = self._run_chunked_transfer(
            {
                "v": 1,
                "type": "register_device",
                "token": self.device_token,
                "payload": {
                    "device_name": "SIM-WATCH-BLE",
                    "manufacturer": "TestSim",
                    "device_identifier": "AA:BB:CC:DD:EE:01",
                    "connection_method": "health_connect",
                },
            },
            transfer_id=30,
        )
        self.assertEqual(dev_ack["status"], "ok")

        # Strict unit & missing-timestamp validation rejects bad metrics cleanly
        bad_unit_ack = self._run_chunked_transfer(
            {
                "v": 1,
                "type": "health_sync",
                "token": self.device_token,
                "idempotency_key": "sim-bad-unit-001",
                "payload": {
                    "device": {
                        "device_name": "SIM-WATCH-BLE",
                        "device_identifier": "AA:BB:CC:DD:EE:01",
                        "connection_method": "health_connect",
                    },
                    "sync": {"sync_id": "sim-bad-unit-001"},
                    "metrics": [
                        {
                            "client_record_id": "sim-bad-sleep-unit",
                            "type": "sleep_session",
                            "value": 7.5,
                            "unit": "hours",  # must be minutes!
                            "recorded_at": "2026-12-29T23:30:00Z",
                            "source": "com.sim.health",
                        }
                    ],
                },
            },
            transfer_id=31,
        )
        self.assertEqual(bad_unit_ack["error_code"], ERR_VALIDATION)
        self.assertEqual(bad_unit_ack["rejected"], 1)

        # Full 6-metric simulated batch (sent out-of-order across chunks!)
        orig_hr_ts = "2026-12-29T08:15:30Z"
        orig_spo2_ts = "2026-12-29T08:16:00Z"
        sync_env = {
            "v": 1,
            "type": "health_sync",
            "token": self.device_token,
            "idempotency_key": "sim-ble-sync-001",
            "payload": {
                "device": {
                    "device_name": "SIM-WATCH-BLE",
                    "manufacturer": "TestSim",
                    "device_identifier": "AA:BB:CC:DD:EE:01",
                    "connection_method": "health_connect",
                },
                "sync": {
                    "sync_id": "sim-ble-sync-001",
                    "synced_at": "2026-12-30T09:00:00Z",
                    "transport": "ble_gatt",
                },
                "metrics": [
                    {"client_record_id": "sim-hr-1", "type": "heart_rate", "value": 74, "unit": "bpm", "recorded_at": orig_hr_ts, "source": "com.sim.hc", "source_label": "Simulated HC", "source_record_id": "src-hr-1"},
                    {"client_record_id": "sim-spo2-1", "type": "spo2", "value": 98.0, "unit": "%", "recorded_at": orig_spo2_ts, "source": "com.sim.hc", "source_label": "Simulated HC", "source_record_id": "src-spo2-1"},
                    {"client_record_id": "sim-steps-1", "type": "steps", "value": 4200, "unit": "steps", "recorded_at": "2026-12-30T08:45:00Z", "source": "com.sim.hc", "source_label": "Simulated HC", "source_record_id": "src-steps-1"},
                    {"client_record_id": "sim-acal-1", "type": "active_calories", "value": 310.5, "unit": "kcal", "recorded_at": "2026-12-30T08:45:00Z", "source": "com.sim.hc", "source_label": "Simulated HC", "source_record_id": "src-acal-1"},
                    {"client_record_id": "sim-tcal-1", "type": "total_calories", "value": 1680.0, "unit": "kcal", "recorded_at": "2026-12-30T08:45:00Z", "source": "com.sim.hc", "source_label": "Simulated HC", "source_record_id": "src-tcal-1"},
                    {"client_record_id": "sim-sleep-1", "type": "sleep_session", "value": 435.0, "unit": "minutes", "recorded_at": "2026-12-30T06:30:00Z", "source": "com.sim.hc", "source_label": "Simulated HC", "source_record_id": "src-sleep-1"},
                ],
            },
        }
        sync_ack = self._run_chunked_transfer(sync_env, transfer_id=32, chunk_size=140, reverse_order=True)
        self.assertEqual(sync_ack["status"], "ok")
        self.assertEqual(sync_ack["accepted"], 6)
        self.assertEqual(sync_ack["duplicate"], 0)
        self.assertEqual(sync_ack["rejected"], 0)

        # Verify original measurement timestamps preserved verbatim (never replaced by receipt time)
        db = SessionLocal()
        try:
            hr = db.query(WearableHealthRecord).filter(WearableHealthRecord.client_record_id == "sim-hr-1").first()
            self.assertIsNotNone(hr)
            self.assertEqual(hr.recorded_at, orig_hr_ts)
            self.assertEqual(hr.transport, "ble_gatt")
            self.assertEqual(hr.source, "com.sim.hc")
            self.assertEqual(hr.source_label, "Simulated HC")
        finally:
            db.close()

        # Idempotent replay (exact same idempotency_key) creates zero duplicates
        replay_ack = self._run_chunked_transfer(sync_env, transfer_id=33, chunk_size=180)
        self.assertEqual(replay_ack["status"], "duplicate")
        self.assertTrue(replay_ack["idempotent_replay"])

        # Same client_record_ids under a NEW idempotency_key still rejected as duplicates
        dup_env = json.loads(json.dumps(sync_env))
        dup_env["idempotency_key"] = "sim-ble-sync-002"
        dup_env["payload"]["sync"]["sync_id"] = "sim-ble-sync-002"
        dup_ack = self._run_chunked_transfer(dup_env, transfer_id=34, chunk_size=180)
        self.assertEqual(dup_ack["accepted"], 0)
        self.assertEqual(dup_ack["duplicate"], 6)

        # Verify Dashboard / Progress summary & Health Metrics reflect BLE GATT data
        hm = self.client.get("/api/progress/health-metrics?days=14", headers=self.jwt_headers)
        self.assertEqual(hm.status_code, 200, hm.text)
        snap = hm.json()["snapshot"]
        self.assertEqual(snap["heart_rate"]["value"], 74)
        self.assertEqual(snap["spo2"]["value"], 98.0)
        self.assertEqual(snap["steps"]["value"], 4200)
        self.assertEqual(snap["sleep"]["value"], 7.2)  # 435 min / 60 = 7.25 rounded 1 dec
        self.assertEqual(snap["heart_rate"]["provenance"], "synchronized")
        self.assertEqual(snap["heart_rate"]["recorded_at"], orig_hr_ts)

        # Verify BLE GATT REST endpoints & user scoping (user B cannot see user A transfers/records)
        st_unauth = self.client.get("/api/v1/transport/ble-gatt/status")
        self.assertEqual(st_unauth.status_code, 401)
        st_a = self.client.get("/api/v1/transport/ble-gatt/status", headers=self.jwt_headers)
        self.assertEqual(st_a.status_code, 200)
        self.assertEqual(st_a.json()["total_received_records"], 6)
        self.assertIn("ble_gatt_receiver", self.client.get("/api/v1/transport/status", headers=self.jwt_headers).json())

        tx_a = self.client.get("/api/v1/transport/ble-gatt/transfers", headers=self.jwt_headers)
        self.assertEqual(tx_a.status_code, 200)
        self.assertGreaterEqual(tx_a.json()["total"], 4)

        tx_b = self.client.get("/api/v1/transport/ble-gatt/transfers", headers=self.jwt_headers_b)
        self.assertEqual(tx_b.status_code, 200)
        self.assertEqual(tx_b.json()["total"], 0)

        # Ensure BleGattTransferLog never stores raw device token or health value strings
        db = SessionLocal()
        try:
            logs = db.query(BleGattTransferLog).all()
            for row in logs:
                combined = f"{row.error_summary or ''} {row.device_label or ''}"
                self.assertNotIn(self.device_token, combined)
        finally:
            db.close()

    def test_05_revoked_token_rejected(self):
        rev = self.client.post(f"/api/v1/wearables/connections/{self.connection_id}/revoke", headers=self.jwt_headers)
        self.assertEqual(rev.status_code, 200, rev.text)
        ack = self._run_chunked_transfer(
            {"v": 1, "type": "status", "token": self.device_token},
            transfer_id=40,
        )
        self.assertEqual(ack["error_code"], ERR_TOKEN_REVOKED)


if __name__ == "__main__":
    unittest.main()
