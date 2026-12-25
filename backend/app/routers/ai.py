from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.user import User
from app.models.diet import FoodItem
from app.core.deps import get_current_user
from app.routers.auth import calculate_bmi_info
from app.services.diet_engine import (
    compute_nutrition_targets,
    generate_weekly_plan_for_user,
    today_local_str,
    get_monday_of_week,
)

router = APIRouter(prefix="/ai", tags=["AI Recommendations & Diet"])

@router.get("/recommendations")
def get_ai_recommendations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bmi, category = calculate_bmi_info(current_user.height, current_user.weight)
    targets = compute_nutrition_targets(current_user)
    goal = targets["goal"]

    # Generate/load today's personalized meals from real DB catalog
    today_str = today_local_str()
    _, planned = generate_weekly_plan_for_user(db, current_user, get_monday_of_week(today_str), force_regenerate=False)
    food_map = {f.id: f for f in db.query(FoodItem).all()}
    today_meals = [
        {
            "time": pm.meal_slot,
            "item": food_map[pm.food_id].name,
            "calories": round(food_map[pm.food_id].calories * (pm.portion_multiplier or 1.0)),
        }
        for pm in planned
        if pm.date == today_str and pm.food_id in food_map
    ]

    diet_plan = {
        "goal": f"{goal} ({targets['daily_calories']} kcal)",
        "daily_calories": f"{targets['daily_calories']} kcal",
        "macros": {
            "protein": f"{targets['protein_g']}g ({targets['macro_percentages']['protein']}%)",
            "carbs": f"{targets['carbs_g']}g ({targets['macro_percentages']['carbs']}%)",
            "fats": f"{targets['fats_g']}g ({targets['macro_percentages']['fats']}%)",
        },
        "meals": today_meals,
        "strategy_summary": targets["strategy_summary"],
    }

    analysis = {
        "user_profile": {
            "name": current_user.full_name,
            "goal": goal,
            "bmi": bmi,
            "bmi_category": category,
            "weight": current_user.weight,
            "height": current_user.height,
            "xp": current_user.xp,
            "streak": current_user.streak
        },
        "diet_plan": diet_plan,
        "workout_strategy": get_workout_strategy(goal),
        "form_guidance": [
            {"exercise": "Squat", "key_tip": "Keep hips sinking below knees while keeping heels pressed flat."},
            {"exercise": "Push-up", "key_tip": "Maintain rigid plank line from shoulders to ankles without elbow flare."},
            {"exercise": "Bicep Curl", "key_tip": "Lock elbows firmly to your ribcage to isolate the bicep peak."},
            {"exercise": "Lunge", "key_tip": "Drop back knee vertically toward the floor to prevent knee shear."}
        ]
    }
    return analysis

def get_diet_plan_for_goal(goal: str, weight_kg: float):
    if goal == "Weight Gain":
        calories = int(weight_kg * 38)
        return {
            "goal": "Weight Gain (Caloric Surplus)",
            "daily_calories": f"{calories} kcal",
            "macros": {"protein": "180g (30%)", "carbs": "320g (50%)", "fats": "65g (20%)"},
            "meals": [
                {"time": "Breakfast", "item": "Oatmeal with whole milk, banana, peanut butter & 4 egg whites"},
                {"time": "Mid-Morning Snack", "item": "Greek yogurt, mixed nuts & honey shake"},
                {"time": "Lunch", "item": "Grilled chicken breast, 2 cups brown rice & roasted veggies"},
                {"time": "Pre-Workout", "item": "Whole grain toast with avocado & sliced turkey"},
                {"time": "Dinner", "item": "Salmon fillet, baked sweet potato & steamed asparagus"}
            ]
        }
    elif goal == "Weight Loss":
        calories = int(weight_kg * 24)
        return {
            "goal": "Weight Loss (Caloric Deficit)",
            "daily_calories": f"{calories} kcal",
            "macros": {"protein": "160g (40%)", "carbs": "140g (35%)", "fats": "45g (25%)"},
            "meals": [
                {"time": "Breakfast", "item": "3 egg white omelet with spinach, tomatoes & green tea"},
                {"time": "Mid-Morning Snack", "item": "Apple slices with 1 tbsp almond butter"},
                {"time": "Lunch", "item": "Large grilled chicken salad with olive oil & lemon dressing"},
                {"time": "Pre-Workout", "item": "Handful of almonds & green apple"},
                {"time": "Dinner", "item": "Baked white fish, quinoa & steamed broccoli"}
            ]
        }
    elif goal == "Muscle Building":
        calories = int(weight_kg * 32)
        return {
            "goal": "Muscle Hypertrophy (Clean Bulk)",
            "daily_calories": f"{calories} kcal",
            "macros": {"protein": "200g (35%)", "carbs": "260g (45%)", "fats": "55g (20%)"},
            "meals": [
                {"time": "Breakfast", "item": "Protein smoothie with oats, whey protein, berries & chia seeds"},
                {"time": "Mid-Morning Snack", "item": "Cottage cheese with sliced pineapple"},
                {"time": "Lunch", "item": "Lean ground beef bowl with Jasmine rice & bell peppers"},
                {"time": "Pre-Workout", "item": "Rice cakes with peanut butter & sliced banana"},
                {"time": "Dinner", "item": "Turkey breast, roasted red potatoes & green beans"}
            ]
        }
    else:
        calories = int(weight_kg * 28)
        return {
            "goal": "General Wellness & Fitness",
            "daily_calories": f"{calories} kcal",
            "macros": {"protein": "140g (30%)", "carbs": "220g (45%)", "fats": "60g (25%)"},
            "meals": [
                {"time": "Breakfast", "item": "Avocado toast with poached eggs & fresh fruit"},
                {"time": "Mid-Morning Snack", "item": "Mixed berries & a handful of walnuts"},
                {"time": "Lunch", "item": "Mediterranean bowl with chickpeas, grilled chicken & feta"},
                {"time": "Pre-Workout", "item": "Fruit smoothie or granola bar"},
                {"time": "Dinner", "item": "Grilled salmon, wild rice & mixed salad"}
            ]
        }

def get_workout_strategy(goal: str):
    if goal == "Weight Gain":
        return "Focus on progressive heavy resistance training with 3-4 sets of 8-12 reps. Prioritize 8+ hours of sleep and high protein intake."
    elif goal == "Weight Loss":
        return "Combine high-intensity interval training (HIIT) with moderate weight resistance. Maintain a consistent daily calorie deficit."
    elif goal == "Muscle Building":
        return "Utilize time-under-tension techniques with 45-60 second set durations. Rest 60-90s between heavy compound sets."
    else:
        return "Maintain a balanced routine incorporating full-body mobility, cardiovascular endurance, and core stability 4 days per week."
