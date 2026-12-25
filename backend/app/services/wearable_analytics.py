"""
AI Health Intelligence & Personalized Smartwatch Analytics
----------------------------------------------------------
Combines genuine wearable heart-rate/calorie/step streams with FitTrack AI's MediaPipe
WorkoutHistory sessions using user-personalized HR max (Tanaka: 208 - 0.7 * age).

- Preserves null for missing metrics (never fabricates readings).
- Never uses universal fixed heart-rate thresholds across all users.
- Never issues medical diagnoses or emergency medical detection claims.
"""

from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from app.models.user import User
from app.models.wearable import WearableMetricPoint, WearableWorkoutSession
from app.models.workout import WorkoutHistory

DEVICE_COMPATIBILITY_LIST: List[Dict[str, Any]] = [
    {
        "id": "ble-hr-generic",
        "brand": "Bluetooth LE",
        "model": "Standard BLE Heart Rate Monitor (0x180D)",
        "platforms": ["web", "android", "ios"],
        "connection_method": "Bluetooth LE Heart Rate Service (0x180D / 0x2A37)",
        "available_metrics": ["heart_rate_bpm"],
        "live_heart_rate_supported": True,
        "calories_available": False,
        "steps_available": False,
        "notes": "Genuine live BPM streaming over Web Bluetooth (Chrome/Edge/Android) or native CoreBluetooth.",
    },
    {
        "id": "samsung-galaxy-watch",
        "brand": "Samsung",
        "model": "Galaxy Watch Series (Wear OS / One UI Watch)",
        "platforms": ["android", "web"],
        "connection_method": "Wear OS Health Services + Health Connect or BLE HR Broadcast",
        "available_metrics": ["heart_rate_bpm", "active_calories_kcal", "total_calories_kcal", "steps"],
        "live_heart_rate_supported": "requires_wearos_companion_or_ble_broadcast",
        "calories_available": "health_connect_sync",
        "steps_available": "health_connect_sync",
        "notes": "Live BPM requires Wear OS Health Services companion or HR BLE broadcast; Health Connect provides synced post-workout/periodic data.",
    },
    {
        "id": "google-pixel-watch",
        "brand": "Google",
        "model": "Pixel Watch (Wear OS)",
        "platforms": ["android", "web"],
        "connection_method": "Wear OS Health Services + Health Connect",
        "available_metrics": ["heart_rate_bpm", "active_calories_kcal", "total_calories_kcal", "steps"],
        "live_heart_rate_supported": "requires_wearos_companion_or_ble_broadcast",
        "calories_available": "health_connect_sync",
        "steps_available": "health_connect_sync",
        "notes": "Continuous live streaming uses Wear OS Health Services ExerciseClient in a native Android/Wear OS package.",
    },
    {
        "id": "apple-watch",
        "brand": "Apple",
        "model": "Apple Watch (watchOS)",
        "platforms": ["ios"],
        "connection_method": "HealthKit + WatchKit (HKWorkoutSession + HKLiveWorkoutBuilder)",
        "available_metrics": ["heart_rate_bpm", "active_calories_kcal", "total_calories_kcal", "steps"],
        "live_heart_rate_supported": "requires_ios_native_capacitor_and_watch_companion",
        "calories_available": True,
        "steps_available": True,
        "notes": "Requires native iOS Capacitor packaging with Apple Watch companion session; unavailable in web browsers.",
    },
    {
        "id": "noise-smartwatch",
        "brand": "Noise",
        "model": "Noise ColorFit / Pro Series",
        "platforms": ["android", "ios", "web"],
        "connection_method": "Health Connect / Apple Health Sync (NoiseFit) or BLE 0x180D (select models)",
        "available_metrics": ["heart_rate_bpm", "active_calories_kcal", "steps"],
        "live_heart_rate_supported": "model_dependent_limited",
        "calories_available": "post_workout_sync",
        "steps_available": "post_workout_sync",
        "notes": "Most Noise RTOS models do not broadcast open third-party BLE HR streams and rely on companion sync to Health Connect / HealthKit.",
    },
    {
        "id": "boat-smartwatch",
        "brand": "boAt",
        "model": "boAt Wave / Xtend / Lunar Series",
        "platforms": ["android", "ios", "web"],
        "connection_method": "Health Connect / Apple Health Sync (boAt Crest) or BLE 0x180D (select models)",
        "available_metrics": ["heart_rate_bpm", "active_calories_kcal", "steps"],
        "live_heart_rate_supported": "model_dependent_limited",
        "calories_available": "post_workout_sync",
        "steps_available": "post_workout_sync",
        "notes": "Most boAt models expose metrics post-workout via companion app sync into Health Connect / Apple Health unless BLE 0x180D broadcast is available.",
    },
]


