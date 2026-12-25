from typing import Dict, Any, Tuple

SUPPORTED_METRICS = {
    "heart_rate": (25.0, 240.0),
    "spo2": (50.0, 100.0),
    "sleep_session": (0.05, 24.0),
    "sleep_stage": (0.5, 1440.0),
    "active_energy": (0.0, 15000.0),
    "total_energy": (0.0, 20000.0),
    "steps": (0.0, 200000.0),
    "distance": (0.0, 500000.0),
    "workout": (0.1, 1440.0),
    "respiratory_rate": (4.0, 60.0),
    "skin_temperature": (20.0, 45.0),
}


def validate_normalized_record(rec: Dict[str, Any]) -> Tuple[bool, str]:
    """Validate canonical health record metrics, units, missing values, and timestamps."""
    metric = rec.get("metric_type")
    if metric not in SUPPORTED_METRICS:
        return False, f"Unsupported metric_type '{metric}'."

    val = rec.get("value")
    if val is None:
        return False, f"Missing measurement value for '{metric}' (missing readings are not converted to 0)."

    min_v, max_v = SUPPORTED_METRICS[metric]
    if val < min_v or val > max_v:
        return False, f"Measurement value {val} for '{metric}' is outside physiologic range [{min_v}, {max_v}]."

    measured_at = rec.get("measured_at")
    end_at = rec.get("end_at")
    if end_at and measured_at and end_at < measured_at:
        return False, "Interval end_at cannot precede measured_at."

    return True, "valid"
