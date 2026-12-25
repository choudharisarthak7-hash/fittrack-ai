import json
import hashlib
from datetime import datetime, timezone
from typing import Dict, Any, Optional


DEFAULT_UNITS_AND_KINDS = {
    "heart_rate": ("bpm", "point"),
    "spo2": ("%", "point"),
    "sleep_session": ("hours", "interval"),
    "sleep_stage": ("minutes", "interval"),
    "active_energy": ("kcal", "cumulative"),
    "total_energy": ("kcal", "cumulative"),
    "steps": ("steps", "cumulative"),
    "distance": ("meters", "cumulative"),
    "workout": ("minutes", "interval"),
    "respiratory_rate": ("breaths/min", "point"),
    "skin_temperature": ("celsius", "point"),
}


def parse_utc_datetime(val: Any) -> datetime:
    if isinstance(val, datetime):
        dt = val
    elif isinstance(val, str):
        s = val.strip()
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        dt = datetime.fromisoformat(s)
    else:
        raise ValueError(f"Unsupported timestamp format: {val!r}")

    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def normalize_health_record(user_id: int, raw: Dict[str, Any], internal_device_id: Optional[int] = None) -> Dict[str, Any]:
    """Convert heterogeneous adapter/gateway payloads into a single canonical UTC health record dict."""
    metric = str(raw.get("metric_type", "")).strip().lower()
    default_unit, default_kind = DEFAULT_UNITS_AND_KINDS.get(metric, ("unit", "point"))

    unit = str(raw.get("unit") or default_unit).strip()
    kind = str(raw.get("measurement_kind") or default_kind).strip().lower()
    source = str(raw.get("source") or "unknown").strip().lower()
    val = raw.get("value")

    # Preserve missing readings as None; do NOT treat missing readings as 0
    if val is not None:
        val = float(val)
        # Normalize sleep_session durations to hours if supplied in minutes/seconds
        if metric == "sleep_session":
            u_low = unit.lower()
            if u_low in ("min", "mins", "minute", "minutes"):
                val = round(val / 60.0, 2)
                unit = "hours"
            elif u_low in ("s", "sec", "secs", "second", "seconds"):
                val = round(val / 3600.0, 2)
                unit = "hours"
            elif u_low in ("hr", "hrs", "hour", "hours"):
                unit = "hours"
        elif metric == "distance" and unit.lower() in ("km", "kilometer", "kilometers"):
            val = round(val * 1000.0, 2)
            unit = "meters"
        elif metric == "spo2" and 0.0 < val <= 1.0:
            val = round(val * 100.0, 1)
            unit = "%"

    measured_at = parse_utc_datetime(raw.get("measured_at"))
    end_at_raw = raw.get("end_at")
    end_at = parse_utc_datetime(end_at_raw) if end_at_raw else None

    ext_id = str(raw.get("external_record_id") or "").strip()
    if not ext_id:
        ext_id = f"{source}:{metric}:{measured_at.isoformat()}"

    fp_raw = f"{user_id}|{internal_device_id or 0}|{source}|{metric}|{measured_at.isoformat()}|{end_at.isoformat() if end_at else ''}|{val}"
    dedup_fp = hashlib.sha256(fp_raw.encode("utf-8")).hexdigest()

    metadata = raw.get("metadata") or {}
    if not isinstance(metadata, dict):
        metadata = {"raw_metadata": str(metadata)}

    return {
        "user_id": user_id,
        "device_id": internal_device_id,
        "metric_type": metric,
        "measurement_kind": kind,
        "value": val,
        "unit": unit,
        "measured_at": measured_at,
        "end_at": end_at,
        "source": source,
        "external_record_id": ext_id,
        "dedup_fingerprint": dedup_fp,
        "quality": str(raw.get("quality") or "valid").lower(),
        "metadata_json": json.dumps(metadata),
    }
