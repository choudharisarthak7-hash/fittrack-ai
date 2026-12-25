from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session
from app.models.user import User
from wearable_integration.models.wearable_device import WearableDevice
from wearable_integration.models.provider_connection import ProviderConnection
from wearable_integration.models.sync_history import SyncHistory
from wearable_integration.services.wearable_manager import WearableIntegrationManager
from wearable_integration.services.device_service import get_owned_device
from wearable_integration.services.data_collector import collect_and_process_records
from wearable_integration.utils.permissions import get_granted_metrics


def _get_adapter(source: str):
    return WearableIntegrationManager.get_adapter(source)


def run_sync(
    db: Session,
    user: User,
    source: str,
    sync_mode: str = "manual",
    device_id: Optional[int] = None,
    raw_records: Optional[List[Dict[str, Any]]] = None,
    cursor: Optional[str] = None,
    simulate_failure: bool = False,
) -> SyncHistory:
    device: Optional[WearableDevice] = None
    if device_id is not None:
        device = get_owned_device(db, user.id, device_id)
        source = device.gateway_type

    conn = (
        db.query(ProviderConnection)
        .filter(ProviderConnection.user_id == user.id, ProviderConnection.provider_key == source)
        .first()
    )
    cursor_before = conn.sync_cursor if conn else None

    sync_row = SyncHistory(
        user_id=user.id,
        device_id=device.id if device else None,
        source=source,
        sync_mode=sync_mode,
        status="running",
        cursor_before=cursor_before,
        started_at=datetime.now(timezone.utc),
    )
    db.add(sync_row)
    db.commit()
    db.refresh(sync_row)

    try:
        if simulate_failure:
            raise RuntimeError("Simulated temporary gateway communication failure.")

        if conn and conn.status == "revoked":
            sync_row.status = "permission_revoked"
            sync_row.error_message = f"Access permission for '{source}' was revoked by the user."
            sync_row.completed_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(sync_row)
            return sync_row

        granted_set = get_granted_metrics(db, user.id, source)
        if not granted_set:
            sync_row.status = "permission_revoked"
            sync_row.error_message = f"No health metric permissions granted for '{source}'."
            sync_row.completed_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(sync_row)
            return sync_row

        adapter = _get_adapter(source)
        records_input = raw_records or []
        next_cursor = cursor

        if not records_input and source not in ("web_bluetooth", "health_connect", "healthkit", "mock"):
            # Cloud OAuth provider pull attempt
            if not isinstance(adapter, ManufacturerOAuthAdapter) or not adapter.is_configured():
                sync_row.status = "failed"
                sync_row.error_message = (
                    f"Provider '{source}' requires official developer OAuth credentials or mobile Health Connect / HealthKit gateway."
                )
                sync_row.completed_at = datetime.now(timezone.utc)
                db.commit()
                db.refresh(sync_row)
                return sync_row

        normalized_input = adapter.normalize_raw_records(
            records_input, device_external_id=device.external_device_id if device else None
        )

        outcome = collect_and_process_records(
            db,
            user=user,
            source=source,
            raw_records=normalized_input,
            internal_device_id=device.id if device else None,
            enforce_permissions=True,
        )

        now = datetime.now(timezone.utc)
        sync_row.records_received = outcome["received"]
        sync_row.records_stored = outcome["stored"]
        sync_row.records_duplicates = outcome["duplicates"]
        sync_row.records_invalid = outcome["invalid"] + outcome["permission_denied"]
        sync_row.cursor_after = next_cursor or now.isoformat()
        sync_row.completed_at = now

        if outcome["permission_denied"] > 0 and outcome["stored"] == 0 and outcome["duplicates"] == 0:
            sync_row.status = "permission_revoked"
            sync_row.error_message = "; ".join(outcome["errors"][:5])
        elif outcome["invalid"] > 0 and outcome["stored"] == 0 and outcome["duplicates"] == 0:
            sync_row.status = "failed"
            sync_row.error_message = "; ".join(outcome["errors"][:5])
        elif outcome["errors"]:
            sync_row.status = "partial"
            sync_row.error_message = "; ".join(outcome["errors"][:5])
        else:
            sync_row.status = "success"

        if device:
            device.last_synced_at = now
            device.connection_status = "connected"

        if conn:
            conn.sync_cursor = sync_row.cursor_after
            conn.last_synced_at = now

        db.commit()
        db.refresh(sync_row)
        sync_row._routed_summary = outcome["routed_summary"]
        return sync_row
    except Exception as exc:
        sync_row.status = "failed"
        sync_row.error_message = str(exc)
        sync_row.completed_at = datetime.now(timezone.utc)
        if device:
            device.connection_status = "error"
        db.commit()
        db.refresh(sync_row)
        sync_row._routed_summary = {}
        return sync_row
