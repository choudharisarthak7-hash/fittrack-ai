import os
import sys
import tempfile
import unittest

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

if "DATABASE_URL" not in os.environ:
    _TEST_DB_FD, _TEST_DB_PATH = tempfile.mkstemp(suffix=".db")
    os.close(_TEST_DB_FD)
    os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH}"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


class WearableIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.email_a = f"wear_a_{os.getpid()}@fittrack.ai"
        cls.email_b = f"wear_b_{os.getpid()}@fittrack.ai"

        res_a = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Wearable User A",
                "email": cls.email_a,
                "password": "password123",
                "confirm_password": "password123",
                "age": 26,
                "gender": "Male",
                "height": 176.0,
                "weight": 73.0,
                "fitness_goal": "Muscle Building",
            },
        )
        if res_a.status_code == 400:
            res_a = cls.client.post(
                "/api/auth/login",
                json={"email": cls.email_a, "password": "password123"},
            )
        assert res_a.status_code == 200, res_a.text
        cls.headers_a = {"Authorization": f"Bearer {res_a.json()['access_token']}"}

        res_b = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Wearable User B",
                "email": cls.email_b,
                "password": "password123",
                "confirm_password": "password123",
                "age": 29,
                "gender": "Female",
                "height": 165.0,
                "weight": 60.0,
                "fitness_goal": "Weight Loss",
            },
        )
        if res_b.status_code == 400:
            res_b = cls.client.post(
                "/api/auth/login",
                json={"email": cls.email_b, "password": "password123"},
            )
        assert res_b.status_code == 200, res_b.text
        cls.headers_b = {"Authorization": f"Bearer {res_b.json()['access_token']}"}

    def test_01_auth_capabilities_and_connection_lifecycle(self):
        unauth = self.client.get("/api/wearables/capabilities")
        self.assertIn(unauth.status_code, (401, 403))

        caps = self.client.get("/api/wearables/capabilities", headers=self.headers_a)
        self.assertEqual(caps.status_code, 200)
        brands = {d["brand"] for d in caps.json()["devices"]}
        self.assertTrue({"Samsung", "Google", "Apple", "Noise", "boAt", "Bluetooth LE"}.issubset(brands))

        # Register, disconnect, and revoke connection + verify User B isolation
        r_conn = self.client.post(
            "/api/wearables/connections",
            headers=self.headers_a,
            json={
                "device_id": "galaxy-watch-1",
                "brand": "Samsung",
                "model": "Galaxy Watch 6",
                "platform": "android",
                "connection_method": "Wear OS Health Services",
                "capabilities": {"live_heart_rate": True, "calories": True},
                "permissions_granted": True,
            },
        )
        self.assertEqual(r_conn.status_code, 200, r_conn.text)
        conn_id = r_conn.json()["id"]

        r_iso = self.client.post(f"/api/wearables/connections/{conn_id}/revoke", headers=self.headers_b)
        self.assertEqual(r_iso.status_code, 403)

        r_disc = self.client.post(f"/api/wearables/connections/{conn_id}/disconnect", headers=self.headers_a)
        self.assertEqual(r_disc.status_code, 200)
        self.assertEqual(r_disc.json()["status"], "disconnected")

        r_rev = self.client.post(f"/api/wearables/connections/{conn_id}/revoke", headers=self.headers_a)
        self.assertEqual(r_rev.status_code, 200)
        self.assertFalse(r_rev.json()["permissions_granted"])

    def test_02_session_metrics_out_of_order_validation_and_ai_health_intelligence(self):
        # Log a MediaPipe workout first
        r_wh = self.client.post(
            "/api/workouts/log",
            headers=self.headers_a,
            json={
                "workout_name": "Squat Session",
                "goal": "Muscle Building",
                "duration_seconds": 180,
                "total_reps": 14,
                "invalid_reps": 1,
                "incomplete_reps": 0,
                "avg_form_score": 91.5,
                "calories_burned": 119,
                "rep_history": [],
            },
        )
        self.assertEqual(r_wh.status_code, 200, r_wh.text)
        wh_id = r_wh.json()["id"]

        sess_uuid = f"test-wear-{os.getpid()}"
        r_sess = self.client.post(
            "/api/wearables/sessions",
            headers=self.headers_a,
            json={
                "session_uuid": sess_uuid,
                "workout_history_id": wh_id,
                "exercise_name": "Squat",
                "device_brand": "Apple",
                "device_model": "Apple Watch Series 9",
                "connection_method": "HealthKit HKWorkoutSession",
            },
        )
        self.assertEqual(r_sess.status_code, 200, r_sess.text)

        # Reject invalid sensor value (BPM 400)
        r_bad_bpm = self.client.post(
            f"/api/wearables/sessions/{sess_uuid}/metrics",
            headers=self.headers_a,
            json={
                "samples": [
                    {"heart_rate_bpm": 400, "timestamp": "2026-12-14T06:00:00Z"},
                ]
            },
        )
        self.assertEqual(r_bad_bpm.status_code, 422)

        # Ingest out-of-order samples + partial missing metrics (steps = None)
        r_ing = self.client.post(
            f"/api/wearables/sessions/{sess_uuid}/metrics",
            headers=self.headers_a,
            json={
                "samples": [
                    {"heart_rate_bpm": 152, "active_calories_kcal": 48.0, "steps": None, "timestamp": "2026-12-14T06:02:00Z"},
                    {"heart_rate_bpm": 124, "active_calories_kcal": 12.0, "steps": None, "timestamp": "2026-12-14T06:00:30Z"},
                    {"heart_rate_bpm": 168, "active_calories_kcal": 85.0, "steps": None, "timestamp": "2026-12-14T06:01:30Z"},
                    {"heart_rate_bpm": 135, "active_calories_kcal": 96.0, "steps": None, "timestamp": "2026-12-14T06:03:00Z"},
                ]
            },
        )
        self.assertEqual(r_ing.status_code, 200, r_ing.text)
        body = r_ing.json()
        self.assertEqual(body["inserted_count"], 4)
        self.assertEqual(body["max_hr_bpm"], 168)
        self.assertIsNone(body["steps"])

        # Complete session and verify AI Health Intelligence report + non-medical disclaimer
        r_comp = self.client.post(
            f"/api/wearables/sessions/{sess_uuid}/complete",
            headers=self.headers_a,
            json={"workout_history_id": wh_id, "duration_seconds": 180},
        )
        self.assertEqual(r_comp.status_code, 200, r_comp.text)
        rep = r_comp.json()
        self.assertEqual(rep["summary"]["total_valid_reps"], 14)
        self.assertEqual(rep["summary"]["recovery_drop_bpm"], 33)  # Peak 168 -> final 135
        self.assertIn("steps", rep["data_quality"]["missing_metrics"])
        self.assertIn("not medical advice", rep["disclaimer"].lower())

        # User B isolation check
        r_b = self.client.get(f"/api/wearables/sessions/{sess_uuid}/summary", headers=self.headers_b)
        self.assertEqual(r_b.status_code, 403)

    def test_03_two_side_bridge_pair_join_push_poll_and_isolation(self):
        r_pair = self.client.post("/api/wearables/bridge/pair", headers=self.headers_a)
        self.assertEqual(r_pair.status_code, 200, r_pair.text)
        code = r_pair.json()["pair_code"]
        token = r_pair.json()["bridge_token"]

        # Reject bad bridge token
        r_bad = self.client.post(
            f"/api/wearables/bridge/{code}/join",
            json={"bridge_token": "wrong-token", "device_brand": "boAt", "device_model": "Wave"},
        )
        self.assertEqual(r_bad.status_code, 401)

        # Companion side joins
        r_join = self.client.post(
            f"/api/wearables/bridge/{code}/join",
            json={"bridge_token": token, "device_brand": "boAt", "device_model": "Wave Call"},
        )
        self.assertEqual(r_join.status_code, 200, r_join.text)
        self.assertTrue(r_join.json()["companion_connected"])

        # Push invalid BPM rejected
        r_bad_push = self.client.post(
            f"/api/wearables/bridge/{code}/push",
            json={"bridge_token": token, "heart_rate_bpm": 500},
        )
        self.assertEqual(r_bad_push.status_code, 422)

        # Companion pushes valid reading
        r_push = self.client.post(
            f"/api/wearables/bridge/{code}/push",
            json={
                "bridge_token": token,
                "heart_rate_bpm": 134,
                "active_calories_kcal": 62.5,
                "steps": 480,
                "source": "companion_phone_ble",
                "measurement_kind": "measured",
            },
        )
        self.assertEqual(r_push.status_code, 200, r_push.text)
        self.assertEqual(r_push.json()["seq"], 1)

        # Laptop side polls reading; User B gets 403
        r_poll_b = self.client.get(f"/api/wearables/bridge/{code}/poll", headers=self.headers_b)
        self.assertEqual(r_poll_b.status_code, 403)

        r_poll_a = self.client.get(f"/api/wearables/bridge/{code}/poll?since_seq=0", headers=self.headers_a)
        self.assertEqual(r_poll_a.status_code, 200, r_poll_a.text)
        polled = r_poll_a.json()
        self.assertTrue(polled["companion_connected"])
        self.assertEqual(polled["latest_packet"]["heart_rate_bpm"], 134)
        self.assertEqual(polled["device"]["brand"], "boAt")

        # Close bridge cleanly
        r_close = self.client.delete(f"/api/wearables/bridge/{code}", headers=self.headers_a)
        self.assertEqual(r_close.status_code, 200)
        self.assertEqual(r_close.json()["status"], "closed")


if __name__ == "__main__":
    unittest.main()
