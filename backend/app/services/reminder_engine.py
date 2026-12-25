from datetime import datetime, timedelta, timezone
from typing import Optional, List, Dict, Any
import threading
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from sqlalchemy.orm import Session

from app.models.reminder import WorkoutReminder, ReminderLog, ReminderGlobalSettings
from app.services.push_service import send_push_to_user, create_action_token

_SCHEDULER_LOCK = threading.Lock()

DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

CATEGORY_DEFAULT_WORKOUTS = {
    "Weight Gain": "/workouts/wg-1",
    "Weight Loss": "/workouts/wl-1",
    "Muscle Building": "/workouts/mb-1",
    "General Workout": "/workouts/gen-1",
    "General Fitness": "/workouts/gen-1",
    "Yoga": "/workouts/yoga-1",
    "Sports Training": "/workouts/sports-1",
    "Cardio": "/workouts/cardio-1",
    "Stretching": "/workouts/stretch-1",
    "Meal": "/diet",
    "Water": "/dashboard",
    "Sleep": "/smartwatches",
    "Activity": "/weekly-schedule",
}

MOTIVATIONAL_MESSAGES = {
    "en": {
        "high": [
            "Unstoppable consistency! Your discipline is building a stronger body every single day.",
            "You're crushing your scheduled sessions! Keep the momentum alive.",
        ],
        "medium": [
            "Every rep counts. Show up today, even for 15 minutes, and keep your streak alive!",
            "Consistency beats intensity. Your scheduled session is waiting for you!",
        ],
        "missed": [
            "Missed your earlier workout? No stress! A quick rescheduled session today keeps your habit strong.",
            "Don't break the chain—pick the suggested time and get moving!",
        ],
        "alarm_body": "Time for your {category} session: {title}! Stay consistent and crush your goals.",
        "missed_body": "You missed '{title}' ({time}). Try rescheduling around {alt_time} today!",
    },
    "hi": {
        "high": [
            "शानदार निरंतरता! आपका अनुशासन हर दिन आपको और मजबूत बना रहा है।",
            "आप अपने तय समय पर शानदार प्रदर्शन कर रहे हैं! इसी तरह आगे बढ़ते रहें।",
        ],
        "medium": [
            "हर दोहराव मायने रखता है। आज सिर्फ 15 मिनट ही सही, अपना सत्र जरूर पूरा करें!",
            "नियमितता ही सफलता की कुंजी है। आपका वर्कआउट समय हो गया है!",
        ],
        "missed": [
            "पहले का सत्र छूट गया? कोई बात नहीं! सुझाए गए नए समय पर आज का वर्कआउट पूरा करें।",
            "अपनी आदत न टूटने दें—आज के सुझाए गए समय पर व्यायाम शुरू करें!",
        ],
        "alarm_body": "आपके {category} सत्र का समय हो गया है: {title}! अभी शुरू करें।",
        "missed_body": "आपका '{title}' ({time}) सत्र छूट गया। आज {alt_time} बजे करने का प्रयास करें!",
    },
    "mr": {
        "high": [
            "अप्रतिम सातत्य! तुमची शिस्त दररोज तुमचे शरीर अधिक मजबूत बनवत आहे.",
            "तुम्ही ठरवलेल्या वेळेत उत्तम सराव करत आहात! हीच गती कायम ठेवा.",
        ],
        "medium": [
            "प्रत्येक सराव महत्त्वाचा आहे. आज किमान १५ मिनिटे तरी व्यायाम नक्की करा!",
            "सातत्य हीच यशाची गुरुकिल्ली आहे. तुमच्या व्यायामाची वेळ झाली आहे!",
        ],
        "missed": [
            "आधीचा व्यायाम चुकला का? काही हरकत नाही! सुचवलेल्या नवीन वेळेत आजचा सराव पूर्ण करा.",
            "तुमची मालिका तुटू देऊ नका—सुचवलेल्या वेळेत पुन्हा सुरुवात करा!",
        ],
        "alarm_body": "तुमच्या {category} सत्राची वेळ झाली आहे: {title}! आता सुरुवात करा.",
        "missed_body": "तुमचे '{title}' ({time}) सत्र चुकले. आज {alt_time} वाजता करण्याचा प्रयत्न करा!",
    },
}


