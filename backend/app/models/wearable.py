from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Index, Integer, JSON, String, Text, UniqueConstraint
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


# ==============================================================================
# ANDROID WEARABLE CONNECTOR v1 MODELS (Additive — leaves legacy tables intact)
# ==============================================================================


class WearableLinkToken(Base):
    """Short-lived, single-use opaque QR linking token (stored SHA-256 hashed)."""

    __tablename__ = "wearable_link_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), unique=True, index=True, nullable=False)
    api_base = Column(String(255), nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used_at = Column(DateTime, nullable=True)
    revoked_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=_utcnow_naive)


class WearableAccountLink(Base):
    """Authorized Android Wearable Connector app link with revocable opaque device_token."""

    __tablename__ = "wearable_account_links"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), unique=True, index=True, nullable=False)
    device_label = Column(String(160), nullable=False, default="Android Wearable Connector")
    app_version = Column(String(64), nullable=True)
    os_version = Column(String(64), nullable=True)
    account_label = Column(String(200), nullable=False)
    api_base = Column(String(255), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True, index=True)
    linked_at = Column(DateTime, default=_utcnow_naive)
    last_sync_at = Column(DateTime, nullable=True)
    last_sync_status = Column(String(32), nullable=True)
    last_transport = Column(String(32), nullable=True)  # wifi | usb | bluetooth | http
    revoked_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=_utcnow_naive, onupdate=_utcnow_naive)


class WearableV1Device(Base):
    """Watch/sensor registered via POST /api/v1/wearables/devices."""

    __tablename__ = "wearable_v1_devices"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "device_identifier",
            "connection_method",
            name="uq_v1_dev_user_ident_method",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    connection_id = Column(Integer, ForeignKey("wearable_account_links.id", ondelete="SET NULL"), nullable=True, index=True)
    device_name = Column(String(160), nullable=False)
    manufacturer = Column(String(120), nullable=True)
    device_identifier = Column(String(160), nullable=False)
    connection_method = Column(String(32), nullable=False)  # ble | health_connect
    gatt_summary_json = Column(Text, nullable=True)
    battery_level_pct = Column(Integer, nullable=True)
    last_connected_at = Column(String(64), nullable=True)
    last_synced_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=_utcnow_naive)
    updated_at = Column(DateTime, default=_utcnow_naive, onupdate=_utcnow_naive)


class WearableHealthRecord(Base):
    """Canonical health records synced from Android Wearable Connector via POST /api/v1/health-sync."""

    __tablename__ = "wearable_health_records"
    __table_args__ = (
        UniqueConstraint("user_id", "client_record_id", name="uq_whr_user_client_record_id"),
        Index("ix_whr_user_type_epoch", "user_id", "metric_type", "recorded_epoch_ms"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    connection_id = Column(Integer, ForeignKey("wearable_account_links.id", ondelete="SET NULL"), nullable=True)
    device_id = Column(Integer, ForeignKey("wearable_v1_devices.id", ondelete="SET NULL"), nullable=True)
    sync_id = Column(String(96), index=True, nullable=False)
    client_record_id = Column(String(128), nullable=False)
    metric_type = Column(String(40), index=True, nullable=False)
    value = Column(Float, nullable=False)
    unit = Column(String(24), nullable=False)
    recorded_at = Column(String(64), nullable=False)
    recorded_epoch_ms = Column(Float, index=True, nullable=False)
    local_date = Column(String(16), index=True, nullable=False)
    timezone_offset = Column(String(16), nullable=True)
    start_time = Column(String(64), nullable=True)
    end_time = Column(String(64), nullable=True)
    source = Column(String(160), nullable=False)
    source_label = Column(String(120), nullable=True)
    source_record_id = Column(String(160), nullable=True)
    metadata_json = Column(Text, nullable=True)
    transport = Column(String(32), nullable=True)  # wifi | usb | bluetooth | http
    created_at = Column(DateTime, default=_utcnow_naive)


class WearableSyncLog(Base):
    """Idempotency replay log & audit trail for POST /api/v1/health-sync."""

    __tablename__ = "wearable_sync_logs"
    __table_args__ = (
        UniqueConstraint("user_id", "idempotency_key", name="uq_wsl_user_idempotency_key"),
    )

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    connection_id = Column(Integer, ForeignKey("wearable_account_links.id", ondelete="SET NULL"), nullable=True)
    sync_id = Column(String(96), index=True, nullable=False)
    idempotency_key = Column(String(128), nullable=False)
    status = Column(String(32), nullable=False)  # completed | partial
    accepted_count = Column(Integer, nullable=False, default=0)
    duplicate_count = Column(Integer, nullable=False, default=0)
    rejected_count = Column(Integer, nullable=False, default=0)
    error_summary = Column(Text, nullable=True)
    transport = Column(String(32), nullable=True)  # wifi | usb | bluetooth | http
    response_json = Column(JSON, nullable=False, default=dict)
    synced_at = Column(String(64), nullable=False)
    created_at = Column(DateTime, default=_utcnow_naive)


class BleGattTransferLog(Base):
    """Privacy-safe audit log for chunked Android -> Windows BLE GATT transfers (no raw payloads or tokens)."""

    __tablename__ = "ble_gatt_transfer_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    connection_id = Column(Integer, ForeignKey("wearable_account_links.id", ondelete="SET NULL"), nullable=True)
    client_address_masked = Column(String(48), nullable=True)
    device_label = Column(String(160), nullable=True)
    transfer_id = Column(Integer, nullable=False, default=0)
    idempotency_key = Column(String(128), nullable=True, index=True)
    msg_type = Column(String(32), nullable=True)
    status = Column(String(32), nullable=False, index=True)  # completed | partial | error | timeout | unauthorized
    total_chunks = Column(Integer, nullable=False, default=0)
    received_chunks = Column(Integer, nullable=False, default=0)
    duplicate_chunks = Column(Integer, nullable=False, default=0)
    payload_bytes = Column(Integer, nullable=False, default=0)
    accepted_count = Column(Integer, nullable=False, default=0)
    duplicate_count = Column(Integer, nullable=False, default=0)
    rejected_count = Column(Integer, nullable=False, default=0)
    error_code = Column(String(48), nullable=False, default="OK")
    error_summary = Column(Text, nullable=True)
    duration_ms = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, default=_utcnow_naive, index=True)
