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
from sqlalchemy import func
from app.models.wearable import (
    WearableAccountLink,
    WearableHealthRecord,
    WearableMetricPoint,
    WearableSyncLog,
    WearableV1Device,
)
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


def _to_epoch_ms(dt_or_str) -> float:
    if dt_or_str is None:
        return -1.0
    if isinstance(dt_or_str, str):
        try:
            clean = dt_or_str.strip()
            if clean.endswith("Z"):
                clean = clean[:-1] + "+00:00"
            dt = datetime.fromisoformat(clean)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.timestamp() * 1000.0
        except Exception:
            return -1.0
    if isinstance(dt_or_str, datetime):
        dt = dt_or_str if dt_or_str.tzinfo else dt_or_str.replace(tzinfo=timezone.utc)
        return dt.timestamp() * 1000.0
    return -1.0


def _aggregate_synced_daily(rows: list[WearableHealthRecord]) -> dict[str, tuple[float, str, str]]:
    """
    Aggregate interval-based WearableHealthRecord rows per (local_date, source),
    then select the max total across distinct sources to prevent double-counting
    when multiple apps (e.g. boAt Crest + Google Fit) export to Health Connect.
    Returns {local_date: (best_total, source_label, latest_recorded_at)}.
    """
    totals: dict[str, dict[str, float]] = {}
    meta: dict[str, dict[str, tuple[float, str, str]]] = {}
    for r in rows:
        d = r.local_date
        src = r.source or "wearable"
        lbl = r.source_label or src
        totals.setdefault(d, {})
        totals[d][src] = totals[d].get(src, 0.0) + float(r.value or 0.0)
        meta.setdefault(d, {})
        prev_epoch = meta[d].get(src, (-1.0, lbl, r.recorded_at))[0]
        if r.recorded_epoch_ms >= prev_epoch:
            meta[d][src] = (r.recorded_epoch_ms, lbl, r.recorded_at)

    out: dict[str, tuple[float, str, str]] = {}
    for d, by_src in totals.items():
        best_src, best_val = max(by_src.items(), key=lambda kv: kv[1])
        _, lbl, rec_at = meta[d][best_src]
        out[d] = (best_val, lbl, rec_at)
    return out