def get_tz(tz_name: Optional[str], offset_minutes: int = 330):
    if tz_name:
        try:
            return ZoneInfo(tz_name)
        except (ZoneInfoNotFoundError, Exception):
            pass
    return timezone(timedelta(minutes=offset_minutes or 0))


def utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_local_dt(utc_naive: datetime, tz_name: Optional[str], offset_minutes: int = 330) -> datetime:
    tz = get_tz(tz_name, offset_minutes)
    return utc_naive.replace(tzinfo=timezone.utc).astimezone(tz)


def get_or_create_global_settings(db: Session, user_id: int) -> ReminderGlobalSettings:
    gs = db.query(ReminderGlobalSettings).filter(ReminderGlobalSettings.user_id == user_id).first()
    if not gs:
        gs = ReminderGlobalSettings(
            user_id=user_id,
            all_reminders_enabled=True,
            rest_days=["Sun"],
            timezone="Asia/Kolkata",
            timezone_offset_minutes=330,
            default_sound="energetic_chime",
            default_language="en",
        )
        db.add(gs)
        db.commit()
        db.refresh(gs)
    return gs


def get_target_route(category: str, target_workout_id: Optional[str] = None) -> str:
    if target_workout_id:
        return f"/workouts/{target_workout_id}"
    return CATEGORY_DEFAULT_WORKOUTS.get(category, "/workouts")


def normalize_repeat_days(repeat_days: List[str], frequency: str) -> List[str]:
    if frequency == "daily":
        return list(DAY_NAMES)
    if frequency == "weekdays":
        return ["Mon", "Tue", "Wed", "Thu", "Fri"]
    if frequency == "weekends":
        return ["Sat", "Sun"]
    valid = [d for d in (repeat_days or []) if d in DAY_NAMES]
    return valid if valid else list(DAY_NAMES)


def compute_next_trigger_utc(
    reminder: WorkoutReminder,
    global_settings: Optional[ReminderGlobalSettings] = None,
    from_utc: Optional[datetime] = None,
    allow_today_if_future: bool = True,
) -> Optional[datetime]:
    if not reminder.is_enabled:
        return None

    now_utc = from_utc or utc_now_naive()
    tz_name = reminder.timezone or (global_settings.timezone if global_settings else "Asia/Kolkata")
    offset = reminder.timezone_offset_minutes if reminder.timezone_offset_minutes is not None else 330
    tz = get_tz(tz_name, offset)

    local_now = now_utc.replace(tzinfo=timezone.utc).astimezone(tz)
    try:
        hour, minute = [int(x) for x in reminder.scheduled_time.split(":")]
    except Exception:
        hour, minute = 7, 0

    active_days = set(normalize_repeat_days(reminder.repeat_days, reminder.frequency))
    rest_days = set(global_settings.rest_days or []) if (global_settings and reminder.respect_rest_days) else set()

    # Search up to 14 days ahead to find the next valid non-rest scheduled slot
    start_offset = 0 if allow_today_if_future else 1
    for day_delta in range(start_offset, 15):
        candidate_date = local_now.date() + timedelta(days=day_delta)
        day_abbr = DAY_NAMES[candidate_date.weekday()]
        if reminder.frequency != "once" and day_abbr not in active_days:
            continue
        if day_abbr in rest_days and reminder.frequency != "once":
            continue

        candidate_local = datetime(
            candidate_date.year,
            candidate_date.month,
            candidate_date.day,
            hour,
            minute,
            0,
            tzinfo=tz,
        )
        candidate_utc = candidate_local.astimezone(timezone.utc).replace(tzinfo=None)
        if candidate_utc > now_utc - timedelta(seconds=30):
            # Avoid scheduling again for a date that was already triggered/completed/skipped today
            if reminder.last_triggered_date == candidate_date.isoformat() and day_delta == 0:
                continue
            return candidate_utc

    return None


