from typing import Dict, Any, Tuple
from sqlalchemy.orm import Session
from wearable_integration.models.health_record import HealthRecord


def check_duplicate_or_overlap(db: Session, rec: Dict[str, Any]) -> Tuple[bool, bool, str]:
    """
    Returns (is_exact_duplicate, has_cross_device_overlap, reason).
    - Exact duplicates matching (user_id, source, external_record_id) OR dedup_fingerprint are skipped.
    - Cumulative records from DIFFERENT devices overlapping the exact same start timestamp are
      preserved with metadata/overlap warning rather than blindly summed or overwritten.
    """
    existing_ext = (
        db.query(HealthRecord)
        .filter(
            HealthRecord.user_id == rec["user_id"],
            HealthRecord.source == rec["source"],
            HealthRecord.external_record_id == rec["external_record_id"],
        )
        .first()
    )
    if existing_ext:
        return True, False, "Duplicate external_record_id for source."

    existing_fp = (
        db.query(HealthRecord)
        .filter(
            HealthRecord.user_id == rec["user_id"],
            HealthRecord.dedup_fingerprint == rec["dedup_fingerprint"],
        )
        .first()
    )
    if existing_fp:
        return True, False, "Duplicate measurement fingerprint."

    # Check cross-device overlap for cumulative or interval metrics
    has_overlap = False
    if rec.get("measurement_kind") in ("cumulative", "interval"):
        overlap = (
            db.query(HealthRecord)
            .filter(
                HealthRecord.user_id == rec["user_id"],
                HealthRecord.metric_type == rec["metric_type"],
                HealthRecord.measured_at == rec["measured_at"],
                HealthRecord.device_id != rec.get("device_id"),
            )
            .first()
        )
        if overlap:
            has_overlap = True

    return False, has_overlap, ""
