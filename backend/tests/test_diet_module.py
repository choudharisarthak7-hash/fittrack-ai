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


class DietModuleIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

        res_a = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Diet Tester A",
                "email": "diet_tester_a@fittrack.ai",
                "password": "password123",
                "confirm_password": "password123",
                "age": 26,
                "gender": "Male",
                "height": 176.0,
                "weight": 72.0,
                "fitness_goal": "Muscle Building",
            },
        )
        assert res_a.status_code == 200, res_a.text
        cls.headers_a = {"Authorization": f"Bearer {res_a.json()['access_token']}"}

        res_b = cls.client.post(
            "/api/auth/register",
            json={
                "full_name": "Diet Tester B",
                "email": "diet_tester_b@fittrack.ai",
                "password": "password123",
                "confirm_password": "password123",
                "age": 29,
                "gender": "Female",
                "height": 162.0,
                "weight": 64.0,
                "fitness_goal": "Weight Loss",
            },
        )
        assert res_b.status_code == 200, res_b.text
        cls.headers_b = {"Authorization": f"Bearer {res_b.json()['access_token']}"}

    @classmethod
    def tearDownClass(cls):
        try:
            if os.path.exists(_TEST_DB_PATH):
                os.remove(_TEST_DB_PATH)
        except Exception:
            pass

    def test_01_all_four_fitness_goals_and_diet_preferences(self):
        calories_by_goal = {}
        goals = [
            ("Weight Loss", "General Fitness", "Weight Loss", "Veg"),
            ("General Workout", "General Fitness", "General Fitness", "Vegan"),
            ("Muscle Building", "Muscle Building", "Muscle Building", "Non-Veg"),
            ("Weight Gain", "Weight Gain", "Weight Gain", "Veg"),
        ]
        for input_goal, _, expected_goal, pref in goals:
            res = self.client.put(
                "/api/diet/preferences",
                headers=self.headers_a,
                json={
                    "fitness_goal": input_goal,
                    "age": 27,
                    "height": 175.0,
                    "weight": 72.0,
                    "target_weight": 74.0,
                    "activity_level": "Moderate",
                    "diet_preference": pref,
                    "preferred_cuisine": "Indian",
                },
            )
            self.assertEqual(res.status_code, 200, res.text)
            body = res.json()
            self.assertEqual(body["targets"]["goal"], expected_goal)
            self.assertGreater(body["targets"]["bmr"], 1000)
            self.assertGreater(body["targets"]["tdee"], body["targets"]["bmr"])
            self.assertGreater(body["targets"]["fiber_g"], 20)
            calories_by_goal[input_goal] = body["targets"]["daily_calories"]

            # Regenerate week and verify dietary preference enforcement for Vegan
            if pref == "Vegan":
                week_res = self.client.post(
                    "/api/diet/week/generate",
                    headers=self.headers_a,
                    json={"force_regenerate": True},
                )
                self.assertEqual(week_res.status_code, 200, week_res.text)
                week_body = week_res.json()
                self.assertEqual(len(week_body["days"]), 7)
                for day in week_body["days"]:
                    for meal in day["meals"]:
                        self.assertEqual(
                            meal["diet_type"],
                            "Vegan",
                            f"Non-vegan food assigned on Vegan profile: {meal['name']}",
                        )

        self.assertLess(calories_by_goal["Weight Loss"], calories_by_goal["General Workout"])
        self.assertLess(calories_by_goal["General Workout"], calories_by_goal["Muscle Building"])
        self.assertGreaterEqual(calories_by_goal["Weight Gain"], calories_by_goal["Muscle Building"])

    def test_02_weekly_plan_portion_details_and_regional_indian_foods(self):
        self.client.put(
            "/api/diet/preferences",
            headers=self.headers_a,
            json={
                "fitness_goal": "Muscle Building",
                "diet_preference": "Both",
                "preferred_cuisine": "Indian",
            },
        )
        res = self.client.post(
            "/api/diet/week/generate",
            headers=self.headers_a,
            json={"force_regenerate": True},
        )
        self.assertEqual(res.status_code, 200, res.text)
        week = res.json()
        self.assertEqual(len(week["days"]), 7)
        self.assertIn("fiber_target_g", week)
        first_day = week["days"][0]
        self.assertIn("total_fiber_g", first_day)
        self.assertGreaterEqual(len(first_day["meals"]), 4)

        sample_meal = first_day["meals"][0]
        pd = sample_meal["portion_details"]
        self.assertIn("grams", pd)
        self.assertIn("cups_display", pd)
        self.assertIn("pieces_display", pd)
        self.assertIn("scaled_serving_label", pd)
        self.assertIn("per_100g", sample_meal)
        self.assertIn("Estimate", sample_meal["nutrition_source"])

        for cuisine in ("South Indian", "North Indian", "Maharashtrian", "Indian"):
            f_res = self.client.get(
                f"/api/diet/foods?cuisine={cuisine}",
                headers=self.headers_a,
            )
            self.assertEqual(f_res.status_code, 200, f_res.text)
            foods = f_res.json()["foods"]
            self.assertGreater(len(foods), 0, f"No foods returned for cuisine={cuisine}")

    def test_03_meal_complete_portion_update_and_smart_replacement(self):
        dash = self.client.get("/api/diet/dashboard", headers=self.headers_a)
        self.assertEqual(dash.status_code, 200, dash.text)
        dash_body = dash.json()
        self.assertIn("planned_totals", dash_body)
        today_meals = dash_body["today_meals"]
        self.assertGreater(len(today_meals), 0)

        target_meal = today_meals[0]
        pm_id = target_meal["planned_meal_id"]

        # 1. Mark eaten
        comp_res = self.client.post(f"/api/diet/meals/{pm_id}/complete", headers=self.headers_a)
        self.assertEqual(comp_res.status_code, 200, comp_res.text)
        self.assertEqual(comp_res.json()["status"], "eaten")

        # 2. Update portion and confirm consumed metrics scale accordingly
        port_res = self.client.patch(
            f"/api/diet/meals/{pm_id}/portion",
            headers=self.headers_a,
            json={"portion_multiplier": 1.5},
        )
        self.assertEqual(port_res.status_code, 200, port_res.text)
        self.assertAlmostEqual(port_res.json()["portion_multiplier"], 1.5)

        dash_after_portion = self.client.get("/api/diet/dashboard", headers=self.headers_a).json()
        kcal_before_swap = dash_after_portion["consumed"]["calories"]
        self.assertGreater(kcal_before_swap, 0)

        # 3. Search replacement alternatives & swap the eaten meal
        alt_res = self.client.get(
            f"/api/diet/meals/{pm_id}/alternatives",
            headers=self.headers_a,
        )
        self.assertEqual(alt_res.status_code, 200, alt_res.text)
        alts = alt_res.json()["alternatives"]
        self.assertGreater(len(alts), 0)
        chosen = alts[0]

        swap_res = self.client.post(
            f"/api/diet/meals/{pm_id}/replace",
            headers=self.headers_a,
            json={"new_food_id": chosen["id"], "portion_multiplier": 1.25},
        )
        self.assertEqual(swap_res.status_code, 200, swap_res.text)
        self.assertEqual(swap_res.json()["food_id"], chosen["id"])

        dash_after_swap = self.client.get("/api/diet/dashboard", headers=self.headers_a).json()
        self.assertGreater(dash_after_swap["consumed"]["calories"], 0)
        self.assertEqual(dash_after_swap["consumed"]["meals_eaten"], 1)

        # 4. Also test query filter on alternatives
        filtered_alt = self.client.get(
            f"/api/diet/meals/{pm_id}/alternatives?q=Paneer",
            headers=self.headers_a,
        )
        self.assertEqual(filtered_alt.status_code, 200, filtered_alt.text)
        for item in filtered_alt.json()["alternatives"]:
            haystack = (item["name"] + " " + " ".join(item.get("ingredients", []))).lower()
            self.assertIn("paneer", haystack)

    def test_04_grocery_list_persistence_and_user_isolation(self):
        gl_res = self.client.get("/api/diet/grocery-list", headers=self.headers_a)
        self.assertEqual(gl_res.status_code, 200, gl_res.text)
        gl = gl_res.json()
        self.assertGreater(gl["total_items"], 0)
        self.assertGreater(len(gl["categories"]), 0)

        first_cat = gl["categories"][0]
        first_item = first_cat["items"][0]
        ing_key = first_item["ingredient_key"]

        # Toggle purchased=True for User A
        tog_res = self.client.post(
            "/api/diet/grocery-list/toggle",
            headers=self.headers_a,
            json={
                "week_start_date": gl["week_start_date"],
                "ingredient_key": ing_key,
                "category": first_cat["category"],
                "is_purchased": True,
            },
        )
        self.assertEqual(tog_res.status_code, 200, tog_res.text)
        self.assertTrue(tog_res.json()["is_purchased"])

        # Re-read and verify persisted for User A
        gl_after = self.client.get("/api/diet/grocery-list", headers=self.headers_a).json()
        self.assertEqual(gl_after["purchased_count"], 1)

        # User B must NOT see User A's purchased check or access User A's planned meal
        gl_b = self.client.get("/api/diet/grocery-list", headers=self.headers_b).json()
        self.assertEqual(gl_b["purchased_count"], 0)

        a_meal_id = self.client.get("/api/diet/dashboard", headers=self.headers_a).json()["today_meals"][0]["planned_meal_id"]
        forbid_res = self.client.post(f"/api/diet/meals/{a_meal_id}/complete", headers=self.headers_b)
        self.assertEqual(forbid_res.status_code, 404)

        # Clear User A checks
        clr_res = self.client.post(
            "/api/diet/grocery-list/clear",
            headers=self.headers_a,
            json={"week_start_date": gl["week_start_date"]},
        )
        self.assertEqual(clr_res.status_code, 200, clr_res.text)
        gl_cleared = self.client.get("/api/diet/grocery-list", headers=self.headers_a).json()
        self.assertEqual(gl_cleared["purchased_count"], 0)

    def test_05_water_tracking_analytics_and_ai_assistant(self):
        # Update target
        tgt_res = self.client.put(
            "/api/progress/water/target",
            headers=self.headers_a,
            json={"water_target": 3250},
        )
        self.assertEqual(tgt_res.status_code, 200, tgt_res.text)
        self.assertEqual(tgt_res.json()["water_target"], 3250)

        # Add water +500ml (from default 1750 -> 2250), +250ml (2500), undo -250ml (2250)
        w1 = self.client.post("/api/progress/water", headers=self.headers_a, json={"amount_ml": 500})
        self.assertEqual(w1.status_code, 200, w1.text)
        self.assertEqual(w1.json()["water_ml"], 2250)
        w2 = self.client.post("/api/progress/water", headers=self.headers_a, json={"amount_ml": 250})
        self.assertEqual(w2.status_code, 200, w2.text)
        self.assertEqual(w2.json()["water_ml"], 2500)
        w3 = self.client.post("/api/progress/water", headers=self.headers_a, json={"amount_ml": -250})
        self.assertEqual(w3.status_code, 200, w3.text)
        self.assertEqual(w3.json()["water_ml"], 2250)

        # Clamp negative undo at 0
        w4 = self.client.post("/api/progress/water", headers=self.headers_a, json={"amount_ml": -5000})
        self.assertEqual(w4.status_code, 200, w4.text)
        self.assertEqual(w4.json()["water_ml"], 0)
        w5 = self.client.post("/api/progress/water", headers=self.headers_a, json={"amount_ml": 750})
        self.assertEqual(w5.json()["water_ml"], 750)

        # Analytics history
        hist_res = self.client.get("/api/diet/history?days=7", headers=self.headers_a)
        self.assertEqual(hist_res.status_code, 200, hist_res.text)
        hist = hist_res.json()
        self.assertEqual(hist["targets"]["water_target_ml"], 3250)
        self.assertEqual(len(hist["daily_series"]), 7)
        self.assertIn("avg_fiber_g", hist["summary"])
        self.assertIn("fiber_target_g", hist["daily_series"][0])
        self.assertIn("water_target_ml", hist["daily_series"][0])

        # AI Assistant - explain nutrition of Paneer Bhurji & live hydration context
        ai1 = self.client.post(
            "/api/diet/assistant",
            headers=self.headers_a,
            json={"question": "Explain nutrition values of Paneer Bhurji"},
        )
        self.assertEqual(ai1.status_code, 200, ai1.text)
        self.assertIn("Paneer Bhurji", ai1.json()["reply"])
        self.assertIn("kcal", ai1.json()["reply"].lower())

        ai2 = self.client.post(
            "/api/diet/assistant",
            headers=self.headers_a,
            json={"question": "How is my water intake today?"},
        )
        self.assertEqual(ai2.status_code, 200, ai2.text)
        self.assertIn("750", ai2.json()["reply"])
        self.assertIn("3250", ai2.json()["reply"])


if __name__ == "__main__":
    unittest.main()