def suggest_alternative_time(
    reminder: WorkoutReminder,
    recent_logs: List[ReminderLog],
    now_utc: Optional[datetime] = None,
) -> str:
    now_utc = now_utc or utc_now_naive()
    local_now = to_local_dt(now_utc, reminder.timezone, reminder.timezone_offset_minutes)

    # Check if user historically completes workouts at a certain hour
    completed_hours = []
    for log in recent_logs:
        if log.status == "completed" and log.acted_at:
            acted_local = to_local_dt(log.acted_at, reminder.timezone, reminder.timezone_offset_minutes)
            completed_hours.append(acted_local.hour)

    if completed_hours:
        preferred_hour = max(set(completed_hours), key=completed_hours.count)
        if preferred_hour > local_now.hour + 1 and preferred_hour <= 21:
            return f"{preferred_hour:02d}:00"

    # Otherwise suggest 2 hours from now if before 20:30, else tomorrow morning 07:00
    candidate = local_now + timedelta(hours=2)
    minute_rounded = 30 if candidate.minute >= 30 else 0
    if candidate.date() == local_now.date() and candidate.hour <= 21:
        return f"{candidate.hour:02d}:{minute_rounded:02d}"
    return "07:00"


def get_motivational_message(lang: str, completion_rate: float, has_missed: bool = False) -> str:
    lang_pack = MOTIVATIONAL_MESSAGES.get(lang, MOTIVATIONAL_MESSAGES["en"])
    if has_missed:
        return lang_pack["missed"][0]
    if completion_rate >= 75:
        return lang_pack["high"][0]
    return lang_pack["medium"][0]


def _build_push_payload(
    reminder: WorkoutReminder,
    log_id: Optional[int],
    kind: str = "alarm",
    alt_time: Optional[str] = None,
) -> Dict[str, Any]:
    lang = reminder.language or "en"
    lang_pack = MOTIVATIONAL_MESSAGES.get(lang, MOTIVATIONAL_MESSAGES["en"])
    is_yoga = reminder.workout_category.lower() in ("yoga", "stretching")
    primary_action_label = "Start Yoga" if is_yoga else "Start Workout"
    primary_action_key = "start_yoga" if is_yoga else "start_workout"

    if kind == "missed":
        title = f"Missed Workout: {reminder.title}"
        body = lang_pack["missed_body"].format(
            title=reminder.title,
            time=reminder.scheduled_time,
            alt_time=alt_time or "18:30",
        )
    else:
        title = f"FitTrack Alarm: {reminder.title}"
        if reminder.custom_message:
            body = reminder.custom_message
        else:
            body = lang_pack["alarm_body"].format(
                category=reminder.workout_category,
                title=reminder.title,
            )

    return {
        "kind": kind,
        "reminder_id": reminder.id,
        "log_id": log_id,
        "title": title,
        "body": body,
        "workout_category": reminder.workout_category,
        "target_url": get_target_route(reminder.workout_category, reminder.target_workout_id),
        "primary_action": primary_action_key,
        "primary_action_label": primary_action_label,
        "snooze_minutes": reminder.snooze_minutes or 10,
        "sound_preference": reminder.sound_preference,
        "voice_enabled": reminder.voice_enabled,
        "language": lang,
        "vibration_enabled": reminder.vibration_enabled,
        "suggested_alt_time": alt_time,
        "action_token": create_action_token(reminder.user_id, reminder.id),
        "tag": f"fittrack-{kind}-{reminder.id}-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M')}",
    }


def reconcile_all_reminders_on_startup(db: Session) -> None:
    """Recalculates next_trigger_at after server/device restart without duplicating today's sent alarms."""
    now_utc = utc_now_naive()
    reminders = db.query(WorkoutReminder).filter(WorkoutReminder.is_enabled == True).all()
    for r in reminders:
        gs = get_or_create_global_settings(db, r.user_id)
        if not r.next_trigger_at:
            r.next_trigger_at = compute_next_trigger_utc(r, gs, now_utc)
    db.commit()


def process_due_reminders(db: Session, user_id_filter: Optional[int] = None) -> List[Dict[str, Any]]:
    """
    Checks due alarms, snoozed alarms, repeating alarms, and missed workouts.
    Returns list of newly triggered or due in-app alert payloads (filtered if user_id_filter set).
    """
    with _SCHEDULER_LOCK:
        return _process_due_reminders_locked(db, user_id_filter)


