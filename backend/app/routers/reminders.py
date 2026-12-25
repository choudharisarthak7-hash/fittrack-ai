from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Dict, Any

from app.db.session import get_db
from app.models.user import User
from app.models.reminder import (
    WorkoutReminder,
    ReminderLog,
    ReminderGlobalSettings,
    PushSubscription,
)
from app.schemas.reminder import (
    ReminderCreate,
    ReminderUpdate,
    ReminderOut,
    GlobalSettingsUpdate,
    GlobalSettingsOut,
    ReminderActionRequest,
    TimezoneSyncRequest,
    PushSubscribeRequest,
    PushActionRequest,
    ReminderLogOut,
    VALID_DAYS,
)
from app.core.deps import get_current_user
from app.services.push_service import (
    get_vapid_public_key,
    send_push_to_user,
    verify_action_token,
)
from app.services.reminder_engine import (
    DAY_NAMES,
    utc_now_naive,
    to_local_dt,
    get_or_create_global_settings,
    normalize_repeat_days,
    compute_next_trigger_utc,
    get_target_route,
    get_motivational_message,
    process_due_reminders,
    _build_push_payload,
)

router = APIRouter(prefix="/reminders", tags=["Smart Workout Alarms & Reminders"])


def _get_user_reminder(db: Session, reminder_id: int, user_id: int) -> WorkoutReminder:
    reminder = (
        db.query(WorkoutReminder)
        .filter(WorkoutReminder.id == reminder_id, WorkoutReminder.user_id == user_id)
        .first()
    )
    if not reminder:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found")
    return reminder


def _serialize_reminder(r: WorkoutReminder) -> Dict[str, Any]:
    return {
        "id": r.id,
        "user_id": r.user_id,
        "title": r.title,
        "description": r.description or "",
        "workout_category": r.workout_category,
        "target_workout_id": r.target_workout_id,
        "target_url": get_target_route(r.workout_category, r.target_workout_id),
        "scheduled_time": r.scheduled_time,
        "timezone": r.timezone,
        "timezone_offset_minutes": r.timezone_offset_minutes,
        "repeat_days": r.repeat_days or [],
        "frequency": r.frequency,
        "sound_preference": r.sound_preference,
        "voice_enabled": r.voice_enabled,
        "language": r.language,
        "vibration_enabled": r.vibration_enabled,
        "snooze_minutes": r.snooze_minutes,
        "repeat_interval_minutes": r.repeat_interval_minutes,
        "max_repeats": r.max_repeats,
        "custom_message": r.custom_message or "",
        "is_enabled": r.is_enabled,
        "respect_rest_days": r.respect_rest_days,
        "next_trigger_at": r.next_trigger_at.isoformat() + "Z" if r.next_trigger_at else None,
        "snoozed_until": r.snoozed_until.isoformat() + "Z" if r.snoozed_until else None,
        "snooze_history": r.snooze_history or [],
        "last_triggered_date": r.last_triggered_date,
        "last_triggered_at": r.last_triggered_at.isoformat() + "Z" if r.last_triggered_at else None,
        "last_status": r.last_status,
        "created_at": r.created_at.isoformat() + "Z" if r.created_at else None,
        "updated_at": r.updated_at.isoformat() + "Z" if r.updated_at else None,
    }


