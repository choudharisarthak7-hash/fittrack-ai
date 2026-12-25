import json
from datetime import datetime, timezone
from typing import Dict, Any, List
from sqlalchemy.orm import Session
from app.models.user import User
from app.models.progress import DailyLog
from wearable_integration.models.health_record import HealthRecord


# Mapping documenting existing vs missing FitTrack AI trackers (per Section 6 rule)
TRACKER_ROUTING_MAP = {
    "heart_rate": "wearable_health_api (FitTrack AI has no standalone BPM tracker page yet)",
    "spo2": "wearable_health_api (FitTrack AI has no standalone SpO2 tracker page yet)",
    "sleep_session": "sleep_tracker",
    "sleep_stage": "sleep_tracker_stage_detail",
    "active_energy": "calorie_tracker",
    "total_energy": "wearable_total_energy_only (kept separate from active calories burned)",
    "steps": "daily_log_steps_and_wearable_api",
    "distance": "wearable_health_api (FitTrack AI has no standalone Distance tracker page yet)",
    "workout": "wearable_health_api (kept separate from AI Camera WorkoutHistory rep logs)",
    "respiratory_rate": "missing_tracker (FitTrack AI has no Respiratory Tracker module)",
    "skin_temperature": "missing_tracker (FitTrack AI has no Skin Temperature Tracker module)",
}


def _get_or_create_daily_log(db: Session, user: User, log_date_str: str) -> DailyLog:
    daily = (
        db.query(DailyLog)
        .filter(DailyLog.user_id == user.id, DailyLog.date == log_date_str)
        .first()
    )
    if not daily:
        daily = DailyLog(
            user_id=user.id,
            date=log_date_str,
            weight=user.weight,
            water_ml=0,
            sleep_hrs=0.0,
            calories_consumed=0,
            calories_burned=0,
            sleep_source="manual",
            calories_source="manual",
            wearable_sleep_hrs=0.0,
            wearable_active_calories=0,
            steps=0,
        )
        db.add(daily)
        db.flush()
    return daily


def route_health_records_to_trackers(
    db: Session, user: User, stored_records: List[HealthRecord]
) -> Dict[str, Any]:
    """
    Central Health Data Routing Service:
    Routes verified canonical wearable records into existing FitTrack AI trackers
    (SleepTracker -> User.sleep_hrs/DailyLog.sleep_hrs; CalorieTracker -> User.calories_burned/DailyLog.calories_burned)
    while preserving manual entries, preventing cross-device blind merging, and documenting missing trackers.
    """
    today_str = datetime.now(timezone.utc).date().isoformat()
    routed_counts: Dict[str, int] = {}

    for rec in stored_records:
        metric = rec.metric_type
        target = TRACKER_ROUTING_MAP.get(metric, "missing_tracker")
        rec.routed_to_tracker = target
        routed_counts[target] = routed_counts.get(target, 0) + 1

        meta = json.loads(rec.metadata_json or "{}")
        # Never blindly merge cumulative records from conflicting overlapping devices into User totals
        if meta.get("cross_device_overlap"):
            continue

        rec_date_str = rec.measured_at.astimezone(timezone.utc).date().isoformat()
        daily = _get_or_create_daily_log(db, user, rec_date_str)

        if metric == "sleep_session" and rec.value is not None:
            sleep_hrs = round(float(rec.value), 1)
            daily.wearable_sleep_hrs = sleep_hrs
            daily.sleep_hrs = sleep_hrs
            daily.sleep_source = f"wearable:{rec.source}"
            if rec_date_str == today_str:
                user.sleep_hrs = sleep_hrs

        elif metric == "active_energy" and rec.value is not None:
            kcal_delta = int(round(float(rec.value)))
            if kcal_delta > 0:
                daily.wearable_active_calories = (daily.wearable_active_calories or 0) + kcal_delta
                daily.calories_burned = (daily.calories_burned or 0) + kcal_delta
                daily.calories_source = f"wearable:{rec.source}"
                if rec_date_str == today_str:
                    user.calories_burned = (user.calories_burned or 0) + kcal_delta

        elif metric == "steps" and rec.value is not None:
            step_val = int(round(float(rec.value)))
            # Store steps on DailyLog cleanly without overwriting with smaller readings if cumulative snapshot
            if step_val > (daily.steps or 0):
                daily.steps = step_val
            else:
                daily.steps = (daily.steps or 0) + step_val
            daily.steps_source = f"wearable:{rec.source}"

    db.commit()
    return {
        "routed_targets": routed_counts,
        "existing_trackers_updated": [
            k for k in routed_counts.keys() if k in ("sleep_tracker", "calorie_tracker", "daily_log_steps_and_wearable_api")
        ],
    }
