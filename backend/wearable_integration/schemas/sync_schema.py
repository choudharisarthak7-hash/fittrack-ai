from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime


class SyncTriggerRequest(BaseModel):
    device_id: Optional[int] = None
    source: Optional[str] = None  # web_bluetooth | health_connect | healthkit | fitbit | garmin | ... | mock
    sync_mode: str = "manual"  # manual | background | realtime | historical
    cursor: Optional[str] = None
    simulate_failure: bool = False  # Only for development/test mock adapters
    raw_records: Optional[List[Dict[str, Any]]] = None  # Optional payload passed directly from gateway


class SyncResponse(BaseModel):
    sync_id: int
    device_id: Optional[int] = None
    source: str
    sync_mode: str
    status: str
    records_received: int
    records_stored: int
    records_duplicates: int
    records_invalid: int
    cursor_before: Optional[str] = None
    cursor_after: Optional[str] = None
    error_message: Optional[str] = None
    routed_summary: Dict[str, Any] = Field(default_factory=dict)
    started_at: datetime
    completed_at: Optional[datetime] = None


class SyncHistoryResponse(BaseModel):
    id: int
    device_id: Optional[int] = None
    source: str
    sync_mode: str
    status: str
    records_received: int
    records_stored: int
    records_duplicates: int
    records_invalid: int
    cursor_after: Optional[str] = None
    error_message: Optional[str] = None
    retry_count: int
    started_at: datetime
    completed_at: Optional[datetime] = None


class ProviderAuthorizeRequest(BaseModel):
    redirect_uri: Optional[str] = None
    scopes: List[str] = Field(default_factory=list)


class ProviderCallbackRequest(BaseModel):
    code: str
    state: Optional[str] = None
    external_user_id: Optional[str] = None
