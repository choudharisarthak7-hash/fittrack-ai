"""
Android Wearable Connector API v1 Router
----------------------------------------
Implements the exact Retrofit contract extracted from FitTrackAI-Wearable-Connector-dev.apk
(com.fittrack.wearable.dev v0.6.0-phase6-dev) while keeping all legacy /api/wearables/* routes intact.

Endpoints:
  Website JWT only:
    - POST /api/v1/wearables/link-token
    - GET  /api/v1/wearables/connections
    - POST /api/v1/wearables/connections/{connection_id}/revoke
  Unauthenticated (one-time link_token exchange):
    - POST /api/v1/wearables/link
  Dual Auth (Android device_token Bearer OR website HS256 JWT Bearer):
    - POST   /api/v1/wearables/unlink
    - POST   /api/v1/wearables/devices
    - GET    /api/v1/wearables/devices
    - DELETE /api/v1/wearables/devices/{device_id}
    - POST   /api/v1/health-sync
    - GET    /api/v1/health-sync/status
    - GET    /api/v1/health-sync/history
"""

from __future__ import annotations

import hashlib
import json
import math
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response, status
from fastapi.security import OAuth2PasswordBearer
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import get_current_user
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.user import User
from app.models.wearable import (
    BleGattTransferLog,
    WearableAccountLink,
    WearableHealthRecord,
    WearableLinkToken,
    WearableSyncLog,
    WearableV1Device,
)
from app.services.ble_gatt_server import ble_gatt_receiver
from app.services.bt_rfcomm_receiver import bt_receiver
from app.services.hybrid_transport import (
    DEFAULT_BACKEND_PORT,
    TRANSPORT_PRIORITY,
    build_transport_candidates,
    detect_local_ipv4_addresses,
    enable_usb_adb_reverse,
    format_adb_reverse_command,
    get_usb_adb_status,
    infer_http_transport,
    locate_adb_executable,
    transport_state,
    utcnow_iso,
)

router = APIRouter(tags=["Wearable Connector API v1"])

_bearer_optional = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

DEFAULT_QR_API_BASE = "http://127.0.0.1:8000/"
LINK_TOKEN_TTL_MINUTES = 10
DEVICE_TOKEN_PREFIX = "ftd_"
IST_TZ = timezone(timedelta(hours=5, minutes=30))
ALLOWED_CONNECTION_METHODS = {"ble", "health_connect"}
MAX_SYNC_METRICS_PER_REQUEST = 1000

# User-approved validation rules: heart_rate accepts 1..260 bpm matching Android APK.
METRIC_VALIDATION_RULES: Dict[str, Dict[str, Any]] = {
    "heart_rate": {"unit": "bpm", "min": 1.0, "max": 260.0, "min_inclusive": True},
    "spo2": {"unit": "percent", "min": 0.0, "max": 100.0, "min_inclusive": False},
    "steps": {"unit": "count", "min": 0.0, "max": 500000.0, "min_inclusive": False},
    "active_calories": {"unit": "kcal", "min": 0.0, "max": 50000.0, "min_inclusive": False},
    "total_calories": {"unit": "kcal", "min": 0.0, "max": 100000.0, "min_inclusive": False},
    "sleep_session": {"unit": "minutes", "min": 0.0, "max": 1440.0, "min_inclusive": False},
    "battery_level": {"unit": "percent", "min": 0.0, "max": 100.0, "min_inclusive": True},
}


# ------------------------------------------------------------------------------
# Helpers
# ------------------------------------------------------------------------------


