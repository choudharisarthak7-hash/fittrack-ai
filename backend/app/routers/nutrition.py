"""Unified Nutrition Calculator, AI Food Recognition & Basket-Based Diet API."""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.models.diet import FoodItem, MealConsumptionLog
from app.models.progress import DailyLog
from app.services.diet_engine import today_local_str, filter_compatible_foods, serialize_food
from app.services.nutrition_calculator import (
    CORE_MEAL_SLOTS,
    canonicalize_meal_slot,
    compute_item_nutrition,
    compute_gap_summary,
    empty_totals,
    add_into,
    round_totals,
    get_daily_nutrition_report,
    get_full_targets,
    get_slot_targets,
    get_nutrition_history,
    evaluate_basket_selection,
)
from app.services.food_recognition import get_vision_status, recognize_meal_from_image

router = APIRouter(prefix="/nutrition", tags=["Centralized Nutrition Calculator & Food Camera"])


class CustomNutritionPayload(BaseModel):
    food_name: str = Field(..., min_length=1, max_length=120)
    base_serving_grams: Optional[float] = Field(100.0, gt=0, le=5000)
    calories: float = Field(..., ge=0, le=10000)
    protein_g: float = Field(0.0, ge=0, le=1000)
    carbs_g: float = Field(0.0, ge=0, le=1500)
    fats_g: float = Field(0.0, ge=0, le=1000)
    fiber_g: float = Field(0.0, ge=0, le=500)
    sugar_g: float = Field(0.0, ge=0, le=1000)
    sodium_mg: float = Field(0.0, ge=0, le=20000)
    potassium_mg: float = Field(0.0, ge=0, le=20000)
    calcium_mg: float = Field(0.0, ge=0, le=10000)
    iron_mg: float = Field(0.0, ge=0, le=200)
    vitamin_c_mg: float = Field(0.0, ge=0, le=5000)
    vitamin_d_mcg: float = Field(0.0, ge=0, le=500)
    vitamin_a_mcg: float = Field(0.0, ge=0, le=10000)
    nutrition_source: Optional[str] = "Manual Custom Entry"


class NutritionLineItem(BaseModel):
    food_id: Optional[int] = None
    custom_item: Optional[CustomNutritionPayload] = None
    quantity_grams: Optional[float] = Field(None, gt=0, le=5000)
    portion_multiplier: Optional[float] = Field(None, gt=0, le=20)
    meal_slot: str = "Lunch"
    source: str = "manual"
    notes: Optional[str] = Field(None, max_length=255)


class NutritionCalculateRequest(BaseModel):
    items: List[NutritionLineItem] = Field(..., max_length=40)
    date: Optional[str] = None


class LogMealBatchRequest(BaseModel):
    items: List[NutritionLineItem] = Field(..., min_length=1, max_length=40)
    date: Optional[str] = None
    source: str = "manual"


class BasketEvaluateRequest(BaseModel):
    meal_slot: str = "Breakfast"
    date: Optional[str] = None
    items: List[NutritionLineItem] = Field(default_factory=list, max_length=20)


def _sync_daily_log_calories(db: Session, user_id: int, date_str: str) -> int:
    total = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == user_id, MealConsumptionLog.date == date_str)
        .all()
    )
    kcal = int(round(sum(float(x.calories or 0.0) for x in total)))
    dl = db.query(DailyLog).filter(DailyLog.user_id == user_id, DailyLog.date == date_str).first()
    if dl:
        dl.calories_consumed = kcal
    else:
        db.add(DailyLog(user_id=user_id, date=date_str, calories_consumed=kcal))
    return kcal


def _resolve_line_item(db: Session, line: NutritionLineItem, default_source: str = "manual"):
    food = None
    if line.food_id is not None:
        food = db.query(FoodItem).filter(FoodItem.id == line.food_id).first()
        if not food:
            raise HTTPException(status_code=404, detail=f"Food item #{line.food_id} not found")
    elif line.custom_item is None:
        raise HTTPException(status_code=400, detail="Each item requires either food_id or custom_item")

    eff_source = line.source if line.source in ("planned", "manual", "ai_camera", "basket") else default_source
    return compute_item_nutrition(
        food=food,
        quantity_grams=line.quantity_grams,
        portion_multiplier=line.portion_multiplier,
        custom_item=line.custom_item.model_dump() if line.custom_item else None,
        meal_slot=line.meal_slot,
        source=eff_source,
    )


@router.get("/recognition-status")
def recognition_status(current_user: User = Depends(get_current_user)):
    return get_vision_status()


