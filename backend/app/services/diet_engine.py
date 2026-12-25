from datetime import datetime, timedelta, timezone
from typing import List, Dict, Optional, Tuple
from sqlalchemy.orm import Session
from app.models.user import User
from app.models.diet import (
    FoodItem,
    WeeklyDietPlan,
    PlannedMeal,
    MealConsumptionLog,
    FavoriteMeal,
)

MEAL_SLOTS = ["Breakfast", "Mid-Morning", "Lunch", "Pre-Workout", "Post-Workout", "Evening", "Snacks", "Dinner", "Bedtime"]
GOAL_MEAL_SLOTS = {
    "Weight Gain": ["Breakfast", "Mid-Morning", "Lunch", "Evening", "Dinner", "Bedtime"],
    "Weight Loss": ["Breakfast", "Mid-Morning", "Lunch", "Evening", "Dinner"],
    "Muscle Building": ["Breakfast", "Mid-Morning", "Lunch", "Pre-Workout", "Post-Workout", "Dinner"],
    "General Fitness": ["Breakfast", "Mid-Morning", "Lunch", "Evening", "Dinner"],
    "Yoga": ["Breakfast", "Mid-Morning", "Lunch", "Evening", "Dinner"],
    "Sports Training": ["Breakfast", "Mid-Morning", "Lunch", "Pre-Workout", "Post-Workout", "Dinner"],
}
WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

ACTIVITY_MULTIPLIERS = {
    "Sedentary": 1.2,
    "Light": 1.375,
    "Moderate": 1.55,
    "Active": 1.725,
    "Athlete": 1.9,
}


def today_local_str() -> str:
    # Asia/Kolkata (+05:30) default local date for consistent daily logs
    ist = timezone(timedelta(hours=5, minutes=30))
    return datetime.now(ist).strftime("%Y-%m-%d")


def get_monday_of_week(date_str: Optional[str] = None) -> str:
    base_str = date_str or today_local_str()
    dt = datetime.strptime(base_str, "%Y-%m-%d")
    monday = dt - timedelta(days=dt.weekday())
    return monday.strftime("%Y-%m-%d")


def normalize_goal(goal: Optional[str]) -> str:
    g = (goal or "General Fitness").strip()
    if g in ("Weight Gain", "Weight Loss", "Muscle Building", "General Fitness", "Yoga", "Sports Training"):
        return g
    low = g.lower()
    if "gain" in low or "bulk" in low:
        return "Weight Gain"
    if "loss" in low or "cut" in low or "fat" in low:
        return "Weight Loss"
    if "muscle" in low or "hypertrophy" in low:
        return "Muscle Building"
    if "yoga" in low or "mobility" in low or "flexibility" in low:
        return "Yoga"
    if "sport" in low or "athlet" in low or "conditioning" in low or "endurance" in low:
        return "Sports Training"
    return "General Fitness"