def _process_due_reminders_locked(db: Session, user_id_filter: Optional[int] = None) -> List[Dict[str, Any]]:
    now_utc = utc_now_naive()
    query = db.query(WorkoutReminder).filter(WorkoutReminder.is_enabled == True)
    if user_id_filter is not None:
        query = query.filter(WorkoutReminder.user_id == user_id_filter)
    reminders = query.all()

    due_events: List[Dict[str, Any]] = []
    settings_cache: Dict[int, ReminderGlobalSettings] = {}

    for r in reminders:
        if r.user_id not in settings_cache:
            settings_cache[r.user_id] = get_or_create_global_settings(db, r.user_id)
        gs = settings_cache[r.user_id]
        if not gs.all_reminders_enabled:
            continue

        local_now = to_local_dt(now_utc, r.timezone, r.timezone_offset_minutes)
        today_local = local_now.date().isoformat()
        today_abbr = DAY_NAMES[local_now.weekday()]

        # Respect global quiet hours (supports overnight ranges like 22:00 - 06:00)
        if gs.quiet_hours_start and gs.quiet_hours_end:
            cur_hhmm = local_now.strftime("%H:%M")
            qs, qe = gs.quiet_hours_start.strip(), gs.quiet_hours_end.strip()
            in_quiet = (qs <= cur_hhmm < qe) if qs < qe else (cur_hhmm >= qs or cur_hhmm < qe)
            if in_quiet:
                continue

        # Respect rest days automatically
        if r.respect_rest_days and today_abbr in (gs.rest_days or []):
            # If next_trigger_at somehow pointed to today, advance past rest day
            if r.next_trigger_at and r.next_trigger_at <= now_utc:
                r.next_trigger_at = compute_next_trigger_utc(r, gs, now_utc, allow_today_if_future=False)
            continue

        # 1. Check snoozed trigger first
        if r.snoozed_until and r.snoozed_until <= now_utc:
            existing_log = (
                db.query(ReminderLog)
                .filter(
                    ReminderLog.reminder_id == r.id,
                    ReminderLog.scheduled_date_local == today_local,
                )
                .order_by(ReminderLog.id.desc())
                .first()
            )
            r.snoozed_until = None
            r.last_triggered_at = now_utc
            r.last_status = "triggered"
            if existing_log:
                existing_log.status = "triggered"
                log_id = existing_log.id
            else:
                new_log = ReminderLog(
                    reminder_id=r.id,
                    user_id=r.user_id,
                    reminder_title=r.title,
                    workout_category=r.workout_category,
                    scheduled_time=r.scheduled_time,
                    scheduled_date_local=today_local,
                    scheduled_for_utc=now_utc,
                    status="triggered",
                )
                db.add(new_log)
                db.flush()
                log_id = new_log.id

            payload = _build_push_payload(r, log_id, kind="alarm")
            send_push_to_user(db, r.user_id, payload)
            due_events.append(payload)
            continue

        # 2. Check scheduled trigger (with strict deduplication by today_local)
        if r.next_trigger_at and r.next_trigger_at <= now_utc:
            already_logged_today = (
                db.query(ReminderLog)
                .filter(
                    ReminderLog.reminder_id == r.id,
                    ReminderLog.scheduled_date_local == today_local,
                )
                .first()
            )
            delay_minutes = (now_utc - r.next_trigger_at).total_seconds() / 60.0

            if not already_logged_today and r.last_triggered_date != today_local:
                if delay_minutes > 30:
                    # Missed while offline/closed -> mark missed & send missed-workout recovery alert
                    recent_logs = (
                        db.query(ReminderLog)
                        .filter(ReminderLog.user_id == r.user_id)
                        .order_by(ReminderLog.created_at.desc())
                        .limit(20)
                        .all()
                    )
                    alt_time = suggest_alternative_time(r, recent_logs, now_utc)
                    missed_log = ReminderLog(
                        reminder_id=r.id,
                        user_id=r.user_id,
                        reminder_title=r.title,
                        workout_category=r.workout_category,
                        scheduled_time=r.scheduled_time,
                        scheduled_date_local=today_local,
                        scheduled_for_utc=r.next_trigger_at,
                        status="missed",
                        action_taken="auto_missed",
                        missed_alert_sent=True,
                        suggested_alt_time=alt_time,
                    )
                    db.add(missed_log)
                    db.flush()
                    r.last_triggered_date = today_local
                    r.last_triggered_at = now_utc
                    r.last_status = "missed"
                    r.repeat_count_today = 0

                    payload = _build_push_payload(r, missed_log.id, kind="missed", alt_time=alt_time)
                    send_push_to_user(db, r.user_id, payload)
                    due_events.append(payload)
                else:
                    # Trigger alarm on time!
                    new_log = ReminderLog(
                        reminder_id=r.id,
                        user_id=r.user_id,
                        reminder_title=r.title,
                        workout_category=r.workout_category,
                        scheduled_time=r.scheduled_time,
                        scheduled_date_local=today_local,
                        scheduled_for_utc=r.next_trigger_at,
                        status="triggered",
                    )
                    db.add(new_log)
                    db.flush()
                    r.last_triggered_date = today_local
                    r.last_triggered_at = now_utc
                    r.last_status = "triggered"
                    r.repeat_count_today = 0

                    payload = _build_push_payload(r, new_log.id, kind="alarm")
                    send_push_to_user(db, r.user_id, payload)
                    due_events.append(payload)

            # Advance next_trigger_at to next future occurrence (or disable if 'once')
            if r.frequency == "once":
                r.is_enabled = False
                r.next_trigger_at = None
            else:
                r.next_trigger_at = compute_next_trigger_utc(r, gs, now_utc, allow_today_if_future=False)
            continue

        # 3. Check repeating alert for today's un-acted triggered reminder
        if (
            r.repeat_interval_minutes
            and r.repeat_interval_minutes > 0
            and r.last_triggered_date == today_local
            and r.last_status == "triggered"
            and r.last_triggered_at
            and r.repeat_count_today < (r.max_repeats or 2)
        ):
            elapsed_mins = (now_utc - r.last_triggered_at).total_seconds() / 60.0
            if elapsed_mins >= r.repeat_interval_minutes:
                existing_log = (
                    db.query(ReminderLog)
                    .filter(
                        ReminderLog.reminder_id == r.id,
                        ReminderLog.scheduled_date_local == today_local,
                    )
                    .order_by(ReminderLog.id.desc())
                    .first()
                )
                r.last_triggered_at = now_utc
                r.repeat_count_today += 1
                payload = _build_push_payload(r, existing_log.id if existing_log else None, kind="alarm")
                send_push_to_user(db, r.user_id, payload)
                due_events.append(payload)

        # 4. Detect missed triggered sessions (> 30 minutes without action)
        if r.last_triggered_date == today_local and r.last_status == "triggered":
            existing_log = (
                db.query(ReminderLog)
                .filter(
                    ReminderLog.reminder_id == r.id,
                    ReminderLog.scheduled_date_local == today_local,
                    ReminderLog.status == "triggered",
                )
                .order_by(ReminderLog.id.desc())
                .first()
            )
            if existing_log and not existing_log.missed_alert_sent:
                anchor_utc = existing_log.scheduled_for_utc or existing_log.created_at
                elapsed_since_trigger = (now_utc - anchor_utc).total_seconds() / 60.0
                if elapsed_since_trigger >= 30:
                    recent_logs = (
                        db.query(ReminderLog)
                        .filter(ReminderLog.user_id == r.user_id)
                        .order_by(ReminderLog.created_at.desc())
                        .limit(20)
                        .all()
                    )
                    alt_time = suggest_alternative_time(r, recent_logs, now_utc)
                    existing_log.status = "missed"
                    existing_log.action_taken = "auto_missed"
                    existing_log.missed_alert_sent = True
                    existing_log.suggested_alt_time = alt_time
                    r.last_status = "missed"

                    payload = _build_push_payload(r, existing_log.id, kind="missed", alt_time=alt_time)
                    send_push_to_user(db, r.user_id, payload)
                    due_events.append(payload)

    db.commit()
    return due_events
