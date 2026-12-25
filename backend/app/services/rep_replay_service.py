import os
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from app.models.rep_replay import RepReplayRecord, RepRetentionPolicy
from app.models.workout import WorkoutHistory

REP_CLIPS_ROOT = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "storage", "rep_clips")
)


def ensure_rep_clip_storage() -> None:
    os.makedirs(REP_CLIPS_ROOT, exist_ok=True)


def resolve_safe_clip_path(rel_path: Optional[str]) -> Optional[str]:
    if not rel_path:
        return None
    ensure_rep_clip_storage()
    candidate = os.path.realpath(os.path.join(REP_CLIPS_ROOT, rel_path))
    root_real = os.path.realpath(REP_CLIPS_ROOT)
    if not (candidate == root_real or candidate.startswith(root_real + os.sep)):
        return None
    return candidate


def delete_clip_file(rel_path: Optional[str]) -> bool:
    abs_path = resolve_safe_clip_path(rel_path)
    if abs_path and os.path.isfile(abs_path):
        try:
            os.remove(abs_path)
            return True
        except OSError:
            return False
    return False


def get_or_create_retention_policy(db: Session, user_id: int) -> RepRetentionPolicy:
    policy = (
        db.query(RepRetentionPolicy)
        .filter(RepRetentionPolicy.user_id == user_id)
        .first()
    )
    if policy:
        return policy
    policy = RepRetentionPolicy(user_id=user_id, retention_days=30)
    db.add(policy)
    db.commit()
    db.refresh(policy)
    return policy


def cleanup_expired_clips_for_user(db: Session, user_id: int) -> int:
    policy = get_or_create_retention_policy(db, user_id)
    days = int(policy.retention_days or 0)
    if days <= 0:
        return 0

    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    records = (
        db.query(RepReplayRecord)
        .filter(
            RepReplayRecord.user_id == user_id,
            RepReplayRecord.video_rel_path.isnot(None),
        )
        .all()
    )
    removed = 0
    for rec in records:
        created = rec.created_at
        if created and created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if created and created < cutoff:
            delete_clip_file(rec.video_rel_path)
            rec.video_rel_path = None
            rec.video_size_bytes = 0
            removed += 1

    if removed > 0:
        db.commit()
    return removed


def serialize_rep_record(rec: RepReplayRecord) -> Dict[str, Any]:
    abs_path = resolve_safe_clip_path(rec.video_rel_path)
    has_video = bool(abs_path and os.path.isfile(abs_path))
    return {
        "id": rec.id,
        "workout_id": rec.workout_id,
        "rep_number": rec.rep_number,
        "exercise_name": rec.exercise_name,
        "start_ts_ms": rec.start_ts_ms,
        "end_ts_ms": rec.end_ts_ms,
        "duration_ms": rec.duration_ms,
        "status": rec.status,
        "error_type": rec.error_type,
        "error_phase": rec.error_phase,
        "error_timestamp_ms": rec.error_timestamp_ms,
        "explanation": rec.explanation or "",
        "correction_instruction": rec.correction_instruction or "",
        "joint_angles_summary": rec.joint_angles_summary or {},
        "movement_range": rec.movement_range or {},
        "landmark_timeline": rec.landmark_timeline or [],
        "avg_confidence": rec.avg_confidence,
        "has_video": has_video,
        "video_url": f"/api/rep-replay/clips/{rec.id}/video" if has_video else None,
        "video_mime_type": rec.video_mime_type,
        "video_size_bytes": rec.video_size_bytes if has_video else 0,
        "created_at": rec.created_at.isoformat() if rec.created_at else None,
    }


def build_session_analysis(workout: WorkoutHistory, records: List[RepReplayRecord]) -> Dict[str, Any]:
    sorted_reps = sorted(records, key=lambda r: (r.rep_number, r.id))
    valid_count = sum(1 for r in sorted_reps if r.status == "VALID")
    invalid_count = sum(1 for r in sorted_reps if r.status == "INVALID")
    uncertain_count = sum(1 for r in sorted_reps if r.status == "UNCERTAIN")

    # Fallback counts from WorkoutHistory when no individual RepReplayRecords exist yet
    if not sorted_reps:
        valid_count = int(workout.total_reps or 0)
        invalid_count = int(workout.invalid_reps or 0)
        uncertain_count = 0

    total_attempts = len(sorted_reps) if sorted_reps else (valid_count + invalid_count + uncertain_count)

    # Aggregate recurring errors across reps in this session
    error_agg: Dict[str, Dict[str, Any]] = {}
    durations: List[int] = []
    roms: List[float] = []

    for r in sorted_reps:
        if r.duration_ms and r.duration_ms > 0:
            durations.append(int(r.duration_ms))
        rom_val = (r.movement_range or {}).get("rom")
        if isinstance(rom_val, (int, float)) and rom_val > 0:
            roms.append(float(rom_val))
        if r.status == "INVALID" and r.error_type:
            bucket = error_agg.setdefault(
                r.error_type,
                {
                    "error_type": r.error_type,
                    "count": 0,
                    "rep_numbers": [],
                    "explanation": r.explanation or "",
                    "correction_instruction": r.correction_instruction or "",
                },
            )
            bucket["count"] += 1
            bucket["rep_numbers"].append(r.rep_number)

    recurring_problems = sorted(
        error_agg.values(),
        key=lambda x: (-x["count"], x["error_type"]),
    )

    avg_duration_ms = round(sum(durations) / len(durations)) if durations else 0
    avg_rom_deg = round(sum(roms) / len(roms), 1) if roms else 0.0
    total_video_bytes = sum(int(r.video_size_bytes or 0) for r in sorted_reps if r.video_rel_path)

    return {
        "workout": {
            "id": workout.id,
            "workout_name": workout.workout_name,
            "goal": workout.goal,
            "duration_seconds": workout.duration_seconds,
            "created_at": workout.created_at.isoformat() if workout.created_at else None,
        },
        "summary": {
            "total_attempts": total_attempts,
            "valid_count": valid_count,
            "invalid_count": invalid_count,
            "uncertain_count": uncertain_count,
            "avg_duration_ms": avg_duration_ms,
            "avg_rom_deg": avg_rom_deg,
            "recorded_rep_count": len(sorted_reps),
            "video_clips_count": sum(1 for r in sorted_reps if r.video_rel_path),
            "total_video_bytes": total_video_bytes,
            "recurring_problems": recurring_problems,
        },
        "reps": [serialize_rep_record(r) for r in sorted_reps],
    }
