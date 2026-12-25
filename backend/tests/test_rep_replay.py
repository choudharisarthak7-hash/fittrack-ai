import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

_TEST_DB_FD, _TEST_DB_PATH = tempfile.mkstemp(suffix=".db")
os.close(_TEST_DB_FD)
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH}"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.models.rep_replay import RepReplayRecord  # noqa: E402


class RepReplayBackendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

        res_a = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Replay User A",
                "email": "replay_a@fittrack.ai",
                "password": "password123",
                "confirm_password": "password123",
                "age": 26,
                "gender": "Male",
                "height": 175.0,
                "weight": 74.0,
                "fitness_goal": "Muscle Building",
            },
        )
        assert res_a.status_code == 200, res_a.text
        cls.headers_a = {"Authorization": f"Bearer {res_a.json()['access_token']}"}

        res_b = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Replay User B",
                "email": "replay_b@fittrack.ai",
                "password": "password123",
                "confirm_password": "password123",
                "age": 24,
                "gender": "Female",
                "height": 165.0,
                "weight": 58.0,
                "fitness_goal": "General Fitness",
            },
        )
        assert res_b.status_code == 200, res_b.text
        cls.headers_b = {"Authorization": f"Bearer {res_b.json()['access_token']}"}

        w_res = cls.client.post(
            "/api/workouts/log",
            headers=cls.headers_a,
            json={
                "workout_name": "Push-up Session",
                "goal": "AI Camera Workout",
                "duration_seconds": 85,
                "total_reps": 1,
                "invalid_reps": 2,
                "incomplete_reps": 0,
                "avg_form_score": 76.0,
                "calories_burned": 12,
                "rep_history": [],
            },
        )
        assert w_res.status_code == 200, w_res.text
        cls.workout_id = w_res.json()["id"]

    @classmethod
    def tearDownClass(cls):
        try:
            if os.path.exists(_TEST_DB_PATH):
                os.remove(_TEST_DB_PATH)
        except Exception:
            pass

    def test_01_auth_required(self):
        res = self.client.get("/api/rep-replay/sessions")
        self.assertEqual(res.status_code, 401)

    def test_02_upload_pushup_reps_stream_range_recurring_and_isolation(self):
        fake_webm = b"\x1a\x45\xdf\xa3" + b"FAKE_WEBM_PUSHUP_CLIP_BYTES" * 10
        timeline = [
            {"t_ms": 0, "phase": "START_POSITION", "confidence": 94, "angles": {"elbow": 170, "hip": 176}, "landmarks": [[0.5, 0.4, 0, 0.95]]},
            {"t_ms": 1100, "phase": "PEAK_ROM", "confidence": 92, "angles": {"elbow": 86, "hip": 174}, "landmarks": [[0.5, 0.55, 0, 0.93]]},
            {"t_ms": 2200, "phase": "VALID_REP", "confidence": 95, "angles": {"elbow": 168, "hip": 177}, "landmarks": [[0.5, 0.41, 0, 0.95]]},
        ]

        # 1. Valid Push-up rep
        r1 = self.client.post(
            f"/api/rep-replay/sessions/{self.workout_id}/reps",
            headers=self.headers_a,
            data={
                "metadata_json": json.dumps(
                    {
                        "rep_number": 1,
                        "exercise_name": "Push-up",
                        "start_ts_ms": 1000,
                        "end_ts_ms": 3200,
                        "duration_ms": 2200,
                        "status": "VALID",
                        "joint_angles_summary": {"min_elbow": 86, "max_elbow": 170},
                        "movement_range": {"min_angle": 86, "max_angle": 170, "rom": 84},
                        "landmark_timeline": timeline,
                        "avg_confidence": 93.7,
                    }
                )
            },
            files={"video": ("rep1.webm", fake_webm, "video/webm")},
        )
        self.assertEqual(r1.status_code, 201, r1.text)
        rep1_id = r1.json()["rep"]["id"]
        self.assertTrue(r1.json()["rep"]["has_video"])

        # 2 & 3. Two Invalid Push-up reps (hips dropping recurring fault) + 1 Uncertain rep
        for idx, (st, err, expl, corr, conf) in enumerate(
            [
                ("INVALID", "warn_pushup_hips", "Hips dropped below straight plank line at bottom phase.", "Keep your back straight and core tight.", 89.0),
                ("INVALID", "warn_pushup_hips", "Hips sagged again during ascent.", "Brace your glutes and abs throughout the press.", 88.0),
                ("UNCERTAIN", "low_tracking_confidence", "Body landmarks temporarily lost mid-rep.", "Ensure full body stays clearly lit and inside camera frame.", 41.0),
            ],
            start=2,
        ):
            r = self.client.post(
                f"/api/rep-replay/sessions/{self.workout_id}/reps",
                headers=self.headers_a,
                data={
                    "metadata_json": json.dumps(
                        {
                            "rep_number": idx,
                            "exercise_name": "Push-up",
                            "start_ts_ms": idx * 3500,
                            "end_ts_ms": idx * 3500 + 2400,
                            "duration_ms": 2400,
                            "status": st,
                            "error_type": err,
                            "error_phase": "ECCENTRIC_PHASE",
                            "error_timestamp_ms": 1150,
                            "explanation": expl,
                            "correction_instruction": corr,
                            "joint_angles_summary": {"min_elbow": 102, "max_elbow": 165},
                            "movement_range": {"min_angle": 102, "max_angle": 165, "rom": 63},
                            "landmark_timeline": timeline,
                            "avg_confidence": conf,
                        }
                    )
                },
                files={"video": (f"rep{idx}.webm", fake_webm, "video/webm")},
            )
            self.assertEqual(r.status_code, 201, r.text)

        # Fetch session details & recurring analysis
        sess_res = self.client.get(
            f"/api/rep-replay/sessions/{self.workout_id}",
            headers=self.headers_a,
        )
        self.assertEqual(sess_res.status_code, 200, sess_res.text)
        body = sess_res.json()
        self.assertEqual(body["summary"]["total_attempts"], 4)
        self.assertEqual(body["summary"]["valid_count"], 1)
        self.assertEqual(body["summary"]["invalid_count"], 2)
        self.assertEqual(body["summary"]["uncertain_count"], 1)
        self.assertEqual(body["summary"]["recurring_problems"][0]["error_type"], "warn_pushup_hips")
        self.assertEqual(body["summary"]["recurring_problems"][0]["count"], 2)

        # Stream clip with HTTP Range header
        range_res = self.client.get(
            f"/api/rep-replay/clips/{rep1_id}/video",
            headers={**self.headers_a, "Range": "bytes=0-15"},
        )
        self.assertEqual(range_res.status_code, 206)
        self.assertEqual(range_res.content, fake_webm[:16])

        # User B strict isolation (403 on session, clip stream, upload, delete)
        self.assertEqual(
            self.client.get(f"/api/rep-replay/sessions/{self.workout_id}", headers=self.headers_b).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(f"/api/rep-replay/clips/{rep1_id}/video", headers=self.headers_b).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(f"/api/rep-replay/clips/{rep1_id}", headers=self.headers_b).status_code,
            403,
        )

        # Video-only deletion removes video bytes while keeping landmark telemetry
        del_v = self.client.delete(
            f"/api/rep-replay/clips/{rep1_id}?video_only=true",
            headers=self.headers_a,
        )
        self.assertEqual(del_v.status_code, 200)
        self.assertTrue(del_v.json()["deleted_file"])
        self.assertEqual(
            self.client.get(f"/api/rep-replay/clips/{rep1_id}/video", headers=self.headers_a).status_code,
            404,
        )

        # Retention policy cleanup removes expired video clips
        db = SessionLocal()
        try:
            old_rec = (
                db.query(RepReplayRecord)
                .filter(RepReplayRecord.workout_id == self.workout_id, RepReplayRecord.rep_number == 2)
                .first()
            )
            old_rec.created_at = datetime.now(timezone.utc) - timedelta(days=20)
            db.commit()
        finally:
            db.close()

        ret_res = self.client.put(
            "/api/rep-replay/retention",
            headers=self.headers_a,
            json={"retention_days": 7},
        )
        self.assertEqual(ret_res.status_code, 200)
        self.assertGreaterEqual(ret_res.json()["cleaned_up_clips"], 1)

        # Delete remaining session videos cleanly
        del_all = self.client.delete(
            f"/api/rep-replay/sessions/{self.workout_id}/videos",
            headers=self.headers_a,
        )
        self.assertEqual(del_all.status_code, 200)


if __name__ == "__main__":
    unittest.main()