def compute_nutrition_targets(user: User) -> Dict:
    weight = max(35.0, float(user.weight or 70.0))
    height = max(120.0, float(user.height or 170.0))
    age = max(14, int(user.age or 24))
    gender = (user.gender or "Male").lower()
    activity = user.activity_level or "Moderate"
    goal = normalize_goal(user.fitness_goal)
    target_weight = float(user.target_weight) if user.target_weight else weight

    # Mifflin-St Jeor Equation
    bmr = 10.0 * weight + 6.25 * height - 5.0 * age + (5.0 if gender != "female" else -161.0)
    tdee = bmr * ACTIVITY_MULTIPLIERS.get(activity, 1.55)

    if goal == "Weight Gain":
        surplus = 450 if target_weight - weight >= 3 else 350
        calories = int(round(tdee + surplus))
        p_ratio, c_ratio, f_ratio = 0.25, 0.50, 0.25
        strategy = (
            f"Caloric Surplus (+{surplus} kcal above maintenance) using energy-dense Indian & Maharashtrian "
            f"complex carbs, healthy fats, and steady protein to support healthy weight gain toward {target_weight:.1f} kg."
        )
    elif goal == "Weight Loss":
        deficit = 500 if weight - target_weight >= 3 else 380
        safe_floor = 1250 if gender == "female" else 1500
        calories = int(max(safe_floor, round(tdee - deficit)))
        p_ratio, c_ratio, f_ratio = 0.35, 0.38, 0.27
        strategy = (
            f"Controlled Caloric Deficit (~{max(0, int(round(tdee - calories)))} kcal below TDEE) prioritizing "
            "high-protein, high-fiber low-GI foods like Jowar Bhakri, Matki Usal, and lean proteins for fat loss."
        )
    elif goal == "Muscle Building":
        calories = int(round(tdee + 240))
        p_ratio, c_ratio, f_ratio = 0.34, 0.46, 0.20
        strategy = (
            f"Clean Hypertrophy Strategy (+240 kcal) delivering high daily protein timed around your "
            f"{user.workout_schedule or 'Morning'} training schedule."
        )
    elif goal == "Yoga":
        calories = int(round(tdee))
        p_ratio, c_ratio, f_ratio = 0.22, 0.50, 0.28
        strategy = (
            "Light, Anti-Inflammatory Yoga Nutrition emphasizing easily digestible whole grains, fresh produce, "
            "hydration, calcium, and balanced protein for flexibility and recovery."
        )
    elif goal == "Sports Training":
        calories = int(round(tdee + 280))
        p_ratio, c_ratio, f_ratio = 0.28, 0.52, 0.20
        strategy = (
            "Performance Conditioning Nutrition (+280 kcal) with carbohydrate periodization, electrolytes, "
            "and steady lean protein for athletic output and rapid recovery."
        )
    else:
        calories = int(round(tdee))
        p_ratio, c_ratio, f_ratio = 0.26, 0.48, 0.26
        strategy = (
            "Balanced Maintenance Nutrition combining regional whole grains, sprouts, probiotic curd, "
            "and micronutrient-diverse Indian meals for sustained fitness and recovery."
        )

    protein_g = max(int(round(weight * 1.2)), int(round((calories * p_ratio) / 4.0)))
    if goal in ("Muscle Building", "Weight Loss", "Sports Training"):
        protein_g = max(protein_g, int(round(weight * 1.65)))
        # Ensure macros remain balanced
        protein_g = min(protein_g, int(round((calories * 0.40) / 4.0)))
    fats_g = max(35, int(round((calories * f_ratio) / 9.0)))
    remaining_for_carbs = max(200, calories - (protein_g * 4 + fats_g * 9))
    carbs_g = int(round(remaining_for_carbs / 4.0))
    fiber_g = max(25, int(round((calories / 1000.0) * 14.0)))

    activity_water_bonus = 400 if activity in ("Active", "Athlete") else (200 if activity == "Moderate" else 0)
    computed_water = max(2200, int(round(weight * 35 + activity_water_bonus)))
    water_target_ml = int(user.water_target or computed_water)

    return {
        "goal": goal,
        "bmr": int(round(bmr)),
        "tdee": int(round(tdee)),
        "daily_calories": calories,
        "protein_g": protein_g,
        "carbs_g": carbs_g,
        "fats_g": fats_g,
        "fiber_g": fiber_g,
        "water_target_ml": water_target_ml,
        "recommended_water_ml": computed_water,
        "strategy_summary": strategy,
        "macro_percentages": {
            "protein": round((protein_g * 4 / max(1, calories)) * 100),
            "carbs": round((carbs_g * 4 / max(1, calories)) * 100),
            "fats": round((fats_g * 9 / max(1, calories)) * 100),
        },
    }


