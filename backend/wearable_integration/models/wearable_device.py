from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, Text, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.db.session import Base


class WearableDevice(Base):
    """Registered wearable device (smartwatch, fitness band, BLE HR strap, or mobile gateway)."""
    __tablename__ = "wearable_devices"
    __table_args__ = (
        UniqueConstraint("user_id", "external_device_id", "gateway_type", name="uq_user_wearable_external"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    device_name = Column(String, nullable=False)
    manufacturer = Column(String, nullable=False, default="Generic")
    model = Column(String, nullable=True)
    gateway_type = Column(String, nullable=False, index=True)  # web_bluetooth | health_connect | healthkit | manufacturer_api | mock
    external_device_id = Column(String, nullable=False, index=True)  # BLE device.id, HC dataOrigin, or vendor device ID
    connection_status = Column(String, nullable=False, default="paired")  # paired | connected | disconnected | error | revoked
    battery_level = Column(Integer, nullable=True)
    firmware_version = Column(String, nullable=True)
    supported_metrics_json = Column(Text, nullable=False, default="[]")
    capabilities_json = Column(Text, nullable=False, default="{}")
    last_synced_at = Column(DateTime(timezone=True), nullable=True)
    last_connected_at = Column(DateTime(timezone=True), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    health_records = relationship("HealthRecord", back_populates="device", cascade="all, delete-orphan")
    sync_logs = relationship("SyncHistory", back_populates="device", cascade="all, delete-orphan")