def _build_wearable_status(db: Session, user: User) -> dict:
    active_connections = (
        db.query(func.count(WearableAccountLink.id))
        .filter(
            WearableAccountLink.user_id == user.id,
            WearableAccountLink.is_active == True,  # noqa: E712
            WearableAccountLink.revoked_at.is_(None),
        )
        .scalar()
        or 0
    )
    linked_devices = (
        db.query(func.count(WearableV1Device.id))
        .filter(WearableV1Device.user_id == user.id)
        .scalar()
        or 0
    )
    total_metrics_stored = (
        db.query(func.count(WearableHealthRecord.id))
        .filter(WearableHealthRecord.user_id == user.id)
        .scalar()
        or 0
    )
    last_log = (
        db.query(WearableSyncLog)
        .filter(WearableSyncLog.user_id == user.id)
        .order_by(WearableSyncLog.created_at.desc(), WearableSyncLog.id.desc())
        .first()
    )
    latest_link = (
        db.query(WearableAccountLink)
        .filter(
            WearableAccountLink.user_id == user.id,
            WearableAccountLink.is_active == True,  # noqa: E712
            WearableAccountLink.revoked_at.is_(None),
        )
        .order_by(WearableAccountLink.last_sync_at.desc().nullslast(), WearableAccountLink.linked_at.desc())
        .first()
    )
    latest_dev = (
        db.query(WearableV1Device)
        .filter(WearableV1Device.user_id == user.id)
        .order_by(WearableV1Device.last_synced_at.desc().nullslast(), WearableV1Device.updated_at.desc())
        .first()
    )
    latest_bat = (
        db.query(WearableHealthRecord)
        .filter(
            WearableHealthRecord.user_id == user.id,
            WearableHealthRecord.metric_type == "battery_level",
        )
        .order_by(WearableHealthRecord.recorded_epoch_ms.desc())
        .first()
    )
    battery_pct = None
    if latest_bat is not None:
        battery_pct = int(round(latest_bat.value))
    elif latest_dev is not None and latest_dev.battery_level_pct is not None:
        battery_pct = int(latest_dev.battery_level_pct)

    last_transport = (
        (last_log.transport if last_log and last_log.transport else None)
        or (latest_link.last_transport if latest_link and latest_link.last_transport else None)
    )

    return {
        "active_connections": int(active_connections),
        "linked_devices": int(linked_devices),
        "total_metrics_stored": int(total_metrics_stored),
        "last_sync_at": last_log.synced_at if last_log else None,
        "last_sync_status": last_log.status if last_log else None,
        "last_transport": last_transport,
        "battery_level_pct": battery_pct,
        "latest_device_name": latest_dev.device_name if latest_dev else None,
    }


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

    # Legacy live/session WearableMetricPoint readings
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

    # Android Wearable Connector v1 synced records
    latest_hr_v1 = (
        db.query(WearableHealthRecord)
        .filter(WearableHealthRecord.user_id == user.id, WearableHealthRecord.metric_type == "heart_rate")
        .order_by(WearableHealthRecord.recorded_epoch_ms.desc())
        .first()
    )
    latest_spo2_v1 = (
        db.query(WearableHealthRecord)
        .filter(WearableHealthRecord.user_id == user.id, WearableHealthRecord.metric_type == "spo2")
        .order_by(WearableHealthRecord.recorded_epoch_ms.desc())
        .first()
    )
    latest_bat_v1 = (
        db.query(WearableHealthRecord)
        .filter(WearableHealthRecord.user_id == user.id, WearableHealthRecord.metric_type == "battery_level")
        .order_by(WearableHealthRecord.recorded_epoch_ms.desc())
        .first()
    )

    # Interval daily aggregates from v1 synced records (today first, else most recent day)
    def _latest_daily_v1(mtype: str, prefer_today: bool = True):
        rows = (
            db.query(WearableHealthRecord)
            .filter(WearableHealthRecord.user_id == user.id, WearableHealthRecord.metric_type == mtype)
            .order_by(WearableHealthRecord.recorded_epoch_ms.desc())
            .limit(500)
            .all()
        )
        if not rows:
            return None
        agg = _aggregate_synced_daily(rows)
        if prefer_today and today_str in agg:
            val, lbl, rec_at = agg[today_str]
            return (val, lbl, rec_at, today_str)
        if prefer_today:
            return None
        latest_day = max(agg.keys())
        val, lbl, rec_at = agg[latest_day]
        return (val, lbl, rec_at, latest_day)

    steps_v1_today = _latest_daily_v1("steps", prefer_today=True)
    steps_v1_any = steps_v1_today or _latest_daily_v1("steps", prefer_today=False)
    active_cal_v1_today = _latest_daily_v1("active_calories", prefer_today=True)
    total_cal_v1_today = _latest_daily_v1("total_calories", prefer_today=True)
    sleep_v1_latest = _latest_daily_v1("sleep_session", prefer_today=False)

    ist = timezone(timedelta(hours=5, minutes=30))

    def _epoch_to_date(epoch_ms: float) -> Optional[str]:
        if epoch_ms <= 0:
            return None
        return datetime.fromtimestamp(epoch_ms / 1000.0, tz=timezone.utc).astimezone(ist).strftime("%Y-%m-%d")

    def pick_newest(mtype: str, unit: str, candidates: list[dict]):
        manual = latest_by_type.get(mtype)
        pool = list(candidates)
        if manual is not None:
            pool.append(
                {
                    "value": round(manual.value, 1) if mtype in ("sleep", "spo2") else round(manual.value),
                    "unit": manual.unit or unit,
                    "provenance": manual.provenance or "manual",
                    "source_name": manual.source_name or "Manual Entry",
                    "recorded_at": manual.recorded_at.isoformat() if manual.recorded_at else None,
                    "date": manual.date,
                    "epoch_ms": _to_epoch_ms(manual.recorded_at),
                }
            )
        valid = [c for c in pool if c and c.get("value") is not None]
        if not valid:
            return {
                "value": None,
                "unit": unit,
                "provenance": None,
                "source_name": None,
                "recorded_at": None,
                "date": None,
            }
        best = max(valid, key=lambda c: c.get("epoch_ms", -1.0))
        return {
            "value": best["value"],
            "unit": best.get("unit") or unit,
            "provenance": best.get("provenance") or "synchronized",
            "source_name": best.get("source_name") or "Connected Wearable",
            "recorded_at": best.get("recorded_at"),
            "date": best.get("date"),
        }

    hr_cands = []
    if latest_hr_wearable:
        hr_cands.append({
            "value": latest_hr_wearable.heart_rate_bpm,
            "unit": "bpm",
            "provenance": "live" if latest_hr_wearable.freshness == "live" else "synchronized",
            "source_name": latest_hr_wearable.data_source,
            "recorded_at": latest_hr_wearable.recorded_at,
            "date": _epoch_to_date(latest_hr_wearable.recorded_epoch_ms) or today_str,
            "epoch_ms": latest_hr_wearable.recorded_epoch_ms,
        })
    if latest_hr_v1:
        hr_cands.append({
            "value": int(round(latest_hr_v1.value)),
            "unit": "bpm",
            "provenance": "synchronized",
            "source_name": latest_hr_v1.source_label or latest_hr_v1.source,
            "recorded_at": latest_hr_v1.recorded_at,
            "date": latest_hr_v1.local_date,
            "epoch_ms": latest_hr_v1.recorded_epoch_ms,
        })

    spo2_cands = []
    if latest_spo2_wearable:
        spo2_cands.append({
            "value": round(float(latest_spo2_wearable.spo2_pct), 1),
            "unit": "%",
            "provenance": "live" if latest_spo2_wearable.freshness == "live" else "synchronized",
            "source_name": latest_spo2_wearable.data_source,
            "recorded_at": latest_spo2_wearable.recorded_at,
            "date": _epoch_to_date(latest_spo2_wearable.recorded_epoch_ms) or today_str,
            "epoch_ms": latest_spo2_wearable.recorded_epoch_ms,
        })
    if latest_spo2_v1:
        spo2_cands.append({
            "value": round(float(latest_spo2_v1.value), 1),
            "unit": "%",
            "provenance": "synchronized",
            "source_name": latest_spo2_v1.source_label or latest_spo2_v1.source,
            "recorded_at": latest_spo2_v1.recorded_at,
            "date": latest_spo2_v1.local_date,
            "epoch_ms": latest_spo2_v1.recorded_epoch_ms,
        })

    steps_cands = []
    if latest_steps_wearable:
        steps_cands.append({
            "value": latest_steps_wearable.steps,
            "unit": "steps",
            "provenance": "live" if latest_steps_wearable.freshness == "live" else "synchronized",
            "source_name": latest_steps_wearable.data_source,
            "recorded_at": latest_steps_wearable.recorded_at,
            "date": _epoch_to_date(latest_steps_wearable.recorded_epoch_ms) or today_str,
            "epoch_ms": latest_steps_wearable.recorded_epoch_ms,
        })
    if steps_v1_any:
        val, lbl, rec_at, d_str = steps_v1_any
        steps_cands.append({
            "value": int(round(val)),
            "unit": "steps",
            "provenance": "synchronized",
            "source_name": lbl,
            "recorded_at": rec_at,
            "date": d_str,
            "epoch_ms": _to_epoch_ms(rec_at),
        })

    sleep_cands = []
    if sleep_v1_latest:
        val_min, lbl, rec_at, d_str = sleep_v1_latest
        sleep_cands.append({
            "value": round(float(val_min) / 60.0, 1),
            "unit": "hrs",
            "provenance": "synchronized",
            "source_name": lbl,
            "recorded_at": rec_at,
            "date": d_str,
            "epoch_ms": _to_epoch_ms(rec_at),
        })

    hr_snap = pick_newest("heart_rate", "bpm", hr_cands)
    spo2_snap = pick_newest("spo2", "%", spo2_cands)
    steps_snap = pick_newest("steps", "steps", steps_cands)
    sleep_snap = pick_newest("sleep", "hrs", sleep_cands)

    # Today's burned calories from real DailyLog or synced active_calories (never double-counted)
    today_dl = db.query(DailyLog).filter(DailyLog.user_id == user.id, DailyLog.date == today_str).first()
    burned_today = int(today_dl.calories_burned) if (today_dl and today_dl.calories_burned) else 0
    synced_active_kcal = int(round(active_cal_v1_today[0])) if active_cal_v1_today else None
    synced_total_kcal = int(round(total_cal_v1_today[0])) if total_cal_v1_today else None

    if synced_active_kcal is not None and synced_active_kcal >= burned_today:
        cal_burned_snap = {
            "value": synced_active_kcal,
            "unit": "kcal",
            "target": int(user.calorie_target or 500),
            "provenance": "synchronized",
            "source_name": active_cal_v1_today[1],
            "recorded_at": active_cal_v1_today[2],
            "date": today_str,
        }
    else:
        cal_burned_snap = {
            "value": burned_today,
            "unit": "kcal",
            "target": int(user.calorie_target or 500),
            "provenance": "estimated" if burned_today > 0 else None,
            "source_name": "Workout & Activity Log" if burned_today > 0 else None,
            "recorded_at": None,
            "date": today_str,
        }

    water_today = int(today_dl.water_ml) if (today_dl and today_dl.water_ml) else int(
        sum(
            w.amount_ml
            for w in db.query(WaterLog).filter(WaterLog.user_id == user.id, WaterLog.date == today_str).all()
        )
    )

    active_cal_snap = (
        {
            "value": synced_active_kcal,
            "unit": "kcal",
            "provenance": "synchronized",
            "source_name": active_cal_v1_today[1],
            "recorded_at": active_cal_v1_today[2],
            "date": today_str,
        }
        if active_cal_v1_today
        else {"value": None, "unit": "kcal", "provenance": None, "source_name": None, "recorded_at": None, "date": None}
    )
    total_cal_snap = (
        {
            "value": synced_total_kcal,
            "unit": "kcal",
            "provenance": "synchronized",
            "source_name": total_cal_v1_today[1],
            "recorded_at": total_cal_v1_today[2],
            "date": today_str,
        }
        if total_cal_v1_today
        else {"value": None, "unit": "kcal", "provenance": None, "source_name": None, "recorded_at": None, "date": None}
    )
    battery_snap = (
        {
            "value": int(round(latest_bat_v1.value)),
            "unit": "%",
            "provenance": "synchronized",
            "source_name": latest_bat_v1.source_label or latest_bat_v1.source,
            "recorded_at": latest_bat_v1.recorded_at,
            "date": latest_bat_v1.local_date,
        }
        if latest_bat_v1
        else {"value": None, "unit": "%", "provenance": None, "source_name": None, "recorded_at": None, "date": None}
    )

    return {
        "heart_rate": hr_snap,
        "spo2": spo2_snap,
        "sleep": sleep_snap,
        "steps": steps_snap,
        "active_calories": active_cal_snap,
        "total_calories": total_cal_snap,
        "battery_level": battery_snap,
        "water": {
            "value": water_today,
            "unit": "ml",
            "target": int(user.water_target or 3000),
            "provenance": "manual" if water_today > 0 else None,
            "source_name": "Hydration Log" if water_today > 0 else None,
            "date": today_str,
        },
        "calories_burned": cal_burned_snap,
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

    # Merge synced Android Wearable Connector v1 records into weekly_map
    synced_rows = (
        db.query(WearableHealthRecord)
        .filter(WearableHealthRecord.user_id == current_user.id, WearableHealthRecord.local_date >= start_str)
        .order_by(WearableHealthRecord.recorded_epoch_ms.asc())
        .all()
    )
    if synced_rows:
        by_type: dict[str, list[WearableHealthRecord]] = {}
        for sr in synced_rows:
            if sr.local_date not in weekly_map:
                continue
            by_type.setdefault(sr.metric_type, []).append(sr)
            if sr.metric_type == "heart_rate":
                weekly_map[sr.local_date]["heart_rate"] = int(round(sr.value))
            elif sr.metric_type == "spo2":
                weekly_map[sr.local_date]["spo2"] = round(float(sr.value), 1)

        for d_str, (val, _, _) in _aggregate_synced_daily(by_type.get("steps", [])).items():
            weekly_map[d_str]["steps"] = max(weekly_map[d_str]["steps"], int(round(val)))
        for d_str, (val, _, _) in _aggregate_synced_daily(by_type.get("sleep_session", [])).items():
            weekly_map[d_str]["sleep_hrs"] = round(float(val) / 60.0, 1)
        for d_str, (val, _, _) in _aggregate_synced_daily(by_type.get("active_calories", [])).items():
            weekly_map[d_str]["calories"] = max(weekly_map[d_str]["calories"], int(round(val)))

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
    wearable_status = _build_wearable_status(db, current_user)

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
        "wearable_status": wearable_status,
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

    synced_q = db.query(WearableHealthRecord).filter(
        WearableHealthRecord.user_id == current_user.id,
        WearableHealthRecord.local_date >= start_str,
    )
    if metric_type:
        mt_clean = metric_type.strip().lower()
        type_map = {
            "sleep": "sleep_session",
            "calories_burned": "active_calories",
        }
        synced_rows = (
            synced_q.filter(WearableHealthRecord.metric_type == type_map.get(mt_clean, mt_clean))
            .order_by(WearableHealthRecord.recorded_epoch_ms.desc())
            .limit(150)
            .all()
        )
    else:
        recent_synced = synced_q.order_by(WearableHealthRecord.recorded_epoch_ms.desc()).limit(150).all()
        by_id = {sr.id: sr for sr in recent_synced}
        # Ensure lower-frequency metrics (especially sleep_session) remain visible in entries
        # even when high-volume steps/active_calories exceed 150 rows.
        for extra_type in ("sleep_session", "spo2", "heart_rate", "total_calories", "battery_level"):
            extra_rows = (
                synced_q.filter(WearableHealthRecord.metric_type == extra_type)
                .order_by(WearableHealthRecord.recorded_epoch_ms.desc())
                .limit(14)
                .all()
            )
            for sr in extra_rows:
                by_id[sr.id] = sr
        synced_rows = list(by_id.values())

    entries = [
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
            "_sort_ms": _to_epoch_ms(r.recorded_at),
        }
        for r in rows
    ]
    for sr in synced_rows:
        display_type = "sleep" if sr.metric_type == "sleep_session" else sr.metric_type
        display_val = round(sr.value / 60.0, 2) if sr.metric_type == "sleep_session" else round(sr.value, 2)
        display_unit = "hrs" if sr.metric_type == "sleep_session" else ("%" if sr.metric_type in ("spo2", "battery_level") else sr.unit)
        entries.append(
            {
                "id": f"sync-{sr.id}",
                "metric_type": display_type,
                "value": display_val,
                "unit": display_unit,
                "date": sr.local_date,
                "provenance": "synchronized",
                "source_name": sr.source_label or sr.source,
                "notes": None,
                "recorded_at": sr.recorded_at,
                "_sort_ms": sr.recorded_epoch_ms,
            }
        )
    entries.sort(key=lambda e: e["_sort_ms"], reverse=True)
    for e in entries:
        e.pop("_sort_ms", None)

    return {
        "days": days,
        "snapshot": _latest_health_snapshot(db, current_user, today_str),
        "wearable_status": _build_wearable_status(db, current_user),
        "entries": entries[:250],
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
    current_sum = max(0, sum(int(w.amount_ml or 0) for w in today_logs))
    effective_delta = max(-current_sum, data.amount_ml) if data.amount_ml < 0 else data.amount_ml
    if effective_delta != 0:
        db.add(WaterLog(user_id=current_user.id, date=today_str, amount_ml=effective_delta))
    new_total = max(0, current_sum + effective_delta)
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