@router.post("/recognize-food")
async def recognize_food(
    file: UploadFile = File(...),
    meal_slot: str = Form("Lunch"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    content = await file.read()
    if len(content) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image exceeds 8 MB size limit.")
    try:
        return await recognize_meal_from_image(db, content, meal_slot=canonicalize_meal_slot(meal_slot))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/calculate")
def calculate_nutrition(
    payload: NutritionCalculateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    date_str = payload.date or today_local_str()
    calculated = []
    totals_raw = empty_totals()
    by_meal = {slot: empty_totals() for slot in CORE_MEAL_SLOTS}

    for line in payload.items:
        item = _resolve_line_item(db, line)
        calculated.append(item)
        add_into(totals_raw, item)
        slot = item["meal_slot"]
        by_meal.setdefault(slot, empty_totals())
        add_into(by_meal[slot], item)

    totals = round_totals(totals_raw)
    targets = get_full_targets(current_user)
    return {
        "date": date_str,
        "items": calculated,
        "totals": totals,
        "by_meal": {k: round_totals(v) for k, v in by_meal.items()},
        "targets": targets,
        "gaps": compute_gap_summary(totals, targets),
        "is_estimated": True,
    }


@router.get("/daily")
def get_daily_nutrition(
    date: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_daily_nutrition_report(db, current_user, date_str=date)


@router.get("/history")
def nutrition_history(
    days: int = Query(14, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_nutrition_history(db, current_user, days=days)


@router.post("/log-meal")
def log_meal_batch(
    payload: LogMealBatchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    date_str = payload.date or today_local_str()
    batch_source = payload.source if payload.source in ("planned", "manual", "ai_camera", "basket") else "manual"
    created = []
    total_kcal = 0.0

    for line in payload.items:
        item = _resolve_line_item(db, line, default_source=batch_source)
        entry = MealConsumptionLog(
            user_id=current_user.id,
            food_id=item["food_id"],
            food_name=item["food_name"],
            meal_slot=item["meal_slot"],
            date=date_str,
            portion_multiplier=item["portion_multiplier"],
            quantity_grams=item["quantity_grams"],
            calories=item["calories"],
            protein_g=item["protein_g"],
            carbs_g=item["carbs_g"],
            fats_g=item["fats_g"],
            fiber_g=item["fiber_g"],
            sugar_g=item["sugar_g"],
            sodium_mg=item["sodium_mg"],
            potassium_mg=item["potassium_mg"],
            calcium_mg=item["calcium_mg"],
            iron_mg=item["iron_mg"],
            vitamin_c_mg=item["vitamin_c_mg"],
            vitamin_d_mcg=item["vitamin_d_mcg"],
            vitamin_a_mcg=item["vitamin_a_mcg"],
            estimated_cost_inr=item["estimated_cost_inr"],
            source=item["source"],
            notes=(line.notes or "").strip()[:255] or None,
        )
        db.add(entry)
        created.append(item)
        total_kcal += float(item["calories"])

    current_user.xp = int(current_user.xp or 0) + min(25, max(5, len(created) * 5))
    db.flush()
    daily_calories = _sync_daily_log_calories(db, current_user.id, date_str)
    db.commit()

    return {
        "status": "logged",
        "date": date_str,
        "count": len(created),
        "logged_calories": round(total_kcal),
        "daily_calories_consumed": daily_calories,
        "items": created,
    }


@router.delete("/logs/{log_id}")
def delete_meal_log(
    log_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    log = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.id == log_id, MealConsumptionLog.user_id == current_user.id)
        .first()
    )
    if not log:
        raise HTTPException(status_code=404, detail="Meal log entry not found")
    date_str = log.date
    db.delete(log)
    db.flush()
    daily_calories = _sync_daily_log_calories(db, current_user.id, date_str)
    db.commit()
    return {"deleted": True, "id": log_id, "date": date_str, "daily_calories_consumed": daily_calories}


@router.get("/basket-options")
def get_basket_options(
    meal_slot: str = Query("Breakfast"),
    date: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    slot = canonicalize_meal_slot(meal_slot)
    targets = get_full_targets(current_user)
    slot_target = get_slot_targets(targets, slot)

    all_foods = db.query(FoodItem).order_by(FoodItem.name.asc()).all()
    compatible = filter_compatible_foods(all_foods, current_user)
    no_compatible_warning = None
    if not compatible:
        no_compatible_warning = (
            "No catalog foods matched all of your active dietary restrictions and allergies. "
            "Adjust your restrictions in Profile or add custom items manually."
        )

    def matches_slot(food: FoodItem) -> bool:
        tags = {t.lower() for t in (food.meal_slot_tags or [food.category])}
        if slot.lower() in tags:
            return True
        if slot == "Snack" and any(t in tags for t in ("snacks", "mid-morning", "evening", "pre-workout", "post-workout")):
            return True
        return False

    slot_foods = [f for f in compatible if matches_slot(f)]
    if len(slot_foods) < 6:
        extras = [f for f in compatible if f not in slot_foods]
        slot_foods.extend(extras[: max(0, 12 - len(slot_foods))])

    # Rank options closest to target slot calories & protein density
    ranked = sorted(
        slot_foods,
        key=lambda f: (
            abs(float(f.calories) - slot_target["calories"]) / 40.0
            - float(f.protein_g) * 0.45
        ),
    )

    options = []
    for f in ranked[:14]:
        item = compute_item_nutrition(food=f, portion_multiplier=1.0, meal_slot=slot, source="basket")
        item["goal_tags"] = f.goal_tags or []
        item["allergens"] = f.allergens or []
        item["prep_time_min"] = f.prep_time_min
        options.append(item)

    return {
        "date": date or today_local_str(),
        "meal_slot": slot,
        "slot_target": slot_target,
        "daily_targets": targets,
        "options": options,
        "warning": no_compatible_warning,
        "all_slots": CORE_MEAL_SLOTS,
    }


@router.post("/basket-evaluate")
def evaluate_basket(
    payload: BasketEvaluateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    slot = canonicalize_meal_slot(payload.meal_slot)
    targets = get_full_targets(current_user)
    slot_target = get_slot_targets(targets, slot)

    selected_items = [_resolve_line_item(db, line, default_source="basket") for line in payload.items]
    selected_ids = {i["food_id"] for i in selected_items if i["food_id"]}

    compatible = filter_compatible_foods(db.query(FoodItem).all(), current_user)
    alternatives = [f for f in compatible if f.id not in selected_ids]

    return evaluate_basket_selection(slot_target, selected_items, alternatives)