def _utcnow_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _format_utc_iso(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        aware = dt.replace(tzinfo=timezone.utc)
    else:
        aware = dt.astimezone(timezone.utc)
    return aware.strftime("%Y-%m-%dT%H:%M:%SZ")


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def _parse_iso_datetime(ts: str) -> datetime:
    clean = ts.strip()
    if not clean:
        raise ValueError("Empty timestamp")
    if clean.endswith("Z"):
        clean = clean[:-1] + "+00:00"
    dt = datetime.fromisoformat(clean)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _parse_offset_tz(offset_str: Optional[str]) -> timezone:
    if not offset_str:
        return IST_TZ
    clean = offset_str.strip()
    if not clean or clean.upper() == "Z":
        return timezone.utc
    try:
        sign = 1 if clean[0] == "+" else -1
        parts = clean[1:].split(":")
        hours = int(parts[0])
        mins = int(parts[1]) if len(parts) > 1 else 0
        return timezone(timedelta(minutes=sign * (hours * 60 + mins)))
    except Exception:
        return IST_TZ


def _normalize_api_base(raw_url: Optional[str]) -> str:
    candidate = (raw_url or DEFAULT_QR_API_BASE).strip()
    if not candidate:
        raise HTTPException(status_code=400, detail="api_base must not be empty.")
    parsed = urlparse(candidate)
    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(
            status_code=400,
            detail="api_base must include scheme (http:// or https://) and host.",
        )
    if settings.ENVIRONMENT == "production" and scheme != "https":
        raise HTTPException(
            status_code=400,
            detail="HTTPS is required for api_base in production.",
        )
    return candidate if candidate.endswith("/") else candidate + "/"


def _serialize_device(dev: WearableV1Device) -> Dict[str, Any]:
    return {
        "id": dev.id,
        "connection_id": dev.connection_id,
        "device_name": dev.device_name,
        "manufacturer": dev.manufacturer,
        "device_identifier": dev.device_identifier,
        "connection_method": dev.connection_method,
        "gatt_summary_json": dev.gatt_summary_json,
        "last_connected_at": dev.last_connected_at,
        "created_at": _format_utc_iso(dev.created_at),
        "battery_level_pct": dev.battery_level_pct,
        "last_synced_at": _format_utc_iso(dev.last_synced_at),
    }


def _serialize_connection(link: WearableAccountLink) -> Dict[str, Any]:
    return {
        "id": link.id,
        "device_label": link.device_label,
        "app_version": link.app_version,
        "os_version": link.os_version,
        "account_label": link.account_label,
        "api_base": link.api_base,
        "is_active": bool(link.is_active and link.revoked_at is None),
        "linked_at": _format_utc_iso(link.linked_at),
        "last_sync_at": _format_utc_iso(link.last_sync_at),
        "last_sync_status": link.last_sync_status,
        "last_transport": link.last_transport,
        "revoked_at": _format_utc_iso(link.revoked_at),
    }


def _resolve_request_transport(
    request: Optional[Request],
    header_transport: Optional[str] = None,
    body_transport: Optional[str] = None,
) -> str:
    client_host = request.client.host if (request is not None and request.client is not None) else None
    host_header = request.headers.get("host") if request is not None else None
    return infer_http_transport(
        header_transport=header_transport,
        body_transport=body_transport,
        client_host=client_host,
        host_header=host_header,
    )


# ------------------------------------------------------------------------------
# Dual Authentication (Android opaque device_token OR Website HS256 JWT)
# ------------------------------------------------------------------------------


@dataclass
class WearableAuthContext:
    user: User
    connection: Optional[WearableAccountLink]
    via_device_token: bool


def get_wearable_auth(
    token: Optional[str] = Depends(_bearer_optional),
    db: Session = Depends(get_db),
) -> WearableAuthContext:
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token missing.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 1. Check opaque Android device_token hash
    token_hash = _hash_token(token)
    link = (
        db.query(WearableAccountLink)
        .filter(WearableAccountLink.token_hash == token_hash)
        .first()
    )
    if link:
        if not link.is_active or link.revoked_at is not None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Device token has been revoked. Please re-link via QR code.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        user = db.query(User).filter(User.id == link.user_id).first()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account not found for device token.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return WearableAuthContext(user=user, connection=link, via_device_token=True)

    # If it looks like a device token prefix, reject immediately without JWT decode.
    if token.startswith(DEVICE_TOKEN_PREFIX):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or revoked device token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 2. Fall back to standard website HS256 JWT
    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        uid = int(payload["sub"])
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = db.query(User).filter(User.id == uid).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or session revoked.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return WearableAuthContext(user=user, connection=None, via_device_token=False)


# ------------------------------------------------------------------------------
# Request Schemas (exact @SerializedName contract from Android APK)
# ------------------------------------------------------------------------------


class LinkTokenCreateRequest(BaseModel):
    api_base: Optional[str] = Field(None, max_length=255)


class LinkTokenExchangeRequest(BaseModel):
    link_token: str = Field(..., min_length=16, max_length=256)
    device_label: Optional[str] = Field("Android Wearable Connector", max_length=160)
    app_version: Optional[str] = Field(None, max_length=64)
    os_version: Optional[str] = Field(None, max_length=64)


class WearableDeviceRequest(BaseModel):
    device_name: str = Field(..., min_length=1, max_length=160)
    manufacturer: Optional[str] = Field(None, max_length=120)
    device_identifier: str = Field(..., min_length=1, max_length=160)
    connection_method: str = Field(..., min_length=1, max_length=32)
    gatt_summary_json: Optional[str] = None
    last_connected_at: Optional[str] = Field(None, max_length=64)


class DeviceSummaryIn(BaseModel):
    remote_device_id: Optional[str] = Field(None, max_length=64)
    device_name: str = Field("Android Wearable Connector", max_length=160)
    manufacturer: Optional[str] = Field(None, max_length=120)
    device_identifier: Optional[str] = Field(None, max_length=160)
    connection_method: str = Field("health_connect", max_length=32)


class SyncMetadataIn(BaseModel):
    sync_id: str = Field(..., min_length=1, max_length=96)
    synced_at: Optional[str] = Field(None, max_length=64)
    transport: Optional[str] = Field(None, max_length=32)


class HealthSyncPayloadIn(BaseModel):
    device: DeviceSummaryIn
    sync: SyncMetadataIn
    metrics: List[Dict[str, Any]] = Field(default_factory=list)


# ------------------------------------------------------------------------------
# Website Link-Token Generation & Connection Management (Website JWT only)
# ------------------------------------------------------------------------------


@router.post("/wearables/link-token")
def create_qr_link_token(
    payload: Optional[LinkTokenCreateRequest] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    api_base = _normalize_api_base(payload.api_base if payload else None)
    raw_link_token = secrets.token_urlsafe(32)  # 43 chars >= APK minimum 16
    now_naive = _utcnow_naive()
    expires_at = now_naive + timedelta(minutes=LINK_TOKEN_TTL_MINUTES)

    row = WearableLinkToken(
        user_id=current_user.id,
        token_hash=_hash_token(raw_link_token),
        api_base=api_base,
        expires_at=expires_at,
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    # Strictly matches QrLinkPayloadParser: {v: 1, api_base, link_token}
    # Never includes password, access_token, refresh_token, or device_token.
    qr_payload = {
        "v": 1,
        "api_base": api_base,
        "link_token": raw_link_token,
    }
    bt_stat = bt_receiver.status()
    candidates = build_transport_candidates(
        port=DEFAULT_BACKEND_PORT,
        preferred_wifi_base=api_base if ("127.0.0.1" not in api_base and "localhost" not in api_base) else None,
        bt_status=bt_stat,
    )
    hybrid_qr_payload = {
        "v": 1,
        "api_base": api_base,
        "link_token": raw_link_token,
        "transports": [
            {
                "method": c["method"],
                "priority": c["priority"],
                "api_base": c.get("api_base"),
                "service_uuid": c.get("service_uuid"),
                "rfcomm_channel": c.get("rfcomm_channel"),
            }
            for c in candidates
        ],
    }
    return {
        "id": row.id,
        "api_base": api_base,
        "link_token": raw_link_token,
        "expires_at": _format_utc_iso(expires_at),
        "ttl_seconds": LINK_TOKEN_TTL_MINUTES * 60,
        "qr_payload": qr_payload,
        "qr_json": json.dumps(qr_payload, separators=(",", ":")),
        "hybrid_qr_payload": hybrid_qr_payload,
        "hybrid_qr_json": json.dumps(hybrid_qr_payload, separators=(",", ":")),
        "available_transports": candidates,
    }


@router.get("/wearables/connections")
def list_v1_account_connections(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(WearableAccountLink)
        .filter(WearableAccountLink.user_id == current_user.id)
        .order_by(WearableAccountLink.is_active.desc(), WearableAccountLink.linked_at.desc())
        .all()
    )
    return {"connections": [_serialize_connection(r) for r in rows]}


@router.post("/wearables/connections/{connection_id}/revoke")
def revoke_v1_account_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    link = db.query(WearableAccountLink).filter(WearableAccountLink.id == connection_id).first()
    if not link:
        raise HTTPException(status_code=404, detail="Wearable account link not found.")
    if link.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to revoke this wearable link.")

    if link.is_active or link.revoked_at is None:
        link.is_active = False
        link.revoked_at = _utcnow_naive()
        db.commit()
        db.refresh(link)

    return {"status": "revoked", "connection": _serialize_connection(link)}


# ------------------------------------------------------------------------------
# Android Linking & Unlinking Endpoints (Exact APK Contract)
# ------------------------------------------------------------------------------


@router.post("/wearables/link")
def exchange_qr_link_token(
    payload: LinkTokenExchangeRequest,
    request: Request,
    x_fittrack_transport: Optional[str] = Header(None, alias="X-FitTrack-Transport"),
    db: Session = Depends(get_db),
):
    token_hash = _hash_token(payload.link_token)
    link_tok = (
        db.query(WearableLinkToken)
        .filter(WearableLinkToken.token_hash == token_hash)
        .first()
    )
    if not link_tok:
        raise HTTPException(status_code=404, detail="Invalid linking token.")
    if link_tok.revoked_at is not None:
        raise HTTPException(status_code=401, detail="Linking token has been revoked.")
    if link_tok.used_at is not None:
        raise HTTPException(status_code=409, detail="Linking token already used.")

    now_naive = _utcnow_naive()
    if link_tok.expires_at < now_naive:
        raise HTTPException(
            status_code=401,
            detail="Linking token expired. Generate a new QR code on FitTrack Web.",
        )

    # Atomic single-use claim to prevent race-condition replay.
    claimed = (
        db.query(WearableLinkToken)
        .filter(
            WearableLinkToken.id == link_tok.id,
            WearableLinkToken.used_at.is_(None),
            WearableLinkToken.revoked_at.is_(None),
        )
        .update({"used_at": now_naive}, synchronize_session=False)
    )
    if claimed != 1:
        db.rollback()
        raise HTTPException(status_code=409, detail="Linking token already used.")

    user = db.query(User).filter(User.id == link_tok.user_id).first()
    if not user:
        db.rollback()
        raise HTTPException(status_code=404, detail="User account for linking token not found.")

    raw_device_token = f"{DEVICE_TOKEN_PREFIX}{secrets.token_urlsafe(36)}"
    account_label = f"{user.full_name} ({user.email})" if user.full_name else user.email
    device_label = (payload.device_label or "Android Wearable Connector").strip()[:160] or "Android Wearable Connector"

    inferred_transport = _resolve_request_transport(request, header_transport=x_fittrack_transport)
    account_link = WearableAccountLink(
        user_id=user.id,
        token_hash=_hash_token(raw_device_token),
        device_label=device_label,
        app_version=(payload.app_version or "").strip()[:64] or None,
        os_version=(payload.os_version or "").strip()[:64] or None,
        account_label=account_label[:200],
        api_base=link_tok.api_base,
        is_active=True,
        linked_at=now_naive,
        last_transport=inferred_transport,
    )
    db.add(account_link)
    db.commit()
    db.refresh(account_link)
    transport_state.record_activity(inferred_transport, reason="link")

    return {
        "device_token": raw_device_token,
        "token_type": "bearer",
        "connection_id": account_link.id,
        "account_label": account_link.account_label,
        "linked_at": _format_utc_iso(account_link.linked_at),
    }


def revoke_link_for_auth(auth: WearableAuthContext, db: Session) -> Dict[str, Any]:
    now_naive = _utcnow_naive()
    revoked_count = 0

    if auth.via_device_token and auth.connection is not None:
        if auth.connection.is_active or auth.connection.revoked_at is None:
            auth.connection.is_active = False
            auth.connection.revoked_at = now_naive
            revoked_count = 1
    else:
        active_links = (
            db.query(WearableAccountLink)
            .filter(
                WearableAccountLink.user_id == auth.user.id,
                WearableAccountLink.is_active == True,  # noqa: E712
                WearableAccountLink.revoked_at.is_(None),
            )
            .all()
        )
        for link in active_links:
            link.is_active = False
            link.revoked_at = now_naive
            revoked_count += 1

        unused_tokens = (
            db.query(WearableLinkToken)
            .filter(
                WearableLinkToken.user_id == auth.user.id,
                WearableLinkToken.used_at.is_(None),
                WearableLinkToken.revoked_at.is_(None),
            )
            .all()
        )
        for tok in unused_tokens:
            tok.revoked_at = now_naive

    db.commit()
    return {"status": "unlinked", "revoked_count": revoked_count}


@router.post("/wearables/unlink")
def unlink_wearable_account(
    auth: WearableAuthContext = Depends(get_wearable_auth),
    db: Session = Depends(get_db),
):
    return revoke_link_for_auth(auth=auth, db=db)


# ------------------------------------------------------------------------------
# Device Registration Endpoints (Exact APK Contract)
# ------------------------------------------------------------------------------


def upsert_v1_device(
    payload: WearableDeviceRequest,
    auth: WearableAuthContext,
    db: Session,
    transport: Optional[str] = None,
) -> Dict[str, Any]:
    method = payload.connection_method.strip().lower()
    if method not in ALLOWED_CONNECTION_METHODS:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid connection_method '{method}'. Expected one of: ble, health_connect.",
        )

    if payload.last_connected_at:
        try:
            _parse_iso_datetime(payload.last_connected_at)
        except Exception:
            raise HTTPException(
                status_code=422,
                detail=f"Invalid ISO-8601 last_connected_at: '{payload.last_connected_at}'.",
            )

    if payload.gatt_summary_json:
        try:
            json.loads(payload.gatt_summary_json)
        except Exception:
            raise HTTPException(
                status_code=422,
                detail="gatt_summary_json must be a valid JSON string.",
            )

    ident = payload.device_identifier.strip()
    existing = (
        db.query(WearableV1Device)
        .filter(
            WearableV1Device.user_id == auth.user.id,
            WearableV1Device.device_identifier == ident,
            WearableV1Device.connection_method == method,
        )
        .first()
    )
    if existing:
        existing.device_name = payload.device_name.strip()
        if payload.manufacturer is not None:
            existing.manufacturer = payload.manufacturer.strip() or None
        if payload.gatt_summary_json is not None:
            existing.gatt_summary_json = payload.gatt_summary_json
        if payload.last_connected_at is not None:
            existing.last_connected_at = payload.last_connected_at
        if auth.connection is not None:
            existing.connection_id = auth.connection.id
        dev = existing
    else:
        dev = WearableV1Device(
            user_id=auth.user.id,
            connection_id=auth.connection.id if auth.connection else None,
            device_name=payload.device_name.strip(),
            manufacturer=(payload.manufacturer or "").strip() or None,
            device_identifier=ident,
            connection_method=method,
            gatt_summary_json=payload.gatt_summary_json,
            last_connected_at=payload.last_connected_at,
        )
        db.add(dev)

    if auth.connection is not None and transport:
        auth.connection.last_transport = transport

    db.commit()
    db.refresh(dev)
    if transport:
        transport_state.record_activity(transport, reason="register_device")
    return _serialize_device(dev)


@router.post("/wearables/devices")
def register_v1_device(
    payload: WearableDeviceRequest,
    request: Request,
    x_fittrack_transport: Optional[str] = Header(None, alias="X-FitTrack-Transport"),
    auth: WearableAuthContext = Depends(get_wearable_auth),
    db: Session = Depends(get_db),
):
    inferred_transport = _resolve_request_transport(request, header_transport=x_fittrack_transport)
    return upsert_v1_device(payload=payload, auth=auth, db=db, transport=inferred_transport)


@router.get("/wearables/devices")
def list_v1_devices(
    auth: WearableAuthContext = Depends(get_wearable_auth),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(WearableV1Device)
        .filter(WearableV1Device.user_id == auth.user.id)
        .order_by(WearableV1Device.updated_at.desc(), WearableV1Device.id.desc())
        .all()
    )
    # APK Retrofit expects Call<List<WearableDeviceResponseDto>> (bare JSON array).
    return [_serialize_device(r) for r in rows]


@router.delete("/wearables/devices/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_v1_device(
    device_id: int,
    auth: WearableAuthContext = Depends(get_wearable_auth),
    db: Session = Depends(get_db),
):
    dev = db.query(WearableV1Device).filter(WearableV1Device.id == device_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Wearable device not found.")
    if dev.user_id != auth.user.id:
        raise HTTPException(status_code=403, detail="Not authorized to delete this wearable device.")
    db.delete(dev)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------------------------
# Health Sync Ingestion, Status & History (Exact APK Contract)
# ------------------------------------------------------------------------------


def _validate_metric_item(idx: int, raw: Dict[str, Any]) -> tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]]]:
    client_record_id = raw.get("client_record_id")
    mtype = raw.get("type")

    def reject(reason: str) -> tuple[None, Dict[str, Any]]:
        return None, {
            "index": idx,
            "client_record_id": str(client_record_id) if client_record_id is not None else None,
            "type": str(mtype) if mtype is not None else None,
            "reason": reason,
        }

    if not isinstance(client_record_id, str) or not client_record_id.strip():
        return reject("Missing or invalid client_record_id.")
    cid = client_record_id.strip()[:128]

    if not isinstance(mtype, str) or mtype.strip().lower() not in METRIC_VALIDATION_RULES:
        return reject(f"Unsupported metric type: '{mtype}'.")
    clean_type = mtype.strip().lower()
    rule = METRIC_VALIDATION_RULES[clean_type]

    val_raw = raw.get("value")
    if isinstance(val_raw, bool) or not isinstance(val_raw, (int, float)):
        return reject(f"Invalid numeric value for '{clean_type}': {val_raw!r}.")
    val = float(val_raw)
    if not math.isfinite(val):
        return reject(f"Non-finite value for '{clean_type}'.")

    if rule["min_inclusive"]:
        if val < rule["min"] or val > rule["max"]:
            return reject(
                f"Value {val} for '{clean_type}' out of allowed range ({rule['min']} to {rule['max']} {rule['unit']})."
            )
    else:
        if val <= rule["min"] or val > rule["max"]:
            return reject(
                f"Value {val} for '{clean_type}' out of allowed range (>{rule['min']} to {rule['max']} {rule['unit']})."
            )

    recorded_at_raw = raw.get("recorded_at")
    if not isinstance(recorded_at_raw, str) or not recorded_at_raw.strip():
        return reject("Missing recorded_at timestamp.")
    try:
        recorded_dt = _parse_iso_datetime(recorded_at_raw)
    except Exception:
        return reject(f"Invalid ISO-8601 recorded_at: '{recorded_at_raw}'.")

    start_iso = None
    start_dt = None
    if raw.get("start_time") is not None:
        if not isinstance(raw["start_time"], str):
            return reject("Invalid start_time format.")
        try:
            start_dt = _parse_iso_datetime(raw["start_time"])
            start_iso = start_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        except Exception:
            return reject(f"Invalid ISO-8601 start_time: '{raw['start_time']}'.")

    end_iso = None
    end_dt = None
    if raw.get("end_time") is not None:
        if not isinstance(raw["end_time"], str):
            return reject("Invalid end_time format.")
        try:
            end_dt = _parse_iso_datetime(raw["end_time"])
            end_iso = end_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        except Exception:
            return reject(f"Invalid ISO-8601 end_time: '{raw['end_time']}'.")

    if start_dt is not None and end_dt is not None and end_dt < start_dt:
        return reject("end_time must be on or after start_time.")

    tz_offset_raw = raw.get("timezone_offset")
    tz_offset = tz_offset_raw.strip()[:16] if isinstance(tz_offset_raw, str) and tz_offset_raw.strip() else None
    local_tz = _parse_offset_tz(tz_offset)
    local_date = recorded_dt.astimezone(local_tz).strftime("%Y-%m-%d")

    metadata_raw = raw.get("metadata_json")
    metadata_str = None
    if metadata_raw is not None:
        if isinstance(metadata_raw, str):
            if metadata_raw.strip():
                try:
                    json.loads(metadata_raw)
                except Exception:
                    return reject("metadata_json is not valid JSON.")
                metadata_str = metadata_raw
        else:
            return reject("metadata_json must be a JSON-encoded string.")

    source_raw = raw.get("source")
    source = source_raw.strip()[:160] if isinstance(source_raw, str) and source_raw.strip() else "unknown"
    source_label_raw = raw.get("source_label")
    source_label = (
        source_label_raw.strip()[:120]
        if isinstance(source_label_raw, str) and source_label_raw.strip()
        else None
    )
    source_record_raw = raw.get("source_record_id")
    source_record_id = (
        source_record_raw.strip()[:160]
        if isinstance(source_record_raw, str) and source_record_raw.strip()
        else None
    )
    unit_raw = raw.get("unit")
    unit = unit_raw.strip()[:24] if isinstance(unit_raw, str) and unit_raw.strip() else rule["unit"]

    return {
        "client_record_id": cid,
        "metric_type": clean_type,
        "value": val,
        "unit": unit,
        "recorded_at": recorded_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "recorded_epoch_ms": recorded_dt.timestamp() * 1000.0,
        "local_date": local_date,
        "timezone_offset": tz_offset,
        "start_time": start_iso,
        "end_time": end_iso,
        "source": source,
        "source_label": source_label,
        "source_record_id": source_record_id,
        "metadata_json": metadata_str,
    }, None


