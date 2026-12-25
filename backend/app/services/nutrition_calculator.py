"""Centralized Nutrition Calculation Engine.

Single source of truth used by:
- AI Camera Food Recognition
- AI Diet Planner & Basket-Based Meal Selection
- Manual Food Entry & Nutrition Calculator
- Dashboard & Progress Analytics

All values derived from IFCT 2017 / USDA estimates are explicitly flagged as estimated.
"""

from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session
from app.models.diet import FoodItem, MealConsumptionLog
from app.models.user import User
from app.services.diet_engine import compute_nutrition_targets, today_local_str

# Reference adult daily values (ICMR / USDA general estimates — clearly labeled as estimates)
MICRONUTRIENT_RDA = {
    "fiber_g": {"label": "Fiber", "unit": "g", "target": 30.0},
    "sugar_g": {"label": "Sugar (max)", "unit": "g", "target": 35.0, "is_limit": True},
    "sodium_mg": {"label": "Sodium (max)", "unit": "mg", "target": 2300.0, "is_limit": True},
    "potassium_mg": {"label": "Potassium", "unit": "mg", "target": 3500.0},
    "calcium_mg": {"label": "Calcium", "unit": "mg", "target": 1000.0},
    "iron_mg": {"label": "Iron", "unit": "mg", "target": 18.0},
    "vitamin_c_mg": {"label": "Vitamin C", "unit": "mg", "target": 90.0},
    "vitamin_d_mcg": {"label": "Vitamin D", "unit": "mcg", "target": 15.0},
    "vitamin_a_mcg": {"label": "Vitamin A", "unit": "mcg", "target": 900.0},
}

NUTRIENT_KEYS = [
    "calories",
    "protein_g",
    "carbs_g",
    "fats_g",
    "fiber_g",
    "sugar_g",
    "sodium_mg",
    "potassium_mg",
    "calcium_mg",
    "iron_mg",
    "vitamin_c_mg",
    "vitamin_d_mcg",
    "vitamin_a_mcg",
]

CORE_MEAL_SLOTS = ["Breakfast", "Lunch", "Dinner", "Snack"]


def canonicalize_meal_slot(slot: Optional[str]) -> str:
    s = (slot or "Snack").strip()
    low = s.lower()
    if low == "breakfast":
        return "Breakfast"
    if low == "lunch":
        return "Lunch"
    if low == "dinner":
        return "Dinner"
    if low in ("snacks", "snack", "mid-morning", "evening", "pre-workout", "post-workout", "bedtime"):
        return "Snack"
    return s


def empty_totals() -> Dict[str, float]:
    return {k: 0.0 for k in NUTRIENT_KEYS}


def round_totals(totals: Dict[str, float]) -> Dict[str, float]:
    return {
        "calories": round(totals.get("calories", 0.0)),
        "protein_g": round(totals.get("protein_g", 0.0), 1),
        "carbs_g": round(totals.get("carbs_g", 0.0), 1),
        "fats_g": round(totals.get("fats_g", 0.0), 1),
        "fiber_g": round(totals.get("fiber_g", 0.0), 1),
        "sugar_g": round(totals.get("sugar_g", 0.0), 1),
        "sodium_mg": round(totals.get("sodium_mg", 0.0), 0),
        "potassium_mg": round(totals.get("potassium_mg", 0.0), 0),
        "calcium_mg": round(totals.get("calcium_mg", 0.0), 0),
        "iron_mg": round(totals.get("iron_mg", 0.0), 2),
        "vitamin_c_mg": round(totals.get("vitamin_c_mg", 0.0), 1),
        "vitamin_d_mcg": round(totals.get("vitamin_d_mcg", 0.0), 2),
        "vitamin_a_mcg": round(totals.get("vitamin_a_mcg", 0.0), 0),
    }


def add_into(totals: Dict[str, float], item: Dict[str, float]) -> None:
    for k in NUTRIENT_KEYS:
        totals[k] = float(totals.get(k, 0.0)) + float(item.get(k, 0.0) or 0.0)


