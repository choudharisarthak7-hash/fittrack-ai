import json
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.models.progress import DailyLog
from wearable_integration.models.health_record import HealthRecord
from wearable_integration.models.wearable_device import WearableDevice
from wearable_integration.schemas.health_data_schema import HealthDataBatchRequest
from wearable_integration.services.device_service import get_owned_device
from wearable_integration.services.sync_service import run_sync

router = APIRouter(tags=["Wearable Health Data"])


def _serialize_record(hr: HealthRecord) -> dict:
    return {
        "id": hr.id,
        "user_id": hr.user_id,
        "device_id": hr.device_id,
        "metric_type": hr.metric_type,
        "measurement_kind": hr.measurement_kind,
        "value": hr.value,
        "unit": hr.unit,
        "measured_at": hr.measured_at,
        "end_at": hr.end_at,
        "received_at": hr.received_at,
        "source": hr.source,
        "external_record_id": hr.external_record_id,
        "quality": hr.quality,
        "routed_to_tracker": hr.routed_to_tracker,
        "metadata": json.loads(hr.metadata_json or "{}"),
    }


@router.post("/wearables/health-data/batch")
def ingest_health_data_batch(
    payload: HealthDataBatchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.device_id is not None:
        get_owned_device(db, current_user.id, payload.device_id)

    raw_list = [r.model_dump() for r in payload.records]
    sync_row = run_sync(
        db=db,
        user=current_user,
        source=payload.source,
        sync_mode=payload.sync_mode,
        device_id=payload.device_id,
        raw_records=raw_list,
        cursor=payload.cursor,
    )
    return {
        "sync_id": sync_row.id,
        "status": sync_row.status,
        "records_received": sync_row.records_received,
        "records_stored": sync_row.records_stored,
        "records_duplicates": sync_row.records_duplicates,
        "records_invalid": sync_row.records_invalid,
        "cursor_after": sync_row.cursor_after,
        "error_message": sync_row.error_message,
        "routed_summary": getattr(sync_row, "_routed_summary", {}),
    }


def _query_metric_records(
    db: Session,
    user_id: int,
    metrics: list,
    limit: int = 50,
    offset: int = 0,
    source: Optional[str] = None,
):
    q = db.query(HealthRecord).filter(
        HealthRecord.user_id == user_id,
        HealthRecord.metric_type.in_(metrics),
    )
    if source:
        q = q.filter(HealthRecord.source == source)
    total = q.count()
    rows = q.order_by(HealthRecord.measured_at.desc()).offset(offset).limit(limit).all()
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "records": [_serialize_record(r) for r in rows],
    }


