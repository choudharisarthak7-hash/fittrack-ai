from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, JSON, String
from app.db.session import Base


def _utcnow_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class WearableConnection(Base):
    __tablename__ = "wearable_connections"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    device_id = Column(String(160), nullable=False)
    brand = Column(String(80), nullable=False)
    model = Column(String(120), nullable=False)
    platform = Column(String(32), nullable=False, default="web")
    connection_method = Column(String(120), nullable=False)
    capabilities_json = Column(JSON, nullable=False, default=dict)
    permissions_granted = Column(Boolean, nullable=False, default=True)
    status = Column(String(32), nullable=False, default="connected")  # connected | disconnected | revoked
    revoked_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=_utcnow_naive)
    updated_at = Column(DateTime, default=_utcnow_naive, onupdate=_utcnow_naive)


class WearableWorkoutSession(Base):
    __tablename__ = "wearable_workout_sessions"

    id = Column(Integer, primary_key=True, index=True)
    session_uuid = Column(String(96), unique=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    workout_history_id = Column(Integer, ForeignKey("workout_history.id", ondelete="SET NULL"), nullable=True, index=True)
    wearable_connection_id = Column(Integer, ForeignKey("wearable_connections.id", ondelete="SET NULL"), nullable=True)

    exercise_name = Column(String(120), nullable=False, default="Workout")
    device_brand = Column(String(80), nullable=False, default="Unknown")
    device_model = Column(String(120), nullable=False, default="Wearable")
    connection_method = Column(String(120), nullable=False, default="unknown")
    status = Column(String(32), nullable=False, default="active")  # active | paused | completed | disconnected

    avg_hr_bpm = Column(Integer, nullable=True)
    max_hr_bpm = Column(Integer, nullable=True)
    min_hr_bpm = Column(Integer, nullable=True)
    recovery_drop_bpm = Column(Integer, nullable=True)
    active_calories_kcal = Column(Float, nullable=True)
    total_calories_kcal = Column(Float, nullable=True)
    steps = Column(Integer, nullable=True)
    duration_seconds = Column(Integer, nullable=True)

    data_quality = Column(String(32), nullable=False, default="partial")
    missing_metrics_json = Column(JSON, nullable=False, default=list)

    started_at = Column(DateTime, default=_utcnow_naive)
    ended_at = Column(DateTime, nullable=True)


class WearableMetricPoint(Base):
    __tablename__ = "wearable_metric_points"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("wearable_workout_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    heart_rate_bpm = Column(Integer, nullable=True)
    spo2_pct = Column(Float, nullable=True)
    active_calories_kcal = Column(Float, nullable=True)
    total_calories_kcal = Column(Float, nullable=True)
    steps = Column(Integer, nullable=True)

    data_source = Column(String(64), nullable=False, default="wearable")
    measurement_kind = Column(String(32), nullable=False, default="measured")  # measured | synchronized | estimated
    freshness = Column(String(32), nullable=False, default="live")
    data_quality = Column(String(32), nullable=False, default="valid")

    recorded_at = Column(String(64), nullable=False)
    recorded_epoch_ms = Column(Float, nullable=False, index=True)
    created_at = Column(DateTime, default=_utcnow_naive)


class WearableBridgeSession(Base):
    """Stores two-side Watch/Phone-to-Web pairing codes & live bridge state."""

    __tablename__ = "wearable_bridge_sessions"

    id = Column(Integer, primary_key=True, index=True)
    pair_code = Column(String(16), unique=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    bridge_token_hash = Column(String(128), nullable=False)

    companion_connected = Column(Boolean, nullable=False, default=False)
    device_brand = Column(String(80), nullable=False, default="Companion Device")
    device_model = Column(String(120), nullable=False, default="Phone / Watch Bridge")
    connection_method = Column(String(120), nullable=False, default="Two-Side Web Companion Bridge")

    status = Column(String(32), nullable=False, default="waiting")  # waiting | connected | closed
    latest_packet_json = Column(JSON, nullable=True)
    packet_seq = Column(Integer, nullable=False, default=0)

    expires_at = Column(DateTime, nullable=False)
    created_at = Column(DateTime, default=_utcnow_naive)
    updated_at = Column(DateTime, default=_utcnow_naive, onupdate=_utcnow_naive)
