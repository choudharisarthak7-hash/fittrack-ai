import os
import sys
import tempfile
import unittest

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

# Notice: isolate test DB ONLY if not already overridden by test runner discovering another module first
if "DATABASE_URL" not in os.environ:
    _TEST_DB_FD, _TEST_DB_PATH = tempfile.mkstemp(suffix=".db")
    os.close(_TEST_DB_FD)
    os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH}"
else:
    _TEST_DB_PATH = None

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def _register_user(client: TestClient, email: str, name: str, gender: str = "Male", height: float = 176.0, weight: float = 72.0):
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": name,
            "email": email,
            "password": "password123",
            "confirm_password": "password123",
            "age": 26,
            "gender": gender,
            "height": height,
            "weight": weight,
            "fitness_goal": "Muscle Building",
        },
    )
    if res.status_code == 200:
        return {"Authorization": f"Bearer {res.json()['access_token']}"}
    # If already registered within a shared discovery DB, fall back to login
    login = client.post("/api/auth/login", json={"email": email, "password": "password123"})
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


class DigitalTwinIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.headers_a = _register_user(cls.client, "twin_user_a@fittrack.ai", "Twin User A", "Male", 178.0, 74.0)
        cls.headers_b = _register_user(cls.client, "twin_user_b@fittrack.ai", "Twin User B", "Female", 165.0, 58.0)

    @classmethod
    def tearDownClass(cls):
        if _TEST_DB_PATH and os.path.exists(_TEST_DB_PATH):
            try:
                os.remove(_TEST_DB_PATH)
            except Exception:
                pass

    def test_01_requires_authentication(self):
        self.assertEqual(self.client.get("/api/digital-twin/dashboard").status_code, 401)
        self.assertEqual(self.client.get("/api/digital-twin/preferences").status_code, 401)
        self.assertEqual(self.client.get("/api/digital-twin/measurements").status_code, 401)
        self.assertEqual(self.client.get("/api/digital-twin/muscles/chest").status_code, 401)

    def test_02_preferences_defaults_validation_and_persistence(self):
        # Defaults match user gender
        prefs_b = self.client.get("/api/digital-twin/preferences", headers=self.headers_b)
        self.assertEqual(prefs_b.status_code, 200)
        self.assertEqual(prefs_b.json()["avatar_gender"], "female")
        self.assertEqual(prefs_b.json()["body_type"], "athletic")

        # Update user A preferences
        upd = self.client.put(
            "/api/digital-twin/preferences",
            headers=self.headers_a,
            json={
                "avatar_gender": "male",
                "body_type": "muscular",
                "skin_tone": "#be855f",
                "outfit_color": "#0f274a",
                "preferred_view": "back",
                "show_muscle_highlights": False,
            },
        )
        self.assertEqual(upd.status_code, 200, upd.text)
        body = upd.json()
        self.assertEqual(body["body_type"], "muscular")
        self.assertEqual(body["skin_tone"], "#be855f")
        self.assertEqual(body["preferred_view"], "back")
        self.assertFalse(body["show_muscle_highlights"])

        # Re-read persists & User B remains isolated
        again_a = self.client.get("/api/digital-twin/preferences", headers=self.headers_a).json()
        self.assertEqual(again_a["body_type"], "muscular")
        again_b = self.client.get("/api/digital-twin/preferences", headers=self.headers_b).json()
        self.assertEqual(again_b["avatar_gender"], "female")
        self.assertEqual(again_b["body_type"], "athletic")

        # Invalid hex / enum rejected
        bad = self.client.put(
            "/api/digital-twin/preferences",
            headers=self.headers_a,
            json={"skin_tone": "not-a-hex"},
        )
        self.assertEqual(bad.status_code, 422)

    def test_03_measurements_crud_deltas_bmi_and_no_fake_values(self):
        # Empty measurement rejected
        empty = self.client.post(
            "/api/digital-twin/measurements",
            headers=self.headers_a,
            json={"measured_date": "2026-12-01"},
        )
        self.assertEqual(empty.status_code, 422)

        # Bad calendar date rejected
        bad_date = self.client.post(
            "/api/digital-twin/measurements",
            headers=self.headers_a,
            json={"measured_date": "2026-02-30", "weight_kg": 74.0},
        )
        self.assertEqual(bad_date.status_code, 422)

        # Earlier entry (leaves arm/thigh/shoulder NULL — must stay NULL!)
        e1 = self.client.post(
            "/api/digital-twin/measurements",
            headers=self.headers_a,
            json={
                "measured_date": "2026-12-01",
                "height_cm": 178.0,
                "weight_kg": 75.5,
                "chest_cm": 99.0,
                "waist_cm": 84.0,
                "notes": "Baseline",
            },
        )
        self.assertEqual(e1.status_code, 201, e1.text)
        id1 = e1.json()["id"]
        self.assertIsNone(e1.json()["arm_cm"])

        # Newer entry
        e2 = self.client.post(
            "/api/digital-twin/measurements",
            headers=self.headers_a,
            json={
                "measured_date": "2026-12-15",
                "weight_kg": 74.0,
                "chest_cm": 100.5,
                "waist_cm": 82.0,
                "arm_cm": 35.0,
            },
        )
        self.assertEqual(e2.status_code, 201, e2.text)
        id2 = e2.json()["id"]

        # Dashboard checks deltas, BMI, and unentered values staying None
        dash = self.client.get("/api/digital-twin/dashboard?days=30", headers=self.headers_a)
        self.assertEqual(dash.status_code, 200, dash.text)
        data = dash.json()
        self.assertEqual(len(data["muscles"]), 12)
        self.assertAlmostEqual(data["measurement_deltas"]["weight_kg"], -1.5, places=2)
        self.assertAlmostEqual(data["measurement_deltas"]["chest_cm"], 1.5, places=2)
        self.assertAlmostEqual(data["measurement_deltas"]["waist_cm"], -2.0, places=2)
        self.assertIsNone(data["measurement_deltas"]["arm_cm"])
        self.assertIsNone(data["latest_measurements"]["thigh_cm"])
        # BMI uses profile height (178cm) & latest weight (74kg) -> 23.4
        self.assertAlmostEqual(data["bmi"]["value"], 23.4, places=1)
        self.assertIsNotNone(data["proportion_scales"])
        self.assertIn("chest_scale", data["proportion_scales"])

        # Backfilling an OLDER date must NOT overwrite User A's current weight
        e_old = self.client.post(
            "/api/digital-twin/measurements",
            headers=self.headers_a,
            json={"measured_date": "2026-11-01", "weight_kg": 80.0},
        )
        self.assertEqual(e_old.status_code, 201)
        me_a = self.client.get("/api/auth/me", headers=self.headers_a).json()
        self.assertAlmostEqual(me_a["weight"], 74.0, places=1)

        # User B CANNOT read, modify, or delete User A's records
        list_b = self.client.get("/api/digital-twin/measurements", headers=self.headers_b).json()
        self.assertEqual(list_b, [])
        self.assertEqual(
            self.client.put(
                f"/api/digital-twin/measurements/{id2}",
                headers=self.headers_b,
                json={"weight_kg": 60.0},
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.delete(
                f"/api/digital-twin/measurements/{id2}",
                headers=self.headers_b,
            ).status_code,
            404,
        )

        # User A edits & deletes own record
        upd_e = self.client.put(
            f"/api/digital-twin/measurements/{id2}",
            headers=self.headers_a,
            json={"arm_cm": 35.5},
        )
        self.assertEqual(upd_e.status_code, 200)
        self.assertEqual(upd_e.json()["arm_cm"], 35.5)

        del_old = self.client.delete(f"/api/digital-twin/measurements/{e_old.json()['id']}", headers=self.headers_a)
        self.assertEqual(del_old.status_code, 204)
        self.assertEqual(
            self.client.delete(f"/api/digital-twin/measurements/{id1}", headers=self.headers_a).status_code,
            204,
        )

    def test_04_workout_muscle_history_and_isolation(self):
        # Log a real Push-up & Squat session for User A
        log_res = self.client.post(
            "/api/workouts/log",
            headers=self.headers_a,
            json={
                "workout_name": "Upper & Lower Mix",
                "goal": "AI Camera Workout",
                "duration_seconds": 120,
                "total_reps": 10,
                "invalid_reps": 2,
                "incomplete_reps": 0,
                "avg_form_score": 88.0,
                "calories_burned": 85,
                "rep_history": [
                    {"exercise": "Push-up", "outcome": "valid", "form_score": 90},
                    {"exercise": "Push-up", "outcome": "valid", "form_score": 89},
                    {"exercise": "Push-up", "outcome": "invalid", "form_score": 60},
                    {"exercise": "Squat", "outcome": "valid", "form_score": 92},
                ],
            },
        )
        self.assertEqual(log_res.status_code, 200, log_res.text)

        chest = self.client.get("/api/digital-twin/muscles/chest?days=30", headers=self.headers_a)
        self.assertEqual(chest.status_code, 200, chest.text)
        cj = chest.json()
        self.assertEqual(cj["sessions_count"], 1)
        self.assertEqual(cj["valid_reps"], 2)
        self.assertEqual(cj["invalid_reps"], 1)
        self.assertTrue(len(cj["history"]) >= 1)

        glutes = self.client.get("/api/digital-twin/muscles/glutes?days=30", headers=self.headers_a).json()
        self.assertEqual(glutes["valid_reps"], 1)

        # User B has zero sessions in chest
        chest_b = self.client.get("/api/digital-twin/muscles/chest?days=30", headers=self.headers_b).json()
        self.assertEqual(chest_b["sessions_count"], 0)
        self.assertEqual(chest_b["valid_reps"], 0)

        # Consistency reflects User A's logged session
        dash_a = self.client.get("/api/digital-twin/dashboard?days=30", headers=self.headers_a).json()
        self.assertGreaterEqual(dash_a["consistency"]["weekly"]["sessions"], 1)
        self.assertGreaterEqual(dash_a["consistency"]["monthly"]["sessions"], 1)

        # Unknown muscle returns 404
        self.assertEqual(
            self.client.get("/api/digital-twin/muscles/nonexistent", headers=self.headers_a).status_code,
            404,
        )


if __name__ == "__main__":
    unittest.main()
