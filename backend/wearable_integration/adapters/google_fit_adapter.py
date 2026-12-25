from typing import Dict, Any, List, Optional
from wearable_integration.adapters.base_adapter import BaseWearableAdapter


class GoogleFitMigrationAdapter(BaseWearableAdapter):
    """
    Adapter for legacy Google Fit export/migration payloads.
    NOTE: Google Fit REST APIs are deprecated for new integrations; Android wearable data
    from boAt Crest must flow into Health Connect first and be synchronized via Android Health Connect.
    """

    source_key = "google_fit_migration"

    DATA_TYPE_MAP = {
        "com.google.heart_rate.bpm": ("heart_rate", "bpm", "point"),
        "com.google.oxygen_saturation": ("spo2", "%", "point"),
        "com.google.step_count.delta": ("steps", "count", "cumulative"),
        "com.google.calories.expended": ("total_energy", "kcal", "cumulative"),
        "com.google.active_minutes": ("workout", "minutes", "interval"),
        "com.google.sleep.segment": ("sleep_session", "hours", "interval"),
        "com.google.distance.delta": ("distance", "m", "cumulative"),
    }

    def normalize_raw_records(
        self, raw_records: List[Dict[str, Any]], device_external_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        normalized = []
        for idx, rec in enumerate(raw_records):
            raw_type = rec.get("dataTypeName") or rec.get("metric_type", "")
            if raw_type in self.DATA_TYPE_MAP:
                metric, default_unit, default_kind = self.DATA_TYPE_MAP[raw_type]
            else:
                metric = str(raw_type).lower().strip()
                default_unit = rec.get("unit", "unit")
                default_kind = rec.get("measurement_kind", "point")

            ts = rec.get("measured_at") or rec.get("startTime")
            ext_id = rec.get("external_record_id") or f"gfit:{metric}:{ts}:{idx}"

            normalized.append({
                "device_id": rec.get("device_id") or device_external_id,
                "metric_type": metric,
                "measurement_kind": rec.get("measurement_kind", default_kind),
                "value": rec.get("value"),
                "unit": rec.get("unit", default_unit),
                "measured_at": ts,
                "end_at": rec.get("end_at") or rec.get("endTime"),
                "source": self.source_key,
                "external_record_id": str(ext_id),
                "quality": rec.get("quality", "valid"),
                "metadata": {
                    **(rec.get("metadata") or {}),
                    "legacy_google_fit_type": raw_type,
                    "migration_note": "Prefer Health Connect for ongoing Android sync.",
                },
            })
        return normalized

    def get_capabilities(self) -> Dict[str, Any]:
        return {
            "source": self.source_key,
            "deprecated": True,
            "mode": "migration_only",
            "supported_metrics": ["heart_rate", "spo2", "steps", "total_energy", "sleep_session", "distance", "workout"],
            "notes": (
                "Google Fit REST APIs are deprecated. On Android, enable boAt Crest -> Health Connect write permissions "
                "and Google Fit -> Sync with Health Connect."
            ),
        }