def _food_allowed_for_user(food: FoodItem, user: User) -> bool:
    pref = (user.diet_preference or "Both").lower()
    ftype = (food.diet_type or "Veg").lower()

    if pref == "vegan" and ftype != "vegan":
        return False
    if pref == "veg" and ftype not in ("veg", "vegan"):
        return False
    if pref == "eggetarian" and ftype not in ("veg", "vegan", "eggetarian"):
        return False
    # "Non-Veg" or "Both" allows all diet types

    user_allergies = {a.strip().lower() for a in (user.allergies or []) if a and a.strip()}
    food_allergens = {a.strip().lower() for a in (food.allergens or []) if a and a.strip()}
    if user_allergies & food_allergens:
        return False

    restrictions = (user.dietary_restrictions or "").strip().lower()
    if restrictions:
        text_blob = f"{food.name} {' '.join(food.ingredients or [])}".lower()
        for raw_token in [t.strip() for t in restrictions.split(",") if t.strip()]:
            token = raw_token.removeprefix("no ").removeprefix("avoid ").strip()
            if raw_token.startswith(("no ", "avoid ")) and token and token in text_blob:
                return False
            if token == "lactose-free" and "dairy" in food_allergens:
                return False
            if token == "gluten-free" and "gluten" in food_allergens:
                return False
            if token == "jain" and any(x in text_blob for x in ("onion", "garlic", "potato")):
                return False

    return True


def filter_compatible_foods(foods: List[FoodItem], user: User) -> List[FoodItem]:
    compatible = [f for f in foods if _food_allowed_for_user(f, user)]
    if not compatible:
        # Relax free-text restrictions only; NEVER bypass explicit allergies or veg/vegan preference
        pref = (user.diet_preference or "Both").lower()
        user_allergies = {a.strip().lower() for a in (user.allergies or []) if a and a.strip()}
        for f in foods:
            ftype = (f.diet_type or "Veg").lower()
            if pref == "veg" and ftype not in ("veg", "vegan"):
                continue
            if pref == "vegan" and ftype != "vegan":
                continue
            if pref == "eggetarian" and ftype not in ("veg", "vegan", "eggetarian"):
                continue
            if user_allergies & {a.strip().lower() for a in (f.allergens or [])}:
                continue
            compatible.append(f)
    return compatible


def get_slots_for_goal(goal: str) -> List[str]:
    return GOAL_MEAL_SLOTS.get(normalize_goal(goal), GOAL_MEAL_SLOTS["General Fitness"])


def _slot_share(slot: str) -> float:
    return {
        "Breakfast": 0.22,
        "Mid-Morning": 0.10,
        "Lunch": 0.27,
        "Pre-Workout": 0.11,
        "Post-Workout": 0.15,
        "Evening": 0.12,
        "Snacks": 0.12,
        "Dinner": 0.24,
        "Bedtime": 0.10,
    }.get(slot, 0.18)


def _score_food_for_slot(
    food: FoodItem,
    goal: str,
    slot: str,
    target_slot_kcal: float,
    used_ids_recent: set,
    preferred_cuisine: str = "All",
    budget_level: str = "Moderate",
) -> float:
    score = 0.0
    slot_tags = food.meal_slot_tags or [food.category]
    snack_alias = slot in ("Mid-Morning", "Evening", "Snacks", "Post-Workout", "Bedtime")
    if slot in slot_tags:
        score += 35.0
    elif snack_alias and any(t in slot_tags for t in ("Snacks", "Snack", "Mid-Morning", "Evening", "Pre-Workout")):
        score += 22.0
    elif slot == "Post-Workout" and float(food.protein_g) >= 18:
        score += 26.0
    if goal in (food.goal_tags or []):
        score += 24.0
    if preferred_cuisine and preferred_cuisine != "All":
        if (food.cuisine or "").lower() == preferred_cuisine.lower():
            score += 14.0
    elif food.cuisine == "Maharashtrian":
        score += 6.0  # Rich regional variety alongside Indian/Global
    if budget_level == "Budget" and float(food.estimated_cost_inr) <= 60:
        score += 10.0
    elif budget_level == "Budget" and float(food.estimated_cost_inr) > 120:
        score -= 10.0
    if food.is_featured_suggestion:
        score += 4.0
    kcal_diff = abs(float(food.calories) - target_slot_kcal)
    score += max(0.0, 15.0 - kcal_diff / 35.0)
    if food.id in used_ids_recent:
        score -= 45.0
    return score


