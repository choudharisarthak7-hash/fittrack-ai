from typing import Dict, Any, List, Optional
from wearable_integration.adapters.base_adapter import BaseWearableAdapter


class HealthConnectAdapter(BaseWearableAdapter):
    """
    Adapter for Android Health Connect gateway records.
    Maps Android Health Connect record types (HeartRateRecord, OxygenSaturationRecord,
    StepsRecord, ActiveCaloriesBurnedRecord, TotalCaloriesBurnedRecord, SleepSessionRecord,
    DistanceRecord, ExerciseSessionRecord) into canonical FitTrack AI health records.
    """

    source_key = "health_connect"

    RECORD_TYPE_MAP = {
        "HeartRateRecord": ("heart_rate", "bpm", "point"),
        "OxygenSaturationRecord": ("spo2", "%", "point"),
        "StepsRecord": ("steps", "steps", "cumulative"),
        "ActiveCaloriesBurnedRecord": ("active_energy", "kcal", "cumulative"),
        "TotalCaloriesBurnedRecord": ("total_energy", "kcal", "cumulative"),
        "SleepSessionRecord": ("sleep_session", "hours", "interval"),
        "SleepStage": ("sleep_stage", "minutes", "interval"),
        "DistanceRecord": ("distance", "meters", "cumulative"),
        "ExerciseSessionRecord": ("workout", "minutes", "interval"),
        "RespiratoryRateRecord": ("respiratory_rate", "breaths/min", "point"),
        "SkinTemperatureRecord": ("skin_temperature", "celsius", "point"),
    }

    def normalize_raw_records(
        self, raw_records: List[Dict[str, Any]], device_external_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        normalized = []
        for idx, rec in enumerate(raw_records):
            hc_type = rec.get("record_type") or rec.get("metric_type")
            if hc_type in self.RECORD_TYPE_MAP:
                metric_type, default_unit, kind = self.RECORD_TYPE_MAP[hc_type]
            else:
                metric_type = str(hc_type).lower().strip()
                default_unit = rec.get("unit", "unit")
                kind = rec.get("measurement_kind", "point")

            measured_at = rec.get("measured_at") or rec.get("startTime") or rec.get("time")
            end_at = rec.get("end_at") or rec.get("endTime")
            ext_id = rec.get("external_record_id") or rec.get("metadata", {}).get("id") or f"hc:{metric_type}:{measured_at}:{idx}"

            normalized.append({
                "device_id": rec.get("device_id") or rec.get("dataOrigin") or device_external_id,
                "metric_type": metric_type,
                "measurement_kind": kind,
                "value": rec.get("value"),
                "unit": rec.get("unit") or default_unit,
                "measured_at": measured_at,
                "end_at": end_at,
                "source": self.source_key,
                "external_record_id": str(ext_id),
                "quality": rec.get("quality", "valid"),
                "metadata": {
                    **(rec.get("metadata") or {}),
                    "hc_record_type": hc_type,
                    "data_origin": rec.get("dataOrigin"),
                },
            })
        return normalized
