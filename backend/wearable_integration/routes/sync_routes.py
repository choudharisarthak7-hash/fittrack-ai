from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from wearable_integration.models.sync_history import SyncHistory
from wearable_integration.schemas.sync_schema import SyncTriggerRequest, SyncResponse
from wearable_integration.services.sync_service import run_sync

router = APIRouter(prefix="/wearables/sync", tags=["Wearable Sync"])


def _serialize_sync(s: SyncHistory) -> dict:
    return {
        "sync_id": s.id,
        "device_id": s.device_id,
        "source": s.source,
        "sync_mode": s.sync_mode,
        "status": s.status,
        "records_received": s.records_received,
        "records_stored": s.records_stored,
        "records_duplicates": s.records_duplicates,
        "records_invalid": s.records_invalid,
        "cursor_before": s.cursor_before,
        "cursor_after": s.cursor_after,
        "error_message": s.error_message,
        "routed_summary": getattr(s, "_routed_summary", {}),
        "started_at": s.started_at,
        "completed_at": s.completed_at,
    }


@router.post("", response_model=SyncResponse)
def trigger_sync(
    payload: SyncTriggerRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.device_id is None and not payload.source:
        raise HTTPException(status_code=400, detail="Provide either device_id or source to synchronize.")

    sync_row = run_sync(
        db=db,
        user=current_user,
        source=payload.source or "",
        sync_mode=payload.sync_mode,
        device_id=payload.device_id,
        raw_records=payload.raw_records,
        cursor=payload.cursor,
        simulate_failure=payload.simulate_failure,
    )
    return _serialize_sync(sync_row)


# Defined BEFORE /{sync_id} so FastAPI matches /history first
@router.get("/history")
def get_sync_history(
    device_id: Optional[int] = Query(None),
    limit: int = Query(25, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(SyncHistory).filter(SyncHistory.user_id == current_user.id)
    if device_id is not None:
        q = q.filter(SyncHistory.device_id == device_id)
    total = q.count()
    rows = q.order_by(SyncHistory.started_at.desc()).offset(offset).limit(limit).all()
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "history": [
            {
                "id": r.id,
                "device_id": r.device_id,
                "source": r.source,
                "sync_mode": r.sync_mode,
                "status": r.status,
                "records_received": r.records_received,
                "records_stored": r.records_stored,
                "records_duplicates": r.records_duplicates,
                "records_invalid": r.records_invalid,
                "cursor_after": r.cursor_after,
                "error_message": r.error_message,
                "retry_count": r.retry_count,
                "started_at": r.started_at,
                "completed_at": r.completed_at,
            }
            for r in rows
        ],
    }


@router.get("/{sync_id}", response_model=SyncResponse)
def get_sync_status(
    sync_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = (
        db.query(SyncHistory)
        .filter(SyncHistory.id == sync_id, SyncHistory.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Sync record not found or access denied.")
    return _serialize_sync(row)
