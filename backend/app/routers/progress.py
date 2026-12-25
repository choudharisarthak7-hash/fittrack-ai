from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime, timedelta, timezone

from app.db.session import get_db
from app.models.user import User
from app.models.workout import WorkoutHistory
from app.models.progress import DailyLog, HealthMetricLog
from app.models.diet import WaterLog, MealConsumptionLog, FoodItem
from app.models.wearable import WearableMetricPoint
from app.models.reminder import WorkoutReminder
from app.schemas.schemas import WaterLogCreate, SleepLogCreate, CalorieLogCreate
from app.schemas.diet import WaterTargetUpdate
from app.services.diet_engine import (
    today_local_str,
    get_monday_of_week,
    generate_weekly_plan_for_user,
    serialize_planned_meal,
)
from app.services.nutrition_calculator import get_full_targets, get_daily_nutrition_report
from app.services.workout_catalog import build_personalized_program
from app.core.deps import get_current_user
from app.routers.auth import calculate_bmi_info

router = APIRouter(prefix="/progress", tags=["Progress & Dashboard"])

HEALTH_METRIC_RULES = {
    "heart_rate": {"unit": "bpm", "min": 25.0, "max": 240.0, "label": "Heart Rate"},
    "spo2": {"unit": "%", "min": 50.0, "max": 100.0, "label": "Blood Oxygen (SpO2)"},
    "sleep": {"unit": "hrs", "min": 0.0, "max": 24.0, "label": "Sleep Duration"},
    "steps": {"unit": "steps", "min": 0.0, "max": 200000.0, "label": "Daily Steps"},
    "water": {"unit": "ml", "min": 0.0, "max": 15000.0, "label": "Water Intake"},
    "calories_burned": {"unit": "kcal", "min": 0.0, "max": 20000.0, "label": "Calories Burned"},
    "calories_consumed": {"unit": "kcal", "min": 0.0, "max": 25000.0, "label": "Calories Consumed"},
}

ALLOWED_PROVENANCE = {"live", "synchronized", "manual", "estimated"}


class HealthMetricCreate(BaseModel):
    metric_type: str
    value: float
    date: Optional[str] = None
    provenance: str = "manual"
    source_name: str = Field("Manual Entry", max_length=80)
    notes: Optional[str] = Field(None, max_length=255)


