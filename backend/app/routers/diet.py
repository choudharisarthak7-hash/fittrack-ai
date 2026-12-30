import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.user import User
from app.models.progress import DailyLog
from app.models.diet import (
    FoodItem,
    WeeklyDietPlan,
    PlannedMeal,
    MealConsumptionLog,
    FavoriteMeal,
    WaterLog,
    WeightLog,
    GroceryCheckItem,
)
from app.models.reminder import WorkoutReminder
from app.schemas.diet import (
    DietPreferencesUpdate,
    PortionUpdate,
    MealReplaceConfirm,
    CustomMealLogCreate,
    WeekGenerateRequest,
    AssistantQuery,
    WeightLogCreate,
    QuickMealReminderCreate,
    AdminFoodUpsert,
    GroceryToggleRequest,
    GroceryBulkClearRequest,
)
from app.core.deps import get_current_user, require_admin
from app.services.diet_engine import (
    WEEK_DAYS,
    today_local_str,
    get_monday_of_week,
    normalize_goal,
    compute_nutrition_targets,
    serialize_food,
    serialize_planned_meal,
    generate_weekly_plan_for_user,
    find_replacement_candidates,
    build_weekly_grocery_list,
    answer_nutrition_assistant,
    _food_allowed_for_user,
)
from app.services.nutrition_calculator import compute_item_nutrition, canonicalize_meal_slot
from app.services.reminder_engine import get_or_create_global_settings, compute_next_trigger_utc

router = APIRouter(prefix="/diet", tags=["Diet & Nutrition"])

UPLOAD_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "foods"))


def _sync_daily_log_calories(db: Session, user_id: int, date_str: str):
    logs = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == user_id, MealConsumptionLog.date == date_str)
        .all()
    )
    total_kcal = int(round(sum(l.calories for l in logs)))
    daily = (
        db.query(DailyLog)
        .filter(DailyLog.user_id == user_id, DailyLog.date == date_str)
        .first()
    )
    if daily:
        daily.calories_consumed = total_kcal
    else:
        db.add(DailyLog(user_id=user_id, date=date_str, calories_consumed=total_kcal))
    return total_kcal


