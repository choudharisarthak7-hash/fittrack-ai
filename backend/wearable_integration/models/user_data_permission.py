from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, UniqueConstraint
from datetime import datetime, timezone
from app.db.session import Base


class UserDataPermission(Base):
    """Explicit user consent per wearable source and health metric type."""
    __tablename__ = "user_data_permissions"
    __table_args__ = (
        UniqueConstraint("user_id", "source", "metric_type", name="uq_user_source_metric_perm"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    source = Column(String, nullable=False, index=True)
    metric_type = Column(String, nullable=False, index=True)
    granted = Column(Boolean, nullable=False, default=False)
    consent_note = Column(String, nullable=True)
    granted_at = Column(DateTime(timezone=True), nullable=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
