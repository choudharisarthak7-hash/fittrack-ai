import os
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional, Tuple
from wearable_integration.adapters.base_adapter import BaseWearableAdapter


MANUFACTURER_SPECS = {
    "fitbit": {
        "display_name": "Fitbit / Google Health",
        "integration_path": "OAuth 2.0 Web API + Android Health Connect",
        "oauth_supported": True,
        "auth_url": "https://www.fitbit.com/oauth2/authorize",
        "client_id_env": "FITBIT_CLIENT_ID",
        "client_secret_env": "FITBIT_CLIENT_SECRET",
        "notes": "Requires Fitbit Developer App credentials in FITBIT_CLIENT_ID / FITBIT_CLIENT_SECRET.",
    },
    "garmin": {
        "display_name": "Garmin Connect",
        "integration_path": "Garmin Health API (OAuth 2.0 / Partner Approval) + BLE HR (0x180D)",
        "oauth_supported": True,
        "auth_url": "https://connect.garmin.com/oauthConfirm",
        "client_id_env": "GARMIN_CLIENT_ID",
        "client_secret_env": "GARMIN_CLIENT_SECRET",
        "notes": "Garmin Health API requires approved Garmin developer partnership; live HR broadcasts work via BLE 0x180D.",
    },
    "samsung": {
        "display_name": "Samsung Galaxy Watch / Samsung Health",
        "integration_path": "Android Health Connect Gateway + Samsung Health SDK (Android)",
        "oauth_supported": False,
        "notes": "Routes through Android Health Connect companion gateway without proprietary reverse engineering.",
    },
    "xiaomi": {
        "display_name": "Xiaomi Mi Band / Smart Band",
        "integration_path": "Android Health Connect (Mi Fitness sync) + BLE HR Broadcast (when enabled)",
        "oauth_supported": False,
        "notes": "Xiaomi bands expose steps/sleep/SpO2 via Mi Fitness -> Android Health Connect; BLE HR requires Heart Rate Broadcast enabled in band settings.",
    },
    "boat": {
        "display_name": "boAt Watch / Crest",
        "integration_path": "Android Health Connect (boAt Crest sync) / Apple HealthKit",
        "oauth_supported": False,
        "notes": "boAt uses proprietary GATT services; supported cleanly via Android Health Connect or Apple HealthKit bridge.",
    },
    "noise": {
        "display_name": "NoiseFit Smartwatches",
        "integration_path": "Android Health Connect (NoiseFit sync) / Apple HealthKit",
        "oauth_supported": False,
        "notes": "NoiseFit syncs steps, sleep, SpO2, HR via Health Connect / HealthKit official gateways.",
    },
}


class ManufacturerOAuthAdapter(BaseWearableAdapter):
    """Configurable OAuth 2.0 manufacturer adapter interface (no hardcoded secrets or fake cloud sync)."""

    def __init__(self, provider_key: str):
        self.source_key = provider_key
        self.spec = MANUFACTURER_SPECS.get(provider_key, {})

    def is_configured(self) -> bool:
        cid_env = self.spec.get("client_id_env")
        csec_env = self.spec.get("client_secret_env")
        if not cid_env or not csec_env:
            return False
        return bool(os.getenv(cid_env) and os.getenv(csec_env))

    def build_authorize_url(self, redirect_uri: str, state: str, scopes: List[str]) -> Optional[str]:
        if not self.spec.get("oauth_supported") or not self.is_configured():
            return None
        client_id = os.getenv(self.spec["client_id_env"])
        scope_str = "%20".join(scopes or ["activity", "heartrate", "sleep"])
        return (
            f"{self.spec['auth_url']}?response_type=code&client_id={client_id}"
            f"&redirect_uri={redirect_uri}&scope={scope_str}&state={state}"
        )

    def normalize_raw_records(
        self, raw_records: List[Dict[str, Any]], device_external_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        out = []
        for idx, rec in enumerate(raw_records):
            ts = rec.get("measured_at")
            metric = rec.get("metric_type", "").lower().strip()
            ext_id = rec.get("external_record_id") or f"{self.source_key}:{metric}:{ts}:{idx}"
            out.append({
                "device_id": rec.get("device_id") or device_external_id,
                "metric_type": metric,
                "measurement_kind": rec.get("measurement_kind", "point"),
                "value": rec.get("value"),
                "unit": rec.get("unit", "unit"),
                "measured_at": ts,
                "end_at": rec.get("end_at"),
                "source": self.source_key,
                "external_record_id": str(ext_id),
                "quality": rec.get("quality", "valid"),
                "metadata": rec.get("metadata") or {},
            })
        return out


class MockWearableAdapter(BaseWearableAdapter):
    """
    Explicit development and automated testing adapter ONLY.
    Never used automatically for production device syncing.
    """

    source_key = "mock"

    def normalize_raw_records(
        self, raw_records: List[Dict[str, Any]], device_external_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        normalized = []
        for idx, rec in enumerate(raw_records):
            metric = rec.get("metric_type", "heart_rate").lower().strip()
            ts = rec.get("measured_at") or datetime.now(timezone.utc).isoformat()
            ext_id = rec.get("external_record_id") or f"mock:{metric}:{ts}:{idx}"
            normalized.append({
                "device_id": rec.get("device_id") or device_external_id,
                "metric_type": metric,
                "measurement_kind": rec.get("measurement_kind", "point"),
                "value": rec.get("value"),
                "unit": rec.get("unit", "bpm"),
                "measured_at": ts,
                "end_at": rec.get("end_at"),
                "source": self.source_key,
                "external_record_id": str(ext_id),
                "quality": rec.get("quality", "valid"),
                "metadata": {"test_fixture": True, **(rec.get("metadata") or {})},
            })
        return normalized


class ManufacturerAdapterRegistry:
    @staticmethod
    def get_provider_catalog() -> List[Dict[str, Any]]:
        catalog = []
        for key, spec in MANUFACTURER_SPECS.items():
            adapter = ManufacturerOAuthAdapter(key)
            catalog.append({
                "provider_key": key,
                "display_name": spec["display_name"],
                "integration_path": spec["integration_path"],
                "oauth_supported": spec.get("oauth_supported", False),
                "oauth_configured": adapter.is_configured(),
                "notes": spec["notes"],
            })
        return catalog
