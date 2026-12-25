from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime


class DeviceRegisterRequest(BaseModel):
    device_name: str = Field(..., min_length=1, max_length=120)
    manufacturer: str = Field(default="Generic", max_length=80)
    model: Optional[str] = Field(default=None, max_length=80)
    gateway_type: str = Field(..., description="web_bluetooth | health_connect | healthkit | manufacturer_api | mock")
    external_device_id: str = Field(..., min_length=1, max_length=200)
    battery_level: Optional[int] = Field(default=None, ge=0, le=100)
    firmware_version: Optional[str] = None
    supported_metrics: List[str] = Field(default_factory=list)
    capabilities: Dict[str, Any] = Field(default_factory=dict)
    granted_metrics: Optional[List[str]] = None  # Initial user consent choices


class DeviceUpdateRequest(BaseModel):
    device_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    connection_status: Optional[str] = None  # paired | connected | disconnected | error | revoked
    battery_level: Optional[int] = Field(default=None, ge=0, le=100)
    firmware_version: Optional[str] = None
    supported_metrics: Optional[List[str]] = None
    is_active: Optional[bool] = None


class DeviceResponse(BaseModel):
    id: int
    user_id: int
    device_name: str
    manufacturer: str
    model: Optional[str] = None
    gateway_type: str
    external_device_id: str
    connection_status: str
    battery_level: Optional[int] = None
    firmware_version: Optional[str] = None
    supported_metrics: List[str] = Field(default_factory=list)
    capabilities: Dict[str, Any] = Field(default_factory=dict)
    last_synced_at: Optional[datetime] = None
    last_connected_at: Optional[datetime] = None
    is_active: bool
    created_at: datetime


class PermissionUpdateRequest(BaseModel):
    source: str
    metrics: List[str]
    granted: bool
    consent_note: Optional[str] = None