def _estimate_personalized_max_hr(user: User) -> Optional[int]:
    age = user.age
    if age is None or age < 12 or age > 100:
        return None
    return int(round(208.0 - 0.7 * float(age)))


def _classify_hr_zone(bpm: int, max_hr: int) -> Dict[str, Any]:
    pct = round((float(bpm) / max(1.0, float(max_hr))) * 100.0, 1)
    if pct < 50:
        zone, label = 0, "Warm-up / Recovery"
    elif pct < 60:
        zone, label = 1, "Zone 1 (Very Light)"
    elif pct < 70:
        zone, label = 2, "Zone 2 (Aerobic Base)"
    elif pct < 80:
        zone, label = 3, "Zone 3 (Tempo)"
    elif pct < 90:
        zone, label = 4, "Zone 4 (Threshold)"
    else:
        zone, label = 5, "Zone 5 (Near Max)"
    return {"zone": zone, "label": label, "pct_max": pct}


def recompute_session_aggregates(db: Session, session: WearableWorkoutSession) -> WearableWorkoutSession:
    points = (
        db.query(WearableMetricPoint)
        .filter(WearableMetricPoint.session_id == session.id)
        .order_by(WearableMetricPoint.recorded_epoch_ms.asc(), WearableMetricPoint.id.asc())
        .all()
    )

    hr_vals = [p.heart_rate_bpm for p in points if p.heart_rate_bpm is not None]
    cal_vals = [p.active_calories_kcal for p in points if p.active_calories_kcal is not None]
    tcal_vals = [p.total_calories_kcal for p in points if p.total_calories_kcal is not None]
    step_vals = [p.steps for p in points if p.steps is not None]

    session.avg_hr_bpm = int(round(sum(hr_vals) / len(hr_vals))) if hr_vals else None
    session.max_hr_bpm = max(hr_vals) if hr_vals else None
    session.min_hr_bpm = min(hr_vals) if hr_vals else None
    session.active_calories_kcal = round(max(cal_vals), 1) if cal_vals else None
    session.total_calories_kcal = round(max(tcal_vals), 1) if tcal_vals else None
    session.steps = max(step_vals) if step_vals else None

    if len(hr_vals) >= 4 and session.max_hr_bpm is not None:
        # Compare peak HR with final recorded reading for cooldown/recovery drop observation
        last_hr = hr_vals[-1]
        session.recovery_drop_bpm = max(0, int(session.max_hr_bpm - last_hr))
    else:
        session.recovery_drop_bpm = None

    if len(points) >= 2:
        span_sec = int(round((points[-1].recorded_epoch_ms - points[0].recorded_epoch_ms) / 1000.0))
        if span_sec > 0 and (not session.duration_seconds or span_sec > session.duration_seconds):
            session.duration_seconds = span_sec

    missing = []
    if not hr_vals:
        missing.append("heart_rate_bpm")
    if not cal_vals:
        missing.append("active_calories_kcal")
    if not tcal_vals:
        missing.append("total_calories_kcal")
    if not step_vals:
        missing.append("steps")
    session.missing_metrics_json = missing
    session.data_quality = "valid" if hr_vals else ("partial" if points else "no_data")
    return session