def compute_item_nutrition(
    food: Optional[FoodItem] = None,
    quantity_grams: Optional[float] = None,
    portion_multiplier: Optional[float] = None,
    custom_item: Optional[Dict] = None,
    meal_slot: str = "Lunch",
    source: str = "manual",
) -> Dict:
    """Scale a DB FoodItem or custom entry consistently by grams or portion multiplier."""
    if food is not None:
        base_grams = max(1.0, float(food.serving_grams or 100.0))
        if quantity_grams is not None and quantity_grams > 0:
            mult = float(quantity_grams) / base_grams
            eff_grams = float(quantity_grams)
        else:
            mult = float(portion_multiplier if portion_multiplier and portion_multiplier > 0 else 1.0)
            eff_grams = base_grams * mult

        mult = max(0.05, min(20.0, mult))
        raw = {
            "calories": float(food.calories or 0.0) * mult,
            "protein_g": float(food.protein_g or 0.0) * mult,
            "carbs_g": float(food.carbs_g or 0.0) * mult,
            "fats_g": float(food.fats_g or 0.0) * mult,
            "fiber_g": float(food.fiber_g or 0.0) * mult,
            "sugar_g": float(getattr(food, "sugar_g", 0.0) or 0.0) * mult,
            "sodium_mg": float(getattr(food, "sodium_mg", 0.0) or 0.0) * mult,
            "potassium_mg": float(getattr(food, "potassium_mg", 0.0) or 0.0) * mult,
            "calcium_mg": float(getattr(food, "calcium_mg", 0.0) or 0.0) * mult,
            "iron_mg": float(getattr(food, "iron_mg", 0.0) or 0.0) * mult,
            "vitamin_c_mg": float(getattr(food, "vitamin_c_mg", 0.0) or 0.0) * mult,
            "vitamin_d_mcg": float(getattr(food, "vitamin_d_mcg", 0.0) or 0.0) * mult,
            "vitamin_a_mcg": float(getattr(food, "vitamin_a_mcg", 0.0) or 0.0) * mult,
        }
        rounded = round_totals(raw)
        return {
            "food_id": food.id,
            "food_name": food.name,
            "image_url": food.image_url or "",
            "diet_type": food.diet_type,
            "cuisine": food.cuisine,
            "meal_slot": canonicalize_meal_slot(meal_slot),
            "serving_size": food.serving_size,
            "base_serving_grams": round(base_grams, 1),
            "quantity_grams": round(eff_grams, 1),
            "portion_multiplier": round(mult, 2),
            "estimated_cost_inr": round(float(food.estimated_cost_inr or 0.0) * mult),
            "is_estimated": bool(food.is_estimated),
            "nutrition_source": food.nutrition_source or "IFCT 2017 / USDA Standard Estimate",
            "source": source,
            **rounded,
        }

    # Custom user/vision item (when not yet matched in food_items DB)
    ci = custom_item or {}
    mult = float(portion_multiplier if portion_multiplier and portion_multiplier > 0 else 1.0)
    eff_grams = float(quantity_grams if quantity_grams and quantity_grams > 0 else ci.get("quantity_grams") or 100.0)
    if quantity_grams is not None and ci.get("base_serving_grams"):
        mult = float(quantity_grams) / max(1.0, float(ci["base_serving_grams"]))
    mult = max(0.05, min(20.0, mult))

    raw = {k: float(ci.get(k, 0.0) or 0.0) * mult for k in NUTRIENT_KEYS}
    rounded = round_totals(raw)
    return {
        "food_id": None,
        "food_name": (ci.get("food_name") or ci.get("name") or "Custom Food").strip()[:120],
        "image_url": ci.get("image_url") or "",
        "diet_type": ci.get("diet_type") or "Custom",
        "cuisine": ci.get("cuisine") or "Custom",
        "meal_slot": canonicalize_meal_slot(meal_slot),
        "serving_size": ci.get("serving_size") or f"{round(eff_grams)}g portion",
        "base_serving_grams": round(float(ci.get("base_serving_grams") or eff_grams), 1),
        "quantity_grams": round(eff_grams, 1),
        "portion_multiplier": round(mult, 2),
        "estimated_cost_inr": round(float(ci.get("estimated_cost_inr") or 0.0) * mult),
        "is_estimated": True,
        "nutrition_source": ci.get("nutrition_source") or "User / Estimate (not verified in DB)",
        "source": source,
        **rounded,
    }


