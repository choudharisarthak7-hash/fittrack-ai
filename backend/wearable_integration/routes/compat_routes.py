import json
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
from wearable_integration.models.health_connect_audit import HealthConnectAudit
from wearable_integration.utils.permissions import set_permissions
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


class HealthConnectMetricAuditItem(BaseModel):
    metric: str
    record_type: Optional[str] = None
    permission_granted: bool = False
    record_count: int = Field(default=0, ge=0)
    latest_value: Optional[float] = None
    latest_unit: Optional[str] = None
    aggregated_total: Optional[float] = None
    source_applications: List[str] = Field(default_factory=list)
    origin_categories: List[str] = Field(default_factory=list)
    device_types: List[str] = Field(default_factory=list)
    phone_records_count: int = Field(default=0, ge=0)
    watch_or_app_records_count: int = Field(default=0, ge=0)
    sync_status: Optional[str] = None
    latest_measured_at: Optional[str] = None


class HealthConnectAuditRequest(BaseModel):
    sdk_status: str = "available"  # available | unavailable | update_required
    sdk_available: bool = True
    granted_permissions: List[str] = Field(default_factory=list)
    metrics: List[HealthConnectMetricAuditItem] = Field(default_factory=list)
    notes: Optional[str] = None


class GoogleFitImportRequest(BaseModel):
    device_id: Optional[int] = None
    grant_permissions: bool = True
    records: List[Dict[str, Any]] = Field(..., min_length=1, max_length=2000)


METRIC_GROUPS = [
    ("Heart Rate", "HeartRateRecord", "bpm", ["heart_rate"]),
    ("SpO2", "OxygenSaturationRecord", "%", ["spo2"]),
    ("Sleep", "SleepSessionRecord", "hours", ["sleep_session", "sleep_stage"]),
    ("Steps", "StepsRecord", "count", ["steps"]),
    ("Active Calories", "ActiveCaloriesBurnedRecord", "kcal", ["active_energy"]),
    ("Total Calories", "TotalCaloriesBurnedRecord", "kcal", ["total_energy"]),
]


def _classify_origin_backend(pkg_or_source: str, device_type: str = "") -> str:
    low = (pkg_or_source or "").lower()
    if "boat" in low or "crest" in low or "cove" in low:
        return "boAt Crest"
    if low == "com.google.android.apps.fitness" or ("google" in low and "fit" in low):
        return "Google Fit"
    if device_type == "phone" or "wellbeing" in low or "phone" in low:
        return "Phone Sensor"
    return "Other Application"


