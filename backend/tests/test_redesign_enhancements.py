import io
import os
import sys
import unittest
import uuid
from PIL import Image
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from app.main import app


class RedesignEnhancementsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.email = f"redesign-{uuid.uuid4().hex[:8]}@example.com"
        reg = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Redesign Tester",
                "email": cls.email,
                "password": "password123",
                "confirm_password": "password123",
                "age": 26,
                "gender": "Male",
                "height": 176,
                "weight": 72,
                "fitness_goal": "Yoga",
                "diet_preference": "Veg",
            },
        )
        assert reg.status_code == 200, reg.text
        cls.token = reg.json()["access_token"]
        cls.headers = {"Authorization": f"Bearer {cls.token}"}

    def test_01_six_goals_and_aliases(self):
        plans = self.client.get("/api/workouts")
        self.assertEqual(plans.status_code, 200)
        ids = {p["id"] for p in plans.json()}
        for expected in ("wg-1", "wl-1", "mb-1", "gen-1", "yoga-1", "sports-1"):
            self.assertIn(expected, ids)

        # Alias resolution ensures old reminder URLs resolve cleanly
        self.assertEqual(self.client.get("/api/workouts/cardio-1").status_code, 200)
        self.assertEqual(self.client.get("/api/workouts/stretch-1").status_code, 200)

        prog = self.client.get("/api/workouts/program/personalized?goal=Yoga", headers=self.headers)
        self.assertEqual(prog.status_code, 200)
        p = prog.json()["program"]
        self.assertEqual(p["goal"], "Yoga")
        self.assertIn("personalization", p)
        self.assertIn("recommendations", p)

    def test_02_schedule_completion_and_workout_history(self):
        prog = self.client.get("/api/workouts/program/personalized", headers=self.headers).json()["program"]
        day = prog["weekly_schedule"][0]
        comp = self.client.post(
            "/api/workouts/schedule/complete",
            headers=self.headers,
            json={
                "date": day["date"],
                "day_of_week": day["day"],
                "workout_plan_id": prog["id"],
                "workout_focus": day["focus"],
                "completed": True,
            },
        )
        self.assertEqual(comp.status_code, 200)
        self.assertTrue(comp.json()["completed"])

        hist = self.client.get("/api/workouts/history?days=14", headers=self.headers)
        self.assertEqual(hist.status_code, 200)
        self.assertIn("sessions", hist.json())

    def test_03_nutrition_calculator_and_batch_log(self):
        foods = self.client.get("/api/diet/foods", headers=self.headers).json()["foods"]
        chapati = next(f for f in foods if "Chapati" in f["name"])
        dal = next(f for f in foods if "Dal Tadka" in f["name"])

        calc = self.client.post(
            "/api/nutrition/calculate",
            headers=self.headers,
            json={
                "items": [
                    {"food_id": chapati["id"], "quantity_grams": 80, "meal_slot": "Lunch"},
                    {"food_id": dal["id"], "quantity_grams": 150, "meal_slot": "Lunch"},
                ]
            },
        )
        self.assertEqual(calc.status_code, 200)
        body = calc.json()
        self.assertGreater(body["totals"]["calories"], 200)
        self.assertGreater(body["totals"]["iron_mg"], 0)
        self.assertGreaterEqual(len(body["gaps"]["micronutrients"]), 7)

        logged = self.client.post(
            "/api/nutrition/log-meal",
            headers=self.headers,
            json={
                "source": "manual",
                "items": [
                    {"food_id": chapati["id"], "quantity_grams": 80, "meal_slot": "Lunch"},
                ],
            },
        )
        self.assertEqual(logged.status_code, 200)
        self.assertEqual(logged.json()["count"], 1)

        daily = self.client.get("/api/nutrition/daily", headers=self.headers)
        self.assertEqual(daily.status_code, 200)
        lunch = next(m for m in daily.json()["meals"] if m["meal_slot"] == "Lunch")
        self.assertGreaterEqual(lunch["item_count"], 1)
        log_id = lunch["items"][0]["id"]

        deleted = self.client.delete(f"/api/nutrition/logs/{log_id}", headers=self.headers)
        self.assertEqual(deleted.status_code, 200)
        self.assertTrue(deleted.json()["deleted"])

    def test_04_food_camera_honest_response_and_validation(self):
        status_res = self.client.get("/api/nutrition/recognition-status", headers=self.headers)
        self.assertEqual(status_res.status_code, 200)
        self.assertIn("configured", status_res.json())

        # Invalid non-image file must be rejected cleanly
        bad = self.client.post(
            "/api/nutrition/recognize-food",
            headers=self.headers,
            files={"file": ("not_an_image.txt", b"hello world", "text/plain")},
        )
        self.assertEqual(bad.status_code, 400)

        # Valid PNG image: when no Vision API key configured, MUST NOT fabricate detections
        buf = io.BytesIO()
        Image.new("RGB", (400, 300), color=(120, 140, 110)).save(buf, format="PNG")
        res = self.client.post(
            "/api/nutrition/recognize-food",
            headers=self.headers,
            files={"file": ("meal.png", buf.getvalue(), "image/png")},
            data={"meal_slot": "Lunch"},
        )
        self.assertEqual(res.status_code, 200)
        payload = res.json()
        if not status_res.json()["configured"]:
            self.assertEqual(payload["recognition_mode"], "vision_unavailable_manual_assist")
            self.assertEqual(payload["detected_items"], [])
            self.assertTrue(payload["requires_api_key"])
            self.assertGreaterEqual(len(payload["quick_templates"]), 1)

    def test_05_basket_options_and_evaluation(self):
        opts_res = self.client.get("/api/nutrition/basket-options?meal_slot=Breakfast", headers=self.headers)
        self.assertEqual(opts_res.status_code, 200)
        opts = opts_res.json()["options"]
        self.assertGreater(len(opts), 2)

        empty_eval = self.client.post(
            "/api/nutrition/basket-evaluate",
            headers=self.headers,
            json={"meal_slot": "Breakfast", "items": []},
        )
        self.assertEqual(empty_eval.status_code, 200)
        self.assertEqual(empty_eval.json()["status"], "empty")

        pick = opts[0]
        picked_eval = self.client.post(
            "/api/nutrition/basket-evaluate",
            headers=self.headers,
            json={
                "meal_slot": "Breakfast",
                "items": [{"food_id": pick["food_id"], "quantity_grams": pick["base_serving_grams"]}],
            },
        )
        self.assertEqual(picked_eval.status_code, 200)
        self.assertIn("calorie_fulfillment_pct", picked_eval.json())
        self.assertIn("protein_fulfillment_pct", picked_eval.json())

    def test_06_health_metrics_provenance_and_summary_range(self):
        # Before logging vitals, summary must report null instead of fake readings
        s0 = self.client.get("/api/progress/summary?days=14", headers=self.headers).json()
        self.assertIsNone(s0["health_snapshot"]["spo2"]["value"])
        self.assertIsNone(s0["health_snapshot"]["heart_rate"]["value"])
        self.assertIsNone(s0["health_snapshot"]["sleep"]["value"])
        self.assertEqual(len(s0["weekly_progress"]), 14)
        self.assertIn("upcoming_workouts", s0)
        self.assertIn("upcoming_reminders", s0)

        # Out-of-bounds SpO2 must be rejected
        bad = self.client.post(
            "/api/progress/health-metrics",
            headers=self.headers,
            json={"metric_type": "spo2", "value": 150, "provenance": "manual"},
        )
        self.assertEqual(bad.status_code, 400)

        ok = self.client.post(
            "/api/progress/health-metrics",
            headers=self.headers,
            json={"metric_type": "spo2", "value": 98.0, "provenance": "manual", "source_name": "Pulse Oximeter"},
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["provenance"], "manual")

        s1 = self.client.get("/api/progress/summary?days=7", headers=self.headers).json()
        self.assertEqual(s1["health_snapshot"]["spo2"]["value"], 98.0)
        self.assertEqual(s1["health_snapshot"]["spo2"]["provenance"], "manual")

    def test_07_allergy_safety_on_replace(self):
        # Add Dairy allergy
        self.client.put("/api/user/profile", headers=self.headers, json={"allergies": ["Dairy"]})
        dash = self.client.get("/api/diet/dashboard", headers=self.headers).json()
        pm_id = dash["today_meals"][0]["planned_meal_id"]

        foods = self.client.get("/api/diet/foods", headers=self.headers).json()["foods"]
        dairy_food = next((f for f in foods if "Dairy" in (f.get("allergens") or [])), None)
        if dairy_food:
            bad_swap = self.client.post(
                f"/api/diet/meals/{pm_id}/replace",
                headers=self.headers,
                json={"new_food_id": dairy_food["id"], "portion_multiplier": 1.0},
            )
            self.assertEqual(bad_swap.status_code, 400)


if __name__ == "__main__":
    unittest.main()