def get_full_targets(user: User) -> Dict:
    base = compute_nutrition_targets(user)
    return {
        **base,
        "calories": base["daily_calories"],
        "sugar_g": MICRONUTRIENT_RDA["sugar_g"]["target"],
        "sodium_mg": MICRONUTRIENT_RDA["sodium_mg"]["target"],
        "potassium_mg": MICRONUTRIENT_RDA["potassium_mg"]["target"],
        "calcium_mg": MICRONUTRIENT_RDA["calcium_mg"]["target"],
        "iron_mg": MICRONUTRIENT_RDA["iron_mg"]["target"],
        "vitamin_c_mg": MICRONUTRIENT_RDA["vitamin_c_mg"]["target"],
        "vitamin_d_mcg": MICRONUTRIENT_RDA["vitamin_d_mcg"]["target"],
        "vitamin_a_mcg": MICRONUTRIENT_RDA["vitamin_a_mcg"]["target"],
    }


def compute_gap_summary(actual: Dict[str, float], targets: Dict[str, float]) -> Dict:
    gaps = {}
    for key in ["calories", "protein_g", "carbs_g", "fats_g", "fiber_g"]:
        tgt = float(targets.get(key) or targets.get("daily_calories" if key == "calories" else key) or 1.0)
        act = float(actual.get(key) or 0.0)
        pct = round((act / max(1.0, tgt)) * 100, 1)
        gaps[key] = {
            "actual": round(act, 1),
            "target": round(tgt, 1),
            "delta": round(act - tgt, 1),
            "remaining": round(max(0.0, tgt - act), 1),
            "percent": pct,
        }

    micronutrients = []
    for key, meta in MICRONUTRIENT_RDA.items():
        act = float(actual.get(key) or 0.0)
        tgt = float(targets.get(key) or meta["target"])
        micronutrients.append(
            {
                "key": key,
                "label": meta["label"],
                "unit": meta["unit"],
                "actual": round(act, 1 if meta["unit"] != "mcg" else 2),
                "target": round(tgt, 1),
                "percent": round((act / max(0.01, tgt)) * 100, 1),
                "is_limit": bool(meta.get("is_limit", False)),
                "is_estimated": True,
            }
        )
    return {"macros": gaps, "micronutrients": micronutrients}


def serialize_log_entry(log: MealConsumptionLog) -> Dict:
    return {
        "id": log.id,
        "food_id": log.food_id,
        "planned_meal_id": log.planned_meal_id,
        "food_name": log.food_name,
        "meal_slot": canonicalize_meal_slot(log.meal_slot),
        "raw_meal_slot": log.meal_slot,
        "date": log.date,
        "portion_multiplier": round(float(log.portion_multiplier or 1.0), 2),
        "quantity_grams": round(float(log.quantity_grams), 1) if log.quantity_grams is not None else None,
        "calories": round(float(log.calories or 0.0)),
        "protein_g": round(float(log.protein_g or 0.0), 1),
        "carbs_g": round(float(log.carbs_g or 0.0), 1),
        "fats_g": round(float(log.fats_g or 0.0), 1),
        "fiber_g": round(float(log.fiber_g or 0.0), 1),
        "sugar_g": round(float(getattr(log, "sugar_g", 0.0) or 0.0), 1),
        "sodium_mg": round(float(getattr(log, "sodium_mg", 0.0) or 0.0), 0),
        "potassium_mg": round(float(getattr(log, "potassium_mg", 0.0) or 0.0), 0),
        "calcium_mg": round(float(getattr(log, "calcium_mg", 0.0) or 0.0), 0),
        "iron_mg": round(float(getattr(log, "iron_mg", 0.0) or 0.0), 2),
        "vitamin_c_mg": round(float(getattr(log, "vitamin_c_mg", 0.0) or 0.0), 1),
        "vitamin_d_mcg": round(float(getattr(log, "vitamin_d_mcg", 0.0) or 0.0), 2),
        "vitamin_a_mcg": round(float(getattr(log, "vitamin_a_mcg", 0.0) or 0.0), 0),
        "estimated_cost_inr": round(float(log.estimated_cost_inr or 0.0)),
        "source": getattr(log, "source", None) or ("planned" if log.planned_meal_id else "manual"),
        "notes": getattr(log, "notes", None) or "",
        "logged_at": log.logged_at.isoformat() if log.logged_at else None,
    }