def _latest_health_snapshot(db: Session, user: User, today_str: str) -> dict:
    """Return honest latest health metrics with explicit provenance (NEVER fabricates missing sensor readings)."""
    metrics_rows = (
        db.query(HealthMetricLog)
        .filter(HealthMetricLog.user_id == user.id)
        .order_by(HealthMetricLog.recorded_at.desc(), HealthMetricLog.id.desc())
        .limit(200)
        .all()
    )
    latest_by_type = {}
    for row in metrics_rows:
        if row.metric_type not in latest_by_type:
            latest_by_type[row.metric_type] = row

    # Check real wearable metric points (prioritize live/synced wearable readings over manual if newer)
    latest_hr_wearable = (
        db.query(WearableMetricPoint)
        .filter(WearableMetricPoint.user_id == user.id, WearableMetricPoint.heart_rate_bpm.isnot(None))
        .order_by(WearableMetricPoint.recorded_epoch_ms.desc())
        .first()
    )
    latest_spo2_wearable = (
        db.query(WearableMetricPoint)
        .filter(WearableMetricPoint.user_id == user.id, WearableMetricPoint.spo2_pct.isnot(None))
        .order_by(WearableMetricPoint.recorded_epoch_ms.desc())
        .first()
    )
    latest_steps_wearable = (
        db.query(WearableMetricPoint)
        .filter(WearableMetricPoint.user_id == user.id, WearableMetricPoint.steps.isnot(None))
        .order_by(WearableMetricPoint.recorded_epoch_ms.desc())
        .first()
    )

    def pack(mtype: str, unit: str, wearable_val=None, wearable_prov=None, wearable_src=None, wearable_ts=None):
        manual = latest_by_type.get(mtype)
        if wearable_val is not None:
            return {
                "value": wearable_val,
                "unit": unit,
                "provenance": wearable_prov or "synchronized",
                "source_name": wearable_src or "Connected Wearable",
                "recorded_at": wearable_ts,
                "date": today_str,
            }
        if manual is not None:
            return {
                "value": round(manual.value, 1) if mtype in ("sleep", "spo2") else round(manual.value),
                "unit": manual.unit or unit,
                "provenance": manual.provenance or "manual",
                "source_name": manual.source_name or "Manual Entry",
                "recorded_at": manual.recorded_at.isoformat() if manual.recorded_at else None,
                "date": manual.date,
            }
        return {
            "value": None,
            "unit": unit,
            "provenance": None,
            "source_name": None,
            "recorded_at": None,
            "date": None,
        }

    # Today's burned calories from real DailyLog or WorkoutHistory
    today_dl = db.query(DailyLog).filter(DailyLog.user_id == user.id, DailyLog.date == today_str).first()
    burned_today = int(today_dl.calories_burned) if (today_dl and today_dl.calories_burned) else 0
    water_today = int(today_dl.water_ml) if (today_dl and today_dl.water_ml) else int(
        sum(
            w.amount_ml
            for w in db.query(WaterLog).filter(WaterLog.user_id == user.id, WaterLog.date == today_str).all()
        )
    )

    hr_snap = pack(
        "heart_rate",
        "bpm",
        wearable_val=latest_hr_wearable.heart_rate_bpm if latest_hr_wearable else None,
        wearable_prov="live" if (latest_hr_wearable and latest_hr_wearable.freshness == "live") else "synchronized",
        wearable_src=latest_hr_wearable.data_source if latest_hr_wearable else None,
        wearable_ts=latest_hr_wearable.recorded_at if latest_hr_wearable else None,
    )
    spo2_snap = pack(
        "spo2",
        "%",
        wearable_val=latest_spo2_wearable.spo2_pct if latest_spo2_wearable else None,
        wearable_prov="live" if (latest_spo2_wearable and latest_spo2_wearable.freshness == "live") else "synchronized",
        wearable_src=latest_spo2_wearable.data_source if latest_spo2_wearable else None,
        wearable_ts=latest_spo2_wearable.recorded_at if latest_spo2_wearable else None,
    )
    steps_snap = pack(
        "steps",
        "steps",
        wearable_val=latest_steps_wearable.steps if latest_steps_wearable else None,
        wearable_prov="live" if (latest_steps_wearable and latest_steps_wearable.freshness == "live") else "synchronized",
        wearable_src=latest_steps_wearable.data_source if latest_steps_wearable else None,
        wearable_ts=latest_steps_wearable.recorded_at if latest_steps_wearable else None,
    )
    sleep_snap = pack("sleep", "hrs")

    return {
        "heart_rate": hr_snap,
        "spo2": spo2_snap,
        "sleep": sleep_snap,
        "steps": steps_snap,
        "water": {
            "value": water_today,
            "unit": "ml",
            "target": int(user.water_target or 3000),
            "provenance": "manual" if water_today > 0 else None,
            "source_name": "Hydration Log" if water_today > 0 else None,
            "date": today_str,
        },
        "calories_burned": {
            "value": burned_today,
            "unit": "kcal",
            "target": int(user.calorie_target or 500),
            "provenance": "estimated" if burned_today > 0 else None,
            "source_name": "Workout & Activity Log" if burned_today > 0 else None,
            "date": today_str,
        },
    }