def serialize_food(food: FoodItem, is_favorite: bool = False, portion: float = 1.0) -> Dict:
    return {
        "id": food.id,
        "name": food.name,
        "category": food.category,
        "cuisine": food.cuisine,
        "diet_type": food.diet_type,
        "goal_tags": food.goal_tags or [],
        "meal_slot_tags": food.meal_slot_tags or [],
        "serving_size": food.serving_size,
        "serving_grams": round(float(food.serving_grams) * portion),
        "portion_multiplier": portion,
        "calories": round(float(food.calories) * portion),
        "protein_g": round(float(food.protein_g) * portion, 1),
        "carbs_g": round(float(food.carbs_g) * portion, 1),
        "fats_g": round(float(food.fats_g) * portion, 1),
        "fiber_g": round(float(food.fiber_g) * portion, 1),
        "sugar_g": round(float(getattr(food, "sugar_g", 0.0) or 0.0) * portion, 1),
        "sodium_mg": round(float(getattr(food, "sodium_mg", 0.0) or 0.0) * portion, 0),
        "potassium_mg": round(float(getattr(food, "potassium_mg", 0.0) or 0.0) * portion, 0),
        "calcium_mg": round(float(getattr(food, "calcium_mg", 0.0) or 0.0) * portion, 0),
        "iron_mg": round(float(getattr(food, "iron_mg", 0.0) or 0.0) * portion, 2),
        "vitamin_c_mg": round(float(getattr(food, "vitamin_c_mg", 0.0) or 0.0) * portion, 1),
        "vitamin_d_mcg": round(float(getattr(food, "vitamin_d_mcg", 0.0) or 0.0) * portion, 2),
        "vitamin_a_mcg": round(float(getattr(food, "vitamin_a_mcg", 0.0) or 0.0) * portion, 0),
        "estimated_cost_inr": round(float(food.estimated_cost_inr) * portion),
        "prep_time_min": food.prep_time_min,
        "ingredients": food.ingredients or [],
        "cooking_instructions": food.cooking_instructions or [],
        "health_benefits": food.health_benefits,
        "best_time": food.best_time,
        "allergens": food.allergens or [],
        "image_url": food.image_url,
        "is_estimated": bool(food.is_estimated),
        "nutrition_source": food.nutrition_source or "IFCT 2017 / USDA Standard Estimate",
        "is_featured_suggestion": bool(food.is_featured_suggestion),
        "is_favorite": is_favorite,
    }


def serialize_planned_meal(pm: PlannedMeal, food: FoodItem, fav_ids: set) -> Dict:
    portion = float(pm.portion_multiplier or 1.0)
    base = serialize_food(food, is_favorite=(food.id in fav_ids), portion=portion)
    base.update(
        {
            "planned_meal_id": pm.id,
            "food_id": food.id,
            "date": pm.date,
            "day_of_week": pm.day_of_week,
            "meal_slot": pm.meal_slot,
            "status": pm.status,
            "eaten_at": pm.eaten_at.isoformat() if pm.eaten_at else None,
            "base_calories": round(float(food.calories)),
            "base_protein_g": round(float(food.protein_g), 1),
            "base_carbs_g": round(float(food.carbs_g), 1),
            "base_fats_g": round(float(food.fats_g), 1),
            "base_fiber_g": round(float(food.fiber_g), 1),
            "base_cost_inr": round(float(food.estimated_cost_inr)),
        }
    )
    return base


def _pick_portion_for_target(food_kcal: float, slot_target_kcal: float) -> float:
    if food_kcal <= 0:
        return 1.0
    raw = slot_target_kcal / food_kcal
    # Snap nicely to 0.75, 1.0, 1.25, 1.5 so portions look practical
    steps = [0.75, 1.0, 1.25, 1.5]
    best = min(steps, key=lambda s: abs(s - raw))
    return best


