from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Text, JSON
from datetime import datetime, timezone
from app.db.session import Base


class WorkoutReminder(Base):
    __tablename__ = "workout_reminders"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)

    title = Column(String, nullable=False)
    description = Column(Text, default="")
    workout_category = Column(String, nullable=False, default="General Workout")
    target_workout_id = Column(String, nullable=True)

    scheduled_time = Column(String, nullable=False)  # HH:MM (24h local time)
    timezone = Column(String, nullable=False, default="Asia/Kolkata")
    timezone_offset_minutes = Column(Integer, default=330)

    repeat_days = Column(JSON, nullable=False, default=lambda: ["Mon", "Tue", "Wed", "Thu", "Fri"])
    frequency = Column(String, nullable=False, default="custom")  # daily, weekdays, weekends, weekly, custom, once

    sound_preference = Column(String, nullable=False, default="energetic_chime")
    voice_enabled = Column(Boolean, default=True)
    language = Column(String, nullable=False, default="en")  # en, hi, mr
    vibration_enabled = Column(Boolean, default=True)

    snooze_minutes = Column(Integer, default=10)  # 5, 10, 15
    repeat_interval_minutes = Column(Integer, default=0)  # 0 = off, else repeat alert interval
    max_repeats = Column(Integer, default=2)
    custom_message = Column(Text, default="")

    is_enabled = Column(Boolean, default=True)
    respect_rest_days = Column(Boolean, default=True)

    next_trigger_at = Column(DateTime, nullable=True, index=True)  # Stored as naive UTC
    snoozed_until = Column(DateTime, nullable=True)  # Stored as naive UTC
    snooze_history = Column(JSON, nullable=False, default=list)

    last_triggered_date = Column(String, nullable=True)  # YYYY-MM-DD in reminder's local tz
    last_triggered_at = Column(DateTime, nullable=True)
    repeat_count_today = Column(Integer, default=0)
    last_status = Column(String, default="pending")  # pending, triggered, snoozed, completed, skipped, missed

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None))
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )


class ReminderLog(Base):
    __tablename__ = "reminder_logs"

    id = Column(Integer, primary_key=True, index=True)
    reminder_id = Column(Integer, ForeignKey("workout_reminders.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)

    reminder_title = Column(String, nullable=False)
    workout_category = Column(String, nullable=False)
    scheduled_time = Column(String, nullable=False)
    scheduled_date_local = Column(String, nullable=False, index=True)  # YYYY-MM-DD
    scheduled_for_utc = Column(DateTime, nullable=True)

    status = Column(String, nullable=False, default="triggered")  # triggered, snoozed, completed, skipped, missed
    action_taken = Column(String, nullable=True)  # start_workout, start_yoga, remind_later, skip_today, auto_missed
    snooze_count = Column(Integer, default=0)
    snooze_minutes = Column(Integer, nullable=True)

    missed_alert_sent = Column(Boolean, default=False)
    suggested_alt_time = Column(String, nullable=True)
    notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None))
    acted_at = Column(DateTime, nullable=True)


class ReminderGlobalSettings(Base):
    __tablename__ = "reminder_global_settings"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, index=True, nullable=False)

    all_reminders_enabled = Column(Boolean, default=True)
    rest_days = Column(JSON, nullable=False, default=lambda: ["Sun"])
    timezone = Column(String, nullable=False, default="Asia/Kolkata")
    timezone_offset_minutes = Column(Integer, default=330)
    default_sound = Column(String, nullable=False, default="energetic_chime")
    default_language = Column(String, nullable=False, default="en")
    quiet_hours_start = Column(String, nullable=True)
    quiet_hours_end = Column(String, nullable=True)

    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
    )


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    endpoint = Column(Text, unique=True, nullable=False)
    p256dh = Column(String, nullable=False)
    auth = Column(String, nullable=False)
    user_agent = Column(String, default="")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None))