@router.get("/dashboard")
def get_diet_dashboard(
    date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    target_date = date or today_local_str()
    monday_str = get_monday_of_week(target_date)
    plan, planned_meals = generate_weekly_plan_for_user(db, current_user, monday_str, force_regenerate=False)
    targets = compute_nutrition_targets(current_user)

    food_map = {f.id: f for f in db.query(FoodItem).all()}
    fav_ids = {r.food_id for r in db.query(FavoriteMeal).filter(FavoriteMeal.user_id == current_user.id).all()}

    today_planned = [
        serialize_planned_meal(pm, food_map[pm.food_id], fav_ids)
        for pm in planned_meals
        if pm.date == target_date and pm.food_id in food_map
    ]

    logs_today = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == current_user.id, MealConsumptionLog.date == target_date)
        .order_by(MealConsumptionLog.logged_at.desc())
        .all()
    )

    consumed_kcal = round(sum(l.calories for l in logs_today))
    consumed_p = round(sum(l.protein_g for l in logs_today), 1)
    consumed_c = round(sum(l.carbs_g for l in logs_today), 1)
    consumed_f = round(sum(l.fats_g for l in logs_today), 1)
    consumed_fiber = round(sum(l.fiber_g for l in logs_today), 1)

    eaten_count = sum(1 for m in today_planned if m["status"] == "eaten")
    completion_pct = round((eaten_count / len(today_planned)) * 100) if today_planned else 0

    # Weekly consistency summary across the 7 planned days
    week_total = len(planned_meals)
    week_eaten = sum(1 for pm in planned_meals if pm.status == "eaten")
    week_consistency_pct = round((week_eaten / week_total) * 100) if week_total else 0

    daily_water_logs = (
        db.query(WaterLog)
        .filter(WaterLog.user_id == current_user.id, WaterLog.date == target_date)
        .all()
    )
    has_any_water_logs = db.query(WaterLog.id).filter(WaterLog.user_id == current_user.id).first() is not None
    water_today_ml = (
        max(0, sum(w.amount_ml for w in daily_water_logs))
        if (daily_water_logs or has_any_water_logs)
        else (current_user.water_ml or 0)
    )

    planned_totals = {
        "calories": round(sum(m["calories"] for m in today_planned)),
        "protein_g": round(sum(m["protein_g"] for m in today_planned), 1),
        "carbs_g": round(sum(m["carbs_g"] for m in today_planned), 1),
        "fats_g": round(sum(m["fats_g"] for m in today_planned), 1),
        "fiber_g": round(sum(m["fiber_g"] for m in today_planned), 1),
    }

    # Recent distinct consumed meals
    recent_logs = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == current_user.id)
        .order_by(MealConsumptionLog.logged_at.desc())
        .limit(12)
        .all()
    )

    favorites = [
        serialize_food(food_map[fid], is_favorite=True)
        for fid in fav_ids
        if fid in food_map
    ]

    return {
        "date": target_date,
        "week_start_date": monday_str,
        "user": {
            "id": current_user.id,
            "full_name": current_user.full_name,
            "age": current_user.age,
            "gender": current_user.gender,
            "height": current_user.height,
            "weight": current_user.weight,
            "target_weight": current_user.target_weight or current_user.weight,
            "fitness_goal": targets["goal"],
            "activity_level": current_user.activity_level or "Moderate",
            "diet_preference": current_user.diet_preference or "Both",
            "allergies": current_user.allergies or [],
            "dietary_restrictions": current_user.dietary_restrictions or "",
            "workout_schedule": current_user.workout_schedule or "Morning",
            "budget_level": getattr(current_user, "budget_level", None) or "Moderate",
            "preferred_cuisine": getattr(current_user, "preferred_cuisine", None) or "All",
            "is_admin": bool(getattr(current_user, "is_admin", False)),
        },
        "plan_goal_mismatch": bool(plan and plan.fitness_goal != targets["goal"]),
        "plan_goal": plan.fitness_goal if plan else targets["goal"],
        "targets": targets,
        "planned_totals": planned_totals,
        "consumed": {
            "calories": consumed_kcal,
            "remaining_calories": max(0, targets["daily_calories"] - consumed_kcal),
            "over_calories": max(0, consumed_kcal - targets["daily_calories"]),
            "protein_g": consumed_p,
            "carbs_g": consumed_c,
            "fats_g": consumed_f,
            "fiber_g": consumed_fiber,
            "meals_eaten": eaten_count,
            "meals_total": len(today_planned),
            "completion_pct": completion_pct,
        },
        "water": {
            "water_ml": water_today_ml,
            "water_target": current_user.water_target or targets["water_target_ml"],
        },
        "weekly_summary": {
            "week_start_date": monday_str,
            "meals_eaten": week_eaten,
            "meals_total": week_total,
            "consistency_pct": week_consistency_pct,
        },
        "today_meals": today_planned,
        "today_logs": [
            {
                "id": l.id,
                "food_id": l.food_id,
                "food_name": l.food_name,
                "meal_slot": l.meal_slot,
                "portion_multiplier": l.portion_multiplier,
                "calories": round(l.calories),
                "protein_g": round(l.protein_g, 1),
                "carbs_g": round(l.carbs_g, 1),
                "fats_g": round(l.fats_g, 1),
                "date": l.date,
                "logged_at": l.logged_at.isoformat() if l.logged_at else None,
            }
            for l in logs_today
        ],
        "recent_consumed": [
            {
                "id": l.id,
                "food_id": l.food_id,
                "food_name": l.food_name,
                "meal_slot": l.meal_slot,
                "calories": round(l.calories),
                "protein_g": round(l.protein_g, 1),
                "date": l.date,
            }
            for l in recent_logs
        ],
        "favorites": favorites,
    }


