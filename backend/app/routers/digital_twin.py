from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.deps import get_current_user
from app.db.session import get_db
from app.models.digital_twin import BodyMeasurementLog
from app.models.user import User
from app.models.workout import WorkoutHistory
from app.schemas.digital_twin import (
    BodyMeasurementCreate,
    BodyMeasurementOut,
    BodyMeasurementUpdate,
    DigitalTwinDashboardOut,
    DigitalTwinPreferencesOut,
    DigitalTwinPreferencesUpdate,
    MEASUREMENT_FIELDS,
    MuscleDetailOut,
)
from app.services.digital_twin_service import (
    MUSCLE_BY_ID,
    build_muscle_analytics,
    get_digital_twin_dashboard,
    get_or_create_preferences,
    sync_user_profile_from_latest_measurement,
)

router = APIRouter(prefix="/digital-twin", tags=["Digital Twin"])


@router.get("/dashboard", response_model=DigitalTwinDashboardOut)
def read_dashboard(
    days: int = Query(default=30, ge=7, le=365),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_digital_twin_dashboard(db, current_user, window_days=days)


@router.get("/preferences", response_model=DigitalTwinPreferencesOut)
def read_preferences(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return get_or_create_preferences(db, current_user)


@router.put("/preferences", response_model=DigitalTwinPreferencesOut)
def update_preferences(
    payload: DigitalTwinPreferencesUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    prefs = get_or_create_preferences(db, current_user)
    if payload.avatar_gender is not None:
        prefs.avatar_gender = payload.avatar_gender
    if payload.body_type is not None:
        prefs.body_type = payload.body_type
    if payload.skin_tone is not None:
        prefs.skin_tone = payload.skin_tone
    if payload.outfit_color is not None:
        prefs.outfit_color = payload.outfit_color
    if payload.preferred_view is not None:
        prefs.preferred_view = payload.preferred_view
    if payload.show_muscle_highlights is not None:
        prefs.show_muscle_highlights = payload.show_muscle_highlights

    db.commit()
    db.refresh(prefs)
    return prefs


@router.get("/measurements", response_model=List[BodyMeasurementOut])
def list_measurements(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(BodyMeasurementLog)
        .filter(BodyMeasurementLog.user_id == current_user.id)
        .order_by(BodyMeasurementLog.measured_date.desc(), BodyMeasurementLog.id.desc())
        .all()
    )


@router.post("/measurements", response_model=BodyMeasurementOut, status_code=status.HTTP_201_CREATED)
def create_measurement(
    payload: BodyMeasurementCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    measured_date = payload.measured_date or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    entry = BodyMeasurementLog(
        user_id=current_user.id,
        measured_date=measured_date,
        height_cm=payload.height_cm,
        weight_kg=payload.weight_kg,
        chest_cm=payload.chest_cm,
        waist_cm=payload.waist_cm,
        hip_cm=payload.hip_cm,
        arm_cm=payload.arm_cm,
        thigh_cm=payload.thigh_cm,
        shoulder_cm=payload.shoulder_cm,
        notes=(payload.notes or "").strip(),
    )
    db.add(entry)
    db.flush()
    sync_user_profile_from_latest_measurement(db, current_user, entry)
    db.commit()
    db.refresh(entry)
    return entry


@router.put("/measurements/{entry_id}", response_model=BodyMeasurementOut)
def update_measurement(
    entry_id: int,
    payload: BodyMeasurementUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    entry = (
        db.query(BodyMeasurementLog)
        .filter(BodyMeasurementLog.id == entry_id, BodyMeasurementLog.user_id == current_user.id)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Measurement record not found")

    fields_set = payload.model_fields_set
    if "measured_date" in fields_set and payload.measured_date is not None:
        entry.measured_date = payload.measured_date
    for field in MEASUREMENT_FIELDS:
        if field in fields_set:
            setattr(entry, field, getattr(payload, field))
    if "notes" in fields_set:
        entry.notes = (payload.notes or "").strip()

    if all(getattr(entry, field) is None for field in MEASUREMENT_FIELDS):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Measurement record must keep at least one numeric value",
        )

    db.flush()
    sync_user_profile_from_latest_measurement(db, current_user, entry)
    db.commit()
    db.refresh(entry)
    return entry


@router.delete("/measurements/{entry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_measurement(
    entry_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    entry = (
        db.query(BodyMeasurementLog)
        .filter(BodyMeasurementLog.id == entry_id, BodyMeasurementLog.user_id == current_user.id)
        .first()
    )
    if not entry:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Measurement record not found")
    db.delete(entry)
    db.commit()
    return None


@router.get("/muscles/{muscle_id}", response_model=MuscleDetailOut)
def read_muscle_detail(
    muscle_id: str,
    days: int = Query(default=30, ge=7, le=365),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    mid = muscle_id.strip().lower()
    if mid not in MUSCLE_BY_ID:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Unknown muscle group")

    workouts = (
        db.query(WorkoutHistory)
        .filter(WorkoutHistory.user_id == current_user.id)
        .order_by(WorkoutHistory.created_at.desc())
        .all()
    )
    summaries, histories = build_muscle_analytics(workouts, window_days=days)
    summary = next(item for item in summaries if item["id"] == mid)
    return {
        **summary,
        "window_days": days,
        "history": histories.get(mid, []),
        "disclaimer": "Workout frequency and repetition counts reflect logged sessions only, not measured muscle mass or activation.",
    }