def build_session_health_report(
    db: Session, user: User, session: WearableWorkoutSession
) -> Dict[str, Any]:
    points = (
        db.query(WearableMetricPoint)
        .filter(WearableMetricPoint.session_id == session.id)
        .order_by(WearableMetricPoint.recorded_epoch_ms.asc(), WearableMetricPoint.id.asc())
        .all()
    )
    linked_workout = (
        db.query(WorkoutHistory)
        .filter(WorkoutHistory.id == session.workout_history_id, WorkoutHistory.user_id == user.id)
        .first()
        if session.workout_history_id
        else None
    )

    max_hr_est = _estimate_personalized_max_hr(user)
    hr_points = [p for p in points if p.heart_rate_bpm is not None]

    zone_counts: Dict[str, int] = {}
    avg_intensity_pct = None
    if hr_points and max_hr_est:
        pct_list = []
        for p in hr_points:
            z = _classify_hr_zone(p.heart_rate_bpm, max_hr_est)
            pct_list.append(z["pct_max"])
            zone_counts[z["label"]] = zone_counts.get(z["label"], 0) + 1
        avg_intensity_pct = round(sum(pct_list) / len(pct_list), 1)

    # A. Workout Intensity Analysis
    if avg_intensity_pct is None:
        intensity_label = "Unavailable (Need heart rate readings and user age)"
    elif avg_intensity_pct >= 82.0:
        intensity_label = "Vigorous Effort"
    elif avg_intensity_pct >= 68.0:
        intensity_label = "Moderate-to-High Effort"
    else:
        intensity_label = "Light-to-Moderate Effort"

    # B. Adaptive Rest Recommendation
    if avg_intensity_pct is None:
        rest_recommendation = "Use standard exercise rest (45–60s) — wearable heart-rate stream unavailable."
    elif avg_intensity_pct >= 85.0 and (session.recovery_drop_bpm is None or session.recovery_drop_bpm < 12):
        rest_recommendation = "Take 75–90s rest between sets to let heart rate settle before heavy reps."
    elif avg_intensity_pct >= 72.0:
        rest_recommendation = "Maintain 45–60s rest intervals to sustain clean repetition form."
    else:
        rest_recommendation = "30–45s rest intervals are sufficient at this cardiovascular load."

    # C. Performance Correlation (Reps + Form Score + Heart Rate Trend)
    valid_reps = int(linked_workout.total_reps) if linked_workout else None
    invalid_reps = int(linked_workout.invalid_reps) if linked_workout else None
    form_score = round(float(linked_workout.avg_form_score), 1) if linked_workout else None

    if linked_workout and len(hr_points) >= 4:
        first_half = hr_points[: len(hr_points) // 2]
        second_half = hr_points[len(hr_points) // 2 :]
        early_avg = sum(p.heart_rate_bpm for p in first_half) / len(first_half)
        late_avg = sum(p.heart_rate_bpm for p in second_half) / len(second_half)
        hr_drift = round(late_avg - early_avg, 1)
        correlation_summary = (
            f"Completed {valid_reps} valid reps (form {form_score}%) with {hr_drift:+.1f} BPM heart-rate drift "
            f"across the session ({session.device_brand})."
        )
    elif linked_workout:
        correlation_summary = (
            f"Completed {valid_reps} valid reps (form {form_score}%) during {linked_workout.duration_seconds}s workout."
        )
    else:
        correlation_summary = "No linked MediaPipe workout repetition session recorded for this wearable session."

    # D. Recovery Analysis
    if session.recovery_drop_bpm is not None and session.max_hr_bpm is not None:
        recovery_note = (
            f"Peak HR reached {session.max_hr_bpm} BPM and eased by {session.recovery_drop_bpm} BPM toward the final reading."
        )
    else:
        recovery_note = "Insufficient post-peak readings to assess heart-rate recovery trend."

    return {
        "session_uuid": session.session_uuid,
        "exercise_name": session.exercise_name,
        "device": {
            "brand": session.device_brand,
            "model": session.device_model,
            "connection_method": session.connection_method,
            "status": session.status,
        },
        "summary": {
            "avg_heart_rate_bpm": session.avg_hr_bpm,
            "max_heart_rate_bpm": session.max_hr_bpm,
            "min_heart_rate_bpm": session.min_hr_bpm,
            "recovery_drop_bpm": session.recovery_drop_bpm,
            "active_calories_kcal": session.active_calories_kcal,
            "total_calories_kcal": session.total_calories_kcal,
            "steps": session.steps,
            "workout_duration_sec": session.duration_seconds or (linked_workout.duration_seconds if linked_workout else None),
            "total_valid_reps": valid_reps,
            "invalid_reps": invalid_reps,
            "avg_form_score": form_score,
            "personalized_max_hr_est": max_hr_est,
            "avg_intensity_pct_max": avg_intensity_pct,
        },
        "ai_insights": {
            "intensity_label": intensity_label,
            "heart_rate_zones": zone_counts,
            "adaptive_rest_recommendation": rest_recommendation,
            "performance_correlation": correlation_summary,
            "recovery_observation": recovery_note,
        },
        "data_quality": {
            "quality_status": session.data_quality,
            "sample_count": len(points),
            "hr_sample_count": len(hr_points),
            "missing_metrics": session.missing_metrics_json or [],
        },
        "timeline": [
            {
                "timestamp": p.recorded_at,
                "heart_rate_bpm": p.heart_rate_bpm,
                "active_calories_kcal": p.active_calories_kcal,
                "steps": p.steps,
                "source": p.data_source,
                "measurement_kind": p.measurement_kind,
                "freshness": p.freshness,
            }
            for p in points[-120:]
        ],
        "disclaimer": (
            "FitTrack AI smartwatch analytics provide fitness and training insights only — "
            "not medical advice, clinical diagnosis, or emergency health detection."
        ),
    }
