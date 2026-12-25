import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

# Ensure backend root is on sys.path
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

# Use an isolated temporary SQLite DB for tests
_TEST_DB_FD, _TEST_DB_PATH = tempfile.mkstemp(suffix=".db")
os.close(_TEST_DB_FD)
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH}"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.db.session import SessionLocal  # noqa: E402
from app.models.reminder import WorkoutReminder, ReminderLog  # noqa: E402
from app.services.reminder_engine import process_due_reminders, utc_now_naive  # noqa: E402


class SmartWorkoutAlarmTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

        # Register User A
        res_a = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Test Athlete A",
                "email": "athlete_a@fittrack.ai",
                "password": "password123",
                "confirm_password": "password123",
                "age": 24,
                "gender": "Male",
                "height": 175.0,
                "weight": 72.0,
                "fitness_goal": "Muscle Building",
            },
        )
        assert res_a.status_code == 200, res_a.text
        cls.token_a = res_a.json()["access_token"]
        cls.headers_a = {"Authorization": f"Bearer {cls.token_a}"}

        # Register User B
        res_b = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Test Athlete B",
                "email": "athlete_b@fittrack.ai",
                "password": "password123",
                "confirm_password": "password123",
                "age": 26,
                "gender": "Female",
                "height": 165.0,
                "weight": 58.0,
                "fitness_goal": "Weight Loss",
            },
        )
        assert res_b.status_code == 200, res_b.text
        cls.token_b = res_b.json()["access_token"]
        cls.headers_b = {"Authorization": f"Bearer {cls.token_b}"}

    @classmethod
    def tearDownClass(cls):
        try:
            if os.path.exists(_TEST_DB_PATH):
                os.remove(_TEST_DB_PATH)
        except Exception:
            pass

    def test_01_create_workout_and_yoga_and_multiple_reminders(self):
        # 1. Create Workout Reminder
        r1 = self.client.post(
            "/api/reminders",
            headers=self.headers_a,
            json={
                "title": "Evening HIIT Burn",
                "description": "High intensity fat loss circuit",
                "workout_category": "Weight Loss",
                "scheduled_time": "18:30",
                "timezone": "Asia/Kolkata",
                "timezone_offset_minutes": 330,
                "repeat_days": ["Mon", "Wed", "Fri"],
                "frequency": "custom",
                "sound_preference": "power_pulse",
                "voice_enabled": True,
                "language": "hi",
                "vibration_enabled": True,
                "snooze_minutes": 10,
                "repeat_interval_minutes": 5,
                "max_repeats": 2,
            },
        )
        self.assertEqual(r1.status_code, 201, r1.text)
        data1 = r1.json()
        self.assertEqual(data1["workout_category"], "Weight Loss")
        self.assertEqual(data1["target_url"], "/workouts/wl-1")
        self.assertEqual(data1["language"], "hi")
        self.assertIsNotNone(data1["next_trigger_at"])

        # 2. Create Yoga Reminder
        r2 = self.client.post(
            "/api/reminders",
            headers=self.headers_a,
            json={
                "title": "Morning Sun Salutation",
                "workout_category": "Yoga",
                "scheduled_time": "06:30",
                "timezone": "Asia/Kolkata",
                "timezone_offset_minutes": 330,
                "repeat_days": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
                "frequency": "custom",
                "sound_preference": "zen_bell",
                "language": "mr",
                "snooze_minutes": 5,
            },
        )
        self.assertEqual(r2.status_code, 201, r2.text)
        data2 = r2.json()
        self.assertEqual(data2["workout_category"], "Yoga")
        self.assertEqual(data2["target_url"], "/workouts/yoga-1")
        self.assertEqual(data2["language"], "mr")

        # 3. Multiple reminders listed in dashboard
        dash = self.client.get("/api/reminders/dashboard", headers=self.headers_a)
        self.assertEqual(dash.status_code, 200)
        self.assertGreaterEqual(len(dash.json()["reminders"]), 2)

    def test_02_user_isolation(self):
        # Create reminder as User A
        created = self.client.post(
            "/api/reminders",
            headers=self.headers_a,
            json={
                "title": "User A Private Alarm",
                "workout_category": "Muscle Building",
                "scheduled_time": "08:00",
                "frequency": "daily",
            },
        ).json()
        rid = created["id"]

        # User B should NOT see it in dashboard or access/edit/delete it
        dash_b = self.client.get("/api/reminders/dashboard", headers=self.headers_b).json()
        self.assertFalse(any(r["id"] == rid for r in dash_b["reminders"]))

        put_b = self.client.put(f"/api/reminders/{rid}", headers=self.headers_b, json={"title": "Hacked"})
        self.assertEqual(put_b.status_code, 404)

        del_b = self.client.delete(f"/api/reminders/{rid}", headers=self.headers_b)
        self.assertEqual(del_b.status_code, 404)

    def test_03_edit_toggle_snooze_skip_and_delete(self):
        created = self.client.post(
            "/api/reminders",
            headers=self.headers_a,
            json={
                "title": "Cardio Sprint",
                "workout_category": "Cardio",
                "scheduled_time": "17:00",
                "frequency": "daily",
                "snooze_minutes": 10,
            },
        ).json()
        rid = created["id"]

        # Edit
        edited = self.client.put(
            f"/api/reminders/{rid}",
            headers=self.headers_a,
            json={"title": "Cardio Sprint Updated", "snooze_minutes": 15},
        )
        self.assertEqual(edited.status_code, 200)
        self.assertEqual(edited.json()["title"], "Cardio Sprint Updated")
        self.assertEqual(edited.json()["snooze_minutes"], 15)

        # Toggle disable & re-enable
        t1 = self.client.patch(f"/api/reminders/{rid}/toggle", headers=self.headers_a).json()
        self.assertFalse(t1["is_enabled"])
        t2 = self.client.patch(f"/api/reminders/{rid}/toggle", headers=self.headers_a).json()
        self.assertTrue(t2["is_enabled"])

        # Snooze (Remind Me Later)
        snoozed = self.client.post(
            f"/api/reminders/{rid}/action",
            headers=self.headers_a,
            json={"action": "remind_later", "snooze_minutes": 15},
        )
        self.assertEqual(snoozed.status_code, 200)
        self.assertEqual(snoozed.json()["status"], "snoozed")
        self.assertEqual(len(snoozed.json()["reminder"]["snooze_history"]), 1)

        # Complete
        comp = self.client.post(
            f"/api/reminders/{rid}/action",
            headers=self.headers_a,
            json={"action": "start_workout"},
        )
        self.assertEqual(comp.status_code, 200)
        self.assertEqual(comp.json()["status"], "completed")
        self.assertEqual(comp.json()["target_url"], "/workouts/cardio-1")

        # Delete
        deleted = self.client.delete(f"/api/reminders/{rid}", headers=self.headers_a)
        self.assertEqual(deleted.status_code, 200)
        self.assertTrue(deleted.json()["deleted"])

    def test_04_due_trigger_dedup_and_missed_detection_and_push(self):
        created = self.client.post(
            "/api/reminders",
            headers=self.headers_a,
            json={
                "title": "Due Trigger Test",
                "workout_category": "Yoga",
                "scheduled_time": "09:00",
                "frequency": "daily",
                "respect_rest_days": False,
            },
        ).json()
        rid = created["id"]

        # Force next_trigger_at to 2 minutes ago so scheduler triggers it cleanly
        db = SessionLocal()
        try:
            rem = db.query(WorkoutReminder).filter(WorkoutReminder.id == rid).first()
            rem.next_trigger_at = utc_now_naive() - timedelta(minutes=2)
            rem.last_triggered_date = None
            db.commit()

            events1 = process_due_reminders(db, user_id_filter=rem.user_id)
            self.assertTrue(
                any(e["reminder_id"] == rid and e["kind"] == "alarm" for e in events1),
                f"Expected alarm for rid={rid}, got events1={events1}, rem={(rem.id, rem.is_enabled, rem.next_trigger_at, rem.last_triggered_date, rem.last_status)}",
            )

            # Calling again immediately must NOT emit duplicate notification
            events2 = process_due_reminders(db, user_id_filter=rem.user_id)
            self.assertFalse(any(e["reminder_id"] == rid for e in events2))

            # Simulate 35 minutes passing without action -> missed session detection
            log = (
                db.query(ReminderLog)
                .filter(ReminderLog.reminder_id == rid)
                .order_by(ReminderLog.id.desc())
                .first()
            )
            log.scheduled_for_utc = utc_now_naive() - timedelta(minutes=35)
            db.commit()

            events3 = process_due_reminders(db, user_id_filter=rem.user_id)
            missed_evt = next((e for e in events3 if e["reminder_id"] == rid and e["kind"] == "missed"), None)
            self.assertIsNotNone(missed_evt)
            self.assertIsNotNone(missed_evt["suggested_alt_time"])

            # Verify SW signed action token works for Remind Me Later without Bearer header
            sw_act = self.client.post(
                "/api/reminders/push/action",
                json={
                    "reminder_id": rid,
                    "action": "remind_later",
                    "action_token": missed_evt["action_token"],
                    "snooze_minutes": 10,
                    "log_id": missed_evt["log_id"],
                },
            )
            self.assertEqual(sw_act.status_code, 200, sw_act.text)
            self.assertEqual(sw_act.json()["status"], "snoozed")
        finally:
            db.close()

    def test_05_timezone_sync_and_vapid_and_global_toggle(self):
        vapid = self.client.get("/api/reminders/push/vapid-public-key", headers=self.headers_a)
        self.assertEqual(vapid.status_code, 200)
        self.assertTrue(len(vapid.json()["public_key"]) > 30)

        tz_sync = self.client.post(
            "/api/reminders/sync-timezone",
            headers=self.headers_a,
            json={"timezone": "America/New_York", "timezone_offset_minutes": -300},
        )
        self.assertEqual(tz_sync.status_code, 200)
        self.assertEqual(tz_sync.json()["timezone"], "America/New_York")

        # Global disable & enable
        off = self.client.patch(
            "/api/reminders/global-settings",
            headers=self.headers_a,
            json={"all_reminders_enabled": False},
        )
        self.assertEqual(off.status_code, 200)
        self.assertFalse(off.json()["all_reminders_enabled"])

        on = self.client.patch(
            "/api/reminders/global-settings",
            headers=self.headers_a,
            json={"all_reminders_enabled": True, "timezone": "Asia/Kolkata", "timezone_offset_minutes": 330},
        )
        self.assertEqual(on.status_code, 200)
        self.assertTrue(on.json()["all_reminders_enabled"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
