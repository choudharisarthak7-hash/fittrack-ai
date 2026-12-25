import os
import sys
import tempfile
import unittest
from datetime import datetime, timezone

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Ensure backend root is importable
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.core.security import create_access_token, hash_password
from app.db.session import Base, get_db
from app.db.wearable_migrations import run_wearable_migrations
from app.main import app
from app.models.progress import DailyLog  # noqa: F401
from app.models.user import User
from app.models.workout import WorkoutHistory  # noqa: F401
from wearable_integration.models import (  # noqa: F401
    HealthRecord,
    ProviderConnection,
    SyncHistory,
    UserDataPermission,
    WearableDevice,
)


class WearableIntegrationTestSuite(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmpdir = tempfile.TemporaryDirectory()
        db_path = os.path.join(cls._tmpdir.name, "test_uwi.db")
        cls.engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
        cls.TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=cls.engine)
        Base.metadata.create_all(bind=cls.engine)
        run_wearable_migrations(cls.engine)

        def override_get_db():
            db = cls.TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        cls.client = TestClient(app)

        # Create two isolated test users directly in isolated DB
        with cls.TestingSessionLocal() as db:
            u1 = User(
                email="alice@fittrack.test",
                full_name="Alice Tester",
                hashed_password=hash_password("SecretPass123!"),
                age=26,
                gender="female",
                height=165.0,
                weight=60.0,
                fitness_goal="General Workout",
                sleep_target=8.0,
                calorie_target=2400,
            )
            u2 = User(
                email="bob@fittrack.test",
                full_name="Bob Tester",
                hashed_password=hash_password("SecretPass123!"),
                age=29,
                gender="male",
                height=178.0,
                weight=76.0,
                fitness_goal="Muscle Building",
                sleep_target=7.5,
                calorie_target=2200,
            )
            db.add_all([u1, u2])
            db.commit()
            db.refresh(u1)
            db.refresh(u2)
            cls.user1_id = u1.id
            cls.user2_id = u2.id
            cls.token1 = create_access_token(data={"sub": str(u1.id)})
            cls.token2 = create_access_token(data={"sub": str(u2.id)})

        cls.h1 = {"Authorization": f"Bearer {cls.token1}"}
        cls.h2 = {"Authorization": f"Bearer {cls.token2}"}

    @classmethod
    def tearDownClass(cls):
        app.dependency_overrides.clear()
        cls.engine.dispose()
        cls._tmpdir.cleanup()

    def _register_device(self, headers, ext_id, name="Test Band", gateway="mock", metrics=None, granted=None):
        default_metrics = ["heart_rate", "spo2", "steps", "active_energy", "total_energy", "sleep_session"]
        chosen_metrics = metrics if metrics is not None else default_metrics
        chosen_granted = chosen_metrics if granted is None else granted
        payload = {
            "device_name": name,
            "manufacturer": "TestCorp",
            "model": "Pro 2",
            "gateway_type": gateway,
            "external_device_id": ext_id,
            "battery_level": 88,
            "supported_metrics": chosen_metrics,
            "granted_metrics": chosen_granted,
        }
        return self.client.post("/api/v1/wearables/devices", json=payload, headers=headers)

    def test_01_device_registration_and_listing(self):
        resp = self._register_device(
            self.h1,
            ext_id="band-alice-001",
            name="Alice BLE Band",
            gateway="web_bluetooth",
            metrics=["heart_rate", "spo2"],
            granted=["heart_rate", "spo2"],
        )
        self.assertEqual(resp.status_code, 201, resp.text)
        data = resp.json()
        self.assertEqual(data["device_name"], "Alice BLE Band")
        self.assertEqual(data["user_id"], self.user1_id)

        list_resp = self.client.get("/api/v1/wearables/devices", headers=self.h1)
        self.assertEqual(list_resp.status_code, 200)
        ids = [d["external_device_id"] for d in list_resp.json()]
        self.assertIn("band-alice-001", ids)

    def test_02_device_connection_disconnect_and_reconnection(self):
        reg = self._register_device(self.h1, ext_id="band-alice-reconnect", gateway="web_bluetooth")
        self.assertEqual(reg.status_code, 201)
        dev_id = reg.json()["id"]

        disc = self.client.patch(
            f"/api/v1/wearables/devices/{dev_id}",
            json={"connection_status": "disconnected"},
            headers=self.h1,
        )
        self.assertEqual(disc.status_code, 200)
        self.assertEqual(disc.json()["connection_status"], "disconnected")

        reconn = self.client.patch(
            f"/api/v1/wearables/devices/{dev_id}",
            json={"connection_status": "connected", "battery_level": 76},
            headers=self.h1,
        )
        self.assertEqual(reconn.status_code, 200)
        self.assertEqual(reconn.json()["connection_status"], "connected")
        self.assertEqual(reconn.json()["battery_level"], 76)

    def test_03_permission_denied_and_revoked(self):
        # Register device with granted=[] -> all permission denied initially
        reg = self._register_device(
            self.h1,
            ext_id="band-alice-perm",
            gateway="health_connect",
            metrics=["heart_rate", "steps"],
            granted=[],
        )
        self.assertEqual(reg.status_code, 201)
        dev_id = reg.json()["id"]

        now_iso = datetime.now(timezone.utc).isoformat()
        batch = {
            "device_id": dev_id,
            "source": "health_connect",
            "sync_mode": "manual",
            "records": [
                {
                    "metric_type": "heart_rate",
                    "value": 74,
                    "unit": "bpm",
                    "measured_at": now_iso,
                    "source": "health_connect",
                    "external_record_id": "perm-denied-hr-1",
                }
            ],
        }
        r1 = self.client.post("/api/v1/wearables/health-data/batch", json=batch, headers=self.h1)
        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r1.json()["records_stored"], 0)
        self.assertEqual(r1.json()["status"], "permission_revoked")

        # Grant heart_rate permission then sync succeeds; ungranted metric (steps) is rejected per-metric
        grant_resp = self.client.put(
            "/api/v1/wearables/providers/permissions",
            json={"source": "health_connect", "metrics": ["heart_rate"], "granted": True},
            headers=self.h1,
        )
        self.assertEqual(grant_resp.status_code, 200)

        r2 = self.client.post("/api/v1/wearables/health-data/batch", json=batch, headers=self.h1)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.json()["records_stored"], 1)

        steps_denied = {
            "device_id": dev_id,
            "source": "health_connect",
            "sync_mode": "manual",
            "records": [
                {
                    "metric_type": "steps",
                    "value": 1200,
                    "unit": "count",
                    "measured_at": now_iso,
                    "source": "health_connect",
                    "external_record_id": "perm-denied-steps-1",
                }
            ],
        }
        r_steps = self.client.post("/api/v1/wearables/health-data/batch", json=steps_denied, headers=self.h1)
        self.assertEqual(r_steps.status_code, 200)
        self.assertEqual(r_steps.json()["records_stored"], 0)
        self.assertEqual(r_steps.json()["records_invalid"], 1)

        # Revoke permission -> subsequent records rejected with permission_revoked
        rev_resp = self.client.put(
            "/api/v1/wearables/providers/permissions",
            json={"source": "health_connect", "metrics": ["heart_rate"], "granted": False},
            headers=self.h1,
        )
        self.assertEqual(rev_resp.status_code, 200)

        batch["records"][0]["external_record_id"] = "perm-revoked-hr-2"
        r3 = self.client.post("/api/v1/wearables/health-data/batch", json=batch, headers=self.h1)
        self.assertEqual(r3.status_code, 200)
        self.assertEqual(r3.json()["records_stored"], 0)
        self.assertEqual(r3.json()["status"], "permission_revoked")

    def test_04_health_data_ingestion_and_tracker_routing(self):
        reg = self._register_device(self.h1, ext_id="mock-alice-routing", gateway="mock")
        self.assertEqual(reg.status_code, 201)
        dev_id = reg.json()["id"]

        today_noon = datetime.now(timezone.utc).replace(hour=12, minute=0, second=0, microsecond=0).isoformat()
        batch = {
            "device_id": dev_id,
            "source": "mock",
            "sync_mode": "manual",
            "records": [
                {
                    "metric_type": "heart_rate",
                    "value": 72,
                    "unit": "bpm",
                    "measured_at": today_noon,
                    "source": "mock",
                    "external_record_id": "route-hr-1",
                },
                {
                    "metric_type": "spo2",
                    "value": 98,
                    "unit": "%",
                    "measured_at": today_noon,
                    "source": "mock",
                    "external_record_id": "route-spo2-1",
                },
                {
                    "metric_type": "sleep_session",
                    "measurement_kind": "interval",
                    "value": 7.5,
                    "unit": "hours",
                    "measured_at": today_noon,
                    "source": "mock",
                    "external_record_id": "route-sleep-1",
                },
                {
                    "metric_type": "active_energy",
                    "measurement_kind": "cumulative",
                    "value": 420,
                    "unit": "kcal",
                    "measured_at": today_noon,
                    "source": "mock",
                    "external_record_id": "route-active-cal-1",
                },
                {
                    "metric_type": "total_energy",
                    "measurement_kind": "cumulative",
                    "value": 2100,
                    "unit": "kcal",
                    "measured_at": today_noon,
                    "source": "mock",
                    "external_record_id": "route-total-cal-1",
                },
                {
                    "metric_type": "steps",
                    "measurement_kind": "cumulative",
                    "value": 8450,
                    "unit": "count",
                    "measured_at": today_noon,
                    "source": "mock",
                    "external_record_id": "route-steps-1",
                },
            ],
        }
        res = self.client.post("/api/v1/wearables/health-data/batch", json=batch, headers=self.h1)
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertEqual(body["records_stored"], 6)
        self.assertEqual(body["status"], "success")

        # Verify Sleep tracker & Calorie tracker state received routed values without merging active & total energy
        sleep_res = self.client.get("/api/v1/health/sleep", headers=self.h1).json()
        self.assertEqual(sleep_res["tracker_state"]["source"], "wearable:mock")
        self.assertEqual(sleep_res["tracker_state"]["wearable_sleep_hrs"], 7.5)

        cal_res = self.client.get("/api/v1/health/calories", headers=self.h1).json()
        self.assertEqual(cal_res["tracker_state"]["source"], "wearable:mock")
        self.assertEqual(cal_res["tracker_state"]["wearable_active_calories"], 420)
        self.assertEqual(cal_res["total_energy_latest_kcal"], 2100.0)

        steps_res = self.client.get("/api/v1/health/steps", headers=self.h1).json()
        self.assertEqual(steps_res["today_steps"], 8450)
        self.assertEqual(steps_res["steps_source"], "wearable:mock")

    def test_05_invalid_values_and_missing_not_treated_as_zero(self):
        reg = self._register_device(self.h1, ext_id="mock-alice-invalid", gateway="mock")
        dev_id = reg.json()["id"]
        now_iso = datetime.now(timezone.utc).isoformat()

        batch = {
            "device_id": dev_id,
            "source": "mock",
            "records": [
                {  # Out of physiological bounds BPM
                    "metric_type": "heart_rate",
                    "value": 999,
                    "unit": "bpm",
                    "measured_at": now_iso,
                    "source": "mock",
                    "external_record_id": "inv-hr-999",
                },
                {  # Invalid SpO2 > 100
                    "metric_type": "spo2",
                    "value": 105,
                    "unit": "%",
                    "measured_at": now_iso,
                    "source": "mock",
                    "external_record_id": "inv-spo2-105",
                },
                {  # Negative steps
                    "metric_type": "steps",
                    "value": -20,
                    "unit": "count",
                    "measured_at": now_iso,
                    "source": "mock",
                    "external_record_id": "inv-steps-neg",
                },
                {  # Missing reading (None) must stay missing, NOT coerced to 0
                    "metric_type": "heart_rate",
                    "value": None,
                    "unit": "bpm",
                    "measured_at": now_iso,
                    "source": "mock",
                    "external_record_id": "missing-hr-none",
                },
            ],
        }
        res = self.client.post("/api/v1/wearables/health-data/batch", json=batch, headers=self.h1)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        # All 4 invalid or missing readings are rejected; missing value=None is never coerced to 0
        self.assertEqual(data["records_invalid"], 4)
        self.assertEqual(data["records_stored"], 0)

        hr_list = self.client.get("/api/v1/health/heart-rate", headers=self.h1).json()
        self.assertFalse(any(r["external_record_id"] == "missing-hr-none" for r in hr_list["records"]))
        self.assertFalse(any(r["value"] == 0 for r in hr_list["records"]))

    def test_06_duplicate_record_detection(self):
        reg = self._register_device(self.h1, ext_id="mock-alice-dedup", gateway="mock")
        dev_id = reg.json()["id"]
        ts = "2026-12-10T10:15:00+00:00"
        rec = {
            "metric_type": "heart_rate",
            "value": 81,
            "unit": "bpm",
            "measured_at": ts,
            "source": "mock",
            "external_record_id": "dedup-unique-1",
        }
        first = self.client.post(
            "/api/v1/wearables/health-data/batch",
            json={"device_id": dev_id, "source": "mock", "records": [rec]},
            headers=self.h1,
        )
        self.assertEqual(first.json()["records_stored"], 1)

        second = self.client.post(
            "/api/v1/wearables/health-data/batch",
            json={"device_id": dev_id, "source": "mock", "records": [rec]},
            headers=self.h1,
        )
        self.assertEqual(second.json()["records_stored"], 0)
        self.assertEqual(second.json()["records_duplicates"], 1)

    def test_07_historical_sync_and_failed_sync_history(self):
        reg = self._register_device(self.h1, ext_id="mock-alice-hist", gateway="mock")
        dev_id = reg.json()["id"]

        hist = self.client.post(
            "/api/v1/wearables/sync",
            json={
                "device_id": dev_id,
                "source": "mock",
                "sync_mode": "historical",
                "cursor": "2026-12-01T00:00:00Z",
                "raw_records": [
                    {
                        "metric_type": "heart_rate",
                        "value": 68,
                        "unit": "bpm",
                        "measured_at": "2026-12-01T07:30:00Z",
                        "source": "mock",
                        "external_record_id": "hist-hr-dec01",
                    },
                    {
                        "metric_type": "steps",
                        "value": 5400,
                        "unit": "count",
                        "measured_at": "2026-12-01T21:00:00Z",
                        "source": "mock",
                        "external_record_id": "hist-steps-dec01",
                    },
                ],
            },
            headers=self.h1,
        )
        self.assertEqual(hist.status_code, 200, hist.text)
        hist_body = hist.json()
        self.assertEqual(hist_body["status"], "success")
        self.assertEqual(hist_body["records_received"], 2)
        self.assertEqual(hist_body["records_stored"], 2)
        self.assertEqual(hist_body["cursor_after"], "2026-12-01T00:00:00Z")

        failed = self.client.post(
            "/api/v1/wearables/sync",
            json={"device_id": dev_id, "source": "mock", "sync_mode": "manual", "simulate_failure": True},
            headers=self.h1,
        )
        self.assertEqual(failed.status_code, 200)
        self.assertEqual(failed.json()["status"], "failed")
        self.assertIsNotNone(failed.json()["error_message"])

        hist_list = self.client.get(f"/api/v1/wearables/sync/history?device_id={dev_id}", headers=self.h1)
        self.assertEqual(hist_list.status_code, 200)
        statuses = [item["status"] for item in hist_list.json()["history"]]
        self.assertIn("failed", statuses)
        self.assertIn("success", statuses)

    def test_08_multiple_devices_and_user_isolation(self):
        d1 = self._register_device(self.h1, ext_id="alice-watch", name="Alice Watch", gateway="healthkit").json()
        d2 = self._register_device(self.h2, ext_id="bob-band", name="Bob Band", gateway="health_connect").json()

        # User 2 must NOT view, update, or delete User 1's device
        self.assertEqual(self.client.get(f"/api/v1/wearables/devices/{d1['id']}", headers=self.h2).status_code, 404)
        self.assertEqual(
            self.client.patch(f"/api/v1/wearables/devices/{d1['id']}", json={"device_name": "Hacked"}, headers=self.h2).status_code,
            404,
        )
        self.assertEqual(self.client.delete(f"/api/v1/wearables/devices/{d1['id']}", headers=self.h2).status_code, 404)

        # User 2 syncing onto User 1's device_id is blocked
        cross_sync = self.client.post(
            "/api/v1/wearables/health-data/batch",
            json={"device_id": d1["id"], "source": "healthkit", "records": []},
            headers=self.h2,
        )
        self.assertEqual(cross_sync.status_code, 404)

        # User 2 data does not leak into User 1 heart-rate endpoint
        bob_batch = self.client.post(
            "/api/v1/wearables/health-data/batch",
            json={
                "device_id": d2["id"],
                "source": "health_connect",
                "records": [
                    {
                        "metric_type": "heart_rate",
                        "value": 155,
                        "unit": "bpm",
                        "measured_at": datetime.now(timezone.utc).isoformat(),
                        "source": "health_connect",
                        "external_record_id": "bob-private-hr-1",
                    }
                ],
            },
            headers=self.h2,
        )
        self.assertEqual(bob_batch.status_code, 200)
        alice_hrs = self.client.get("/api/v1/health/heart-rate", headers=self.h1).json()["records"]
        self.assertFalse(any(r["external_record_id"] == "bob-private-hr-1" for r in alice_hrs))

    def test_09_provider_oauth_encryption_and_revocation(self):
        cb = self.client.post(
            "/api/v1/wearables/providers/fitbit/callback",
            json={"code": "secret_auth_code_123", "external_user_id": "fitbit_u1"},
            headers=self.h1,
        )
        self.assertEqual(cb.status_code, 200)
        self.assertTrue(cb.json()["connected"])

        # Token must be encrypted at rest in SQLite, never stored in plaintext
        with self.TestingSessionLocal() as db:
            row = (
                db.query(ProviderConnection)
                .filter(ProviderConnection.user_id == self.user1_id, ProviderConnection.provider_key == "fitbit")
                .first()
            )
            self.assertIsNotNone(row.encrypted_access_token)
            self.assertNotIn("secret_auth_code_123", row.encrypted_access_token)

        disc = self.client.delete("/api/v1/wearables/providers/fitbit/disconnect", headers=self.h1)
        self.assertEqual(disc.status_code, 200)
        self.assertEqual(disc.json()["status"], "revoked")

    def test_10_existing_manual_trackers_and_dashboard_intact(self):
        # Verify base FitTrack AI endpoints continue working with manual source attribution
        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "healthy")

        sleep_manual = self.client.post("/api/progress/sleep", json={"hours": 8.0}, headers=self.h2)
        self.assertEqual(sleep_manual.status_code, 200)

        cal_manual = self.client.post("/api/progress/calories", json={"calories": 350, "type": "burned"}, headers=self.h2)
        self.assertEqual(cal_manual.status_code, 200)

        summary = self.client.get("/api/progress/summary", headers=self.h2)
        self.assertEqual(summary.status_code, 200)
        self.assertEqual(summary.json()["user"]["sleep_hrs"], 8.0)

        w_summary = self.client.get("/api/v1/health/summary", headers=self.h2).json()
        self.assertEqual(w_summary["sleep"]["source"], "manual")
        self.assertEqual(w_summary["calories"]["source"], "manual")

    def test_11_compat_wearables_endpoints_and_unauthenticated_rejection(self):
        # Unauthenticated request must return 401
        self.assertEqual(self.client.get("/api/wearables/status").status_code, 401)

        conn_res = self.client.post(
            "/api/wearables/connect",
            json={
                "device_name": "STORMCALL3_E995",
                "manufacturer": "boAt",
                "model": "Storm Call 3",
                "gateway_type": "health_connect",
                "external_device_id": "hc-stormcall3-e995",
                "supported_metrics": ["heart_rate", "spo2", "sleep_session", "active_energy", "steps"],
                "granted_metrics": ["heart_rate", "spo2", "sleep_session", "active_energy", "steps"],
            },
            headers=self.h1,
        )
        self.assertEqual(conn_res.status_code, 201, conn_res.text)
        dev_id = conn_res.json()["id"]

        now_iso = datetime.now(timezone.utc).isoformat()
        sync_res = self.client.post(
            "/api/wearables/sync",
            json={
                "device_id": dev_id,
                "source": "health_connect",
                "sync_mode": "manual",
                "records": [
                    {
                        "metric_type": "heart_rate",
                        "value": 76,
                        "unit": "bpm",
                        "measured_at": now_iso,
                        "external_record_id": "compat-hr-1",
                    },
                    {
                        "metric_type": "spo2",
                        "value": 99,
                        "unit": "%",
                        "measured_at": now_iso,
                        "external_record_id": "compat-spo2-1",
                    },
                ],
            },
            headers=self.h1,
        )
        self.assertEqual(sync_res.status_code, 200, sync_res.text)
        self.assertEqual(sync_res.json()["records_stored"], 2)

        self.assertEqual(self.client.get("/api/wearables/devices", headers=self.h1).status_code, 200)
        status_res = self.client.get("/api/wearables/status", headers=self.h1)
        self.assertEqual(status_res.status_code, 200)
        self.assertEqual(status_res.json()["health_connect_status"], "Connected")

        hr = self.client.get("/api/wearables/heart-rate", headers=self.h1).json()
        self.assertIsNotNone(hr["latest"])
        oxy = self.client.get("/api/wearables/oxygen", headers=self.h1).json()
        self.assertIsNotNone(oxy["latest"])
        self.assertEqual(self.client.get("/api/wearables/sleep", headers=self.h1).status_code, 200)
        self.assertEqual(self.client.get("/api/wearables/calories", headers=self.h1).status_code, 200)
        self.assertEqual(self.client.get("/api/wearables/steps", headers=self.h1).status_code, 200)

        disc = self.client.delete(f"/api/wearables/disconnect?device_id={dev_id}", headers=self.h1)
        self.assertEqual(disc.status_code, 200)
        self.assertEqual(disc.json()["status"], "disconnected")

    def test_12_wearable_manager_and_google_fit_migration_adapter(self):
        from wearable_integration.services.wearable_manager import WearableIntegrationManager

        caps = WearableIntegrationManager.get_architecture_capabilities()
        self.assertIn("health_connect", caps["adapters"])
        self.assertIn("google_fit_migration", caps["adapters"])
        self.assertTrue(caps["adapters"]["google_fit_migration"]["deprecated"])

        gfit_adapter = WearableIntegrationManager.get_adapter("google_fit_migration")
        normalized = gfit_adapter.normalize_raw_records(
            [
                {
                    "dataTypeName": "com.google.heart_rate.bpm",
                    "value": 84,
                    "measured_at": "2026-12-10T08:00:00Z",
                    "external_record_id": "gfit-hr-1",
                }
            ]
        )
        self.assertEqual(normalized[0]["metric_type"], "heart_rate")
        self.assertEqual(normalized[0]["unit"], "bpm")

    def test_13_health_connect_diagnostic_matrix_and_google_fit_import(self):
        # Create a 3rd completely fresh user with 0 wearable records
        with self.TestingSessionLocal() as db:
            u3 = User(
                email="carol@fittrack.test",
                full_name="Carol Fresh",
                hashed_password=hash_password("SecretPass123!"),
                age=25,
                gender="female",
                height=162.0,
                weight=55.0,
                fitness_goal="General Workout",
            )
            db.add(u3)
            db.commit()
            db.refresh(u3)
            h3 = {"Authorization": f"Bearer {create_access_token(data={'sub': str(u3.id)})}"}

        initial_diag = self.client.get("/api/wearables/health-connect/diagnostic", headers=h3)
        self.assertEqual(initial_diag.status_code, 200, initial_diag.text)
        matrix = initial_diag.json()["capability_matrix"]
        self.assertEqual(len(matrix), 6)
        self.assertTrue(all(row["yes_no"] == "No" and row["available_label"] == "Not Available" and row["record_count"] == 0 for row in matrix))

        # Upload a realistic Android Health Connect audit where boAt Crest -> Google Fit synced Steps only
        audit_post = self.client.post(
            "/api/wearables/health-connect/diagnostic",
            json={
                "sdk_status": "available",
                "sdk_available": True,
                "granted_permissions": [
                    "android.permission.health.READ_STEPS",
                    "android.permission.health.READ_OXYGEN_SATURATION",
                ],
                "metrics": [
                    {
                        "metric": "Steps",
                        "record_type": "StepsRecord",
                        "permission_granted": True,
                        "record_count": 3,
                        "latest_value": 4250,
                        "latest_unit": "count",
                        "aggregated_total": 9100,
                        "source_applications": ["com.google.android.apps.fitness"],
                        "origin_categories": ["Google Fit"],
                        "device_types": ["watch"],
                        "phone_records_count": 0,
                        "watch_or_app_records_count": 3,
                        "sync_status": "Pending Upload",
                        "latest_measured_at": "2026-12-15T05:30:00Z",
                    },
                    {
                        "metric": "SpO2",
                        "record_type": "OxygenSaturationRecord",
                        "permission_granted": True,
                        "record_count": 0,
                        "source_applications": [],
                        "sync_status": "No Data Available",
                    },
                ],
            },
            headers=h3,
        )
        self.assertEqual(audit_post.status_code, 200, audit_post.text)
        self.assertTrue(audit_post.json()["google_fit_sync_detected"])

        after_audit = self.client.get("/api/wearables/health-connect/diagnostic", headers=h3).json()
        by_metric = {r["metric"]: r for r in after_audit["capability_matrix"]}
        self.assertEqual(by_metric["Steps"]["yes_no"], "Yes")
        self.assertEqual(by_metric["Steps"]["available_label"], "Available")
        self.assertEqual(by_metric["Steps"]["record_count"], 3)
        self.assertEqual(by_metric["Steps"]["aggregated_total"], 9100)
        self.assertEqual(by_metric["Steps"]["origin_categories"], ["Google Fit"])
        self.assertEqual(by_metric["SpO2"]["yes_no"], "No")
        self.assertEqual(by_metric["SpO2"]["permission_status"], "Granted")
        self.assertEqual(by_metric["Active Calories"]["available_label"], "Not Available")
        self.assertEqual(by_metric["Total Calories"]["available_label"], "Not Available")

        # Import genuine Google Fit export record and verify storage + deduplication
        imp = self.client.post(
            "/api/wearables/import/google-fit",
            json={
                "records": [
                    {
                        "dataTypeName": "com.google.step_count.delta",
                        "value": 3100,
                        "measured_at": "2026-12-15T06:00:00Z",
                        "external_record_id": "gfit-steps-u3-1",
                    }
                ]
            },
            headers=h3,
        )
        self.assertEqual(imp.status_code, 200, imp.text)
        self.assertEqual(imp.json()["records_stored"], 1)

        # Duplicate import must not double insert
        imp_dup = self.client.post(
            "/api/wearables/import/google-fit",
            json={
                "records": [
                    {
                        "dataTypeName": "com.google.step_count.delta",
                        "value": 3100,
                        "measured_at": "2026-12-15T06:00:00Z",
                        "external_record_id": "gfit-steps-u3-1",
                    }
                ]
            },
            headers=h3,
        )
        self.assertEqual(imp_dup.json()["records_duplicates"], 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
