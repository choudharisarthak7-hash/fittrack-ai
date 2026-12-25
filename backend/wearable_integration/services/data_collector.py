import json
import logging
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session
from app.models.user import User
from wearable_integration.models.health_record import HealthRecord
from wearable_integration.utils.permissions import is_metric_permitted
from wearable_integration.services.data_normalizer import normalize_health_record
from wearable_integration.services.data_validator import validate_normalized_record
from wearable_integration.services.deduplication_service import check_duplicate_or_overlap
from wearable_integration.services.health_data_router import route_health_records_to_trackers

logger = logging.getLogger("wearable_integration.collector")


def collect_and_process_records(
    db: Session,
    user: User,
    source: str,
    raw_records: List[Dict[str, Any]],
    internal_device_id: Optional[int] = None,
    enforce_permissions: bool = True,
) -> Dict[str, Any]:
    """
    Pipeline: Normalize -> Enforce User Permissions -> Validate -> Deduplicate -> Store -> Route to Trackers.
    """
    stored_records: List[HealthRecord] = []
    duplicates_count = 0
    invalid_count = 0
    revoked_count = 0
    errors: List[str] = []

    for idx, raw in enumerate(raw_records):
        try:
            raw_copy = dict(raw)
            if not raw_copy.get("source"):
                raw_copy["source"] = source

            norm = normalize_health_record(user.id, raw_copy, internal_device_id=internal_device_id)

            if enforce_permissions and not is_metric_permitted(db, user.id, norm["source"], norm["metric_type"]):
                revoked_count += 1
                errors.append(f"Record #{idx}: permission not granted or revoked for '{norm['metric_type']}' from '{norm['source']}'.")
                continue

            is_valid, reason = validate_normalized_record(norm)
            if not is_valid:
                invalid_count += 1
                errors.append(f"Record #{idx}: {reason}")
                continue

            is_dup, has_overlap, dup_reason = check_duplicate_or_overlap(db, norm)
            if is_dup:
                duplicates_count += 1
                continue

            if has_overlap:
                meta = json.loads(norm["metadata_json"])
                meta["cross_device_overlap"] = True
                meta["overlap_note"] = "Same timestamp interval already recorded by another device; kept isolated."
                norm["metadata_json"] = json.dumps(meta)

            hr = HealthRecord(**norm)
            db.add(hr)
            db.flush()
            stored_records.append(hr)
        except Exception as exc:
            invalid_count += 1
            logger.warning("Failed to ingest record #%s for user %s: %s", idx, user.id, exc)
            errors.append(f"Record #{idx}: {str(exc)}")

    db.commit()

    routing_summary = {"routed_targets": {}, "existing_trackers_updated": []}
    if stored_records:
        routing_summary = route_health_records_to_trackers(db, user, stored_records)

    return {
        "received": len(raw_records),
        "stored": len(stored_records),
        "duplicates": duplicates_count,
        "invalid": invalid_count,
        "permission_denied": revoked_count,
        "errors": errors,
        "routed_summary": routing_summary,
        "stored_records": stored_records,
    }
