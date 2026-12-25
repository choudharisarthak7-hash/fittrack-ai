from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.progress import DailyLog
from app.models.user import User
from wearable_integration.models.health_record import HealthRecord
from wearable_integration.models.sync_history import SyncHistory
from wearable_integration.models.wearable_device import WearableDevice
from wearable_integration.schemas.device_schema import DeviceRegisterRequest
from wearable_integration.services.device_service import (
    list_user_devices,
    register_device,
    remove_device,
    serialize_device,
)
from wearable_integration.services.sync_service import run_sync

router = APIRouter(prefix="/wearables", tags=["Wearables Compatibility API"])


class CompatSyncRequest(BaseModel):
    device_id: Optional[int] = None
    source: str = "health_connect"
    sync_mode: str = "manual"
    cursor: Optional[str] = None
    records: List[Dict[str, Any]] = Field(default_factory=list, max_length=2000)


def _paginated_metric(
    db: Session,
    user_id: int,
    metrics: List[str],
    limit: int,
    offset: int,
):
    q = db.query(HealthRecord).filter(
        HealthRecord.user_id == user_id,
        HealthRecord.metric_type.in_(metrics),
    )
    total = q.count()
    rows = q.order_by(HealthRecord.measured_at.desc()).offset(offset).limit(limit).all()
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "records": [
            {
                "id": r.id,
                "device_id": r.device_id,
                "metric_type": r.metric_type,
                "value": r.value,
                "unit": r.unit,
                "measured_at": r.measured_at,
                "end_at": r.end_at,
                "source": r.source,
                "external_record_id": r.external_record_id,
            }
            for r in rows
        ],
    }


@router.post("/connect", status_code=status.HTTP_201_CREATED)
def compat_connect_wearable(
    payload: DeviceRegisterRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    dev = register_device(db, current_user.id, payload)
    return serialize_device(dev)


@router.post("/sync")
def compat_sync_wearable(
    payload: CompatSyncRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sync_row = run_sync(
        db=db,
        user=current_user,
        source=payload.source,
        sync_mode=payload.sync_mode,
        device_id=payload.device_id,
        raw_records=payload.records,
        cursor=payload.cursor,
    )
    return {
        "sync_id": sync_row.id,
        "status": sync_row.status,
        "records_received": sync_row.records_received,
        "records_stored": sync_row.records_stored,
        "records_duplicates": sync_row.records_duplicates,
        "records_invalid": sync_row.records_invalid,
        "error_message": sync_row.error_message,
        "cursor_after": sync_row.cursor_after,
        "routed_summary": getattr(sync_row, "_routed_summary", {}),
    }


@router.get("/devices")
def compat_list_devices(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return [serialize_device(d) for d in list_user_devices(db, current_user.id)]


@router.get("/status")
def compat_wearables_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    devices = list_user_devices(db, current_user.id)
    latest_sync = (
        db.query(SyncHistory)
        .filter(SyncHistory.user_id == current_user.id)
        .order_by(SyncHistory.started_at.desc())
        .first()
    )
    connected = [d for d in devices if d.connection_status == "connected"]
    return {
        "connected_count": len(connected),
        "total_devices": len(devices),
        "integration_status": "Connected" if connected else "Not Connected",
        "health_connect_status": "Connected"
        if any(d.gateway_type == "health_connect" and d.connection_status == "connected" for d in devices)
        else "Not Connected",
        "google_fit_status": "Deprecated (Use Health Connect Bridge on Android)",
        "last_sync": {
            "sync_id": latest_sync.id,
            "status": latest_sync.status,
            "records_stored": latest_sync.records_stored,
            "completed_at": latest_sync.completed_at,
            "error_message": latest_sync.error_message,
        }
        if latest_sync
        else None,
    }


@router.get("/heart-rate")
def compat_heart_rate(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = _paginated_metric(db, current_user.id, ["heart_rate"], limit, offset)
    res["latest"] = res["records"][0] if res["records"] else None
    return res


@router.get("/oxygen")
def compat_oxygen(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = _paginated_metric(db, current_user.id, ["spo2"], limit, offset)
    res["latest"] = res["records"][0] if res["records"] else None
    return res


@router.get("/sleep")
def compat_sleep(
    limit: int = Query(30, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = _paginated_metric(db, current_user.id, ["sleep_session", "sleep_stage"], limit, offset)
    today_str = datetime.now(timezone.utc).date().isoformat()
    daily = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
    res["tracker_state"] = {
        "sleep_hrs": current_user.sleep_hrs,
        "wearable_sleep_hrs": daily.wearable_sleep_hrs if daily else 0.0,
        "source": daily.sleep_source if daily else "manual",
    }
    return res


@router.get("/calories")
def compat_calories(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = _paginated_metric(db, current_user.id, ["active_energy", "total_energy"], limit, offset)
    today_str = datetime.now(timezone.utc).date().isoformat()
    daily = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
    res["tracker_state"] = {
        "calories_burned": current_user.calories_burned,
        "wearable_active_calories": daily.wearable_active_calories if daily else 0,
        "source": daily.calories_source if daily else "manual",
    }
    return res


@router.get("/steps")
def compat_steps(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = _paginated_metric(db, current_user.id, ["steps", "distance", "workout"], limit, offset)
    today_str = datetime.now(timezone.utc).date().isoformat()
    daily = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
    res["today_steps"] = daily.steps if daily else 0
    res["steps_source"] = daily.steps_source if daily else None
    return res


@router.delete("/disconnect")
def compat_disconnect_wearable(
    device_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if device_id is not None:
        remove_device(db, current_user.id, device_id)
        return {"status": "disconnected", "device_id": device_id}

    devices = list_user_devices(db, current_user.id)
    if not devices:
        raise HTTPException(status_code=404, detail="No wearable devices found for current user.")
    disconnected_ids = []
    for d in devices:
        d.connection_status = "disconnected"
        disconnected_ids.append(d.id)
    db.commit()
    return {"status": "disconnected", "device_ids": disconnected_ids}