def _apply_reminder_action(
    db: Session,
    reminder: WorkoutReminder,
    action: str,
    snooze_minutes: Optional[int] = None,
    new_time: Optional[str] = None,
    log_id: Optional[int] = None,
) -> Dict[str, Any]:
    now_utc = utc_now_naive()
    gs = get_or_create_global_settings(db, reminder.user_id)
    local_now = to_local_dt(now_utc, reminder.timezone, reminder.timezone_offset_minutes)
    today_local = local_now.date().isoformat()

    log: Optional[ReminderLog] = None
    if log_id:
        log = (
            db.query(ReminderLog)
            .filter(ReminderLog.id == log_id, ReminderLog.reminder_id == reminder.id)
            .first()
        )
    if not log:
        log = (
            db.query(ReminderLog)
            .filter(
                ReminderLog.reminder_id == reminder.id,
                ReminderLog.scheduled_date_local == today_local,
            )
            .order_by(ReminderLog.id.desc())
            .first()
        )

    if action in ("start_workout", "start_yoga", "complete"):
        reminder.snoozed_until = None
        reminder.last_status = "completed"
        reminder.last_triggered_date = today_local
        reminder.repeat_count_today = 0
        if reminder.frequency != "once":
            reminder.next_trigger_at = compute_next_trigger_utc(reminder, gs, now_utc, allow_today_if_future=False)
        else:
            reminder.is_enabled = False
            reminder.next_trigger_at = None

        if log:
            log.status = "completed"
            log.action_taken = action
            log.acted_at = now_utc
        else:
            log = ReminderLog(
                reminder_id=reminder.id,
                user_id=reminder.user_id,
                reminder_title=reminder.title,
                workout_category=reminder.workout_category,
                scheduled_time=reminder.scheduled_time,
                scheduled_date_local=today_local,
                scheduled_for_utc=now_utc,
                status="completed",
                action_taken=action,
                acted_at=now_utc,
            )
            db.add(log)

        db.commit()
        db.refresh(reminder)
        return {
            "status": "completed",
            "action": action,
            "target_url": get_target_route(reminder.workout_category, reminder.target_workout_id),
            "reminder": _serialize_reminder(reminder),
        }

    if action == "remind_later":
        mins = snooze_minutes or reminder.snooze_minutes or 10
        if mins not in (5, 10, 15):
            mins = max(1, min(60, int(mins)))
        until_utc = now_utc + timedelta(minutes=mins)
        reminder.snoozed_until = until_utc
        reminder.last_status = "snoozed"
        history = list(reminder.snooze_history or [])
        history.append(
            {
                "snoozed_at": now_utc.isoformat() + "Z",
                "minutes": mins,
                "until": until_utc.isoformat() + "Z",
            }
        )
        reminder.snooze_history = history[-20:]

        if log:
            log.status = "snoozed"
            log.action_taken = "remind_later"
            log.snooze_count = (log.snooze_count or 0) + 1
            log.snooze_minutes = mins
            log.acted_at = now_utc
        else:
            log = ReminderLog(
                reminder_id=reminder.id,
                user_id=reminder.user_id,
                reminder_title=reminder.title,
                workout_category=reminder.workout_category,
                scheduled_time=reminder.scheduled_time,
                scheduled_date_local=today_local,
                scheduled_for_utc=now_utc,
                status="snoozed",
                action_taken="remind_later",
                snooze_count=1,
                snooze_minutes=mins,
                acted_at=now_utc,
            )
            db.add(log)

        db.commit()
        db.refresh(reminder)
        return {
            "status": "snoozed",
            "action": action,
            "snooze_minutes": mins,
            "snoozed_until": until_utc.isoformat() + "Z",
            "reminder": _serialize_reminder(reminder),
        }

    if action == "skip_today":
        reminder.snoozed_until = None
        reminder.last_status = "skipped"
        reminder.last_triggered_date = today_local
        reminder.repeat_count_today = 0
        if reminder.frequency != "once":
            reminder.next_trigger_at = compute_next_trigger_utc(reminder, gs, now_utc, allow_today_if_future=False)
        else:
            reminder.is_enabled = False
            reminder.next_trigger_at = None

        if log:
            log.status = "skipped"
            log.action_taken = "skip_today"
            log.acted_at = now_utc
        else:
            log = ReminderLog(
                reminder_id=reminder.id,
                user_id=reminder.user_id,
                reminder_title=reminder.title,
                workout_category=reminder.workout_category,
                scheduled_time=reminder.scheduled_time,
                scheduled_date_local=today_local,
                scheduled_for_utc=now_utc,
                status="skipped",
                action_taken="skip_today",
                acted_at=now_utc,
            )
            db.add(log)

        db.commit()
        db.refresh(reminder)
        return {
            "status": "skipped",
            "action": action,
            "reminder": _serialize_reminder(reminder),
        }

    if action == "reschedule_missed":
        target_time = new_time or (log.suggested_alt_time if log else None) or reminder.scheduled_time
        try:
            hh, mm = [int(x) for x in target_time.split(":")]
            tz = to_local_dt(now_utc, reminder.timezone, reminder.timezone_offset_minutes).tzinfo
            cand_local = datetime(local_now.year, local_now.month, local_now.day, hh, mm, 0, tzinfo=tz)
            cand_utc = cand_local.astimezone(timezone.utc).replace(tzinfo=None)
            if cand_utc <= now_utc:
                cand_utc = cand_utc + timedelta(days=1)
        except Exception:
            cand_utc = now_utc + timedelta(minutes=30)

        reminder.snoozed_until = cand_utc
        reminder.last_status = "pending"
        if log:
            log.notes = f"Rescheduled to {target_time}"
            log.acted_at = now_utc
        db.commit()
        db.refresh(reminder)
        return {
            "status": "rescheduled",
            "action": action,
            "rescheduled_until": cand_utc.isoformat() + "Z",
            "new_time": target_time,
            "reminder": _serialize_reminder(reminder),
        }

    raise HTTPException(status_code=400, detail=f"Unknown action: {action}")


