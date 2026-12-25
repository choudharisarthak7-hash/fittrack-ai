from pydantic import BaseModel, Field
from typing import Optional, List, Any
from datetime import datetime


VALID_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
VALID_CATEGORIES = [
    "Weight Gain",
    "Weight Loss",
    "Muscle Building",
    "General Workout",
    "Yoga",
    "Cardio",
    "Stretching",
]


class ReminderCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    description: Optional[str] = ""
    workout_category: str = "General Workout"
    target_workout_id: Optional[str] = None
    scheduled_time: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    timezone: str = "Asia/Kolkata"
    timezone_offset_minutes: int = 330
    repeat_days: List[str] = Field(default_factory=lambda: ["Mon", "Tue", "Wed", "Thu", "Fri"])
    frequency: str = "custom"
    sound_preference: str = "energetic_chime"
    voice_enabled: bool = True
    language: str = "en"
    vibration_enabled: bool = True
    snooze_minutes: int = 10
    repeat_interval_minutes: int = 0
    max_repeats: int = 2
    custom_message: Optional[str] = ""
    is_enabled: bool = True
    respect_rest_days: bool = True


class ReminderUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    workout_category: Optional[str] = None
    target_workout_id: Optional[str] = None
    scheduled_time: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    timezone: Optional[str] = None
    timezone_offset_minutes: Optional[int] = None
    repeat_days: Optional[List[str]] = None
    frequency: Optional[str] = None
    sound_preference: Optional[str] = None
    voice_enabled: Optional[bool] = None
    language: Optional[str] = None
    vibration_enabled: Optional[bool] = None
    snooze_minutes: Optional[int] = None
    repeat_interval_minutes: Optional[int] = None
    max_repeats: Optional[int] = None
    custom_message: Optional[str] = None
    is_enabled: Optional[bool] = None
    respect_rest_days: Optional[bool] = None


class ReminderOut(BaseModel):
    id: int
    user_id: int
    title: str
    description: str
    workout_category: str
    target_workout_id: Optional[str]
    scheduled_time: str
    timezone: str
    timezone_offset_minutes: int
    repeat_days: List[str]
    frequency: str
    sound_preference: str
    voice_enabled: bool
    language: str
    vibration_enabled: bool
    snooze_minutes: int
    repeat_interval_minutes: int
    max_repeats: int
    custom_message: str
    is_enabled: bool
    respect_rest_days: bool
    next_trigger_at: Optional[datetime]
    snoozed_until: Optional[datetime]
    snooze_history: List[Any]
    last_triggered_date: Optional[str]
    last_triggered_at: Optional[datetime]
    last_status: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class GlobalSettingsUpdate(BaseModel):
    all_reminders_enabled: Optional[bool] = None
    rest_days: Optional[List[str]] = None
    timezone: Optional[str] = None
    timezone_offset_minutes: Optional[int] = None
    default_sound: Optional[str] = None
    default_language: Optional[str] = None
    quiet_hours_start: Optional[str] = None
    quiet_hours_end: Optional[str] = None


class GlobalSettingsOut(BaseModel):
    user_id: int
    all_reminders_enabled: bool
    rest_days: List[str]
    timezone: str
    timezone_offset_minutes: int
    default_sound: str
    default_language: str
    quiet_hours_start: Optional[str]
    quiet_hours_end: Optional[str]

    class Config:
        from_attributes = True


class ReminderActionRequest(BaseModel):
    action: str  # start_workout, start_yoga, remind_later, skip_today, complete, reschedule_missed
    snooze_minutes: Optional[int] = None
    new_time: Optional[str] = None
    log_id: Optional[int] = None


class TimezoneSyncRequest(BaseModel):
    timezone: str
    timezone_offset_minutes: int


class PushSubscribeRequest(BaseModel):
    endpoint: str
    keys: dict
    user_agent: Optional[str] = ""


class PushActionRequest(BaseModel):
    reminder_id: int
    action: str
    action_token: str
    snooze_minutes: Optional[int] = None
    log_id: Optional[int] = None


class ReminderLogOut(BaseModel):
    id: int
    reminder_id: int
    user_id: int
    reminder_title: str
    workout_category: str
    scheduled_time: str
    scheduled_date_local: str
    status: str
    action_taken: Optional[str]
    snooze_count: int
    snooze_minutes: Optional[int]
    missed_alert_sent: bool
    suggested_alt_time: Optional[str]
    notes: Optional[str]
    created_at: datetime
    acted_at: Optional[datetime]

    class Config:
        from_attributes = True