@router.put("/preferences")
def update_diet_preferences(
    data: DietPreferencesUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if data.fitness_goal is not None:
        current_user.fitness_goal = normalize_goal(data.fitness_goal)
    if data.weight is not None:
        current_user.weight = data.weight
        today_str = today_local_str()
        wl = db.query(WeightLog).filter(WeightLog.user_id == current_user.id, WeightLog.date == today_str).first()
        if wl:
            wl.weight_kg = data.weight
        else:
            db.add(WeightLog(user_id=current_user.id, date=today_str, weight_kg=data.weight))
    if data.target_weight is not None:
        current_user.target_weight = data.target_weight
    if data.height is not None:
        current_user.height = data.height
    if data.age is not None:
        current_user.age = data.age
    if data.activity_level is not None:
        current_user.activity_level = data.activity_level
    if data.diet_preference is not None:
        current_user.diet_preference = data.diet_preference
    if data.allergies is not None:
        current_user.allergies = data.allergies
    if data.dietary_restrictions is not None:
        current_user.dietary_restrictions = data.dietary_restrictions
    if data.workout_schedule is not None:
        current_user.workout_schedule = data.workout_schedule
    if data.budget_level is not None:
        current_user.budget_level = data.budget_level
    if data.preferred_cuisine is not None:
        current_user.preferred_cuisine = data.preferred_cuisine

    targets = compute_nutrition_targets(current_user)
    current_user.calorie_target = targets["daily_calories"]
    if data.water_target is not None:
        current_user.water_target = data.water_target
    else:
        current_user.water_target = targets["recommended_water_ml"]

    db.commit()
    db.refresh(current_user)

    # Regenerate current week's plan to honor updated preferences/goal/allergies
    monday_str = get_monday_of_week()
    generate_weekly_plan_for_user(db, current_user, monday_str, force_regenerate=True)
    return {"status": "updated", "targets": targets}


@router.get("/week")
def get_weekly_plan(
    start_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    monday_str = get_monday_of_week(start_date)
    plan, planned_meals = generate_weekly_plan_for_user(db, current_user, monday_str, force_regenerate=False)
    food_map = {f.id: f for f in db.query(FoodItem).all()}
    fav_ids = {r.food_id for r in db.query(FavoriteMeal).filter(FavoriteMeal.user_id == current_user.id).all()}

    monday_dt = datetime.strptime(monday_str, "%Y-%m-%d")
    days = []
    for offset, day_name in enumerate(WEEK_DAYS):
        d_str = (monday_dt + timedelta(days=offset)).strftime("%Y-%m-%d")
        day_meals = [
            serialize_planned_meal(pm, food_map[pm.food_id], fav_ids)
            for pm in planned_meals
            if pm.date == d_str and pm.food_id in food_map
        ]
        total_kcal = sum(m["calories"] for m in day_meals)
        eaten_kcal = sum(m["calories"] for m in day_meals if m["status"] == "eaten")
        total_p = round(sum(m["protein_g"] for m in day_meals), 1)
        total_c = round(sum(m["carbs_g"] for m in day_meals), 1)
        total_f = round(sum(m["fats_g"] for m in day_meals), 1)
        total_fib = round(sum(m["fiber_g"] for m in day_meals), 1)
        eaten_count = sum(1 for m in day_meals if m["status"] == "eaten")

        days.append(
            {
                "date": d_str,
                "day_of_week": day_name,
                "is_today": d_str == today_local_str(),
                "total_calories": total_kcal,
                "eaten_calories": eaten_kcal,
                "total_protein_g": total_p,
                "total_carbs_g": total_c,
                "total_fats_g": total_f,
                "total_fiber_g": total_fib,
                "eaten_count": eaten_count,
                "meal_count": len(day_meals),
                "completion_pct": round((eaten_count / len(day_meals)) * 100) if day_meals else 0,
                "meals": day_meals,
            }
        )

    targets = compute_nutrition_targets(current_user)
    return {
        "week_start_date": monday_str,
        "prev_week_start": (monday_dt - timedelta(days=7)).strftime("%Y-%m-%d"),
        "next_week_start": (monday_dt + timedelta(days=7)).strftime("%Y-%m-%d"),
        "daily_calorie_target": plan.daily_calorie_target,
        "protein_target_g": plan.protein_target_g,
        "carbs_target_g": plan.carbs_target_g,
        "fats_target_g": plan.fats_target_g,
        "fiber_target_g": targets["fiber_g"],
        "strategy_summary": plan.strategy_summary,
        "days": days,
    }


@router.post("/week/generate")
def regenerate_weekly_plan(
    req: WeekGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    monday_str = get_monday_of_week(req.week_start_date)
    generate_weekly_plan_for_user(db, current_user, monday_str, force_regenerate=req.force_regenerate)
    return get_weekly_plan(start_date=monday_str, db=db, current_user=current_user)


@router.post("/meals/{planned_meal_id}/complete")
def toggle_planned_meal_complete(
    planned_meal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    pm = (
        db.query(PlannedMeal)
        .filter(PlannedMeal.id == planned_meal_id, PlannedMeal.user_id == current_user.id)
        .first()
    )
    if not pm:
        raise HTTPException(status_code=404, detail="Planned meal not found")

    food = db.query(FoodItem).filter(FoodItem.id == pm.food_id).first()
    if not food:
        raise HTTPException(status_code=404, detail="Food item not found")

    if pm.status == "eaten":
        pm.status = "planned"
        pm.eaten_at = None
        db.query(MealConsumptionLog).filter(
            MealConsumptionLog.user_id == current_user.id,
            MealConsumptionLog.planned_meal_id == pm.id,
        ).delete()
    else:
        pm.status = "eaten"
        pm.eaten_at = datetime.now(timezone.utc).replace(tzinfo=None)
        p = float(pm.portion_multiplier or 1.0)
        calc = compute_item_nutrition(food=food, portion_multiplier=p, meal_slot=pm.meal_slot, source="planned")
        db.add(
            MealConsumptionLog(
                user_id=current_user.id,
                food_id=food.id,
                planned_meal_id=pm.id,
                food_name=food.name,
                meal_slot=pm.meal_slot,
                date=pm.date,
                portion_multiplier=p,
                quantity_grams=calc["quantity_grams"],
                calories=calc["calories"],
                protein_g=calc["protein_g"],
                carbs_g=calc["carbs_g"],
                fats_g=calc["fats_g"],
                fiber_g=calc["fiber_g"],
                sugar_g=calc["sugar_g"],
                sodium_mg=calc["sodium_mg"],
                potassium_mg=calc["potassium_mg"],
                calcium_mg=calc["calcium_mg"],
                iron_mg=calc["iron_mg"],
                vitamin_c_mg=calc["vitamin_c_mg"],
                vitamin_d_mcg=calc["vitamin_d_mcg"],
                vitamin_a_mcg=calc["vitamin_a_mcg"],
                estimated_cost_inr=calc["estimated_cost_inr"],
                source="planned",
            )
        )
        # Prevent repeated toggle XP farming by checking note marker on planned meal
        if "[xp_awarded]" not in (pm.notes or ""):
            current_user.xp = (current_user.xp or 0) + 15
            pm.notes = ((pm.notes or "") + " [xp_awarded]").strip()

    db.flush()
    _sync_daily_log_calories(db, current_user.id, pm.date)
    db.commit()
    return {"status": pm.status, "planned_meal_id": pm.id}


@router.patch("/meals/{planned_meal_id}/portion")
def update_meal_portion(
    planned_meal_id: int,
    data: PortionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    pm = (
        db.query(PlannedMeal)
        .filter(PlannedMeal.id == planned_meal_id, PlannedMeal.user_id == current_user.id)
        .first()
    )
    if not pm:
        raise HTTPException(status_code=404, detail="Planned meal not found")

    food = db.query(FoodItem).filter(FoodItem.id == pm.food_id).first()
    if not food:
        raise HTTPException(status_code=404, detail="Food not found")

    pm.portion_multiplier = round(data.portion_multiplier, 2)
    p = pm.portion_multiplier

    existing_log = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == current_user.id, MealConsumptionLog.planned_meal_id == pm.id)
        .first()
    )
    if existing_log:
        existing_log.portion_multiplier = p
        existing_log.calories = round(float(food.calories) * p, 1)
        existing_log.protein_g = round(float(food.protein_g) * p, 1)
        existing_log.carbs_g = round(float(food.carbs_g) * p, 1)
        existing_log.fats_g = round(float(food.fats_g) * p, 1)
        existing_log.fiber_g = round(float(food.fiber_g) * p, 1)
        existing_log.estimated_cost_inr = round(float(food.estimated_cost_inr) * p, 1)
        db.flush()
        _sync_daily_log_calories(db, current_user.id, pm.date)

    db.commit()
    fav = db.query(FavoriteMeal).filter(FavoriteMeal.user_id == current_user.id, FavoriteMeal.food_id == food.id).first()
    return serialize_planned_meal(pm, food, {food.id} if fav else set())


@router.get("/meals/{planned_meal_id}/alternatives")
def get_meal_alternatives(
    planned_meal_id: int,
    q: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    pm = (
        db.query(PlannedMeal)
        .filter(PlannedMeal.id == planned_meal_id, PlannedMeal.user_id == current_user.id)
        .first()
    )
    if not pm:
        raise HTTPException(status_code=404, detail="Planned meal not found")

    orig_food, candidates = find_replacement_candidates(db, current_user, pm, limit=10, q=q)
    return {
        "planned_meal_id": pm.id,
        "meal_slot": pm.meal_slot,
        "original": serialize_planned_meal(pm, orig_food, set()) if orig_food else None,
        "alternatives": candidates,
    }


@router.post("/meals/{planned_meal_id}/replace")
def replace_planned_meal(
    planned_meal_id: int,
    data: MealReplaceConfirm,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    pm = (
        db.query(PlannedMeal)
        .filter(PlannedMeal.id == planned_meal_id, PlannedMeal.user_id == current_user.id)
        .first()
    )
    if not pm:
        raise HTTPException(status_code=404, detail="Planned meal not found")

    new_food = db.query(FoodItem).filter(FoodItem.id == data.new_food_id).first()
    if not new_food:
        raise HTTPException(status_code=404, detail="Replacement food not found")

    if not _food_allowed_for_user(new_food, current_user):
        raise HTTPException(
            status_code=400,
            detail=f"'{new_food.name}' conflicts with your diet preference, allergies, or dietary restrictions.",
        )

    pm.food_id = new_food.id
    pm.portion_multiplier = round(data.portion_multiplier or 1.0, 2)
    p = pm.portion_multiplier

    existing_log = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == current_user.id, MealConsumptionLog.planned_meal_id == pm.id)
        .first()
    )
    if existing_log:
        calc = compute_item_nutrition(food=new_food, portion_multiplier=p, meal_slot=pm.meal_slot, source="planned")
        existing_log.food_id = new_food.id
        existing_log.food_name = new_food.name
        existing_log.portion_multiplier = p
        existing_log.quantity_grams = calc["quantity_grams"]
        existing_log.calories = calc["calories"]
        existing_log.protein_g = calc["protein_g"]
        existing_log.carbs_g = calc["carbs_g"]
        existing_log.fats_g = calc["fats_g"]
        existing_log.fiber_g = calc["fiber_g"]
        existing_log.sugar_g = calc["sugar_g"]
        existing_log.sodium_mg = calc["sodium_mg"]
        existing_log.potassium_mg = calc["potassium_mg"]
        existing_log.calcium_mg = calc["calcium_mg"]
        existing_log.iron_mg = calc["iron_mg"]
        existing_log.vitamin_c_mg = calc["vitamin_c_mg"]
        existing_log.vitamin_d_mcg = calc["vitamin_d_mcg"]
        existing_log.vitamin_a_mcg = calc["vitamin_a_mcg"]
        existing_log.estimated_cost_inr = calc["estimated_cost_inr"]
        db.flush()
        _sync_daily_log_calories(db, current_user.id, pm.date)

    db.commit()
    return serialize_planned_meal(pm, new_food, set())


@router.post("/meals/{planned_meal_id}/regenerate")
def regenerate_single_meal(
    planned_meal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    pm = (
        db.query(PlannedMeal)
        .filter(PlannedMeal.id == planned_meal_id, PlannedMeal.user_id == current_user.id)
        .first()
    )
    if not pm:
        raise HTTPException(status_code=404, detail="Planned meal not found")

    _, candidates = find_replacement_candidates(db, current_user, pm, limit=5)
    if not candidates:
        raise HTTPException(status_code=400, detail="No alternative foods found for your preferences")

    # Pick deterministically rotating candidate different from current food_id
    pick = next((c for c in candidates if c["id"] != pm.food_id), candidates[0])
    if len(candidates) > 1:
        idx = (pm.id + int(datetime.now(timezone.utc).timestamp() // 2)) % len(candidates)
        pick = candidates[idx]
    return replace_planned_meal(
        planned_meal_id,
        MealReplaceConfirm(new_food_id=pick["id"], portion_multiplier=pick["portion_multiplier"]),
        db=db,
        current_user=current_user,
    )


@router.get("/foods")
def search_foods(
    q: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    diet_type: Optional[str] = Query(None),
    cuisine: Optional[str] = Query(None),
    high_protein: bool = Query(False),
    favorites_only: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    foods = db.query(FoodItem).order_by(FoodItem.id.asc()).all()
    fav_ids = {r.food_id for r in db.query(FavoriteMeal).filter(FavoriteMeal.user_id == current_user.id).all()}

    results = []
    ql = (q or "").strip().lower()
    for f in foods:
        if ql and ql not in f.name.lower() and ql not in (f.cuisine or "").lower() and not any(ql in ing.lower() for ing in (f.ingredients or [])):
            continue
        if category and category != "All":
            cat_l = category.lower()
            tags_l = [t.lower() for t in (f.meal_slot_tags or [])]
            snack_ok = cat_l in ("snack", "snacks") and (f.category.lower() == "snack" or "snacks" in tags_l)
            if not snack_ok and f.category.lower() != cat_l and cat_l not in tags_l:
                continue
        if diet_type and diet_type != "All":
            if diet_type.lower() == "veg" and f.diet_type.lower() not in ("veg", "vegan"):
                continue
            elif diet_type.lower() != "veg" and f.diet_type.lower() != diet_type.lower():
                continue
        if cuisine and cuisine != "All":
            fc = (f.cuisine or "").lower()
            cl = cuisine.lower()
            if cl == "indian":
                if fc not in ("indian", "maharashtrian", "north indian", "south indian"):
                    continue
            elif fc != cl:
                continue
        if high_protein and float(f.protein_g) < 18.0:
            continue
        if favorites_only and f.id not in fav_ids:
            continue
        results.append(serialize_food(f, is_favorite=(f.id in fav_ids)))

    return {"foods": results, "total": len(results)}


@router.post("/favorites/{food_id}")
def toggle_favorite(
    food_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    food = db.query(FoodItem).filter(FoodItem.id == food_id).first()
    if not food:
        raise HTTPException(status_code=404, detail="Food not found")

    existing = (
        db.query(FavoriteMeal)
        .filter(FavoriteMeal.user_id == current_user.id, FavoriteMeal.food_id == food_id)
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
        return {"food_id": food_id, "is_favorite": False}
    else:
        db.add(FavoriteMeal(user_id=current_user.id, food_id=food_id))
        db.commit()
        return {"food_id": food_id, "is_favorite": True}


@router.post("/log-custom")
def log_custom_meal(
    data: CustomMealLogCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    food = db.query(FoodItem).filter(FoodItem.id == data.food_id).first()
    if not food:
        raise HTTPException(status_code=404, detail="Food not found")

    target_date = data.date or today_local_str()
    p = data.portion_multiplier
    calc = compute_item_nutrition(food=food, portion_multiplier=p, meal_slot=data.meal_slot, source="manual")
    log = MealConsumptionLog(
        user_id=current_user.id,
        food_id=food.id,
        planned_meal_id=None,
        food_name=food.name,
        meal_slot=canonicalize_meal_slot(data.meal_slot),
        date=target_date,
        portion_multiplier=p,
        quantity_grams=calc["quantity_grams"],
        calories=calc["calories"],
        protein_g=calc["protein_g"],
        carbs_g=calc["carbs_g"],
        fats_g=calc["fats_g"],
        fiber_g=calc["fiber_g"],
        sugar_g=calc["sugar_g"],
        sodium_mg=calc["sodium_mg"],
        potassium_mg=calc["potassium_mg"],
        calcium_mg=calc["calcium_mg"],
        iron_mg=calc["iron_mg"],
        vitamin_c_mg=calc["vitamin_c_mg"],
        vitamin_d_mcg=calc["vitamin_d_mcg"],
        vitamin_a_mcg=calc["vitamin_a_mcg"],
        estimated_cost_inr=calc["estimated_cost_inr"],
        source="manual",
    )
    db.add(log)
    current_user.xp = (current_user.xp or 0) + 10
    db.flush()
    _sync_daily_log_calories(db, current_user.id, target_date)
    db.commit()
    return {"status": "logged", "calories": log.calories, "date": target_date}


@router.get("/history")
def get_nutrition_analytics(
    days: int = Query(14, ge=1, le=90),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today_dt = datetime.strptime(today_local_str(), "%Y-%m-%d")
    start_dt = today_dt - timedelta(days=days - 1)
    start_str = start_dt.strftime("%Y-%m-%d")

    meal_logs = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == current_user.id, MealConsumptionLog.date >= start_str)
        .order_by(MealConsumptionLog.date.asc())
        .all()
    )
    water_logs = (
        db.query(WaterLog)
        .filter(WaterLog.user_id == current_user.id, WaterLog.date >= start_str)
        .all()
    )
    daily_logs = (
        db.query(DailyLog)
        .filter(DailyLog.user_id == current_user.id, DailyLog.date >= start_str)
        .all()
    )
    weight_logs = (
        db.query(WeightLog)
        .filter(WeightLog.user_id == current_user.id)
        .order_by(WeightLog.date.asc())
        .all()
    )
    planned_meals = (
        db.query(PlannedMeal)
        .filter(PlannedMeal.user_id == current_user.id, PlannedMeal.date >= start_str)
        .all()
    )

    by_date = {}
    for i in range(days):
        d = (start_dt + timedelta(days=i)).strftime("%Y-%m-%d")
        by_date[d] = {
            "date": d,
            "label": (start_dt + timedelta(days=i)).strftime("%d %b"),
            "calories_consumed": 0,
            "calories_burned": 0,
            "calorie_balance": 0,
            "protein_g": 0.0,
            "carbs_g": 0.0,
            "fats_g": 0.0,
            "fiber_g": 0.0,
            "water_ml": 0,
            "consistency_pct": 0,
            "planned_total": 0,
            "planned_eaten": 0,
        }

    for l in meal_logs:
        if l.date in by_date:
            row = by_date[l.date]
            row["calories_consumed"] += round(l.calories)
            row["protein_g"] = round(row["protein_g"] + l.protein_g, 1)
            row["carbs_g"] = round(row["carbs_g"] + l.carbs_g, 1)
            row["fats_g"] = round(row["fats_g"] + l.fats_g, 1)
            row["fiber_g"] = round(row["fiber_g"] + (l.fiber_g or 0.0), 1)

    for w in water_logs:
        if w.date in by_date:
            by_date[w.date]["water_ml"] = max(0, by_date[w.date]["water_ml"] + w.amount_ml)

    for dl in daily_logs:
        if dl.date in by_date:
            by_date[dl.date]["calories_burned"] = max(by_date[dl.date]["calories_burned"], dl.calories_burned or 0)
            if by_date[dl.date]["water_ml"] == 0 and (dl.water_ml or 0) > 0:
                by_date[dl.date]["water_ml"] = dl.water_ml

    for pm in planned_meals:
        if pm.date in by_date:
            by_date[pm.date]["planned_total"] += 1
            if pm.status == "eaten":
                by_date[pm.date]["planned_eaten"] += 1

    today_str = today_local_str()
    has_any_water = db.query(WaterLog.id).filter(WaterLog.user_id == current_user.id).first() is not None
    if today_str in by_date:
        by_date[today_str]["calories_burned"] = max(by_date[today_str]["calories_burned"], current_user.calories_burned or 0)
        if by_date[today_str]["water_ml"] == 0 and not has_any_water:
            by_date[today_str]["water_ml"] = current_user.water_ml or 0

    targets = compute_nutrition_targets(current_user)
    water_target = current_user.water_target or targets["water_target_ml"]
    for d, row in by_date.items():
        row["calorie_balance"] = row["calories_consumed"] - row["calories_burned"]
        row["calorie_target"] = targets["daily_calories"]
        row["protein_target_g"] = targets["protein_g"]
        row["carbs_target_g"] = targets["carbs_g"]
        row["fats_target_g"] = targets["fats_g"]
        row["fiber_target_g"] = targets["fiber_g"]
        row["water_target_ml"] = water_target
        if row["planned_total"] > 0:
            row["consistency_pct"] = round((row["planned_eaten"] / row["planned_total"]) * 100)

    weight_series = [
        {"date": wl.date, "label": wl.date[5:], "weight_kg": round(wl.weight_kg, 1)}
        for wl in weight_logs
    ]
    if not weight_series:
        weight_series = [{"date": today_str, "label": today_str[5:], "weight_kg": round(current_user.weight, 1)}]

    series_vals = list(by_date.values())
    active_days = [r for r in series_vals if r["calories_consumed"] > 0]
    denom = max(1, len(active_days))
    summary = {
        "logged_days": len(active_days),
        "avg_calories": round(sum(r["calories_consumed"] for r in active_days) / denom) if active_days else 0,
        "avg_protein_g": round(sum(r["protein_g"] for r in active_days) / denom, 1) if active_days else 0.0,
        "avg_carbs_g": round(sum(r["carbs_g"] for r in active_days) / denom, 1) if active_days else 0.0,
        "avg_fats_g": round(sum(r["fats_g"] for r in active_days) / denom, 1) if active_days else 0.0,
        "avg_fiber_g": round(sum(r["fiber_g"] for r in active_days) / denom, 1) if active_days else 0.0,
        "avg_water_ml": round(sum(r["water_ml"] for r in series_vals) / max(1, len(series_vals))),
    }

    return {
        "days": days,
        "targets": {**targets, "water_target_ml": water_target},
        "summary": summary,
        "daily_series": series_vals,
        "weight_series": weight_series,
        "meal_history": [
            {
                "id": l.id,
                "food_name": l.food_name,
                "meal_slot": l.meal_slot,
                "date": l.date,
                "portion_multiplier": l.portion_multiplier,
                "calories": round(l.calories),
                "protein_g": round(l.protein_g, 1),
                "carbs_g": round(l.carbs_g, 1),
                "fats_g": round(l.fats_g, 1),
                "fiber_g": round(l.fiber_g or 0.0, 1),
                "logged_at": l.logged_at.isoformat() if l.logged_at else None,
            }
            for l in reversed(meal_logs[-30:])
        ],
    }


@router.get("/grocery-list")
def get_grocery_list(
    start_date: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    monday_str = get_monday_of_week(start_date)
    plan, planned_meals = generate_weekly_plan_for_user(db, current_user, monday_str, force_regenerate=False)
    food_map = {f.id: f for f in db.query(FoodItem).all()}
    checked_rows = (
        db.query(GroceryCheckItem)
        .filter(
            GroceryCheckItem.user_id == current_user.id,
            GroceryCheckItem.week_start_date == monday_str,
            GroceryCheckItem.is_purchased == True,  # noqa: E712
        )
        .all()
    )
    checked_keys = {r.ingredient_key for r in checked_rows}
    payload = build_weekly_grocery_list(planned_meals, food_map, checked_keys)
    return {"week_start_date": monday_str, **payload}


@router.post("/grocery-list/toggle")
def toggle_grocery_item(
    data: GroceryToggleRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    monday_str = get_monday_of_week(data.week_start_date)
    key = data.ingredient_key.strip().lower()
    existing = (
        db.query(GroceryCheckItem)
        .filter(
            GroceryCheckItem.user_id == current_user.id,
            GroceryCheckItem.week_start_date == monday_str,
            GroceryCheckItem.ingredient_key == key,
        )
        .first()
    )
    if existing:
        existing.is_purchased = bool(data.is_purchased)
        existing.category = data.category
    else:
        db.add(
            GroceryCheckItem(
                user_id=current_user.id,
                week_start_date=monday_str,
                ingredient_key=key,
                category=data.category,
                is_purchased=bool(data.is_purchased),
            )
        )
    db.commit()
    return {
        "week_start_date": monday_str,
        "ingredient_key": key,
        "is_purchased": bool(data.is_purchased),
    }


@router.post("/grocery-list/clear")
def clear_grocery_checked(
    data: GroceryBulkClearRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    monday_str = get_monday_of_week(data.week_start_date)
    db.query(GroceryCheckItem).filter(
        GroceryCheckItem.user_id == current_user.id,
        GroceryCheckItem.week_start_date == monday_str,
    ).delete()
    db.commit()
    return {"status": "cleared", "week_start_date": monday_str}


@router.post("/assistant")
def ask_diet_assistant(
    query: AssistantQuery,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return answer_nutrition_assistant(db, current_user, query.question, query.date)


@router.post("/weight")
def record_weight(
    data: WeightLogCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    target_date = data.date or today_local_str()
    current_user.weight = round(data.weight_kg, 1)
    existing = (
        db.query(WeightLog)
        .filter(WeightLog.user_id == current_user.id, WeightLog.date == target_date)
        .first()
    )
    if existing:
        existing.weight_kg = current_user.weight
    else:
        db.add(WeightLog(user_id=current_user.id, date=target_date, weight_kg=current_user.weight))
    db.commit()
    return {"weight_kg": current_user.weight, "date": target_date}


@router.post("/reminders/quick")
def create_meal_reminder(
    data: QuickMealReminderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gs = get_or_create_global_settings(db, current_user.id)
    slot = canonicalize_meal_slot(data.meal_slot)
    reminder = WorkoutReminder(
        user_id=current_user.id,
        title=data.title,
        description=f"Smart Diet Reminder for {slot}",
        workout_category="Meal",
        target_workout_id=None,
        scheduled_time=data.scheduled_time,
        timezone=gs.timezone or "Asia/Kolkata",
        timezone_offset_minutes=gs.timezone_offset_minutes or 330,
        repeat_days=data.repeat_days,
        frequency="custom",
        sound_preference=gs.default_sound or "energetic_chime",
        voice_enabled=True,
        language=data.language or "en",
        vibration_enabled=True,
        snooze_minutes=10,
        repeat_interval_minutes=0,
        max_repeats=2,
        custom_message=f"Nutrition Time ({slot}): {data.title}",
        is_enabled=True,
        respect_rest_days=False,
    )
    db.add(reminder)
    db.flush()
    reminder.next_trigger_at = compute_next_trigger_utc(reminder, gs)
    db.commit()
    db.refresh(reminder)
    return {"status": "created", "id": reminder.id, "scheduled_time": reminder.scheduled_time, "title": reminder.title}


# === ADMIN FOOD MANAGEMENT ENDPOINTS ===

@router.post("/admin/foods/upload")
async def admin_upload_food_image(
    file: UploadFile = File(...),
    admin_user: User = Depends(require_admin),
):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"):
        raise HTTPException(status_code=400, detail="Only .jpg, .jpeg, .png, or .webp images are allowed")
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    safe_name = f"food_{uuid.uuid4().hex[:12]}{ext}"
    dest = os.path.join(UPLOAD_DIR, safe_name)
    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image size must be under 5 MB")
    with open(dest, "wb") as f:
        f.write(content)
    return {"image_url": f"/uploads/foods/{safe_name}"}


@router.post("/admin/foods")
def admin_create_food(
    data: AdminFoodUpsert,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    food = FoodItem(**data.model_dump(), is_estimated=True)
    db.add(food)
    db.commit()
    db.refresh(food)
    return serialize_food(food)


@router.put("/admin/foods/{food_id}")
def admin_update_food(
    food_id: int,
    data: AdminFoodUpsert,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    food = db.query(FoodItem).filter(FoodItem.id == food_id).first()
    if not food:
        raise HTTPException(status_code=404, detail="Food not found")
    for k, v in data.model_dump().items():
        setattr(food, k, v)
    db.commit()
    db.refresh(food)
    return serialize_food(food)


@router.delete("/admin/foods/{food_id}")
def admin_delete_food(
    food_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    food = db.query(FoodItem).filter(FoodItem.id == food_id).first()
    if not food:
        raise HTTPException(status_code=404, detail="Food not found")
    in_use = db.query(PlannedMeal).filter(PlannedMeal.food_id == food_id).first()
    if in_use:
        # Remove dependent planned meals cleanly before deleting food
        db.query(PlannedMeal).filter(PlannedMeal.food_id == food_id).delete()
    db.delete(food)
    db.commit()
    return {"status": "deleted", "id": food_id}


@router.get("/admin/plans")
def admin_list_diet_plans(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    plans = db.query(WeeklyDietPlan).order_by(WeeklyDietPlan.id.desc()).limit(30).all()
    return {
        "plans": [
            {
                "id": p.id,
                "user_id": p.user_id,
                "week_start_date": p.week_start_date,
                "fitness_goal": p.fitness_goal,
                "diet_preference": p.diet_preference,
                "daily_calorie_target": p.daily_calorie_target,
                "protein_target_g": p.protein_target_g,
                "carbs_target_g": p.carbs_target_g,
                "fats_target_g": p.fats_target_g,
                "strategy_summary": p.strategy_summary,
            }
            for p in plans
        ]
    }


@router.put("/admin/plans/{plan_id}")
def admin_update_diet_plan(
    plan_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    plan = db.query(WeeklyDietPlan).filter(WeeklyDietPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Diet plan not found")
    for field in ("fitness_goal", "diet_preference", "daily_calorie_target", "protein_target_g", "carbs_target_g", "fats_target_g", "strategy_summary"):
        if field in payload and payload[field] is not None:
            setattr(plan, field, payload[field])
    db.commit()
    db.refresh(plan)
    return {"status": "updated", "id": plan.id, "fitness_goal": plan.fitness_goal, "daily_calorie_target": plan.daily_calorie_target}