@router.get("/summary")
def get_dashboard_summary(
    days: int = Query(7, ge=7, le=90),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bmi, category = calculate_bmi_info(current_user.height, current_user.weight)

    user_dict = current_user.__dict__.copy()
    user_dict.pop("_sa_instance_state", None)
    user_dict.pop("hashed_password", None)
    user_dict["bmi"] = bmi
    user_dict["bmi_category"] = category
    if user_dict.get("allergies") is None:
        user_dict["allergies"] = []

    ist = timezone(timedelta(hours=5, minutes=30))
    today_dt = datetime.now(ist)
    today_str = today_dt.strftime("%Y-%m-%d")
    start_dt = today_dt - timedelta(days=days - 1)
    start_str = start_dt.strftime("%Y-%m-%d")
    cutoff_utc = datetime.now(timezone.utc) - timedelta(days=days)

    recent_workouts = (
        db.query(WorkoutHistory)
        .filter(WorkoutHistory.user_id == current_user.id)
        .order_by(WorkoutHistory.created_at.desc())
        .limit(12)
        .all()
    )

    all_range_workouts = (
        db.query(WorkoutHistory)
        .filter(WorkoutHistory.user_id == current_user.id, WorkoutHistory.created_at >= cutoff_utc)
        .all()
    )
    meal_logs = (
        db.query(MealConsumptionLog)
        .filter(MealConsumptionLog.user_id == current_user.id, MealConsumptionLog.date >= start_str)
        .order_by(MealConsumptionLog.logged_at.desc())
        .all()
    )
    water_logs = (
        db.query(WaterLog)
        .filter(WaterLog.user_id == current_user.id, WaterLog.date >= start_str)
        .all()
    )
    health_logs = (
        db.query(HealthMetricLog)
        .filter(HealthMetricLog.user_id == current_user.id, HealthMetricLog.date >= start_str)
        .order_by(HealthMetricLog.recorded_at.asc())
        .all()
    )

    # Real aggregated series across requested window (7/14/30/90 days)
    weekly_map = {}
    for i in range(days):
        d = start_dt + timedelta(days=i)
        d_str = d.strftime("%Y-%m-%d")
        weekly_map[d_str] = {
            "date": d_str,
            "day": d.strftime("%a") if days <= 7 else d.strftime("%d %b"),
            "calories": 0,
            "reps": 0,
            "workouts_count": 0,
            "calories_consumed": 0,
            "protein_g": 0.0,
            "fiber_g": 0.0,
            "water_ml": 0,
            "steps": 0,
            "sleep_hrs": None,
            "heart_rate": None,
            "spo2": None,
            "isToday": d_str == today_str,
        }

    for w in all_range_workouts:
        if not w.created_at:
            continue
        w_dt = w.created_at if w.created_at.tzinfo else w.created_at.replace(tzinfo=timezone.utc)
        d_str = w_dt.astimezone(ist).strftime("%Y-%m-%d")
        if d_str in weekly_map:
            weekly_map[d_str]["calories"] += int(w.calories_burned or 0)
            weekly_map[d_str]["reps"] += int(w.total_reps or 0)
            weekly_map[d_str]["workouts_count"] += 1

    for ml in meal_logs:
        if ml.date in weekly_map:
            weekly_map[ml.date]["calories_consumed"] += round(float(ml.calories or 0.0))
            weekly_map[ml.date]["protein_g"] = round(weekly_map[ml.date]["protein_g"] + float(ml.protein_g or 0.0), 1)
            weekly_map[ml.date]["fiber_g"] = round(weekly_map[ml.date]["fiber_g"] + float(ml.fiber_g or 0.0), 1)

    for wl in water_logs:
        if wl.date in weekly_map:
            weekly_map[wl.date]["water_ml"] = max(0, weekly_map[wl.date]["water_ml"] + int(wl.amount_ml or 0))

    for hl in health_logs:
        if hl.date not in weekly_map:
            continue
        if hl.metric_type == "steps":
            weekly_map[hl.date]["steps"] = max(weekly_map[hl.date]["steps"], int(hl.value or 0))
        elif hl.metric_type == "sleep":
            weekly_map[hl.date]["sleep_hrs"] = round(float(hl.value), 1)
        elif hl.metric_type == "heart_rate":
            weekly_map[hl.date]["heart_rate"] = round(float(hl.value))
        elif hl.metric_type == "spo2":
            weekly_map[hl.date]["spo2"] = round(float(hl.value), 1)
        elif hl.metric_type == "calories_burned":
            # Only add manual burned logs not already tracked by AI Workout Tracker
            if hl.source_name != "AI Workout Tracker":
                weekly_map[hl.date]["calories"] += int(round(hl.value or 0))

    weekly_progress = list(weekly_map.values())

    # Synchronized personalized Workout & centralized Nutrition summary
    program = build_personalized_program(db, current_user)
    targets = get_full_targets(current_user)
    daily_nut = get_daily_nutrition_report(db, current_user, date_str=today_str)

    monday_str = get_monday_of_week(today_str)
    plan, planned_meals = generate_weekly_plan_for_user(db, current_user, monday_str, force_regenerate=False)
    food_map = {f.id: f for f in db.query(FoodItem).all()}
    today_meals = [
        serialize_planned_meal(pm, food_map[pm.food_id], set())
        for pm in planned_meals
        if pm.date == today_str and pm.food_id in food_map
    ]

    meals_eaten_today = sum(1 for m in today_meals if m["status"] == "eaten")
    meals_completion_pct = round((meals_eaten_today / len(today_meals)) * 100) if today_meals else 0

    goal = targets["goal"]
    if goal == "Weight Loss":
        recs = [
            f"Target {targets['daily_calories']} kcal/day with {targets['protein_g']}g protein to protect lean muscle during fat loss.",
            f"Today's focus: {program['today_focus']} ({program['duration']}) paired with high-fiber Indian meals.",
            f"Hydration goal: {targets['water_target_ml']} ml/day to support metabolism and workout stamina.",
        ]
    elif goal == "Weight Gain":
        recs = [
            f"Maintain a steady caloric surplus at {targets['daily_calories']} kcal/day and {targets['protein_g']}g protein.",
            f"Today's focus: {program['today_focus']} — prioritize controlled eccentric reps and full recovery.",
            "Include bedtime milk/nuts or calorie-dense staples like Poha, Thalipeeth & Varan-Bhaat.",
        ]
    elif goal == "Muscle Building":
        recs = [
            f"Hit {targets['protein_g']}g protein distributed evenly across Breakfast, Pre/Post-Workout, Lunch & Dinner.",
            f"Today's hypertrophy split: {program['today_focus']} ({len(program['today_exercises'])} exercises).",
            "Maintain >85% AI posture accuracy across sets to maximize mechanical tension cleanly.",
        ]
    elif goal == "Yoga":
        recs = [
            f"Pair today's {program['today_focus']} practice with light, anti-inflammatory nutrition ({targets['daily_calories']} kcal).",
            "Focus on slow nasal breathing, spinal alignment, and 25–30s holds on mobility stretches.",
            f"Aim for {targets['water_target_ml']} ml hydration and consistent sleep recovery.",
        ]
    elif goal == "Sports Training":
        recs = [
            f"Fuel athletic performance with {targets['daily_calories']} kcal and {targets['carbs_g']}g carbohydrates.",
            f"Today's session: {program['today_focus']} — warm up thoroughly before high-speed drills.",
            "Track heart rate recovery and hydration after high-intensity conditioning.",
        ]
    else:
        recs = [
            f"Balanced daily target: {targets['daily_calories']} kcal ({targets['protein_g']}g protein) for overall stamina.",
            f"Today's routine: {program['today_focus']} — mix mobility stretches, cardio & bodyweight strength.",
            "Keep steady daily hydration and consistent weekly activity.",
        ]

    # Count workouts in current 7-day window
    last_7 = weekly_progress[-7:]
    workouts_this_week = sum(d["workouts_count"] for d in last_7)
    planned_active_days = sum(1 for d in (program.get("weekly_schedule") or []) if d.get("exercises"))
    completed_sched_days = int(program.get("completed_days_this_week") or 0)
    effective_done = max(workouts_this_week, completed_sched_days)
    workout_completion_pct = (
        min(100, round((effective_done / max(1, planned_active_days)) * 100))
        if planned_active_days
        else 0
    )

    # Upcoming scheduled workouts (starting from today, next 4 active sessions)
    sched = program.get("weekly_schedule") or []
    today_idx = next((i for i, d in enumerate(sched) if d.get("is_today")), 0)
    upcoming_workouts = []
    for offset in range(7):
        if not sched:
            break
        row = sched[(today_idx + offset) % len(sched)]
        if row.get("exercises"):
            upcoming_workouts.append(
                {
                    "day": row.get("day"),
                    "date": row.get("date"),
                    "focus": row.get("focus"),
                    "exercise_count": len(row.get("exercises") or []),
                    "exercises": row.get("exercises") or [],
                    "is_today": offset == 0,
                    "completed": bool(row.get("completed")),
                    "plan_id": program["id"],
                }
            )
        if len(upcoming_workouts) >= 4:
            break

    # Upcoming enabled reminders (next 5 by next_trigger_at)
    rem_rows = (
        db.query(WorkoutReminder)
        .filter(WorkoutReminder.user_id == current_user.id, WorkoutReminder.is_enabled == True)
        .order_by(WorkoutReminder.next_trigger_at.asc())
        .limit(5)
        .all()
    )
    upcoming_reminders = [
        {
            "id": r.id,
            "title": r.title,
            "category": r.workout_category,
            "scheduled_time": r.scheduled_time,
            "frequency": r.frequency,
            "next_trigger_at": r.next_trigger_at.isoformat() if r.next_trigger_at else None,
        }
        for r in rem_rows
    ]

    health_snapshot = _latest_health_snapshot(db, current_user, today_str)

    return {
        "user": user_dict,
        "days": days,
        "bmi": bmi,
        "bmi_category": category,
        "today_workout_id": program["id"],
        "today_workout_name": f"{program['name']} ({program['today_focus']})",
        "today_workout_duration": program["duration"],
        "today_program": program,
        "upcoming_workouts": upcoming_workouts,
        "upcoming_reminders": upcoming_reminders,
        "health_snapshot": health_snapshot,
        "nutrition_summary": {
            "goal": targets["goal"],
            "plan_goal": plan.fitness_goal if plan else targets["goal"],
            "goal_mismatch": bool(plan and plan.fitness_goal != targets["goal"]),
            "daily_calorie_target": targets["daily_calories"],
            "calories_consumed": daily_nut["totals"]["calories"],
            "protein_target_g": targets["protein_g"],
            "protein_consumed_g": daily_nut["totals"]["protein_g"],
            "carbs_target_g": targets["carbs_g"],
            "carbs_consumed_g": daily_nut["totals"]["carbs_g"],
            "fats_target_g": targets["fats_g"],
            "fats_consumed_g": daily_nut["totals"]["fats_g"],
            "fiber_target_g": targets["fiber_g"],
            "fiber_consumed_g": daily_nut["totals"]["fiber_g"],
            "water_ml": health_snapshot["water"]["value"],
            "water_target_ml": int(current_user.water_target or targets["water_target_ml"]),
            "calories_burned_today": health_snapshot["calories_burned"]["value"],
            "meals_eaten_today": meals_eaten_today,
            "meals_total_today": len(today_meals),
            "meals_completion_pct": meals_completion_pct,
            "today_meals": today_meals,
            "gaps": daily_nut["gaps"],
        },
        "workout_completion_pct": workout_completion_pct,
        "workouts_this_week": effective_done,
        "planned_active_days": planned_active_days,
        "weekly_progress": weekly_progress,
        "recent_workouts": recent_workouts,
        "recent_meals": [
            {
                "id": m.id,
                "food_name": m.food_name,
                "meal_slot": m.meal_slot,
                "date": m.date,
                "calories": round(float(m.calories or 0)),
                "protein_g": round(float(m.protein_g or 0), 1),
                "fiber_g": round(float(m.fiber_g or 0), 1),
                "source": getattr(m, "source", None) or ("planned" if m.planned_meal_id else "manual"),
            }
            for m in meal_logs[:10]
        ],
        "ai_recommendations": recs,
    }


@router.post("/health-metrics", response_model=dict)
def log_health_metric(
    data: HealthMetricCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    mtype = data.metric_type.strip().lower()
    if mtype not in HEALTH_METRIC_RULES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported metric_type '{mtype}'. Allowed: {', '.join(HEALTH_METRIC_RULES.keys())}",
        )
    rule = HEALTH_METRIC_RULES[mtype]
    if data.value < rule["min"] or data.value > rule["max"]:
        raise HTTPException(
            status_code=400,
            detail=f"{rule['label']} must be between {rule['min']} and {rule['max']} {rule['unit']}.",
        )
    prov = data.provenance.strip().lower()
    if prov not in ALLOWED_PROVENANCE:
        prov = "manual"

    date_str = data.date or today_local_str()
    row = HealthMetricLog(
        user_id=current_user.id,
        metric_type=mtype,
        value=round(float(data.value), 2),
        unit=rule["unit"],
        date=date_str,
        provenance=prov,
        source_name=(data.source_name or "Manual Entry").strip()[:80],
        notes=(data.notes or "").strip()[:255] or None,
    )
    db.add(row)

    # Keep DailyLog & User quick scalars aligned for today
    if date_str == today_local_str():
        dl = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == date_str).first()
        if not dl:
            dl = DailyLog(user_id=current_user.id, date=date_str)
            db.add(dl)
        if mtype == "sleep":
            current_user.sleep_hrs = round(float(data.value), 1)
            dl.sleep_hrs = current_user.sleep_hrs
        elif mtype == "calories_burned":
            current_user.calories_burned = int(current_user.calories_burned or 0) + int(round(data.value))
            dl.calories_burned = int(dl.calories_burned or 0) + int(round(data.value))
        elif mtype == "water":
            db.add(WaterLog(user_id=current_user.id, date=date_str, amount_ml=int(round(data.value))))
            current_user.water_ml = max(0, int(current_user.water_ml or 0) + int(round(data.value)))
            dl.water_ml = int(dl.water_ml or 0) + int(round(data.value))

    db.commit()
    db.refresh(row)
    return {
        "id": row.id,
        "metric_type": row.metric_type,
        "value": row.value,
        "unit": row.unit,
        "date": row.date,
        "provenance": row.provenance,
        "source_name": row.source_name,
        "notes": row.notes,
        "recorded_at": row.recorded_at.isoformat() if row.recorded_at else None,
    }


