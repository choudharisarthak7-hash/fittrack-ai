import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.core.security import decode_access_token
from app.db.session import SessionLocal, get_db
from app.models.user import User
from app.models.wearable import (
    WearableBridgeSession,
    WearableConnection,
    WearableMetricPoint,
    WearableWorkoutSession,
)
from app.models.workout import WorkoutHistory
from app.services.wearable_analytics import (
    DEVICE_COMPATIBILITY_LIST,
    build_session_health_report,
    recompute_session_aggregates,
)

router = APIRouter(prefix="/wearables", tags=["Smartwatch & Wearables"])


class ConnectionUpsertRequest(BaseModel):
    device_id: str = Field(..., min_length=1, max_length=160)
    brand: str = Field(..., min_length=1, max_length=80)
    model: str = Field(..., min_length=1, max_length=120)
    platform: str = Field("web", max_length=32)
    connection_method: str = Field(..., min_length=1, max_length=120)
    capabilities: dict = Field(default_factory=dict)
    permissions_granted: bool = True


class SessionCreateRequest(BaseModel):
    session_uuid: Optional[str] = Field(None, max_length=96)
    workout_history_id: Optional[int] = None
    wearable_connection_id: Optional[int] = None
    exercise_name: str = Field("Workout", max_length=120)
    device_brand: str = Field("Unknown", max_length=80)
    device_model: str = Field("Wearable", max_length=120)
    connection_method: str = Field("unknown", max_length=120)


class UnifiedMetricSample(BaseModel):
    heart_rate_bpm: Optional[int] = Field(None, ge=30, le=240)
    active_calories_kcal: Optional[float] = Field(None, ge=0.0, le=10000.0)
    total_calories_kcal: Optional[float] = Field(None, ge=0.0, le=15000.0)
    steps: Optional[int] = Field(None, ge=0, le=200000)
    timestamp: str
    source: str = Field("wearable", max_length=64)
    measurement_kind: str = Field("measured", max_length=32)
    freshness: str = Field("live", max_length=32)
    data_quality: str = Field("valid", max_length=32)


class MetricBatchIngestRequest(BaseModel):
    samples: List[UnifiedMetricSample] = Field(..., min_length=1, max_length=250)


class SessionCompleteRequest(BaseModel):
    workout_history_id: Optional[int] = None
    duration_seconds: Optional[int] = Field(None, ge=0, le=86400)


def _parse_iso_epoch_ms(ts: str) -> float:
    try:
        clean = ts.replace("Z", "+00:00")
        dt = datetime.fromisoformat(clean)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.timestamp() * 1000.0
    except Exception:
        raise HTTPException(status_code=400, detail=f"Invalid ISO-8601 timestamp: '{ts}'")


@router.get("/capabilities")
def get_device_capability_registry(current_user: User = Depends(get_current_user)):
    return {"devices": DEVICE_COMPATIBILITY_LIST}


@router.get("/connections")
def list_wearable_connections(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(WearableConnection)
        .filter(WearableConnection.user_id == current_user.id)
        .order_by(WearableConnection.updated_at.desc())
        .all()
    )
    return {
        "connections": [
            {
                "id": c.id,
                "device_id": c.device_id,
                "brand": c.brand,
                "model": c.model,
                "platform": c.platform,
                "connection_method": c.connection_method,
                "capabilities": c.capabilities_json or {},
                "permissions_granted": bool(c.permissions_granted),
                "status": c.status,
                "updated_at": c.updated_at.isoformat() if c.updated_at else None,
            }
            for c in rows
        ]
    }


