from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey, UniqueConstraint
from datetime import datetime, timezone
from app.db.session import Base


class ProviderConnection(Base):
    """OAuth 2.0 or SDK provider authorization state per user with encrypted token storage."""
    __tablename__ = "provider_connections"
    __table_args__ = (
        UniqueConstraint("user_id", "provider_key", name="uq_user_provider_key"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    provider_key = Column(String, nullable=False, index=True)  # health_connect | healthkit | web_bluetooth | fitbit | garmin | samsung | xiaomi | boat | noise
    status = Column(String, nullable=False, default="disconnected")  # connected | disconnected | revoked | expired | setup_required
    external_user_id = Column(String, nullable=True)
    encrypted_access_token = Column(Text, nullable=True)
    encrypted_refresh_token = Column(Text, nullable=True)
    token_expires_at = Column(DateTime(timezone=True), nullable=True)
    granted_scopes_json = Column(Text, nullable=False, default="[]")
    sync_cursor = Column(String, nullable=True)  # Incremental cursor (changeToken / anchor / timestamp)
    last_synced_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
