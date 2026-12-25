import json
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from wearable_integration.models.wearable_device import WearableDevice
from wearable_integration.schemas.device_schema import DeviceRegisterRequest, DeviceUpdateRequest
from wearable_integration.utils.permissions import set_permissions


def serialize_device(dev: WearableDevice) -> Dict[str, Any]:
    return {
        "id": dev.id,
        "user_id": dev.user_id,
        "device_name": dev.device_name,
        "manufacturer": dev.manufacturer,
        "model": dev.model,
        "gateway_type": dev.gateway_type,
        "external_device_id": dev.external_device_id,
        "connection_status": dev.connection_status,
        "battery_level": dev.battery_level,
        "firmware_version": dev.firmware_version,
        "supported_metrics": json.loads(dev.supported_metrics_json or "[]"),
        "capabilities": json.loads(dev.capabilities_json or "{}"),
        "last_synced_at": dev.last_synced_at,
        "last_connected_at": dev.last_connected_at,
        "is_active": dev.is_active,
        "created_at": dev.created_at,
    }


def register_device(db: Session, user_id: int, payload: DeviceRegisterRequest) -> WearableDevice:
    now = datetime.now(timezone.utc)
    existing = (
        db.query(WearableDevice)
        .filter(
            WearableDevice.user_id == user_id,
            WearableDevice.external_device_id == payload.external_device_id,
            WearableDevice.gateway_type == payload.gateway_type,
        )
        .first()
    )

    if existing:
        existing.device_name = payload.device_name
        existing.manufacturer = payload.manufacturer
        existing.model = payload.model or existing.model
        existing.connection_status = "connected"
        existing.battery_level = payload.battery_level if payload.battery_level is not None else existing.battery_level
        existing.firmware_version = payload.firmware_version or existing.firmware_version
        existing.supported_metrics_json = json.dumps(payload.supported_metrics)
        existing.capabilities_json = json.dumps(payload.capabilities)
        existing.last_connected_at = now
        existing.is_active = True
        db.commit()
        db.refresh(existing)
        device = existing
    else:
        device = WearableDevice(
            user_id=user_id,
            device_name=payload.device_name,
            manufacturer=payload.manufacturer,
            model=payload.model,
            gateway_type=payload.gateway_type,
            external_device_id=payload.external_device_id,
            connection_status="connected",
            battery_level=payload.battery_level,
            firmware_version=payload.firmware_version,
            supported_metrics_json=json.dumps(payload.supported_metrics),
            capabilities_json=json.dumps(payload.capabilities),
            last_connected_at=now,
            is_active=True,
        )
        db.add(device)
        db.commit()
        db.refresh(device)

    # Grant explicit initial user consent permissions if provided
    if payload.granted_metrics:
        set_permissions(
            db,
            user_id=user_id,
            source=payload.gateway_type,
            metrics=payload.granted_metrics,
            granted=True,
            note=f"Granted during {payload.device_name} registration",
        )

    return device


def list_user_devices(db: Session, user_id: int) -> List[WearableDevice]:
    return (
        db.query(WearableDevice)
        .filter(WearableDevice.user_id == user_id)
        .order_by(WearableDevice.updated_at.desc())
        .all()
    )


def get_owned_device(db: Session, user_id: int, device_id: int) -> WearableDevice:
    dev = (
        db.query(WearableDevice)
        .filter(WearableDevice.id == device_id, WearableDevice.user_id == user_id)
        .first()
    )
    if not dev:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Wearable device not found or access denied.",
        )
    return dev


def update_device(db: Session, user_id: int, device_id: int, payload: DeviceUpdateRequest) -> WearableDevice:
    dev = get_owned_device(db, user_id, device_id)
    if payload.device_name is not None:
        dev.device_name = payload.device_name
    if payload.connection_status is not None:
        dev.connection_status = payload.connection_status
        if payload.connection_status == "connected":
            dev.last_connected_at = datetime.now(timezone.utc)
    if payload.battery_level is not None:
        dev.battery_level = payload.battery_level
    if payload.firmware_version is not None:
        dev.firmware_version = payload.firmware_version
    if payload.supported_metrics is not None:
        dev.supported_metrics_json = json.dumps(payload.supported_metrics)
    if payload.is_active is not None:
        dev.is_active = payload.is_active
    db.commit()
    db.refresh(dev)
    return dev


def remove_device(db: Session, user_id: int, device_id: int) -> None:
    dev = get_owned_device(db, user_id, device_id)
    db.delete(dev)
    db.commit()