@router.post("/connections")
def register_wearable_connection(
    payload: ConnectionUpsertRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = (
        db.query(WearableConnection)
        .filter(
            WearableConnection.user_id == current_user.id,
            WearableConnection.device_id == payload.device_id,
        )
        .first()
    )
    if existing:
        existing.brand = payload.brand
        existing.model = payload.model
        existing.platform = payload.platform
        existing.connection_method = payload.connection_method
        existing.capabilities_json = payload.capabilities
        existing.permissions_granted = payload.permissions_granted
        existing.status = "connected" if payload.permissions_granted else "revoked"
        existing.revoked_at = None if payload.permissions_granted else datetime.now(timezone.utc).replace(tzinfo=None)
        conn = existing
    else:
        conn = WearableConnection(
            user_id=current_user.id,
            device_id=payload.device_id,
            brand=payload.brand,
            model=payload.model,
            platform=payload.platform,
            connection_method=payload.connection_method,
            capabilities_json=payload.capabilities,
            permissions_granted=payload.permissions_granted,
            status="connected" if payload.permissions_granted else "revoked",
        )
        db.add(conn)

    db.commit()
    db.refresh(conn)
    return {
        "id": conn.id,
        "device_id": conn.device_id,
        "brand": conn.brand,
        "model": conn.model,
        "status": conn.status,
        "permissions_granted": conn.permissions_granted,
    }


@router.post("/connections/{conn_id}/disconnect")
def disconnect_wearable_connection(
    conn_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conn = db.query(WearableConnection).filter(WearableConnection.id == conn_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Wearable connection not found.")
    if conn.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to modify this wearable connection.")
    conn.status = "disconnected"
    db.commit()
    return {"id": conn.id, "status": conn.status}


@router.post("/connections/{conn_id}/revoke")
def revoke_wearable_permissions(
    conn_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conn = db.query(WearableConnection).filter(WearableConnection.id == conn_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Wearable connection not found.")
    if conn.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to revoke this wearable connection.")
    conn.permissions_granted = False
    conn.status = "revoked"
    conn.revoked_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    return {"id": conn.id, "status": conn.status, "permissions_granted": False}


@router.post("/sessions")
def create_or_get_wearable_session(
    payload: SessionCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sess_uuid = payload.session_uuid or f"wear-{uuid.uuid4().hex[:12]}"
    existing = (
        db.query(WearableWorkoutSession)
        .filter(WearableWorkoutSession.session_uuid == sess_uuid)
        .first()
    )
    if existing:
        if existing.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Session belongs to another user.")
        return {"id": existing.id, "session_uuid": existing.session_uuid, "status": existing.status}

    if payload.workout_history_id is not None:
        wh = db.query(WorkoutHistory).filter(WorkoutHistory.id == payload.workout_history_id).first()
        if not wh or wh.user_id != current_user.id:
            raise HTTPException(status_code=404, detail="Linked workout history not found for user.")

    if payload.wearable_connection_id is not None:
        wc = db.query(WearableConnection).filter(WearableConnection.id == payload.wearable_connection_id).first()
        if not wc or wc.user_id != current_user.id:
            raise HTTPException(status_code=404, detail="Wearable connection not found for user.")
        if wc.status == "revoked" or not wc.permissions_granted:
            raise HTTPException(status_code=403, detail="Wearable connection permission has been revoked.")

    session = WearableWorkoutSession(
        session_uuid=sess_uuid,
        user_id=current_user.id,
        workout_history_id=payload.workout_history_id,
        wearable_connection_id=payload.wearable_connection_id,
        exercise_name=payload.exercise_name,
        device_brand=payload.device_brand,
        device_model=payload.device_model,
        connection_method=payload.connection_method,
        status="active",
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return {"id": session.id, "session_uuid": session.session_uuid, "status": session.status}


@router.post("/sessions/{session_uuid}/metrics")
def ingest_wearable_metrics(
    session_uuid: str,
    payload: MetricBatchIngestRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = (
        db.query(WearableWorkoutSession)
        .filter(WearableWorkoutSession.session_uuid == session_uuid)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Wearable workout session not found.")
    if session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to write metrics to this session.")

    if session.wearable_connection_id is not None:
        wc = db.query(WearableConnection).filter(WearableConnection.id == session.wearable_connection_id).first()
        if wc and (wc.status == "revoked" or not wc.permissions_granted):
            raise HTTPException(status_code=403, detail="Wearable permission was revoked; ingestion blocked.")

    inserted = 0
    for s in payload.samples:
        epoch_ms = _parse_iso_epoch_ms(s.timestamp)
        # Skip duplicate exact timestamp samples from retries
        dup = (
            db.query(WearableMetricPoint)
            .filter(
                WearableMetricPoint.session_id == session.id,
                WearableMetricPoint.recorded_epoch_ms == epoch_ms,
                WearableMetricPoint.heart_rate_bpm == s.heart_rate_bpm,
            )
            .first()
        )
        if dup:
            continue
        db.add(
            WearableMetricPoint(
                session_id=session.id,
                user_id=current_user.id,
                heart_rate_bpm=s.heart_rate_bpm,
                active_calories_kcal=s.active_calories_kcal,
                total_calories_kcal=s.total_calories_kcal,
                steps=s.steps,
                data_source=s.source,
                measurement_kind=s.measurement_kind,
                freshness=s.freshness,
                data_quality=s.data_quality,
                recorded_at=s.timestamp,
                recorded_epoch_ms=epoch_ms,
            )
        )
        inserted += 1

    db.flush()
    recompute_session_aggregates(db, session)
    db.commit()
    db.refresh(session)
    return {
        "session_uuid": session.session_uuid,
        "inserted_count": inserted,
        "avg_hr_bpm": session.avg_hr_bpm,
        "max_hr_bpm": session.max_hr_bpm,
        "active_calories_kcal": session.active_calories_kcal,
        "steps": session.steps,
        "data_quality": session.data_quality,
    }


@router.post("/sessions/{session_uuid}/complete")
def complete_wearable_session(
    session_uuid: str,
    payload: SessionCompleteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = (
        db.query(WearableWorkoutSession)
        .filter(WearableWorkoutSession.session_uuid == session_uuid)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Wearable workout session not found.")
    if session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to complete this session.")

    if payload.workout_history_id is not None:
        wh = db.query(WorkoutHistory).filter(WorkoutHistory.id == payload.workout_history_id).first()
        if not wh or wh.user_id != current_user.id:
            raise HTTPException(status_code=404, detail="Linked workout history not found.")
        session.workout_history_id = wh.id

    if payload.duration_seconds is not None:
        session.duration_seconds = payload.duration_seconds

    session.status = "completed"
    session.ended_at = datetime.now(timezone.utc).replace(tzinfo=None)
    recompute_session_aggregates(db, session)
    db.commit()
    db.refresh(session)
    return build_session_health_report(db, current_user, session)


@router.get("/sessions/{session_uuid}/summary")
def get_wearable_session_summary(
    session_uuid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = (
        db.query(WearableWorkoutSession)
        .filter(WearableWorkoutSession.session_uuid == session_uuid)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Wearable workout session not found.")
    if session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to view this wearable session.")
    return build_session_health_report(db, current_user, session)


@router.get("/analytics")
def get_wearable_analytics_overview(
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sessions = (
        db.query(WearableWorkoutSession)
        .filter(WearableWorkoutSession.user_id == current_user.id)
        .order_by(WearableWorkoutSession.started_at.desc(), WearableWorkoutSession.id.desc())
        .limit(limit)
        .all()
    )
    latest_report = build_session_health_report(db, current_user, sessions[0]) if sessions else None
    hr_sessions = [s for s in sessions if s.avg_hr_bpm is not None]
    avg_session_hr = (
        int(round(sum(s.avg_hr_bpm for s in hr_sessions) / len(hr_sessions))) if hr_sessions else None
    )

    return {
        "session_count": len(sessions),
        "avg_session_hr_bpm": avg_session_hr,
        "latest_report": latest_report,
        "sessions": [
            {
                "id": s.id,
                "session_uuid": s.session_uuid,
                "exercise_name": s.exercise_name,
                "device_brand": s.device_brand,
                "device_model": s.device_model,
                "status": s.status,
                "avg_hr_bpm": s.avg_hr_bpm,
                "max_hr_bpm": s.max_hr_bpm,
                "recovery_drop_bpm": s.recovery_drop_bpm,
                "active_calories_kcal": s.active_calories_kcal,
                "steps": s.steps,
                "duration_seconds": s.duration_seconds,
                "data_quality": s.data_quality,
                "missing_metrics": s.missing_metrics_json or [],
                "started_at": s.started_at.isoformat() if s.started_at else None,
            }
            for s in sessions
        ],
    }


# ==============================================================================
# TWO-SIDE WEB COMPANION BRIDGE (Laptop Web <-> Watch / Mobile Browser Companion)
# ==============================================================================


class BridgeJoinRequest(BaseModel):
    bridge_token: Optional[str] = None
    device_brand: str = Field("Companion Watch", min_length=1, max_length=80)
    device_model: str = Field("Phone / Watch Bridge", min_length=1, max_length=120)
    connection_method: str = Field("Two-Side Web Companion Bridge", min_length=1, max_length=120)


class BridgePushRequest(BaseModel):
    bridge_token: Optional[str] = None
    heart_rate_bpm: Optional[int] = Field(None, ge=30, le=240)
    active_calories_kcal: Optional[float] = Field(None, ge=0.0, le=10000.0)
    total_calories_kcal: Optional[float] = Field(None, ge=0.0, le=15000.0)
    steps: Optional[int] = Field(None, ge=0, le=200000)
    workout_duration_sec: Optional[int] = Field(None, ge=0, le=86400)
    timestamp: Optional[str] = None
    source: str = Field("companion_bridge", max_length=64)
    measurement_kind: str = Field("measured", max_length=32)


class _BridgeSocketHub:
    def __init__(self):
        self.rooms: Dict[str, Dict[WebSocket, str]] = {}

    async def connect(self, pair_code: str, ws: WebSocket, role: str):
        await ws.accept()
        self.rooms.setdefault(pair_code, {})[ws] = role

    def disconnect(self, pair_code: str, ws: WebSocket):
        room = self.rooms.get(pair_code)
        if room and ws in room:
            del room[ws]
            if not room:
                del self.rooms[pair_code]

    async def broadcast(self, pair_code: str, message: dict, exclude: Optional[WebSocket] = None):
        room = self.rooms.get(pair_code)
        if not room:
            return
        dead: List[WebSocket] = []
        for ws in list(room.keys()):
            if ws is exclude:
                continue
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(pair_code, ws)


_bridge_hub = _BridgeSocketHub()


def _hash_bridge_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _authorize_bridge_access(
    db: Session,
    pair_code: str,
    bridge_token: Optional[str] = None,
    authorization: Optional[str] = None,
) -> WearableBridgeSession:
    code_clean = pair_code.strip().upper()
    bridge = db.query(WearableBridgeSession).filter(WearableBridgeSession.pair_code == code_clean).first()
    if not bridge or bridge.status == "closed":
        raise HTTPException(status_code=404, detail="Pairing session not found or closed.")
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    if bridge.expires_at < now_naive:
        bridge.status = "closed"
        db.commit()
        raise HTTPException(status_code=410, detail="Pairing code expired. Generate a new code on FitTrack Web.")

    # 1. Check scoped bridge token
    if bridge_token:
        cand_hash = _hash_bridge_token(bridge_token.strip())
        if hmac.compare_digest(cand_hash, bridge.bridge_token_hash):
            return bridge

    # 2. Check logged-in user JWT
    if authorization and authorization.lower().startswith("bearer "):
        jwt_token = authorization.split(" ", 1)[1].strip()
        payload = decode_access_token(jwt_token)
        if payload and str(payload.get("sub")) == str(bridge.user_id):
            return bridge

    raise HTTPException(status_code=401, detail="Unauthorized companion bridge credentials.")


@router.post("/bridge/pair")
def create_web_companion_pair_session(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    pair_code = "".join(secrets.choice(alphabet) for _ in range(6))
    while db.query(WearableBridgeSession).filter(WearableBridgeSession.pair_code == pair_code).first():
        pair_code = "".join(secrets.choice(alphabet) for _ in range(6))

    raw_token = secrets.token_urlsafe(24)
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    expires_at = now_naive + timedelta(minutes=15)

    bridge = WearableBridgeSession(
        pair_code=pair_code,
        user_id=current_user.id,
        bridge_token_hash=_hash_bridge_token(raw_token),
        status="waiting",
        expires_at=expires_at,
    )
    db.add(bridge)
    db.commit()
    db.refresh(bridge)

    return {
        "pair_code": bridge.pair_code,
        "bridge_token": raw_token,
        "status": bridge.status,
        "expires_at": bridge.expires_at.isoformat(),
    }


@router.post("/bridge/{pair_code}/join")
async def join_companion_bridge(
    pair_code: str,
    payload: BridgeJoinRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    bridge = _authorize_bridge_access(db, pair_code, bridge_token=payload.bridge_token, authorization=authorization)
    bridge.companion_connected = True
    bridge.status = "connected"
    bridge.device_brand = payload.device_brand
    bridge.device_model = payload.device_model
    bridge.connection_method = payload.connection_method
    db.commit()
    db.refresh(bridge)

    await _bridge_hub.broadcast(
        bridge.pair_code,
        {
            "type": "status",
            "status": "connected",
            "device": {
                "id": f"bridge-{bridge.pair_code}",
                "brand": bridge.device_brand,
                "model": bridge.device_model,
                "platform": "companion_web",
                "connection_method": bridge.connection_method,
                "connection_status": "connected",
            },
        },
    )
    return {
        "pair_code": bridge.pair_code,
        "status": bridge.status,
        "companion_connected": bridge.companion_connected,
        "device_brand": bridge.device_brand,
        "device_model": bridge.device_model,
    }


@router.post("/bridge/{pair_code}/push")
async def push_companion_bridge_metric(
    pair_code: str,
    payload: BridgePushRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    bridge = _authorize_bridge_access(db, pair_code, bridge_token=payload.bridge_token, authorization=authorization)
    ts_iso = payload.timestamp or datetime.now(timezone.utc).isoformat()
    _parse_iso_epoch_ms(ts_iso)

    packet = {
        "heart_rate_bpm": payload.heart_rate_bpm,
        "active_calories_kcal": payload.active_calories_kcal,
        "total_calories_kcal": payload.total_calories_kcal,
        "steps": payload.steps,
        "workout_duration_sec": payload.workout_duration_sec,
        "timestamp": ts_iso,
        "source": payload.source,
        "measurement_kind": payload.measurement_kind,
        "device": {
            "id": f"bridge-{bridge.pair_code}",
            "brand": bridge.device_brand,
            "model": bridge.device_model,
            "platform": "companion_web",
            "connection_method": bridge.connection_method,
            "connection_status": "connected",
        },
    }
    bridge.companion_connected = True
    bridge.status = "connected"
    bridge.packet_seq += 1
    bridge.latest_packet_json = packet
    db.commit()

    await _bridge_hub.broadcast(bridge.pair_code, {"type": "metric", "seq": bridge.packet_seq, "payload": packet})
    return {"pair_code": bridge.pair_code, "seq": bridge.packet_seq, "accepted": True}


@router.get("/bridge/{pair_code}/poll")
def poll_companion_bridge(
    pair_code: str,
    since_seq: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bridge = (
        db.query(WearableBridgeSession)
        .filter(WearableBridgeSession.pair_code == pair_code.strip().upper())
        .first()
    )
    if not bridge:
        raise HTTPException(status_code=404, detail="Bridge session not found.")
    if bridge.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to poll this bridge session.")

    return {
        "pair_code": bridge.pair_code,
        "status": bridge.status,
        "companion_connected": bridge.companion_connected,
        "device": {
            "id": f"bridge-{bridge.pair_code}",
            "brand": bridge.device_brand,
            "model": bridge.device_model,
            "platform": "companion_web",
            "connection_method": bridge.connection_method,
            "connection_status": "connected" if bridge.companion_connected else "waiting",
        },
        "packet_seq": bridge.packet_seq,
        "latest_packet": bridge.latest_packet_json if bridge.packet_seq > since_seq else None,
    }


@router.delete("/bridge/{pair_code}")
async def close_companion_bridge(
    pair_code: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    bridge = (
        db.query(WearableBridgeSession)
        .filter(WearableBridgeSession.pair_code == pair_code.strip().upper())
        .first()
    )
    if not bridge:
        raise HTTPException(status_code=404, detail="Bridge session not found.")
    if bridge.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to close this bridge session.")
    bridge.status = "closed"
    bridge.companion_connected = False
    db.commit()
    await _bridge_hub.broadcast(bridge.pair_code, {"type": "status", "status": "disconnected", "reason": "bridge_closed"})
    return {"pair_code": bridge.pair_code, "status": "closed"}


@router.websocket("/bridge/ws/{pair_code}")
async def wearable_bridge_websocket(
    websocket: WebSocket,
    pair_code: str,
    role: str = Query("web"),
    token: Optional[str] = Query(None),
    bridge_token: Optional[str] = Query(None),
):
    db = SessionLocal()
    code_clean = pair_code.strip().upper()
    try:
        try:
            _authorize_bridge_access(
                db,
                code_clean,
                bridge_token=bridge_token,
                authorization=f"Bearer {token}" if token else None,
            )
        except HTTPException:
            await websocket.close(code=4401)
            return
    finally:
        db.close()

    await _bridge_hub.connect(code_clean, websocket, role)
    try:
        while True:
            data = await websocket.receive_json()
            if role == "companion" and isinstance(data, dict):
                # Validate and forward live companion updates cleanly
                msg_type = data.get("type")
                if msg_type == "metric" and isinstance(data.get("payload"), dict):
                    p = data["payload"]
                    hr = p.get("heart_rate_bpm")
                    if hr is not None and (not isinstance(hr, (int, float)) or hr < 30 or hr > 240):
                        continue
                    await _bridge_hub.broadcast(code_clean, data, exclude=websocket)
                elif msg_type == "status":
                    await _bridge_hub.broadcast(code_clean, data, exclude=websocket)
    except WebSocketDisconnect:
        _bridge_hub.disconnect(code_clean, websocket)
        if role == "companion":
            await _bridge_hub.broadcast(
                code_clean,
                {"type": "status", "status": "disconnected", "reason": "companion_socket_disconnected"},
            )
