import os
import sys
import tempfile
import unittest

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

_TEST_DB_FD, _TEST_DB_PATH = tempfile.mkstemp(suffix=".db")
os.close(_TEST_DB_FD)
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH}"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


class WorkoutLoggingIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        res = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Workout Logger",
                "email": "logger_test@fittrack.ai",
                "password": "password123",
                "confirm_password": "password123",
                "age": 25,
                "gender": "Male",
                "height": 176.0,
                "weight": 72.0,
                "fitness_goal": "Muscle Building",
            },
        )
        assert res.status_code == 200, res.text
        cls.headers = {"Authorization": f"Bearer {res.json()['access_token']}"}

    @classmethod
    def tearDownClass(cls):
        try:
            if os.path.exists(_TEST_DB_PATH):
                os.remove(_TEST_DB_PATH)
        except Exception:
            pass

    def test_log_workout_with_rep_history_and_invalid_counts(self):
        res = self.client.post(
            "/api/workouts/log",
            headers=self.headers,
            json={
                "workout_name": "Bicep Curl Session",
                "goal": "AI Camera Workout",
                "duration_seconds": 95,
                "total_reps": 8,
                "invalid_reps": 2,
                "incomplete_reps": 1,
                "avg_form_score": 84.5,
                "calories_burned": 68,
                "rep_history": [
                    {"rep_number": 1, "outcome": "VALID", "form_score": 96, "errors": []},
                    {"rep_number": 2, "outcome": "INVALID", "form_score": 65, "errors": ["warn_bicep_swing"]},
                ],
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertEqual(body["total_reps"], 8)
        self.assertEqual(body["invalid_reps"], 2)
        self.assertEqual(body["incomplete_reps"], 1)
        self.assertEqual(len(body["rep_history"]), 2)

    def test_log_workout_backward_compatible_payload(self):
        res = self.client.post(
            "/api/workouts/log",
            headers=self.headers,
            json={
                "workout_name": "Squat Session",
                "goal": "AI Camera Workout",
                "duration_seconds": 60,
                "total_reps": 10,
                "avg_form_score": 91.0,
                "calories_burned": 85,
            },
        )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertEqual(body["total_reps"], 10)
        self.assertEqual(body["invalid_reps"], 0)
        self.assertEqual(body["incomplete_reps"], 0)
        self.assertEqual(body["rep_history"], [])