def get_daily_nutrition_report(db: Session, user: User, date_str: Optional[str] = None) -> Dict:
    target_date = date_str or today_local_str()
    targets = get_full_targets(user)
    logs = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == user.id, MealConsumptionLog.date == target_date)
        .order_by(MealConsumptionLog.logged_at.desc(), MealConsumptionLog.id.desc())
        .all()
    )

    daily_raw = empty_totals()
    meal_buckets: Dict[str, Dict] = {
        slot: {"meal_slot": slot, "items": [], "totals": empty_totals()}
        for slot in CORE_MEAL_SLOTS
    }
    source_counts = {"planned": 0, "manual": 0, "ai_camera": 0, "basket": 0}

    for log in logs:
        entry = serialize_log_entry(log)
        add_into(daily_raw, entry)
        slot = entry["meal_slot"]
        if slot not in meal_buckets:
            meal_buckets[slot] = {"meal_slot": slot, "items": [], "totals": empty_totals()}
        meal_buckets[slot]["items"].append(entry)
        add_into(meal_buckets[slot]["totals"], entry)
        src = entry["source"]
        source_counts[src] = source_counts.get(src, 0) + 1

    meal_summaries = [
        {
            "meal_slot": slot,
            "items": data["items"],
            "item_count": len(data["items"]),
            "totals": round_totals(data["totals"]),
            "target_share": get_slot_targets(targets, slot),
        }
        for slot, data in meal_buckets.items()
    ]

    daily_totals = round_totals(daily_raw)
    return {
        "date": target_date,
        "targets": targets,
        "totals": daily_totals,
        "gaps": compute_gap_summary(daily_totals, targets),
        "meals": meal_summaries,
        "source_counts": source_counts,
        "entry_count": len(logs),
        "disclaimer": (
            "Nutritional values are calculated centrally from IFCT 2017 / USDA standard estimates "
            "and user-adjusted portions. Actual values vary by ingredients, oil/ghee, and cooking method."
        ),
    }


def get_slot_targets(targets: Dict, meal_slot: str) -> Dict:
    slot = canonicalize_meal_slot(meal_slot)
    shares = {
        "Breakfast": 0.25,
        "Lunch": 0.32,
        "Dinner": 0.28,
        "Snack": 0.15,
    }
    ratio = shares.get(slot, 0.25)
    return {
        "calories": round(float(targets.get("daily_calories") or targets.get("calories") or 2000) * ratio),
        "protein_g": round(float(targets.get("protein_g") or 100) * ratio, 1),
        "carbs_g": round(float(targets.get("carbs_g") or 220) * ratio, 1),
        "fats_g": round(float(targets.get("fats_g") or 65) * ratio, 1),
        "fiber_g": round(float(targets.get("fiber_g") or 28) * ratio, 1),
        "share_pct": round(ratio * 100),
    }