def generate_weekly_plan_for_user(
    db: Session,
    user: User,
    week_start_date: Optional[str] = None,
    force_regenerate: bool = False,
) -> Tuple[WeeklyDietPlan, List[PlannedMeal]]:
    monday_str = get_monday_of_week(week_start_date)
    targets = compute_nutrition_targets(user)
    goal = targets["goal"]

    existing_plan = (
        db.query(WeeklyDietPlan)
        .filter(WeeklyDietPlan.user_id == user.id, WeeklyDietPlan.week_start_date == monday_str)
        .first()
    )

    if existing_plan and not force_regenerate:
        meals = (
            db.query(PlannedMeal)
            .filter(PlannedMeal.plan_id == existing_plan.id, PlannedMeal.user_id == user.id)
            .order_by(PlannedMeal.date.asc(), PlannedMeal.id.asc())
            .all()
        )
        if meals:
            return existing_plan, meals

    if existing_plan:
        # Preserve already-eaten status for dates if regenerating? If user clicked explicit regenerate, rebuild planned meals cleanly
        db.query(PlannedMeal).filter(PlannedMeal.plan_id == existing_plan.id).delete()
        existing_plan.fitness_goal = goal
        existing_plan.diet_preference = user.diet_preference or "Both"
        existing_plan.daily_calorie_target = targets["daily_calories"]
        existing_plan.protein_target_g = targets["protein_g"]
        existing_plan.carbs_target_g = targets["carbs_g"]
        existing_plan.fats_target_g = targets["fats_g"]
        existing_plan.water_target_ml = targets["water_target_ml"]
        existing_plan.strategy_summary = targets["strategy_summary"]
        plan = existing_plan
    else:
        plan = WeeklyDietPlan(
            user_id=user.id,
            week_start_date=monday_str,
            fitness_goal=goal,
            diet_preference=user.diet_preference or "Both",
            daily_calorie_target=targets["daily_calories"],
            protein_target_g=targets["protein_g"],
            carbs_target_g=targets["carbs_g"],
            fats_target_g=targets["fats_g"],
            water_target_ml=targets["water_target_ml"],
            strategy_summary=targets["strategy_summary"],
        )
        db.add(plan)
        db.flush()

    all_foods = db.query(FoodItem).all()
    compatible = filter_compatible_foods(all_foods, user)
    monday_dt = datetime.strptime(monday_str, "%Y-%m-%d")

    goal_slots = get_slots_for_goal(goal)
    slot_recent_ids: Dict[str, List[int]] = {s: [] for s in goal_slots}
    created_meals: List[PlannedMeal] = []
    pref_cuisine = getattr(user, "preferred_cuisine", None) or "All"
    budget_lvl = getattr(user, "budget_level", None) or "Moderate"

    for day_offset, day_name in enumerate(WEEK_DAYS):
        date_str = (monday_dt + timedelta(days=day_offset)).strftime("%Y-%m-%d")
        used_today_ids = set()

        for slot in goal_slots:
            slot_target_kcal = targets["daily_calories"] * _slot_share(slot)
            snack_alias = slot in ("Mid-Morning", "Evening", "Snacks", "Post-Workout", "Bedtime")
            slot_pool = [
                f for f in compatible
                if (
                    slot in (f.meal_slot_tags or [])
                    or (snack_alias and (f.category == "Snack" or "Snacks" in (f.meal_slot_tags or [])))
                )
                and f.id not in used_today_ids
            ]
            if not slot_pool:
                slot_pool = [f for f in compatible if f.id not in used_today_ids] or compatible

            recent_set = set(slot_recent_ids[slot][-3:])
            ranked = sorted(
                slot_pool,
                key=lambda f: _score_food_for_slot(
                    f, goal, slot, slot_target_kcal, recent_set,
                    preferred_cuisine=pref_cuisine, budget_level=budget_lvl
                ),
                reverse=True,
            )
            # Rotate top options deterministically across days so every day feels varied
            pick_idx = 0
            for idx, cand in enumerate(ranked):
                if cand.id not in slot_recent_ids[slot][-2:]:
                    pick_idx = idx
                    break
            chosen = ranked[pick_idx]
            used_today_ids.add(chosen.id)
            slot_recent_ids[slot].append(chosen.id)

            portion = _pick_portion_for_target(float(chosen.calories), slot_target_kcal)
            pm = PlannedMeal(
                plan_id=plan.id,
                user_id=user.id,
                date=date_str,
                day_of_week=day_name,
                meal_slot=slot,
                food_id=chosen.id,
                portion_multiplier=portion,
                status="planned",
            )
            db.add(pm)
            created_meals.append(pm)

    db.commit()
    for pm in created_meals:
        db.refresh(pm)
    return plan, created_meals


