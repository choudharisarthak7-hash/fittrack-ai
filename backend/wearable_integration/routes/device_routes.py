from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from wearable_integration.schemas.device_schema import (
    DeviceRegisterRequest,
    DeviceUpdateRequest,
    DeviceResponse,
)
from wearable_integration.services.device_service import (
    register_device,
    list_user_devices,
    get_owned_device,
    update_device,
    remove_device,
    serialize_device,
)

router = APIRouter(prefix="/wearables/devices", tags=["Wearable Devices"])


@router.post("", response_model=DeviceResponse, status_code=status.HTTP_201_CREATED)
def create_or_pair_device(
    payload: DeviceRegisterRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    dev = register_device(db, current_user.id, payload)
    return serialize_device(dev)


@router.get("", response_model=List[DeviceResponse])
def get_devices(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    devices = list_user_devices(db, current_user.id)
    return [serialize_device(d) for d in devices]


@router.get("/{device_id}", response_model=DeviceResponse)
def get_device_detail(
    device_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    dev = get_owned_device(db, current_user.id, device_id)
    return serialize_device(dev)


@router.patch("/{device_id}", response_model=DeviceResponse)
def patch_device(
    device_id: int,
    payload: DeviceUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    dev = update_device(db, current_user.id, device_id, payload)
    return serialize_device(dev)


@router.delete("/{device_id}")
def delete_device(
    device_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    remove_device(db, current_user.id, device_id)
    return {"status": "deleted", "device_id": device_id}