def evaluate_basket_selection(
    slot_target: Dict,
    calculated_items: List[Dict],
    alternative_foods: List[FoodItem],
) -> Dict:
    """Evaluate whether a user-chosen meal basket fulfills the slot's targets and suggest adjustments."""
    totals_raw = empty_totals()
    for item in calculated_items:
        add_into(totals_raw, item)
    totals = round_totals(totals_raw)

    tgt_kcal = float(slot_target["calories"])
    tgt_protein = float(slot_target["protein_g"])
    kcal_diff = totals["calories"] - tgt_kcal
    prot_diff = totals["protein_g"] - tgt_protein
    kcal_ratio = totals["calories"] / max(1.0, tgt_kcal)
    prot_ratio = totals["protein_g"] / max(1.0, tgt_protein)

    if not calculated_items:
        status = "empty"
        summary = f"Select one or more meal options to hit roughly {round(tgt_kcal)} kcal and {round(tgt_protein)}g protein."
    elif 0.85 <= kcal_ratio <= 1.15 and prot_ratio >= 0.85:
        status = "on_target"
        summary = "Your selected meal basket closely satisfies both calorie and protein targets."
    elif kcal_ratio < 0.85 and prot_ratio < 0.85:
        status = "under_both"
        summary = f"Under target by {round(abs(kcal_diff))} kcal and {round(abs(prot_diff), 1)}g protein."
    elif prot_ratio < 0.85:
        status = "low_protein"
        summary = f"Calories are close, but protein is short by {round(abs(prot_diff), 1)}g."
    elif kcal_ratio > 1.15:
        status = "over_calories"
        summary = f"Over the meal calorie target by {round(kcal_diff)} kcal."
    else:
        status = "under_calories"
        summary = f"Under calorie target by {round(abs(kcal_diff))} kcal (protein looks solid!)."

    quantity_suggestions: List[str] = []
    if calculated_items and status in ("under_both", "under_calories", "over_calories"):
        ideal_mult = max(0.5, min(2.0, round((tgt_kcal / max(1.0, totals["calories"])) * 4) / 4))
        first = calculated_items[0]
        if abs(ideal_mult - 1.0) >= 0.2:
            if ideal_mult > 1.0:
                quantity_suggestions.append(
                    f"Increase portion sizes by ~{int(round((ideal_mult - 1) * 100))}% (for example, {first['food_name']} to ~{round(first['quantity_grams'] * ideal_mult)}g)."
                )
            else:
                quantity_suggestions.append(
                    f"Reduce portion sizes to ~{int(round(ideal_mult * 100))}% (for example, {first['food_name']} to ~{round(first['quantity_grams'] * ideal_mult)}g)."
                )

    if status in ("low_protein", "under_both") and alternative_foods:
        protein_picks = sorted(
            alternative_foods,
            key=lambda f: (float(f.protein_g or 0.0) / max(50.0, float(f.calories or 50.0))),
            reverse=True,
        )[:3]
        for pick in protein_picks:
            quantity_suggestions.append(
                f"Add or swap with {pick.name} ({round(float(pick.protein_g), 1)}g protein, {round(float(pick.calories))} kcal per {pick.serving_size})."
            )
    elif status == "over_calories" and alternative_foods:
        light_picks = sorted(alternative_foods, key=lambda f: float(f.calories or 999.0))[:2]
        for pick in light_picks:
            quantity_suggestions.append(
                f"Consider swapping a heavier item for {pick.name} ({round(float(pick.calories))} kcal, {round(float(pick.protein_g), 1)}g protein)."
            )

    return {
        "status": status,
        "summary": summary,
        "totals": totals,
        "target": slot_target,
        "calorie_diff": round(kcal_diff),
        "protein_diff_g": round(prot_diff, 1),
        "calorie_fulfillment_pct": round(kcal_ratio * 100),
        "protein_fulfillment_pct": round(prot_ratio * 100),
        "quantity_suggestions": quantity_suggestions,
    }


def get_nutrition_history(db: Session, user: User, days: int = 14) -> Dict:
    today = datetime.strptime(today_local_str(), "%Y-%m-%d")
    start_dt = today - timedelta(days=days - 1)
    start_str = start_dt.strftime("%Y-%m-%d")
    targets = get_full_targets(user)

    logs = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == user.id, MealConsumptionLog.date >= start_str)
        .order_by(MealConsumptionLog.date.asc(), MealConsumptionLog.logged_at.asc())
        .all()
    )

    by_date: Dict[str, Dict[str, float]] = {}
    for i in range(days):
        d = (start_dt + timedelta(days=i)).strftime("%Y-%m-%d")
        by_date[d] = empty_totals()

    for log in logs:
        if log.date in by_date:
            add_into(by_date[log.date], serialize_log_entry(log))

    series = []
    for d, raw in by_date.items():
        rounded = round_totals(raw)
        series.append(
            {
                "date": d,
                "label": datetime.strptime(d, "%Y-%m-%d").strftime("%d %b"),
                "calorie_target": targets["daily_calories"],
                "protein_target_g": targets["protein_g"],
                "fiber_target_g": targets["fiber_g"],
                **rounded,
            }
        )

    return {
        "days": days,
        "targets": targets,
        "series": series,
        "recent_logs": [serialize_log_entry(l) for l in reversed(logs[-30:])],
    }