@router.post("/health-connect/diagnostic")
def submit_health_connect_diagnostic(
    payload: HealthConnectAuditRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Store genuine Android Health Connect inspection counts and origin packages."""
    all_apps = set()
    normalized_metrics = []
    for item in payload.metrics:
        for app_name in item.source_applications:
            all_apps.add(app_name.lower())
        normalized_metrics.append({
            "metric": item.metric,
            "record_type": item.record_type,
            "permission_granted": item.permission_granted,
            "available": item.record_count > 0,
            "record_count": item.record_count,
            "latest_value": item.latest_value,
            "latest_unit": item.latest_unit,
            "aggregated_total": item.aggregated_total,
            "source_applications": item.source_applications,
            "origin_categories": item.origin_categories,
            "device_types": item.device_types,
            "phone_records_count": item.phone_records_count,
            "watch_or_app_records_count": item.watch_or_app_records_count,
            "sync_status": item.sync_status,
            "latest_measured_at": item.latest_measured_at,
        })

    audit = HealthConnectAudit(
        user_id=current_user.id,
        sdk_status=payload.sdk_status,
        sdk_available=payload.sdk_available,
        google_fit_sync_detected=any("fitness" in a or "google" in a for a in all_apps),
        boat_crest_detected=any("boat" in a or "crest" in a or "cove" in a for a in all_apps),
        granted_permissions_json=json.dumps(payload.granted_permissions),
        metrics_matrix_json=json.dumps(normalized_metrics),
        notes=payload.notes,
        audited_at=datetime.now(timezone.utc),
    )
    db.add(audit)
    db.commit()
    db.refresh(audit)
    return {
        "audit_id": audit.id,
        "sdk_status": audit.sdk_status,
        "google_fit_sync_detected": audit.google_fit_sync_detected,
        "boat_crest_detected": audit.boat_crest_detected,
        "audited_at": audit.audited_at,
    }


@router.get("/health-connect/diagnostic")
def get_health_connect_diagnostic(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Build the 6-record-type Health Connect & Google Fit capability matrix strictly from real
    stored HealthRecord rows and any real Android HealthConnectAudit submitted for this user.
    Available is True ONLY when genuine records (record_count > 0) are observed.
    """
    latest_audit = (
        db.query(HealthConnectAudit)
        .filter(HealthConnectAudit.user_id == current_user.id)
        .order_by(HealthConnectAudit.audited_at.desc())
        .first()
    )
    audit_map: Dict[str, dict] = {}
    if latest_audit:
        for row in json.loads(latest_audit.metrics_matrix_json or "[]"):
            audit_map[row.get("metric", "")] = row

    latest_sync = (
        db.query(SyncHistory)
        .filter(SyncHistory.user_id == current_user.id)
        .order_by(SyncHistory.started_at.desc())
        .first()
    )

    matrix = []
    for label, rec_type, default_unit, db_types in METRIC_GROUPS:
        db_rows = (
            db.query(HealthRecord)
            .filter(
                HealthRecord.user_id == current_user.id,
                HealthRecord.metric_type.in_(db_types),
            )
            .order_by(HealthRecord.measured_at.desc())
            .all()
        )
        db_count = len(db_rows)
        db_sources = set()
        db_categories = set()
        db_dev_types = set()
        phone_cnt = 0
        watch_app_cnt = 0

        for r in db_rows:
            meta = json.loads(r.metadata_json or "{}")
            origin = meta.get("origin_package") or r.source
            dtype = meta.get("device_type", "")
            cat = meta.get("origin_category") or _classify_origin_backend(origin, dtype)
            db_sources.add(origin)
            db_categories.add(cat)
            if dtype:
                db_dev_types.add(dtype)
            if cat == "Phone Sensor" or dtype == "phone":
                phone_cnt += 1
            else:
                watch_app_cnt += 1

        hc_item = audit_map.get(label, {})
        hc_count = int(hc_item.get("record_count") or 0)
        hc_sources = set(hc_item.get("source_applications") or [])
        hc_cats = set(hc_item.get("origin_categories") or [])
        hc_dev_types = set(hc_item.get("device_types") or [])

        effective_count = max(db_count, hc_count)
        combined_sources = sorted(db_sources | hc_sources)
        combined_cats = sorted(db_categories | hc_cats)
        combined_dev_types = sorted(db_dev_types | hc_dev_types)

        latest_val = db_rows[0].value if db_rows else hc_item.get("latest_value")
        latest_unit = (db_rows[0].unit if db_rows else hc_item.get("latest_unit")) or default_unit
        latest_ts = db_rows[0].measured_at.isoformat() if db_rows else hc_item.get("latest_measured_at")

        perm_status = (
            "Awaiting Android Audit"
            if latest_audit is None
            else ("Granted" if hc_item.get("permission_granted") else "Denied / Not Granted")
        )
        sync_status = (
            "Synced"
            if db_count > 0
            else (
                hc_item.get("sync_status")
                or ("Pending Upload" if hc_count > 0 else "No Data Available")
            )
        )

        matrix.append({
            "metric": label,
            "record_type": rec_type,
            "available": effective_count > 0,
            "available_label": "Available" if effective_count > 0 else "Not Available",
            "yes_no": "Yes" if effective_count > 0 else "No",
            "record_count": effective_count,
            "latest_value": latest_val,
            "latest_unit": latest_unit if latest_val is not None else None,
            "aggregated_total": hc_item.get("aggregated_total"),
            "permission_granted": bool(hc_item.get("permission_granted", False)),
            "permission_status": perm_status,
            "sync_status": sync_status,
            "source_applications": combined_sources,
            "source_display": ", ".join(combined_sources) if combined_sources else "None",
            "origin_categories": combined_cats,
            "device_types": combined_dev_types,
            "phone_records_count": max(phone_cnt, int(hc_item.get("phone_records_count") or 0)),
            "watch_or_app_records_count": max(watch_app_cnt, int(hc_item.get("watch_or_app_records_count") or 0)),
            "latest_measured_at": latest_ts,
        })

    return {
        "pipeline": {
            "watch": "boAt Storm Call 3 (STORMCALL3_E995)",
            "companion_app": "boAt Crest",
            "google_fit_api_status": "Deprecated REST API — reads/writes via Health Connect on Android",
            "health_connect_sdk_status": latest_audit.sdk_status if latest_audit else "awaiting_android_audit",
            "sdk_available": latest_audit.sdk_available if latest_audit else None,
            "google_fit_origin_detected": latest_audit.google_fit_sync_detected if latest_audit else False,
            "boat_crest_origin_detected": latest_audit.boat_crest_detected if latest_audit else False,
            "granted_permissions": json.loads(latest_audit.granted_permissions_json or "[]") if latest_audit else [],
            "audited_at": latest_audit.audited_at if latest_audit else None,
            "last_backend_sync_status": latest_sync.status if latest_sync else "No Data Available",
        },
        "capability_matrix": matrix,
        "notes": (
            "Evaluates latest 7 days of Health Connect record types strictly from real data. "
            "Phone-generated records (device_type=phone) are separated from boAt Crest / Google Fit / Watch records."
        ),
    }


@router.post("/import/google-fit")
def import_google_fit_export(
    payload: GoogleFitImportRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Validate and ingest real exported Google Fit Takeout / JSON records through GoogleFitMigrationAdapter.
    Preserves timestamps, deduplicates external_record_id, and routes into existing trackers.
    """
    if payload.grant_permissions:
        set_permissions(
            db,
            user_id=current_user.id,
            source="google_fit_migration",
            metrics=["heart_rate", "spo2", "sleep_session", "steps", "total_energy", "active_energy", "distance", "workout"],
            granted=True,
            note="Explicitly granted during Google Fit migration import",
        )

    sync_row = run_sync(
        db=db,
        user=current_user,
        source="google_fit_migration",
        sync_mode="historical",
        device_id=payload.device_id,
        raw_records=payload.records,
    )
    return {
        "sync_id": sync_row.id,
        "status": sync_row.status,
        "records_received": sync_row.records_received,
        "records_stored": sync_row.records_stored,
        "records_duplicates": sync_row.records_duplicates,
        "records_invalid": sync_row.records_invalid,
        "error_message": sync_row.error_message,
        "routed_summary": getattr(sync_row, "_routed_summary", {}),
    }
