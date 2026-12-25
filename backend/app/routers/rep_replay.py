import json
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Request,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.rep_replay import RepReplayRecord
from app.models.user import User
from app.models.workout import WorkoutHistory
from app.services.rep_replay_service import (
    REP_CLIPS_ROOT,
    build_session_analysis,
    cleanup_expired_clips_for_user,
    delete_clip_file,
    ensure_rep_clip_storage,
    get_or_create_retention_policy,
    resolve_safe_clip_path,
    serialize_rep_record,
)

router = APIRouter(prefix="/rep-replay", tags=["Rep Replay & Analysis"])

MAX_CLIP_BYTES = 15 * 1024 * 1024  # 15 MB cap per individual rep clip
ALLOWED_STATUSES = {"VALID", "INVALID", "UNCERTAIN"}


class RetentionUpdatePayload(BaseModel):
    retention_days: int = Field(..., ge=0, le=365)


@router.get("/retention")
def get_retention_policy(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    policy = get_or_create_retention_policy(db, current_user.id)
    return {
        "retention_days": policy.retention_days,
        "updated_at": policy.updated_at.isoformat() if policy.updated_at else None,
    }


@router.put("/retention")
def update_retention_policy(
    payload: RetentionUpdatePayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    policy = get_or_create_retention_policy(db, current_user.id)
    policy.retention_days = payload.retention_days
    policy.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(policy)
    removed = cleanup_expired_clips_for_user(db, current_user.id)
    return {
        "retention_days": policy.retention_days,
        "cleaned_up_clips": removed,
        "updated_at": policy.updated_at.isoformat() if policy.updated_at else None,
    }


@router.post("/retention/cleanup")
def run_retention_cleanup(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    removed = cleanup_expired_clips_for_user(db, current_user.id)
    return {"cleaned_up_clips": removed}


@router.get("/sessions")
def list_rep_replay_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cleanup_expired_clips_for_user(db, current_user.id)

    workouts = (
        db.query(WorkoutHistory)
        .filter(WorkoutHistory.user_id == current_user.id)
        .order_by(WorkoutHistory.created_at.desc(), WorkoutHistory.id.desc())
        .limit(30)
        .all()
    )
    workout_ids = [w.id for w in workouts]
    all_reps = (
        db.query(RepReplayRecord)
        .filter(
            RepReplayRecord.user_id == current_user.id,
            RepReplayRecord.workout_id.in_(workout_ids),
        )
        .all()
        if workout_ids
        else []
    )
    by_workout = {}
    for r in all_reps:
        by_workout.setdefault(r.workout_id, []).append(r)

    items = []
    for w in workouts:
        reps = by_workout.get(w.id, [])
        if reps:
            valid_c = sum(1 for r in reps if r.status == "VALID")
            invalid_c = sum(1 for r in reps if r.status == "INVALID")
            uncertain_c = sum(1 for r in reps if r.status == "UNCERTAIN")
        else:
            valid_c = int(w.total_reps or 0)
            invalid_c = int(w.invalid_reps or 0)
            uncertain_c = 0
        items.append(
            {
                "workout_id": w.id,
                "workout_name": w.workout_name,
                "goal": w.goal,
                "duration_seconds": w.duration_seconds,
                "valid_count": valid_c,
                "invalid_count": invalid_c,
                "uncertain_count": uncertain_c,
                "recorded_rep_count": len(reps),
                "video_clips_count": sum(1 for r in reps if r.video_rel_path),
                "created_at": w.created_at.isoformat() if w.created_at else None,
            }
        )

    policy = get_or_create_retention_policy(db, current_user.id)
    return {
        "sessions": items,
        "retention_days": policy.retention_days,
    }


@router.get("/sessions/{workout_id}")
def get_rep_replay_session(
    workout_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    workout = db.query(WorkoutHistory).filter(WorkoutHistory.id == workout_id).first()
    if not workout:
        raise HTTPException(status_code=404, detail="Workout session not found")
    if workout.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to access another user's workout session")

    cleanup_expired_clips_for_user(db, current_user.id)
    records = (
        db.query(RepReplayRecord)
        .filter(
            RepReplayRecord.workout_id == workout_id,
            RepReplayRecord.user_id == current_user.id,
        )
        .order_by(RepReplayRecord.rep_number.asc(), RepReplayRecord.id.asc())
        .all()
    )
    result = build_session_analysis(workout, records)
    policy = get_or_create_retention_policy(db, current_user.id)
    result["retention_days"] = policy.retention_days
    return result


@router.post("/sessions/{workout_id}/reps", status_code=status.HTTP_201_CREATED)
async def upload_rep_replay_record(
    workout_id: int,
    metadata_json: str = Form(...),
    video: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    workout = db.query(WorkoutHistory).filter(WorkoutHistory.id == workout_id).first()
    if not workout:
        raise HTTPException(status_code=404, detail="Workout session not found")
    if workout.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to upload reps for another user's session")

    try:
        meta = json.loads(metadata_json)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid metadata_json payload")

    raw_status = str(meta.get("status", "VALID")).upper()
    rep_status = raw_status if raw_status in ALLOWED_STATUSES else "UNCERTAIN"

    rel_path = None
    mime_type = "video/webm"
    size_bytes = 0

    if video is not None:
        raw_bytes = await video.read()
        if len(raw_bytes) > MAX_CLIP_BYTES:
            raise HTTPException(status_code=400, detail="Rep video clip exceeds 15 MB size limit")
        if len(raw_bytes) > 0:
            ensure_rep_clip_storage()
            user_dir = os.path.join(REP_CLIPS_ROOT, f"user_{current_user.id}")
            os.makedirs(user_dir, exist_ok=True)
            ext = ".mp4" if "mp4" in (video.content_type or "").lower() else ".webm"
            mime_type = "video/mp4" if ext == ".mp4" else "video/webm"
            filename = f"w{workout_id}_rep{int(meta.get('rep_number', 0))}_{uuid.uuid4().hex[:10]}{ext}"
            rel_path = os.path.join(f"user_{current_user.id}", filename)
            abs_dest = resolve_safe_clip_path(rel_path)
            if not abs_dest:
                raise HTTPException(status_code=500, detail="Unsafe clip path")
            with open(abs_dest, "wb") as f:
                f.write(raw_bytes)
            size_bytes = len(raw_bytes)

    record = RepReplayRecord(
        workout_id=workout_id,
        user_id=current_user.id,
        rep_number=int(meta.get("rep_number", 1)),
        exercise_name=str(meta.get("exercise_name") or workout.workout_name),
        start_ts_ms=int(meta.get("start_ts_ms", 0)),
        end_ts_ms=int(meta.get("end_ts_ms", 0)),
        duration_ms=int(meta.get("duration_ms", 0)),
        status=rep_status,
        error_type=meta.get("error_type"),
        error_phase=meta.get("error_phase"),
        error_timestamp_ms=meta.get("error_timestamp_ms"),
        explanation=str(meta.get("explanation") or ""),
        correction_instruction=str(meta.get("correction_instruction") or ""),
        joint_angles_summary=meta.get("joint_angles_summary") or {},
        movement_range=meta.get("movement_range") or {},
        landmark_timeline=meta.get("landmark_timeline") or [],
        avg_confidence=float(meta.get("avg_confidence", 0.0)),
        video_rel_path=rel_path,
        video_mime_type=mime_type,
        video_size_bytes=size_bytes,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return {"rep": serialize_rep_record(record)}


@router.get("/clips/{rep_id}/video")
def stream_rep_clip_video(
    rep_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    record = db.query(RepReplayRecord).filter(RepReplayRecord.id == rep_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Rep replay record not found")
    if record.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to access another user's rep video")

    abs_path = resolve_safe_clip_path(record.video_rel_path)
    if not abs_path or not os.path.isfile(abs_path):
        raise HTTPException(status_code=404, detail="Video clip file not found")

    file_size = os.path.getsize(abs_path)
    range_header = request.headers.get("range")
    mime = record.video_mime_type or "video/webm"

    def iter_file(start: int, end: int):
        chunk_size = 64 * 1024
        with open(abs_path, "rb") as f:
            f.seek(start)
            remaining = (end - start) + 1
            while remaining > 0:
                chunk = f.read(min(chunk_size, remaining))
                if not chunk:
                    break
                remaining -= len(chunk)
                yield chunk

    if range_header:
        match = re.match(r"bytes=(\d+)-(\d*)", range_header)
        if match:
            start = int(match.group(1))
            end = int(match.group(2)) if match.group(2) else file_size - 1
            end = min(end, file_size - 1)
            if start <= end < file_size:
                headers = {
                    "Content-Range": f"bytes {start}-{end}/{file_size}",
                    "Accept-Ranges": "bytes",
                    "Content-Length": str((end - start) + 1),
                    "Cache-Control": "private, max-age=3600",
                }
                return StreamingResponse(
                    iter_file(start, end),
                    status_code=206,
                    media_type=mime,
                    headers=headers,
                )

    headers = {
        "Accept-Ranges": "bytes",
        "Content-Length": str(file_size),
        "Cache-Control": "private, max-age=3600",
    }
    return StreamingResponse(
        iter_file(0, max(0, file_size - 1)),
        status_code=200,
        media_type=mime,
        headers=headers,
    )


@router.delete("/clips/{rep_id}")
def delete_rep_clip(
    rep_id: int,
    video_only: bool = False,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    record = db.query(RepReplayRecord).filter(RepReplayRecord.id == rep_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Rep replay record not found")
    if record.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to delete another user's rep clip")

    deleted_file = delete_clip_file(record.video_rel_path)
    if video_only:
        record.video_rel_path = None
        record.video_size_bytes = 0
        db.commit()
        return {"status": "video_deleted", "id": rep_id, "deleted_file": deleted_file}

    db.delete(record)
    db.commit()
    return {"status": "record_deleted", "id": rep_id, "deleted_file": deleted_file}


@router.delete("/sessions/{workout_id}/videos")
def delete_session_videos(
    workout_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    workout = db.query(WorkoutHistory).filter(WorkoutHistory.id == workout_id).first()
    if not workout:
        raise HTTPException(status_code=404, detail="Workout session not found")
    if workout.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to delete another user's session videos")

    records = (
        db.query(RepReplayRecord)
        .filter(
            RepReplayRecord.workout_id == workout_id,
            RepReplayRecord.user_id == current_user.id,
        )
        .all()
    )
    removed = 0
    for rec in records:
        if rec.video_rel_path:
            delete_clip_file(rec.video_rel_path)
            rec.video_rel_path = None
            rec.video_size_bytes = 0
            removed += 1
    db.commit()
    return {"status": "session_videos_deleted", "workout_id": workout_id, "deleted_count": removed}