@router.get("/health/heart-rate")
def get_heart_rate(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    source: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = _query_metric_records(db, current_user.id, ["heart_rate"], limit, offset, source)
    vals = [r["value"] for r in res["records"] if r["value"] is not None]
    res["latest"] = res["records"][0] if res["records"] else None
    res["avg_bpm"] = round(sum(vals) / len(vals), 1) if vals else None
    res["min_bpm"] = min(vals) if vals else None
    res["max_bpm"] = max(vals) if vals else None
    res["medical_disclaimer"] = "Wearable heart rate measurements are for general wellness only and do not constitute medical diagnosis."
    return res


@router.get("/health/spo2")
def get_spo2(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    source: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = _query_metric_records(db, current_user.id, ["spo2"], limit, offset, source)
    vals = [r["value"] for r in res["records"] if r["value"] is not None]
    res["latest"] = res["records"][0] if res["records"] else None
    res["avg_spo2"] = round(sum(vals) / len(vals), 1) if vals else None
    res["medical_disclaimer"] = "Wearable blood oxygen readings are informational only and not a substitute for clinical pulse oximetry."
    return res


@router.get("/health/sleep")
def get_sleep_records(
    limit: int = Query(30, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = _query_metric_records(db, current_user.id, ["sleep_session", "sleep_stage"], limit, offset)
    today_str = datetime.now(timezone.utc).date().isoformat()
    daily = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
    res["tracker_state"] = {
        "sleep_hrs": current_user.sleep_hrs,
        "sleep_target": current_user.sleep_target,
        "source": daily.sleep_source if daily else "manual",
        "wearable_sleep_hrs": daily.wearable_sleep_hrs if daily else 0.0,
    }
    return res


@router.get("/health/calories")
def get_calorie_records(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = _query_metric_records(db, current_user.id, ["active_energy", "total_energy"], limit, offset)
    today_str = datetime.now(timezone.utc).date().isoformat()
    daily = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()

    active_records = [r for r in res["records"] if r["metric_type"] == "active_energy" and r["value"] is not None]
    total_records = [r for r in res["records"] if r["metric_type"] == "total_energy" and r["value"] is not None]

    res["active_energy_total_kcal"] = round(sum(r["value"] for r in active_records), 1) if active_records else None
    res["total_energy_latest_kcal"] = total_records[0]["value"] if total_records else None
    res["tracker_state"] = {
        "calories_burned": current_user.calories_burned,
        "calorie_target": current_user.calorie_target,
        "source": daily.calories_source if daily else "manual",
        "wearable_active_calories": daily.wearable_active_calories if daily else 0,
    }
    return res


@router.get("/health/steps")
def get_steps_records(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = _query_metric_records(db, current_user.id, ["steps", "distance", "workout"], limit, offset)
    today_str = datetime.now(timezone.utc).date().isoformat()
    daily = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
    res["today_steps"] = daily.steps if daily else 0
    res["steps_source"] = daily.steps_source if daily else None
    return res


@router.get("/health/summary")
def get_health_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today_str = datetime.now(timezone.utc).date().isoformat()
    daily = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()

    latest_hr = (
        db.query(HealthRecord)
        .filter(HealthRecord.user_id == current_user.id, HealthRecord.metric_type == "heart_rate")
        .order_by(HealthRecord.measured_at.desc())
        .first()
    )
    latest_spo2 = (
        db.query(HealthRecord)
        .filter(HealthRecord.user_id == current_user.id, HealthRecord.metric_type == "spo2")
        .order_by(HealthRecord.measured_at.desc())
        .first()
    )
    latest_steps = (
        db.query(HealthRecord)
        .filter(HealthRecord.user_id == current_user.id, HealthRecord.metric_type == "steps")
        .order_by(HealthRecord.measured_at.desc())
        .first()
    )
    devices_count = db.query(WearableDevice).filter(WearableDevice.user_id == current_user.id, WearableDevice.is_active == True).count()

    return {
        "connected_devices_count": devices_count,
        "heart_rate": _serialize_record(latest_hr) if latest_hr else None,
        "spo2": _serialize_record(latest_spo2) if latest_spo2 else None,
        "steps": {
            "today_steps": daily.steps if daily else (int(latest_steps.value) if latest_steps and latest_steps.value else 0),
            "source": (daily.steps_source if daily else None) or (latest_steps.source if latest_steps else None),
            "latest_record": _serialize_record(latest_steps) if latest_steps else None,
        },
        "sleep": {
            "hours": current_user.sleep_hrs,
            "target": current_user.sleep_target,
            "source": daily.sleep_source if daily else "manual",
            "wearable_sleep_hrs": daily.wearable_sleep_hrs if daily else 0.0,
        },
        "calories": {
            "active_burned_kcal": current_user.calories_burned,
            "target_kcal": current_user.calorie_target,
            "source": daily.calories_source if daily else "manual",
            "wearable_active_calories": daily.wearable_active_calories if daily else 0,
        },
        "missing_trackers_documented": [
            "Respiratory Rate Tracker (stored in wearable records; no dedicated UI page in base app)",
            "Skin Temperature Tracker (stored in wearable records; no dedicated UI page in base app)",
        ],
    }