def ingest_health_sync_payload(
    payload: HealthSyncPayloadIn,
    idempotency_key_header: Optional[str],
    auth: WearableAuthContext,
    db: Session,
    transport: str = "http",
) -> Dict[str, Any]:
    if len(payload.metrics) > MAX_SYNC_METRICS_PER_REQUEST:
        raise HTTPException(
            status_code=422,
            detail=f"Batch exceeds maximum of {MAX_SYNC_METRICS_PER_REQUEST} metrics per request.",
        )

    sync_id = payload.sync.sync_id.strip()
    idempotency_key = (idempotency_key_header or sync_id).strip()
    if not idempotency_key or len(idempotency_key) > 128:
        raise HTTPException(status_code=422, detail="Invalid Idempotency-Key header.")

    # Idempotent replay check
    prior_log = (
        db.query(WearableSyncLog)
        .filter(
            WearableSyncLog.user_id == auth.user.id,
            WearableSyncLog.idempotency_key == idempotency_key,
        )
        .first()
    )
    if prior_log and isinstance(prior_log.response_json, dict):
        replay = dict(prior_log.response_json)
        replay["idempotent_replay"] = True
        return replay

    # Resolve linked device if present
    matched_device: Optional[WearableV1Device] = None
    if payload.device.remote_device_id:
        try:
            dev_pk = int(payload.device.remote_device_id)
            candidate = (
                db.query(WearableV1Device)
                .filter(
                    WearableV1Device.id == dev_pk,
                    WearableV1Device.user_id == auth.user.id,
                )
                .first()
            )
            if candidate:
                matched_device = candidate
        except (TypeError, ValueError):
            pass

    if matched_device is None and payload.device.device_identifier:
        method = payload.device.connection_method.strip().lower()
        if method in ALLOWED_CONNECTION_METHODS:
            matched_device = (
                db.query(WearableV1Device)
                .filter(
                    WearableV1Device.user_id == auth.user.id,
                    WearableV1Device.device_identifier == payload.device.device_identifier.strip(),
                    WearableV1Device.connection_method == method,
                )
                .first()
            )

    accepted_ids: List[str] = []
    duplicate_ids: List[str] = []
    rejected_items: List[Dict[str, Any]] = []
    seen_cids_in_batch: set[str] = set()
    seen_logical_in_batch: set[tuple[str, str, str, float]] = set()
    latest_battery_pct: Optional[int] = None
    latest_battery_epoch: float = -1.0

    # Prefetch existing client_record_ids for this batch
    raw_cids = [
        m.get("client_record_id").strip()[:128]
        for m in payload.metrics
        if isinstance(m, dict) and isinstance(m.get("client_record_id"), str) and m.get("client_record_id").strip()
    ]
    existing_cids: set[str] = set()
    if raw_cids:
        existing_cids = {
            row[0]
            for row in db.query(WearableHealthRecord.client_record_id)
            .filter(
                WearableHealthRecord.user_id == auth.user.id,
                WearableHealthRecord.client_record_id.in_(raw_cids),
            )
            .all()
        }

    for idx, raw_item in enumerate(payload.metrics):
        if not isinstance(raw_item, dict):
            rejected_items.append(
                {
                    "index": idx,
                    "client_record_id": None,
                    "type": None,
                    "reason": "Metric item must be a JSON object.",
                }
            )
            continue

        cleaned, err = _validate_metric_item(idx, raw_item)
        if err is not None:
            rejected_items.append(err)
            continue

        cid = cleaned["client_record_id"]
        if cid in seen_cids_in_batch or cid in existing_cids:
            duplicate_ids.append(cid)
            continue

        logical_key = None
        if cleaned["source_record_id"]:
            logical_key = (
                cleaned["metric_type"],
                cleaned["source"],
                cleaned["source_record_id"],
                cleaned["recorded_epoch_ms"],
            )
            if logical_key in seen_logical_in_batch:
                duplicate_ids.append(cid)
                continue
            existing_logical = (
                db.query(WearableHealthRecord.id)
                .filter(
                    WearableHealthRecord.user_id == auth.user.id,
                    WearableHealthRecord.metric_type == cleaned["metric_type"],
                    WearableHealthRecord.source == cleaned["source"],
                    WearableHealthRecord.source_record_id == cleaned["source_record_id"],
                    WearableHealthRecord.recorded_epoch_ms == cleaned["recorded_epoch_ms"],
                )
                .first()
            )
            if existing_logical:
                duplicate_ids.append(cid)
                seen_cids_in_batch.add(cid)
                continue

        db.add(
            WearableHealthRecord(
                user_id=auth.user.id,
                connection_id=auth.connection.id if auth.connection else None,
                device_id=matched_device.id if matched_device else None,
                sync_id=sync_id,
                client_record_id=cid,
                metric_type=cleaned["metric_type"],
                value=cleaned["value"],
                unit=cleaned["unit"],
                recorded_at=cleaned["recorded_at"],
                recorded_epoch_ms=cleaned["recorded_epoch_ms"],
                local_date=cleaned["local_date"],
                timezone_offset=cleaned["timezone_offset"],
                start_time=cleaned["start_time"],
                end_time=cleaned["end_time"],
                source=cleaned["source"],
                source_label=cleaned["source_label"],
                source_record_id=cleaned["source_record_id"],
                metadata_json=cleaned["metadata_json"],
                transport=transport,
            )
        )
        seen_cids_in_batch.add(cid)
        if logical_key is not None:
            seen_logical_in_batch.add(logical_key)
        accepted_ids.append(cid)

        if cleaned["metric_type"] == "battery_level" and cleaned["recorded_epoch_ms"] >= latest_battery_epoch:
            latest_battery_epoch = cleaned["recorded_epoch_ms"]
            latest_battery_pct = int(round(cleaned["value"]))

    now_naive = _utcnow_naive()
    synced_at_iso = _format_utc_iso(now_naive) or now_naive.isoformat() + "Z"
    sync_status = "completed" if len(rejected_items) == 0 else "partial"
    error_summary = (
        "; ".join(f"{item.get('type') or 'unknown'}: {item.get('reason')}" for item in rejected_items[:5])
        if rejected_items
        else None
    )

    response_payload: Dict[str, Any] = {
        "sync_id": sync_id,
        "idempotency_key": idempotency_key,
        "idempotent_replay": False,
        "status": sync_status,
        "accepted": len(accepted_ids),
        "duplicate": len(duplicate_ids),
        "rejected": len(rejected_items),
        "accepted_client_record_ids": accepted_ids,
        "duplicate_client_record_ids": duplicate_ids,
        "rejected_items": rejected_items,
        "synced_at": synced_at_iso,
        "transport": transport,
    }

    if matched_device is not None:
        matched_device.last_synced_at = now_naive
        if latest_battery_pct is not None:
            matched_device.battery_level_pct = latest_battery_pct

    if auth.connection is not None:
        auth.connection.last_sync_at = now_naive
        auth.connection.last_sync_status = sync_status
        auth.connection.last_transport = transport

    db.add(
        WearableSyncLog(
            user_id=auth.user.id,
            connection_id=auth.connection.id if auth.connection else None,
            sync_id=sync_id,
            idempotency_key=idempotency_key,
            status=sync_status,
            accepted_count=len(accepted_ids),
            duplicate_count=len(duplicate_ids),
            rejected_count=len(rejected_items),
            error_summary=error_summary,
            transport=transport,
            response_json=response_payload,
            synced_at=synced_at_iso,
        )
    )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing_log = (
            db.query(WearableSyncLog)
            .filter(
                WearableSyncLog.user_id == auth.user.id,
                WearableSyncLog.idempotency_key == idempotency_key,
            )
            .first()
        )
        if existing_log and isinstance(existing_log.response_json, dict):
            replay = dict(existing_log.response_json)
            replay["idempotent_replay"] = True
            return replay
        raise HTTPException(status_code=409, detail="Concurrent duplicate sync request. Please retry.")

    transport_state.record_activity(transport, reason="health_sync")
    return response_payload


