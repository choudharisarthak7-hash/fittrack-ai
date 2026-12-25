from typing import Dict, Any, List, Optional
from wearable_integration.adapters.base_adapter import BaseWearableAdapter


class HealthKitAdapter(BaseWearableAdapter):
    """
    Adapter for native Apple HealthKit iOS companion payloads (Swift HKHealthStore).
    Never accesses HealthKit from the browser; ingests normalized batches synced from iOS.
    """

    source_key = "healthkit"

    HK_TYPE_MAP = {
        "HKQuantityTypeIdentifierHeartRate": ("heart_rate", "bpm", "point"),
        "HKQuantityTypeIdentifierOxygenSaturation": ("spo2", "%", "point"),
        "HKQuantityTypeIdentifierStepCount": ("steps", "steps", "cumulative"),
        "HKQuantityTypeIdentifierActiveEnergyBurned": ("active_energy", "kcal", "cumulative"),
        "HKQuantityTypeIdentifierBasalEnergyBurned": ("total_energy", "kcal", "cumulative"),
        "HKQuantityTypeIdentifierDistanceWalkingRunning": ("distance", "meters", "cumulative"),
        "HKQuantityTypeIdentifierRespiratoryRate": ("respiratory_rate", "breaths/min", "point"),
        "HKCategoryTypeIdentifierSleepAnalysis": ("sleep_session", "hours", "interval"),
        "HKWorkoutType": ("workout", "minutes", "interval"),
    }

    def normalize_raw_records(
        self, raw_records: List[Dict[str, Any]], device_external_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        normalized = []
        for idx, rec in enumerate(raw_records):
            hk_id = rec.get("hk_identifier") or rec.get("metric_type")
            if hk_id in self.HK_TYPE_MAP:
                metric_type, default_unit, kind = self.HK_TYPE_MAP[hk_id]
            else:
                metric_type = str(hk_id).lower().strip()
                default_unit = rec.get("unit", "unit")
                kind = rec.get("measurement_kind", "point")

            # HealthKit oxygen saturation is often 0.0-1.0 fraction -> convert to % if <= 1.0
            val = rec.get("value")
            if metric_type == "spo2" and val is not None and 0 < float(val) <= 1.0:
                val = round(float(val) * 100.0, 1)

            measured_at = rec.get("measured_at") or rec.get("startDate")
            end_at = rec.get("end_at") or rec.get("endDate")
            ext_id = rec.get("external_record_id") or rec.get("uuid") or f"hk:{metric_type}:{measured_at}:{idx}"

            normalized.append({
                "device_id": rec.get("device_id") or rec.get("sourceBundleId") or device_external_id,
                "metric_type": metric_type,
                "measurement_kind": kind,
                "value": val,
                "unit": rec.get("unit") or default_unit,
                "measured_at": measured_at,
                "end_at": end_at,
                "source": self.source_key,
                "external_record_id": str(ext_id),
                "quality": rec.get("quality", "valid"),
                "metadata": {
                    **(rec.get("metadata") or {}),
                    "hk_identifier": hk_id,
                    "source_bundle": rec.get("sourceBundleId"),
                },
            })
        return normalized
