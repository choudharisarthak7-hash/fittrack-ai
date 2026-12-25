from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, JSON
from app.db.session import Base


class RepReplayRecord(Base):
    __tablename__ = "rep_replay_records"

    id = Column(Integer, primary_key=True, index=True)
    workout_id = Column(
        Integer,
        ForeignKey("workout_history.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    rep_number = Column(Integer, nullable=False)
    exercise_name = Column(String, nullable=False)
    start_ts_ms = Column(Integer, nullable=False, default=0)
    end_ts_ms = Column(Integer, nullable=False, default=0)
    duration_ms = Column(Integer, nullable=False, default=0)

    # VALID | INVALID | UNCERTAIN
    status = Column(String, nullable=False, default="VALID")
    error_type = Column(String, nullable=True)
    error_phase = Column(String, nullable=True)
    error_timestamp_ms = Column(Integer, nullable=True)
    explanation = Column(Text, nullable=False, default="")
    correction_instruction = Column(Text, nullable=False, default="")

    joint_angles_summary = Column(JSON, nullable=False, default=dict)
    movement_range = Column(JSON, nullable=False, default=dict)
    landmark_timeline = Column(JSON, nullable=False, default=list)
    avg_confidence = Column(Float, nullable=False, default=0.0)

    video_rel_path = Column(String, nullable=True)
    video_mime_type = Column(String, nullable=False, default="video/webm")
    video_size_bytes = Column(Integer, nullable=False, default=0)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class RepRetentionPolicy(Base):
    __tablename__ = "rep_retention_policies"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    retention_days = Column(Integer, nullable=False, default=30)  # 0 = keep until manually deleted
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
