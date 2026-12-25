from typing import Dict, Any
from wearable_integration.adapters.base_adapter import BaseWearableAdapter
from wearable_integration.adapters.ble_adapter import BLEAdapter
from wearable_integration.adapters.health_connect_adapter import HealthConnectAdapter
from wearable_integration.adapters.healthkit_adapter import HealthKitAdapter
from wearable_integration.adapters.google_fit_adapter import GoogleFitMigrationAdapter
from wearable_integration.adapters.manufacturer_adapter import (
    ManufacturerAdapterRegistry,
    ManufacturerOAuthAdapter,
    MockWearableAdapter,
)


class WearableIntegrationManager:
    """
    Central provider orchestrator mapping gateway/vendor keys to normalized adapters:
    - HealthConnectAdapter
    - GoogleFitMigrationAdapter (deprecated/migration-only documentation & normalization)
    - BluetoothLEAdapter (BLEAdapter)
    - HealthKitAdapter
    - FutureProviderAdapters (ManufacturerOAuthAdapter)
    """

    @staticmethod
    def get_adapter(source: str) -> BaseWearableAdapter:
        key = (source or "").lower().strip()
        if key in ("web_bluetooth", "ble"):
            return BLEAdapter()
        if key == "health_connect":
            return HealthConnectAdapter()
        if key in ("google_fit", "google_fit_migration"):
            return GoogleFitMigrationAdapter()
        if key == "healthkit":
            return HealthKitAdapter()
        if key == "mock":
            return MockWearableAdapter()
        return ManufacturerOAuthAdapter(key)

    @staticmethod
    def get_architecture_capabilities() -> Dict[str, Any]:
        return {
            "adapters": {
                "health_connect": HealthConnectAdapter().get_capabilities(),
                "google_fit_migration": GoogleFitMigrationAdapter().get_capabilities(),
                "web_bluetooth": BLEAdapter().get_capabilities(),
                "healthkit": HealthKitAdapter().get_capabilities(),
            },
            "providers": ManufacturerAdapterRegistry.get_provider_catalog(),
            "boat_storm_call_3_notes": (
                "STORMCALL3_E995 uses proprietary boAt Crest BLE protocols on consumer watches. "
                "Prefer boAt Crest -> Android Health Connect -> FitTrack AI Android Gateway."
            ),
        }