@router.get("/health-metrics", response_model=dict)
def get_health_metrics(
    days: int = Query(14, ge=1, le=90),
    metric_type: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today_str = today_local_str()
    today_dt = datetime.strptime(today_str, "%Y-%m-%d")
    start_str = (today_dt - timedelta(days=days - 1)).strftime("%Y-%m-%d")

    q = db.query(HealthMetricLog).filter(
        HealthMetricLog.user_id == current_user.id,
        HealthMetricLog.date >= start_str,
    )
    if metric_type:
        q = q.filter(HealthMetricLog.metric_type == metric_type.strip().lower())
    rows = q.order_by(HealthMetricLog.recorded_at.desc(), HealthMetricLog.id.desc()).limit(250).all()

    return {
        "days": days,
        "snapshot": _latest_health_snapshot(db, current_user, today_str),
        "entries": [
            {
                "id": r.id,
                "metric_type": r.metric_type,
                "value": r.value,
                "unit": r.unit,
                "date": r.date,
                "provenance": r.provenance,
                "source_name": r.source_name,
                "notes": r.notes,
                "recorded_at": r.recorded_at.isoformat() if r.recorded_at else None,
            }
            for r in rows
        ],
    }


@router.post("/water", response_model=dict)
def log_water(data: WaterLogCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    today_str = today_local_str()
    if data.amount_ml < -5000 or data.amount_ml > 5000:
        raise HTTPException(status_code=400, detail="Water amount must be between -5000 and 5000 ml.")

    today_logs = (
        db.query(WaterLog)
        .filter(WaterLog.user_id == current_user.id, WaterLog.date == today_str)
        .all()
    )
    current_sum = sum(int(w.amount_ml or 0) for w in today_logs)
    if data.amount_ml != 0:
        db.add(WaterLog(user_id=current_user.id, date=today_str, amount_ml=data.amount_ml))
    new_total = max(0, current_sum + data.amount_ml)
    current_user.water_ml = new_total

    dl = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
    if dl:
        dl.water_ml = new_total
    else:
        db.add(DailyLog(user_id=current_user.id, date=today_str, water_ml=new_total))

    db.commit()
    db.refresh(current_user)
    return {"water_ml": new_total, "water_target": current_user.water_target}


@router.get("/water/history", response_model=dict)
def get_water_history(
    days: int = Query(7, ge=1, le=30),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today_dt = datetime.strptime(today_local_str(), "%Y-%m-%d")
    start_dt = today_dt - timedelta(days=days - 1)
    start_str = start_dt.strftime("%Y-%m-%d")
    logs = (
        db.query(WaterLog)
        .filter(WaterLog.user_id == current_user.id, WaterLog.date >= start_str)
        .order_by(WaterLog.logged_at.desc())
        .all()
    )
    by_day = {(start_dt + timedelta(days=i)).strftime("%Y-%m-%d"): 0 for i in range(days)}
    for l in logs:
        if l.date in by_day:
            by_day[l.date] = max(0, by_day[l.date] + int(l.amount_ml or 0))

    today_str = today_local_str()
    return {
        "water_ml": by_day.get(today_str, 0),
        "water_target": current_user.water_target,
        "daily_totals": [{"date": d, "label": d[5:], "amount_ml": amt} for d, amt in by_day.items()],
        "recent_entries": [
            {
                "id": l.id,
                "date": l.date,
                "amount_ml": l.amount_ml,
                "logged_at": l.logged_at.isoformat() if l.logged_at else None,
            }
            for l in logs[:15]
        ],
    }


@router.put("/water/target", response_model=dict)
def update_water_target(
    data: WaterTargetUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user.water_target = data.water_target
    db.commit()
    db.refresh(current_user)
    return {"water_ml": current_user.water_ml, "water_target": current_user.water_target}


@router.post("/sleep", response_model=dict)
def log_sleep(data: SleepLogCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    hours = max(0.0, min(24.0, round(data.hours, 1)))
    today_str = today_local_str()
    current_user.sleep_hrs = hours
    dl = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
    if dl:
        dl.sleep_hrs = hours
    else:
        db.add(DailyLog(user_id=current_user.id, date=today_str, sleep_hrs=hours))
    db.add(
        HealthMetricLog(
            user_id=current_user.id,
            metric_type="sleep",
            value=hours,
            unit="hrs",
            date=today_str,
            provenance="manual",
            source_name="Sleep Log",
        )
    )
    db.commit()
    db.refresh(current_user)
    return {"sleep_hrs": current_user.sleep_hrs, "sleep_target": current_user.sleep_target}


@router.post("/calories", response_model=dict)
def log_calories(data: CalorieLogCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if data.calories < 0 or data.calories > 20000:
        raise HTTPException(status_code=400, detail="Calories must be between 0 and 20,000.")
    today_str = today_local_str()
    dl = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
    if not dl:
        dl = DailyLog(user_id=current_user.id, date=today_str)
        db.add(dl)
    if data.type == "burned":
        current_user.calories_burned = int(current_user.calories_burned or 0) + int(data.calories)
        dl.calories_burned = int(dl.calories_burned or 0) + int(data.calories)
        db.add(
            HealthMetricLog(
                user_id=current_user.id,
                metric_type="calories_burned",
                value=float(data.calories),
                unit="kcal",
                date=today_str,
                provenance="manual",
                source_name="Manual Activity Entry",
            )
        )
    db.commit()
    db.refresh(current_user)
    return {"calories_burned": dl.calories_burned or 0, "calorie_target": current_user.calorie_target}