@router.get("")
@router.get("/dashboard")
def get_reminders_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    process_due_reminders(db, user_id_filter=current_user.id)
    gs = get_or_create_global_settings(db, current_user.id)
    now_utc = utc_now_naive()
    local_now = to_local_dt(now_utc, gs.timezone, gs.timezone_offset_minutes)
    today_local = local_now.date().isoformat()
    today_abbr = DAY_NAMES[local_now.weekday()]
    is_rest_day_today = today_abbr in (gs.rest_days or [])

    reminders = (
        db.query(WorkoutReminder)
        .filter(WorkoutReminder.user_id == current_user.id)
        .order_by(WorkoutReminder.scheduled_time.asc())
        .all()
    )

    logs = (
        db.query(ReminderLog)
        .filter(ReminderLog.user_id == current_user.id)
        .order_by(ReminderLog.created_at.desc())
        .limit(50)
        .all()
    )

    today_logs_by_reminder = {
        log.reminder_id: log for log in logs if log.scheduled_date_local == today_local
    }

    serialized_reminders = [_serialize_reminder(r) for r in reminders]

    # Next scheduled workout (considering snoozed_until and next_trigger_at)
    next_scheduled = None
    best_trigger_dt = None
    if gs.all_reminders_enabled:
        for r in reminders:
            if not r.is_enabled:
                continue
            cand = r.snoozed_until or r.next_trigger_at
            if cand and (best_trigger_dt is None or cand < best_trigger_dt):
                best_trigger_dt = cand
                next_scheduled = _serialize_reminder(r)
                next_scheduled["effective_trigger_at"] = cand.isoformat() + "Z"
                next_scheduled["countdown_seconds"] = max(0, int((cand - now_utc).total_seconds()))

    # Today's schedule
    today_schedule = []
    for r in reminders:
        active_days = set(normalize_repeat_days(r.repeat_days, r.frequency))
        scheduled_today = (r.frequency == "once") or (today_abbr in active_days)
        if not scheduled_today:
            continue
        today_log = today_logs_by_reminder.get(r.id)
        if not gs.all_reminders_enabled or not r.is_enabled:
            today_status = "disabled"
        elif r.respect_rest_days and is_rest_day_today:
            today_status = "rest_day"
        elif today_log:
            today_status = today_log.status
        elif r.snoozed_until:
            today_status = "snoozed"
        else:
            today_status = "pending"

        item = _serialize_reminder(r)
        item["today_status"] = today_status
        item["today_log_id"] = today_log.id if today_log else None
        item["suggested_alt_time"] = today_log.suggested_alt_time if today_log else None
        today_schedule.append(item)

    # Upcoming reminders sorted by effective trigger time
    upcoming = []
    for r in reminders:
        if not r.is_enabled or not gs.all_reminders_enabled:
            continue
        eff = r.snoozed_until or r.next_trigger_at
        if eff:
            item = _serialize_reminder(r)
            item["effective_trigger_at"] = eff.isoformat() + "Z"
            item["local_trigger_label"] = to_local_dt(eff, r.timezone, r.timezone_offset_minutes).strftime("%a, %d %b • %I:%M %p")
            upcoming.append((eff, item))
    upcoming.sort(key=lambda pair: pair[0])
    upcoming_list = [pair[1] for pair in upcoming]

    completed_logs = [log for log in logs if log.status == "completed"]
    missed_logs = [log for log in logs if log.status == "missed"]
    skipped_logs = [log for log in logs if log.status == "skipped"]
    snoozed_count = sum(log.snooze_count or 0 for log in logs)

    denom = len(completed_logs) + len(missed_logs) + len(skipped_logs)
    completion_pct = round((len(completed_logs) / denom) * 100, 1) if denom > 0 else 100.0

    lang = gs.default_language or "en"
    has_recent_missed = any(l.scheduled_date_local == today_local for l in missed_logs)
    motivational_msg = get_motivational_message(lang, completion_pct, has_recent_missed)

    return {
        "reminders": serialized_reminders,
        "global_settings": {
            "user_id": gs.user_id,
            "all_reminders_enabled": gs.all_reminders_enabled,
            "rest_days": gs.rest_days or [],
            "timezone": gs.timezone,
            "timezone_offset_minutes": gs.timezone_offset_minutes,
            "default_sound": gs.default_sound,
            "default_language": gs.default_language,
            "quiet_hours_start": gs.quiet_hours_start,
            "quiet_hours_end": gs.quiet_hours_end,
        },
        "today_info": {
            "date": today_local,
            "day": today_abbr,
            "is_rest_day": is_rest_day_today,
        },
        "next_scheduled": next_scheduled,
        "today_schedule": today_schedule,
        "upcoming": upcoming_list,
        "completed_logs": [ReminderLogOut.model_validate(l).model_dump() for l in completed_logs[:15]],
        "missed_logs": [ReminderLogOut.model_validate(l).model_dump() for l in missed_logs[:15]],
        "history": [ReminderLogOut.model_validate(l).model_dump() for l in logs[:30]],
        "stats": {
            "total_reminders": len(reminders),
            "enabled_count": sum(1 for r in reminders if r.is_enabled),
            "completed_count": len(completed_logs),
            "missed_count": len(missed_logs),
            "skipped_count": len(skipped_logs),
            "snoozed_count": snoozed_count,
            "completion_percentage": completion_pct,
            "motivational_message": motivational_msg,
        },
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_reminder(
    data: ReminderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gs = get_or_create_global_settings(db, current_user.id)
    repeat_days = normalize_repeat_days(data.repeat_days, data.frequency)

    reminder = WorkoutReminder(
        user_id=current_user.id,
        title=data.title.strip(),
        description=(data.description or "").strip(),
        workout_category=data.workout_category,
        target_workout_id=data.target_workout_id,
        scheduled_time=data.scheduled_time,
        timezone=data.timezone or gs.timezone,
        timezone_offset_minutes=data.timezone_offset_minutes,
        repeat_days=repeat_days,
        frequency=data.frequency,
        sound_preference=data.sound_preference,
        voice_enabled=data.voice_enabled,
        language=data.language,
        vibration_enabled=data.vibration_enabled,
        snooze_minutes=data.snooze_minutes,
        repeat_interval_minutes=data.repeat_interval_minutes,
        max_repeats=data.max_repeats,
        custom_message=(data.custom_message or "").strip(),
        is_enabled=data.is_enabled,
        respect_rest_days=data.respect_rest_days,
    )
    reminder.next_trigger_at = compute_next_trigger_utc(reminder, gs)
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return _serialize_reminder(reminder)


@router.patch("/global-settings")
def update_global_settings(
    data: GlobalSettingsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gs = get_or_create_global_settings(db, current_user.id)
    update_fields = data.model_dump(exclude_unset=True)
    for field, value in update_fields.items():
        if field == "rest_days" and value is not None:
            value = [d for d in value if d in VALID_DAYS]
        setattr(gs, field, value)

    # Recalculate next_trigger_at for all user reminders when rest days / timezone / master toggle change
    reminders = db.query(WorkoutReminder).filter(WorkoutReminder.user_id == current_user.id).all()
    for r in reminders:
        if "timezone" in update_fields and update_fields["timezone"]:
            r.timezone = update_fields["timezone"]
        if "timezone_offset_minutes" in update_fields and update_fields["timezone_offset_minutes"] is not None:
            r.timezone_offset_minutes = update_fields["timezone_offset_minutes"]
        r.next_trigger_at = compute_next_trigger_utc(r, gs)

    db.commit()
    db.refresh(gs)
    return {
        "user_id": gs.user_id,
        "all_reminders_enabled": gs.all_reminders_enabled,
        "rest_days": gs.rest_days or [],
        "timezone": gs.timezone,
        "timezone_offset_minutes": gs.timezone_offset_minutes,
        "default_sound": gs.default_sound,
        "default_language": gs.default_language,
        "quiet_hours_start": gs.quiet_hours_start,
        "quiet_hours_end": gs.quiet_hours_end,
    }


@router.post("/sync-timezone")
def sync_timezone(
    data: TimezoneSyncRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    gs = get_or_create_global_settings(db, current_user.id)
    changed = (gs.timezone != data.timezone) or (gs.timezone_offset_minutes != data.timezone_offset_minutes)
    gs.timezone = data.timezone
    gs.timezone_offset_minutes = data.timezone_offset_minutes

    reminders = db.query(WorkoutReminder).filter(WorkoutReminder.user_id == current_user.id).all()
    for r in reminders:
        r.timezone = data.timezone
        r.timezone_offset_minutes = data.timezone_offset_minutes
        r.next_trigger_at = compute_next_trigger_utc(r, gs)

    db.commit()
    return {"synced": True, "changed": changed, "timezone": gs.timezone}


@router.get("/due")
def get_due_reminders(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    events = process_due_reminders(db, user_id_filter=current_user.id)
    return {"due_events": events, "server_time": utc_now_naive().isoformat() + "Z"}


@router.get("/push/vapid-public-key")
def fetch_vapid_public_key(current_user: User = Depends(get_current_user)):
    return {"public_key": get_vapid_public_key()}


@router.post("/push/subscribe")
def subscribe_push(
    data: PushSubscribeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    p256dh = data.keys.get("p256dh")
    auth = data.keys.get("auth")
    if not data.endpoint or not p256dh or not auth:
        raise HTTPException(status_code=400, detail="Invalid push subscription payload")

    existing = db.query(PushSubscription).filter(PushSubscription.endpoint == data.endpoint).first()
    if existing:
        existing.user_id = current_user.id
        existing.p256dh = p256dh
        existing.auth = auth
        existing.user_agent = data.user_agent or ""
    else:
        sub = PushSubscription(
            user_id=current_user.id,
            endpoint=data.endpoint,
            p256dh=p256dh,
            auth=auth,
            user_agent=data.user_agent or "",
        )
        db.add(sub)
    db.commit()
    return {"subscribed": True}


@router.delete("/push/unsubscribe")
def unsubscribe_push(
    endpoint: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(PushSubscription).filter(PushSubscription.user_id == current_user.id)
    if endpoint:
        query = query.filter(PushSubscription.endpoint == endpoint)
    count = query.delete(synchronize_session=False)
    db.commit()
    return {"unsubscribed": True, "removed": count}


@router.post("/push/action")
def handle_push_notification_action(
    data: PushActionRequest,
    db: Session = Depends(get_db),
):
    """Called directly by Service Worker when user clicks Remind Me Later or Skip Today in a background notification."""
    reminder = db.query(WorkoutReminder).filter(WorkoutReminder.id == data.reminder_id).first()
    if not reminder:
        raise HTTPException(status_code=404, detail="Reminder not found")
    if not verify_action_token(data.action_token, reminder.user_id, reminder.id):
        raise HTTPException(status_code=401, detail="Invalid action token")

    return _apply_reminder_action(
        db=db,
        reminder=reminder,
        action=data.action,
        snooze_minutes=data.snooze_minutes,
        log_id=data.log_id,
    )


@router.put("/{reminder_id}")
def update_reminder(
    reminder_id: int,
    data: ReminderUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reminder = _get_user_reminder(db, reminder_id, current_user.id)
    gs = get_or_create_global_settings(db, current_user.id)

    update_fields = data.model_dump(exclude_unset=True)
    for field, value in update_fields.items():
        setattr(reminder, field, value)

    if "repeat_days" in update_fields or "frequency" in update_fields:
        reminder.repeat_days = normalize_repeat_days(reminder.repeat_days, reminder.frequency)

    # Clear today's trigger lock if user edited scheduled time to allow testing/rescheduling today
    if "scheduled_time" in update_fields:
        reminder.last_triggered_date = None
        reminder.snoozed_until = None
        reminder.last_status = "pending"

    reminder.next_trigger_at = compute_next_trigger_utc(reminder, gs)
    db.commit()
    db.refresh(reminder)
    return _serialize_reminder(reminder)


@router.delete("/{reminder_id}")
def delete_reminder(
    reminder_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reminder = _get_user_reminder(db, reminder_id, current_user.id)
    db.query(ReminderLog).filter(
        ReminderLog.reminder_id == reminder_id,
        ReminderLog.user_id == current_user.id,
    ).delete(synchronize_session=False)
    db.delete(reminder)
    db.commit()
    return {"deleted": True, "id": reminder_id}


@router.patch("/{reminder_id}/toggle")
def toggle_reminder(
    reminder_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reminder = _get_user_reminder(db, reminder_id, current_user.id)
    gs = get_or_create_global_settings(db, current_user.id)
    reminder.is_enabled = not reminder.is_enabled
    reminder.next_trigger_at = compute_next_trigger_utc(reminder, gs) if reminder.is_enabled else None
    if not reminder.is_enabled:
        reminder.snoozed_until = None
    db.commit()
    db.refresh(reminder)
    return _serialize_reminder(reminder)


@router.post("/{reminder_id}/action")
def reminder_action(
    reminder_id: int,
    data: ReminderActionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reminder = _get_user_reminder(db, reminder_id, current_user.id)
    return _apply_reminder_action(
        db=db,
        reminder=reminder,
        action=data.action,
        snooze_minutes=data.snooze_minutes,
        new_time=data.new_time,
        log_id=data.log_id,
    )


@router.post("/{reminder_id}/test")
def test_reminder_alarm(
    reminder_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    reminder = _get_user_reminder(db, reminder_id, current_user.id)
    payload = _build_push_payload(reminder, log_id=None, kind="alarm")
    payload["is_test"] = True
    push_sent = send_push_to_user(db, current_user.id, payload)
    payload["push_sent_count"] = push_sent
    return payload