@router.post("/health-sync")
def upload_health_sync(
    payload: HealthSyncPayloadIn,
    request: Request,
    idempotency_key_header: Optional[str] = Header(None, alias="Idempotency-Key"),
    x_fittrack_transport: Optional[str] = Header(None, alias="X-FitTrack-Transport"),
    auth: WearableAuthContext = Depends(get_wearable_auth),
    db: Session = Depends(get_db),
):
    inferred_transport = _resolve_request_transport(
        request,
        header_transport=x_fittrack_transport,
        body_transport=payload.sync.transport,
    )
    return ingest_health_sync_payload(
        payload=payload,
        idempotency_key_header=idempotency_key_header,
        auth=auth,
        db=db,
        transport=inferred_transport,
    )


def build_health_sync_status(user_id: int, db: Session) -> Dict[str, Any]:
    active_connections = (
        db.query(func.count(WearableAccountLink.id))
        .filter(
            WearableAccountLink.user_id == user_id,
            WearableAccountLink.is_active == True,  # noqa: E712
            WearableAccountLink.revoked_at.is_(None),
        )
        .scalar()
        or 0
    )
    linked_devices = (
        db.query(func.count(WearableV1Device.id))
        .filter(WearableV1Device.user_id == user_id)
        .scalar()
        or 0
    )
    total_metrics_stored = (
        db.query(func.count(WearableHealthRecord.id))
        .filter(WearableHealthRecord.user_id == user_id)
        .scalar()
        or 0
    )
    last_log = (
        db.query(WearableSyncLog)
        .filter(WearableSyncLog.user_id == user_id)
        .order_by(WearableSyncLog.created_at.desc(), WearableSyncLog.id.desc())
        .first()
    )
    counts_rows = (
        db.query(WearableHealthRecord.metric_type, func.count(WearableHealthRecord.id))
        .filter(WearableHealthRecord.user_id == user_id)
        .group_by(WearableHealthRecord.metric_type)
        .all()
    )
    metrics_by_type = {mtype: int(cnt) for mtype, cnt in counts_rows}

    transport_rows = (
        db.query(WearableHealthRecord.transport, func.count(WearableHealthRecord.id))
        .filter(WearableHealthRecord.user_id == user_id)
        .group_by(WearableHealthRecord.transport)
        .all()
    )
    transport_counts = {(t or "unknown"): int(cnt) for t, cnt in transport_rows}

    src_rows = (
        db.query(WearableHealthRecord.source_label, WearableHealthRecord.source)
        .filter(WearableHealthRecord.user_id == user_id)
        .distinct()
        .all()
    )
    sources = sorted({(lbl or src) for lbl, src in src_rows if (lbl or src)})

    last_transport = last_log.transport if (last_log and last_log.transport) else None
    if not last_transport:
        latest_link = (
            db.query(WearableAccountLink)
            .filter(WearableAccountLink.user_id == user_id)
            .order_by(WearableAccountLink.last_sync_at.desc().nullslast(), WearableAccountLink.linked_at.desc())
            .first()
        )
        if latest_link and latest_link.last_transport:
            last_transport = latest_link.last_transport

    return {
        "active_connections": int(active_connections),
        "linked_devices": int(linked_devices),
        "total_metrics_stored": int(total_metrics_stored),
        "last_sync_at": last_log.synced_at if last_log else None,
        "last_sync_status": last_log.status if last_log else None,
        "last_transport": last_transport,
        "transport_counts": transport_counts,
        "metrics_by_type": metrics_by_type,
        "sources": sources,
    }


