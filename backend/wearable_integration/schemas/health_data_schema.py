from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime


class HealthMetricInput(BaseModel):
    device_id: Optional[str] = None  # External or internal device identifier string
    metric_type: str
    measurement_kind: Optional[str] = None  # point | interval | cumulative
    value: Optional[float] = None  # Missing readings remain None, never coerced to 0 blindly
    unit: str
    measured_at: str  # ISO-8601 UTC timestamp
    end_at: Optional[str] = None
    source: str
    external_record_id: str
    quality: str = "valid"
    metadata: Dict[str, Any] = Field(default_factory=dict)


class HealthDataBatchRequest(BaseModel):
    device_id: Optional[int] = None  # Registered internal WearableDevice ID
    source: str
    sync_mode: str = "manual"  # realtime | background | manual | historical
    cursor: Optional[str] = None
    records: List[HealthMetricInput] = Field(..., min_length=0, max_length=2000)


class HealthRecordResponse(BaseModel):
    id: int
    user_id: int
    device_id: Optional[int] = None
    metric_type: str
    measurement_kind: str
    value: Optional[float] = None
    unit: str
    measured_at: datetime
    end_at: Optional[datetime] = None
    received_at: datetime
    source: str
    external_record_id: str
    quality: str
    routed_to_tracker: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
