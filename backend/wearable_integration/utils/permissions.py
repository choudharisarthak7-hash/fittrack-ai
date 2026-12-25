from datetime import datetime, timezone
from typing import List, Set
from sqlalchemy.orm import Session
from wearable_integration.models.user_data_permission import UserDataPermission


def get_granted_metrics(db: Session, user_id: int, source: str) -> Set[str]:
    rows = (
        db.query(UserDataPermission)
        .filter(
            UserDataPermission.user_id == user_id,
            UserDataPermission.source == source,
            UserDataPermission.granted == True,
        )
        .all()
    )
    return {r.metric_type for r in rows}


def is_metric_permitted(db: Session, user_id: int, source: str, metric_type: str) -> bool:
    row = (
        db.query(UserDataPermission)
        .filter(
            UserDataPermission.user_id == user_id,
            UserDataPermission.source == source,
            UserDataPermission.metric_type == metric_type,
        )
        .first()
    )
    return bool(row and row.granted)


def set_permissions(db: Session, user_id: int, source: str, metrics: List[str], granted: bool, note: str = None) -> List[UserDataPermission]:
    now = datetime.now(timezone.utc)
    updated = []
    for metric in metrics:
        m = metric.strip().lower()
        row = (
            db.query(UserDataPermission)
            .filter(
                UserDataPermission.user_id == user_id,
                UserDataPermission.source == source,
                UserDataPermission.metric_type == m,
            )
            .first()
        )
        if not row:
            row = UserDataPermission(
                user_id=user_id,
                source=source,
                metric_type=m,
                granted=granted,
                consent_note=note,
                granted_at=now if granted else None,
                revoked_at=None if granted else now,
            )
            db.add(row)
        else:
            row.granted = granted
            row.consent_note = note or row.consent_note
            if granted:
                row.granted_at = now
                row.revoked_at = None
            else:
                row.revoked_at = now
        updated.append(row)
    db.commit()
    return updated