def find_replacement_candidates(
    db: Session,
    user: User,
    planned_meal: PlannedMeal,
    limit: int = 8,
) -> Tuple[FoodItem, List[Dict]]:
    orig_food = db.query(FoodItem).filter(FoodItem.id == planned_meal.food_id).first()
    all_foods = db.query(FoodItem).all()
    compatible = filter_compatible_foods(all_foods, user)

    portion = float(planned_meal.portion_multiplier or 1.0)
    orig_kcal = float(orig_food.calories) * portion if orig_food else 400.0
    orig_protein = float(orig_food.protein_g) * portion if orig_food else 15.0

    fav_ids = {
        r.food_id for r in db.query(FavoriteMeal).filter(FavoriteMeal.user_id == user.id).all()
    }

    candidates = [f for f in compatible if f.id != planned_meal.food_id]
    slot = planned_meal.meal_slot
    goal = normalize_goal(user.fitness_goal)

    def _rank(f: FoodItem):
        slot_match = 1 if (slot in (f.meal_slot_tags or []) or (slot == "Snacks" and f.category == "Snack")) else 0
        goal_match = 1 if goal in (f.goal_tags or []) else 0
        kcal_gap = abs(float(f.calories) - orig_kcal)
        prot_gap = abs(float(f.protein_g) - orig_protein)
        return (-slot_match, -goal_match, kcal_gap + prot_gap * 4.0)

    candidates.sort(key=_rank)
    results = []
    for cand in candidates[:limit]:
        sug_portion = _pick_portion_for_target(float(cand.calories), orig_kcal)
        cand_data = serialize_food(cand, is_favorite=(cand.id in fav_ids), portion=sug_portion)
        cand_data["diff"] = {
            "calories": round(cand_data["calories"] - round(orig_kcal)),
            "protein_g": round(cand_data["protein_g"] - round(orig_protein, 1), 1),
            "carbs_g": round(cand_data["carbs_g"] - round(float(orig_food.carbs_g) * portion, 1), 1) if orig_food else 0,
            "fats_g": round(cand_data["fats_g"] - round(float(orig_food.fats_g) * portion, 1) , 1) if orig_food else 0,
            "cost_inr": round(cand_data["estimated_cost_inr"] - round(float(orig_food.estimated_cost_inr) * portion)) if orig_food else 0,
        }
        results.append(cand_data)
    return orig_food, results


