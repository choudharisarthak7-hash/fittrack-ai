from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, Text, ForeignKey, Index, UniqueConstraint
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.db.session import Base


class HealthRecord(Base):
    """Canonical UTC health measurement ingested from any wearable gateway."""
    __tablename__ = "health_records"
    __table_args__ = (
        UniqueConstraint("user_id", "source", "external_record_id", name="uq_user_source_external_record"),
        Index("ix_health_records_user_metric_time", "user_id", "metric_type", "measured_at"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    device_id = Column(Integer, ForeignKey("wearable_devices.id", ondelete="CASCADE"), index=True, nullable=True)
    metric_type = Column(String, nullable=False, index=True)  # heart_rate, spo2, sleep_session, sleep_stage, active_energy, total_energy, steps, distance, workout, respiratory_rate, skin_temperature
    measurement_kind = Column(String, nullable=False, default="point")  # point | interval | cumulative
    value = Column(Float, nullable=True)  # Null preserved for incomplete readings; never zero-filled blindly
    unit = Column(String, nullable=False)
    measured_at = Column(DateTime(timezone=True), nullable=False, index=True)  # UTC start/point time
    end_at = Column(DateTime(timezone=True), nullable=True)  # UTC interval end time
    received_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    source = Column(String, nullable=False, index=True)  # web_bluetooth | health_connect | healthkit | fitbit | garmin | samsung | xiaomi | boat | noise | mock
    external_record_id = Column(String, nullable=False)
    dedup_fingerprint = Column(String, nullable=False, index=True)
    quality = Column(String, nullable=False, default="valid")  # valid | suspect | invalid | duplicate_skipped
    routed_to_tracker = Column(String, nullable=True)  # sleep_tracker | calorie_tracker | wearable_only | missing_tracker
    is_duplicate = Column(Boolean, default=False)
    metadata_json = Column(Text, nullable=False, default="{}")

    device = relationship("WearableDevice", back_populates="health_records")
