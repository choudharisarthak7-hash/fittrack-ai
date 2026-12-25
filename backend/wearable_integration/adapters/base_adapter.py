from abc import ABC, abstractmethod
from typing import Dict, Any, List, Optional, Tuple


class BaseWearableAdapter(ABC):
    """Abstract contract for all UWI gateway and manufacturer adapters."""

    source_key: str = "base"

    @abstractmethod
    def normalize_raw_records(
        self, raw_records: List[Dict[str, Any]], device_external_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Convert provider-specific payloads into canonical UWI health record dictionaries."""
        raise NotImplementedError

    def fetch_incremental(
        self,
        access_token: Optional[str] = None,
        cursor: Optional[str] = None,
        device_external_id: Optional[str] = None,
    ) -> Tuple[List[Dict[str, Any]], Optional[str]]:
        """
        Server-pull incremental synchronization hook for OAuth cloud APIs.
        Push-based gateways (Web Bluetooth, Health Connect, HealthKit) ingest batches directly.
        """
        return [], cursor

    def get_capabilities(self) -> Dict[str, Any]:
        return {"source": self.source_key, "mode": "push"}