def answer_nutrition_assistant(
    db: Session,
    user: User,
    question: str,
    date_str: Optional[str] = None,
) -> Dict:
    q = (question or "").strip()
    ql = q.lower()
    target_date = date_str or today_local_str()
    targets = compute_nutrition_targets(user)
    goal = targets["goal"]

    # Real user consumption for today
    logs_today = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == user.id, MealConsumptionLog.date == target_date)
        .all()
    )
    consumed_kcal = round(sum(l.calories for l in logs_today))
    consumed_protein = round(sum(l.protein_g for l in logs_today), 1)
    rem_kcal = max(0, targets["daily_calories"] - consumed_kcal)
    rem_protein = max(0.0, round(targets["protein_g"] - consumed_protein, 1))

    all_foods = db.query(FoodItem).all()
    compatible = filter_compatible_foods(all_foods, user)
    fav_ids = {r.food_id for r in db.query(FavoriteMeal).filter(FavoriteMeal.user_id == user.id).all()}

    # Safety guardrail against medical diagnoses / unsafe extreme dieting
    if any(w in ql for w in ("diabetes", "thyroid", "pcos", "pregnant", "kidney", "cure", "medicine", "starve", "500 calories")):
        return {
            "reply": (
                "I provide general fitness nutrition guidance rather than medical diagnoses or therapeutic meal prescriptions. "
                f"For your active fitness goal (**{goal}**), FitTrack AI maintains a safe daily floor of **{targets['daily_calories']} kcal** "
                f"and **{targets['protein_g']}g protein**. Please consult a registered dietitian or physician for clinical conditions."
            ),
            "suggested_foods": [serialize_food(f, f.id in fav_ids) for f in compatible[:3]],
            "context_summary": {
                "goal": goal,
                "remaining_calories": rem_kcal,
                "remaining_protein_g": rem_protein,
                "diet_preference": user.diet_preference or "Both",
            },
        }

    # Intent matching grounded in user profile + compatible database catalog
    if "after" in ql and ("workout" in ql or "gym" in ql or "training" in ql or "post" in ql):
        picks = sorted(
            [f for f in compatible if f.protein_g >= 18 or "Post-Workout" in f.best_time or "Dinner" in (f.meal_slot_tags or [])],
            key=lambda f: f.protein_g,
            reverse=True,
        )[:4]
        reply = (
            f"Based on your **{goal}** goal ({user.weight} kg, {user.diet_preference} preference, "
            f"**{rem_protein}g protein** remaining today), prioritize fast-digesting protein + glycogen recovery within 45–60 minutes after training. "
            f"Since you usually train in the **{user.workout_schedule or 'Morning'}**, these options fit your allergies and target **{rem_kcal} kcal** remaining:"
        )
    elif "breakfast" in ql and ("replace" in ql or "swap" in ql or "alternative" in ql or "change" in ql):
        picks = [f for f in compatible if "Breakfast" in (f.meal_slot_tags or []) or f.category == "Breakfast"][:4]
        reply = (
            f"Here are personalized **{user.diet_preference}** breakfast swaps matching your **{goal}** plan "
            f"(~{round(targets['daily_calories'] * 0.24)} kcal breakfast budget), filtered for your allergies "
            f"({', '.join(user.allergies or []) or 'None'}). You can also click **Replace Meal** directly on today's Breakfast card:"
        )
    elif "budget" in ql or "cheap" in ql or "affordable" in ql or "cost" in ql:
        pool = [f for f in compatible if goal in (f.goal_tags or [])] or compatible
        picks = sorted(pool, key=lambda f: (f.estimated_cost_inr, -f.protein_g))[:4]
        reply = (
            f"For budget-friendly **{goal}** nutrition under your **{user.diet_preference}** preference, "
            f"these high-value Maharashtrian & Indian meals keep daily cost low while meeting your **{targets['daily_calories']} kcal** target:"
        )
    elif "veg" in ql and ("alternative" in ql or "swap" in ql or "protein" in ql):
        veg_pool = [f for f in compatible if f.diet_type in ("Veg", "Vegan")]
        picks = sorted(veg_pool, key=lambda f: f.protein_g, reverse=True)[:4]
        reply = (
            f"Top vegetarian & Maharashtrian high-protein options compatible with your profile "
            f"(you have **{rem_protein}g protein** left toward today's **{targets['protein_g']}g** goal):"
        )
    elif "protein" in ql:
        picks = sorted(compatible, key=lambda f: f.protein_g, reverse=True)[:4]
        reply = (
            f"You have logged **{consumed_protein}g** of your **{targets['protein_g']}g** daily protein target "
            f"(**{rem_protein}g remaining**). Adding one of these **{user.diet_preference}** high-protein Indian meals or snacks will close the gap cleanly:"
        )
    else:
        picks = sorted(
            [f for f in compatible if goal in (f.goal_tags or [])] or compatible,
            key=lambda f: abs(f.calories - max(250, min(600, rem_kcal or 400))),
        )[:4]
        reply = (
            f"For your **{goal}** profile ({user.weight} kg → {user.target_weight or user.weight} kg, "
            f"**{user.diet_preference}**, activity: **{user.activity_level}**), today's targets are **{targets['daily_calories']} kcal**, "
            f"**{targets['protein_g']}g protein**, **{targets['carbs_g']}g carbs**, and **{targets['fats_g']}g fats**. "
            f"You currently have **{rem_kcal} kcal** and **{rem_protein}g protein** remaining today. Here are top matches from your catalog:"
        )

    return {
        "reply": reply,
        "suggested_foods": [serialize_food(f, f.id in fav_ids) for f in picks],
        "context_summary": {
            "goal": goal,
            "consumed_calories": consumed_kcal,
            "remaining_calories": rem_kcal,
            "consumed_protein_g": consumed_protein,
            "remaining_protein_g": rem_protein,
            "diet_preference": user.diet_preference or "Both",
        },
    }
