from typing import Dict, Any, List, Optional
from wearable_integration.adapters.base_adapter import BaseWearableAdapter


class BLEAdapter(BaseWearableAdapter):
    """
    Adapter for Web Bluetooth / standard GATT health services:
    - Heart Rate Service (0x180D / 0x2A37)
    - Pulse Oximeter Service (0x1822 / 0x2A5F)
    - Battery Service (0x180F / 0x2A19)
    Does NOT claim support for proprietary vendor-locked BLE protocols.
    """

    source_key = "web_bluetooth"

    def normalize_raw_records(
        self, raw_records: List[Dict[str, Any]], device_external_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        normalized = []
        for idx, rec in enumerate(raw_records):
            metric = rec.get("metric_type", "").lower().strip()
            ts = rec.get("measured_at")
            ext_id = rec.get("external_record_id") or f"ble:{device_external_id or 'unknown'}:{metric}:{ts}:{idx}"
            normalized.append({
                "device_id": rec.get("device_id") or device_external_id,
                "metric_type": metric,
                "measurement_kind": rec.get("measurement_kind", "point"),
                "value": rec.get("value"),
                "unit": rec.get("unit", "bpm" if metric == "heart_rate" else "%"),
                "measured_at": ts,
                "end_at": rec.get("end_at"),
                "source": self.source_key,
                "external_record_id": ext_id,
                "quality": rec.get("quality", "valid"),
                "metadata": {
                    **(rec.get("metadata") or {}),
                    "gatt_service": rec.get("gatt_service", "0x180D"),
                    "protocol": "standard_gatt",
                },
            })
        return normalized

    def get_capabilities(self) -> Dict[str, Any]:
        return {
            "source": self.source_key,
            "mode": "browser_push",
            "supported_services": ["0x180D (Heart Rate)", "0x1822 (Pulse Oximeter)", "0x180F (Battery)"],
            "notes": "Requires Chromium-based browser with Web Bluetooth support over HTTPS or localhost.",
        }