@router.get("/health-sync/status")
def get_health_sync_status(
    auth: WearableAuthContext = Depends(get_wearable_auth),
    db: Session = Depends(get_db),
):
    return build_health_sync_status(user_id=auth.user.id, db=db)


@router.get("/health-sync/history")
def get_health_sync_history(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    auth: WearableAuthContext = Depends(get_wearable_auth),
    db: Session = Depends(get_db),
):
    total = (
        db.query(func.count(WearableSyncLog.id))
        .filter(WearableSyncLog.user_id == auth.user.id)
        .scalar()
        or 0
    )
    rows = (
        db.query(WearableSyncLog)
        .filter(WearableSyncLog.user_id == auth.user.id)
        .order_by(WearableSyncLog.created_at.desc(), WearableSyncLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {
        "total": int(total),
        "limit": limit,
        "offset": offset,
        "items": [
            {
                "sync_id": r.sync_id,
                "idempotency_key": r.idempotency_key,
                "status": r.status,
                "accepted_count": r.accepted_count,
                "duplicate_count": r.duplicate_count,
                "rejected_count": r.rejected_count,
                "error_summary": r.error_summary,
                "transport": r.transport,
                "synced_at": r.synced_at,
            }
            for r in rows
        ],
    }


# ------------------------------------------------------------------------------
# Hybrid Connectivity Endpoints (Wi-Fi / USB ADB Reverse / Bluetooth RFCOMM)
# ------------------------------------------------------------------------------


@router.get("/transport/ping")
def transport_ping(
    request: Request,
    x_fittrack_transport: Optional[str] = Header(None, alias="X-FitTrack-Transport"),
):
    """Lightweight unauthenticated reachability probe (exposes no user/secret data)."""
    inferred = _resolve_request_transport(request, header_transport=x_fittrack_transport)
    return {
        "status": "ok",
        "service": "fittrack-ai",
        "api_version": "v1",
        "transport": inferred,
        "timestamp": utcnow_iso(),
    }


@router.get("/transport/status")
def get_transport_status(
    auth: WearableAuthContext = Depends(get_wearable_auth),
    db: Session = Depends(get_db),
):
    bt_stat = bt_receiver.status()
    ble_stat = ble_gatt_receiver.status()
    lan_ips = detect_local_ipv4_addresses()
    sync_stat = build_health_sync_status(user_id=auth.user.id, db=db)
    candidates = build_transport_candidates(
        port=DEFAULT_BACKEND_PORT,
        bt_status=bt_stat,
        ble_gatt_status=ble_stat,
    )
    state_snap = transport_state.snapshot()
    active_transport = sync_stat.get("last_transport") or state_snap.get("last_transport")
    adb_exe = locate_adb_executable()
    return {
        "priority_order": list(TRANSPORT_PRIORITY),
        "lan_ipv4_addresses": lan_ips,
        "recommended_wifi_base": f"http://{lan_ips[0]}:{DEFAULT_BACKEND_PORT}/" if lan_ips else None,
        "usb_base": f"http://127.0.0.1:{DEFAULT_BACKEND_PORT}/",
        "adb_available": bool(adb_exe),
        "adb_reverse_command": format_adb_reverse_command(port=DEFAULT_BACKEND_PORT, adb_path=adb_exe),
        "active_transport": active_transport,
        "last_transport": sync_stat.get("last_transport"),
        "transport_counts": sync_stat.get("transport_counts", {}),
        "bluetooth_receiver": bt_stat,
        "ble_gatt_receiver": ble_stat,
        "transports": candidates,
        "recent_switches": state_snap.get("recent_switches", []),
    }


@router.get("/transport/usb/status")
def check_usb_transport_status(current_user: User = Depends(get_current_user)):  # noqa: ARG001
    """Check whether an Android phone is connected/authorized via USB ADB and has reverse forwarding active."""
    return get_usb_adb_status(port=DEFAULT_BACKEND_PORT)


@router.post("/transport/usb/enable")
def enable_usb_transport(current_user: User = Depends(get_current_user)):  # noqa: ARG001
    """Enable `adb reverse tcp:<port> tcp:<port>` for the connected authorized Android phone."""
    result = enable_usb_adb_reverse(port=DEFAULT_BACKEND_PORT)
    if result.get("ready"):
        transport_state.record_activity("usb", reason="adb_reverse_enabled")
    return result


@router.post("/transport/bluetooth/start")
def start_bluetooth_receiver(current_user: User = Depends(get_current_user)):  # noqa: ARG001
    try:
        st = bt_receiver.start()
        return {"status": "running", "bluetooth_receiver": st}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.post("/transport/bluetooth/stop")
def stop_bluetooth_receiver(current_user: User = Depends(get_current_user)):  # noqa: ARG001
    st = bt_receiver.stop()
    return {"status": "stopped", "bluetooth_receiver": st}


# ------------------------------------------------------------------------------
# Windows BLE GATT Receiver Endpoints (Direct Android -> Laptop Health Sync)
# ------------------------------------------------------------------------------


@router.get("/transport/ble-gatt/status")
def get_ble_gatt_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    st = ble_gatt_receiver.status(refresh_adapter=True)
    total_ble_records = (
        db.query(func.count(WearableHealthRecord.id))
        .filter(
            WearableHealthRecord.user_id == current_user.id,
            WearableHealthRecord.transport == "ble_gatt",
        )
        .scalar()
        or 0
    )
    last_ble_sync = (
        db.query(WearableSyncLog)
        .filter(
            WearableSyncLog.user_id == current_user.id,
            WearableSyncLog.transport == "ble_gatt",
        )
        .order_by(WearableSyncLog.created_at.desc(), WearableSyncLog.id.desc())
        .first()
    )
    error_count = (
        db.query(func.count(BleGattTransferLog.id))
        .filter(
            BleGattTransferLog.user_id == current_user.id,
            BleGattTransferLog.status.in_(["error", "timeout", "unauthorized", "partial"]),
        )
        .scalar()
        or 0
    )
    latest_link = (
        db.query(WearableAccountLink)
        .filter(
            WearableAccountLink.user_id == current_user.id,
            WearableAccountLink.is_active == True,  # noqa: E712
            WearableAccountLink.revoked_at.is_(None),
            WearableAccountLink.last_transport == "ble_gatt",
        )
        .order_by(WearableAccountLink.last_sync_at.desc().nullslast())
        .first()
    )
    return {
        **st,
        "total_received_records": int(total_ble_records),
        "last_successful_sync_at": last_ble_sync.synced_at if last_ble_sync else None,
        "last_sync_status": last_ble_sync.status if last_ble_sync else None,
        "connected_account_device_label": latest_link.device_label if latest_link else None,
        "user_transfer_error_count": int(error_count),
    }


@router.post("/transport/ble-gatt/start")
def start_ble_gatt_receiver(current_user: User = Depends(get_current_user)):  # noqa: ARG001
    try:
        st = ble_gatt_receiver.start()
        return {"status": "running", "ble_gatt_receiver": st}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@router.post("/transport/ble-gatt/stop")
def stop_ble_gatt_receiver(current_user: User = Depends(get_current_user)):  # noqa: ARG001
    st = ble_gatt_receiver.stop()
    return {"status": "stopped", "ble_gatt_receiver": st}


@router.get("/transport/ble-gatt/transfers")
def list_ble_gatt_transfers(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    total = (
        db.query(func.count(BleGattTransferLog.id))
        .filter(BleGattTransferLog.user_id == current_user.id)
        .scalar()
        or 0
    )
    rows = (
        db.query(BleGattTransferLog)
        .filter(BleGattTransferLog.user_id == current_user.id)
        .order_by(BleGattTransferLog.created_at.desc(), BleGattTransferLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {
        "total": int(total),
        "limit": limit,
        "offset": offset,
        "items": [
            {
                "id": r.id,
                "transfer_id": r.transfer_id,
                "idempotency_key": r.idempotency_key,
                "client_address_masked": r.client_address_masked,
                "device_label": r.device_label,
                "msg_type": r.msg_type,
                "status": r.status,
                "total_chunks": r.total_chunks,
                "received_chunks": r.received_chunks,
                "duplicate_chunks": r.duplicate_chunks,
                "payload_bytes": r.payload_bytes,
                "accepted_count": r.accepted_count,
                "duplicate_count": r.duplicate_count,
                "rejected_count": r.rejected_count,
                "error_code": r.error_code,
                "error_summary": r.error_summary,
                "duration_ms": r.duration_ms,
                "created_at": _format_utc_iso(r.created_at),
            }
            for r in rows
        ],
    }
