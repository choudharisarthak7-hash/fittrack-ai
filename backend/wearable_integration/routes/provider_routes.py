import json
import secrets
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from wearable_integration.models.provider_connection import ProviderConnection
from wearable_integration.models.user_data_permission import UserDataPermission
from wearable_integration.schemas.device_schema import PermissionUpdateRequest
from wearable_integration.schemas.sync_schema import ProviderAuthorizeRequest, ProviderCallbackRequest
from wearable_integration.adapters.manufacturer_adapter import ManufacturerAdapterRegistry, ManufacturerOAuthAdapter
from wearable_integration.utils.encryption import encrypt_token
from wearable_integration.utils.permissions import set_permissions

router = APIRouter(prefix="/wearables/providers", tags=["Wearable Providers & Permissions"])


@router.get("")
def list_providers(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    catalog = ManufacturerAdapterRegistry.get_provider_catalog()
    conns = {
        c.provider_key: c
        for c in db.query(ProviderConnection).filter(ProviderConnection.user_id == current_user.id).all()
    }
    out = []
    for p in catalog:
        c = conns.get(p["provider_key"])
        out.append({
            **p,
            "connection_status": c.status if c else "disconnected",
            "last_synced_at": c.last_synced_at if c else None,
            "granted_scopes": json.loads(c.granted_scopes_json or "[]") if c else [],
        })
    return {"providers": out}


@router.post("/{provider_key}/authorize")
def authorize_provider(
    provider_key: str,
    payload: ProviderAuthorizeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    key = provider_key.strip().lower()
    adapter = ManufacturerOAuthAdapter(key)
    state = secrets.token_urlsafe(16)

    conn = (
        db.query(ProviderConnection)
        .filter(ProviderConnection.user_id == current_user.id, ProviderConnection.provider_key == key)
        .first()
    )
    if not conn:
        conn = ProviderConnection(
            user_id=current_user.id,
            provider_key=key,
            status="setup_required" if not adapter.is_configured() else "pending_oauth",
            granted_scopes_json=json.dumps(payload.scopes),
        )
        db.add(conn)
    else:
        conn.granted_scopes_json = json.dumps(payload.scopes)
    db.commit()

    auth_url = adapter.build_authorize_url(
        redirect_uri=payload.redirect_uri or "http://localhost:5173/wearables",
        state=state,
        scopes=payload.scopes,
    )
    if not auth_url:
        return {
            "provider_key": key,
            "configured": False,
            "authorize_url": None,
            "status": "setup_required",
            "message": f"Provider '{key}' requires official developer client credentials via environment variables or native Health Connect / HealthKit bridge.",
        }

    return {
        "provider_key": key,
        "configured": True,
        "authorize_url": auth_url,
        "state": state,
        "status": "pending_oauth",
    }


@router.post("/{provider_key}/callback")
def provider_oauth_callback(
    provider_key: str,
    payload: ProviderCallbackRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Store OAuth token encrypted at rest using UWI encryption helper."""
    key = provider_key.strip().lower()
    conn = (
        db.query(ProviderConnection)
        .filter(ProviderConnection.user_id == current_user.id, ProviderConnection.provider_key == key)
        .first()
    )
    if not conn:
        conn = ProviderConnection(user_id=current_user.id, provider_key=key)
        db.add(conn)

    # Encrypt authorization artifact / token securely (never exposed in plaintext)
    conn.status = "connected"
    conn.external_user_id = payload.external_user_id
    conn.encrypted_access_token = encrypt_token(f"oauth_code:{payload.code}")
    conn.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(conn)
    return {"provider_key": key, "status": conn.status, "connected": True}


@router.delete("/{provider_key}/disconnect")
def disconnect_provider(
    provider_key: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    key = provider_key.strip().lower()
    conn = (
        db.query(ProviderConnection)
        .filter(ProviderConnection.user_id == current_user.id, ProviderConnection.provider_key == key)
        .first()
    )
    if conn:
        conn.status = "revoked"
        conn.encrypted_access_token = None
        conn.encrypted_refresh_token = None
        db.commit()

    # Revoke metric permissions for this provider
    perms = (
        db.query(UserDataPermission)
        .filter(UserDataPermission.user_id == current_user.id, UserDataPermission.source == key)
        .all()
    )
    now = datetime.now(timezone.utc)
    for p in perms:
        p.granted = False
        p.revoked_at = now
    db.commit()
    return {"provider_key": key, "status": "revoked"}


@router.get("/permissions")
def get_user_permissions(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = (
        db.query(UserDataPermission)
        .filter(UserDataPermission.user_id == current_user.id)
        .order_by(UserDataPermission.source.asc(), UserDataPermission.metric_type.asc())
        .all()
    )
    return {
        "permissions": [
            {
                "id": r.id,
                "source": r.source,
                "metric_type": r.metric_type,
                "granted": r.granted,
                "consent_note": r.consent_note,
                "granted_at": r.granted_at,
                "revoked_at": r.revoked_at,
            }
            for r in rows
        ]
    }


@router.put("/permissions")
def update_user_permissions(
    payload: PermissionUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    updated = set_permissions(
        db=db,
        user_id=current_user.id,
        source=payload.source.strip().lower(),
        metrics=payload.metrics,
        granted=payload.granted,
        note=payload.consent_note,
    )
    return {
        "source": payload.source.strip().lower(),
        "granted": payload.granted,
        "updated_metrics": [u.metric_type for u in updated],
    }
