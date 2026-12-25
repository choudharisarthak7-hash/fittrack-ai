from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from app.db.session import Base


class SyncHistory(Base):
    """Audit and synchronization execution log for every wearable sync attempt."""
    __tablename__ = "sync_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    device_id = Column(Integer, ForeignKey("wearable_devices.id", ondelete="CASCADE"), index=True, nullable=True)
    source = Column(String, nullable=False)
    sync_mode = Column(String, nullable=False, default="manual")  # realtime | background | manual | historical
    status = Column(String, nullable=False, default="running")  # running | success | partial | failed | permission_revoked
    records_received = Column(Integer, default=0)
    records_stored = Column(Integer, default=0)
    records_duplicates = Column(Integer, default=0)
    records_invalid = Column(Integer, default=0)
    cursor_before = Column(String, nullable=True)
    cursor_after = Column(String, nullable=True)
    error_message = Column(Text, nullable=True)
    retry_count = Column(Integer, default=0)
    started_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    completed_at = Column(DateTime(timezone=True), nullable=True)

    device = relationship("WearableDevice", back_populates="sync_logs")
