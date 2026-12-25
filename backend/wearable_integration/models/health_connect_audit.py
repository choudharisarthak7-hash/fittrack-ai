from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Boolean
from app.db.session import Base


class HealthConnectAudit(Base):
    """Stores genuine Android Health Connect capability inspection snapshots per user."""

    __tablename__ = "health_connect_audits"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    sdk_status = Column(String, nullable=False, default="unknown")  # available | unavailable | update_required | not_submitted
    sdk_available = Column(Boolean, default=False)
    google_fit_sync_detected = Column(Boolean, default=False)
    boat_crest_detected = Column(Boolean, default=False)
    granted_permissions_json = Column(Text, nullable=False, default="[]")
    metrics_matrix_json = Column(Text, nullable=False, default="[]")
    notes = Column(Text, nullable=True)
    audited_at = Column(DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))
