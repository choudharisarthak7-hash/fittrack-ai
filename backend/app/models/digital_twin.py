from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text
from app.db.session import Base


def _utcnow_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class DigitalTwinProfile(Base):
    """Per-user 3D Digital Twin appearance and viewer preferences."""

    __tablename__ = "digital_twin_profiles"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, index=True, nullable=False)
    avatar_gender = Column(String, nullable=False, default="male")  # "male" | "female"
    body_type = Column(String, nullable=False, default="athletic")  # "lean" | "athletic" | "muscular"
    skin_tone = Column(String, nullable=False, default="#d8a17d")
    outfit_color = Column(String, nullable=False, default="#1e293b")
    preferred_view = Column(String, nullable=False, default="front")  # "front" | "back" | "left" | "right"
    show_muscle_highlights = Column(Boolean, nullable=False, default=True)
    updated_at = Column(DateTime, default=_utcnow_naive, onupdate=_utcnow_naive)


class BodyMeasurementLog(Base):
    """Dated user-entered body measurements. Unentered fields stay NULL (never fabricated)."""

    __tablename__ = "body_measurement_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    measured_date = Column(String, index=True, nullable=False)  # YYYY-MM-DD
    height_cm = Column(Float, nullable=True)
    weight_kg = Column(Float, nullable=True)
    chest_cm = Column(Float, nullable=True)
    waist_cm = Column(Float, nullable=True)
    hip_cm = Column(Float, nullable=True)
    arm_cm = Column(Float, nullable=True)
    thigh_cm = Column(Float, nullable=True)
    shoulder_cm = Column(Float, nullable=True)
    notes = Column(Text, nullable=True, default="")
    created_at = Column(DateTime, default=_utcnow_naive)
    updated_at = Column(DateTime, default=_utcnow_naive, onupdate=_utcnow_naive)
