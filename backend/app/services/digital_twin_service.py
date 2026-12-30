from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session
from app.models.digital_twin import BodyMeasurementLog, DigitalTwinProfile
from app.models.diet import WeightLog
from app.models.user import User
from app.models.workout import WorkoutHistory
from app.routers.auth import calculate_bmi_info
from app.schemas.digital_twin import MEASUREMENT_FIELDS
from app.services.workout_catalog import AI_SUPPORTED_EXERCISES

# Exact 12 requested anatomical muscle groups aligned with the standing 3D human model.
MUSCLE_GROUPS: List[Dict[str, str]] = [
    {
        "id": "chest",
        "name": "Chest",
        "region": "front",
        "camera_view": "front",
        "description": "Pectoral muscles spanning the upper anterior torso, driving pushing and pressing movements.",
    },
    {
        "id": "shoulders",
        "name": "Shoulders",
        "region": "front",
        "camera_view": "front",
        "description": "Deltoid muscles capping the upper arm and shoulder joint for raising and overhead pressing.",
    },
    {
        "id": "biceps",
        "name": "Biceps",
        "region": "front",
        "camera_view": "front",
        "description": "Anterior upper-arm muscles responsible for elbow flexion and forearm supination.",
    },
    {
        "id": "triceps",
        "name": "Triceps",
        "region": "back",
        "camera_view": "back",
        "description": "Posterior upper-arm muscles powering elbow extension during dips and presses.",
    },
    {
        "id": "forearms",
        "name": "Forearms",
        "region": "front",
        "camera_view": "front",
        "description": "Lower-arm flexor and extensor group supporting grip stability and wrist control.",
    },
    {
        "id": "abs",
        "name": "Abs",
        "region": "front",
        "camera_view": "front",
        "description": "Rectus abdominis along the central anterior core stabilizing spinal flexion and bracing.",
    },
    {
        "id": "obliques",
        "name": "Obliques",
        "region": "side",
        "camera_view": "right",
        "description": "Lateral abdominal wall stabilizing torso rotation, anti-rotation, and side bending.",
    },
    {
        "id": "back",
        "name": "Back",
        "region": "back",
        "camera_view": "back",
        "description": "Upper and lower posterior torso muscles (lats, rhomboids, spinal erectors) supporting posture and pulls.",
    },
    {
        "id": "quadriceps",
        "name": "Quadriceps",
        "region": "front",
        "camera_view": "front",
        "description": "Front thigh muscles responsible for knee extension in squats, lunges, and step movements.",
    },
    {
        "id": "hamstrings",
        "name": "Hamstrings",
        "region": "back",
        "camera_view": "back",
        "description": "Rear thigh muscles assisting hip extension, knee flexion, and hinge control.",
    },
    {
        "id": "glutes",
        "name": "Glutes",
        "region": "back",
        "camera_view": "back",
        "description": "Hip extensor muscles driving squat ascent, bridges, lunges, and pelvic stability.",
    },
    {
        "id": "calves",
        "name": "Calves",
        "region": "back",
        "camera_view": "back",
        "description": "Gastrocnemius and soleus muscles on the lower back leg controlling ankle plantarflexion.",
    },
]

MUSCLE_BY_ID: Dict[str, Dict[str, str]] = {m["id"]: m for m in MUSCLE_GROUPS}

# Primary/secondary mapping covering all 26 AI exercises + seeded catalog exercises.
EXERCISE_TO_MUSCLES: Dict[str, Dict[str, List[str]]] = {
    # 26 AI-supported exercises
    "Push-up": {"primary": ["chest", "triceps"], "secondary": ["shoulders", "abs"]},
    "Bicep Curl": {"primary": ["biceps"], "secondary": ["forearms"]},
    "Hammer Curl": {"primary": ["biceps", "forearms"], "secondary": []},
    "Tricep Dip": {"primary": ["triceps"], "secondary": ["chest", "shoulders"]},
    "Tricep Extension": {"primary": ["triceps"], "secondary": ["forearms"]},
    "Shoulder Press": {"primary": ["shoulders", "triceps"], "secondary": ["abs", "back"]},
    "Lateral Raise": {"primary": ["shoulders"], "secondary": ["forearms"]},
    "Front Raise": {"primary": ["shoulders"], "secondary": ["chest", "forearms"]},
    "Arm Circles": {"primary": ["shoulders"], "secondary": ["back"]},
    "Shoulder Warm-up": {"primary": ["shoulders"], "secondary": ["back"]},
    "Squat": {"primary": ["quadriceps", "glutes"], "secondary": ["hamstrings", "abs", "back"]},
    "Lunge": {"primary": ["quadriceps", "glutes"], "secondary": ["hamstrings", "calves", "obliques"]},
    "Calf Raise": {"primary": ["calves"], "secondary": []},
    "Glute Bridge": {"primary": ["glutes", "hamstrings"], "secondary": ["abs", "back"]},
    "Leg Raise": {"primary": ["abs"], "secondary": ["obliques", "quadriceps"]},
    "Wall Sit": {"primary": ["quadriceps"], "secondary": ["glutes", "calves"]},
    "Plank": {"primary": ["abs", "obliques"], "secondary": ["shoulders", "back", "glutes"]},
    "Crunch": {"primary": ["abs"], "secondary": ["obliques"]},
    "Sit-up": {"primary": ["abs"], "secondary": ["obliques"]},
    "Bicycle Crunch": {"primary": ["abs", "obliques"], "secondary": ["quadriceps"]},
    "Mountain Climber": {"primary": ["abs", "shoulders"], "secondary": ["obliques", "quadriceps", "chest"]},
    "Russian Twist": {"primary": ["obliques", "abs"], "secondary": ["back"]},
    "Jumping Jack": {"primary": ["calves", "shoulders"], "secondary": ["quadriceps", "glutes"]},
    "High Knees": {"primary": ["quadriceps", "abs"], "secondary": ["calves", "glutes"]},
    "Marching in Place": {"primary": ["quadriceps"], "secondary": ["glutes", "calves", "abs"]},
    "Burpee": {"primary": ["chest", "quadriceps", "glutes"], "secondary": ["shoulders", "triceps", "abs", "calves"]},
    # Additional seeded catalog exercises
    "Dumbbell Row": {"primary": ["back"], "secondary": ["biceps", "forearms", "shoulders"]},
    "Dumbbell Bench Press": {"primary": ["chest", "triceps"], "secondary": ["shoulders"]},
    "Romanian Deadlift": {"primary": ["hamstrings", "glutes"], "secondary": ["back", "forearms"]},
    "Reverse Lunge": {"primary": ["quadriceps", "glutes"], "secondary": ["hamstrings", "calves"]},
    "Step-up": {"primary": ["quadriceps", "glutes"], "secondary": ["hamstrings", "calves"]},
    "Incline Push-up": {"primary": ["chest", "triceps"], "secondary": ["shoulders", "abs"]},
    "Wall Push-up": {"primary": ["chest", "shoulders"], "secondary": ["triceps"]},
    "Bird Dog": {"primary": ["back", "abs", "glutes"], "secondary": ["obliques", "shoulders"]},
    "Cat-Cow Stretch": {"primary": ["back", "abs"], "secondary": ["shoulders"]},
    "Hamstring Stretch": {"primary": ["hamstrings"], "secondary": ["calves", "back"]},
}

_EXERCISE_LOOKUP: Dict[str, Tuple[str, Dict[str, List[str]]]] = {
    k.lower(): (k, v) for k, v in EXERCISE_TO_MUSCLES.items()
}

# Reference adult measurements (cm) used strictly for conservative, bounded bone-XZ visual scaling.
_REFERENCE_MEASUREMENTS = {
    "male": {
        "height_cm": 176.0,
        "chest_cm": 98.0,
        "waist_cm": 82.0,
        "hip_cm": 96.0,
        "arm_cm": 33.0,
        "thigh_cm": 56.0,
        "shoulder_cm": 46.0,
    },
    "female": {
        "height_cm": 164.0,
        "chest_cm": 88.0,
        "waist_cm": 70.0,
        "hip_cm": 96.0,
        "arm_cm": 27.5,
        "thigh_cm": 54.0,
        "shoulder_cm": 40.0,
    },
}

_STANDARD_DISCLAIMERS = [
    "This 3D Digital Twin is a visual fitness reference model, not a medical scan or anatomically exact replica of your body.",
    "Proportion adjustments use conservative skeleton bone-axis scaling (not blendshape morph targets) based only on values you explicitly enter.",
    "Muscle-group statistics reflect logged workout frequency and repetitions, not measured muscle mass, hypertrophy, or activation.",
]


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _normalize_dt_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def default_avatar_gender(user: User) -> str:
    g = str(getattr(user, "gender", "") or "").strip().lower()
    if g.startswith("f"):
        return "female"
    return "male"


def get_or_create_preferences(db: Session, user: User) -> DigitalTwinProfile:
    prefs = db.query(DigitalTwinProfile).filter(DigitalTwinProfile.user_id == user.id).first()
    if prefs:
        return prefs
    prefs = DigitalTwinProfile(
        user_id=user.id,
        avatar_gender=default_avatar_gender(user),
        body_type="athletic",
        skin_tone="#d8a17d",
        outfit_color="#1e293b",
        preferred_view="front",
        show_muscle_highlights=True,
    )
    db.add(prefs)
    db.commit()
    db.refresh(prefs)
    return prefs


def compute_bmi_dict(height_cm: Optional[float], weight_kg: Optional[float]) -> Dict[str, Any]:
    if not height_cm or not weight_kg or height_cm <= 0 or weight_kg <= 0:
        return {"value": None, "category": None, "source": "unavailable"}
    bmi_val, category = calculate_bmi_info(float(height_cm), float(weight_kg))
    return {"value": bmi_val, "category": category, "source": "calculated_from_height_and_weight"}


def compute_measurement_deltas(
    latest: Optional[BodyMeasurementLog], previous: Optional[BodyMeasurementLog]
) -> Dict[str, Optional[float]]:
    deltas: Dict[str, Optional[float]] = {}
    for field in MEASUREMENT_FIELDS:
        cur = getattr(latest, field, None) if latest else None
        prev = getattr(previous, field, None) if previous else None
        if cur is not None and prev is not None:
            deltas[field] = round(float(cur) - float(prev), 2)
        else:
            deltas[field] = None
    return deltas


def compute_proportion_scales(
    avatar_gender: str,
    effective_height_cm: Optional[float],
    latest: Optional[BodyMeasurementLog],
) -> Tuple[Optional[Dict[str, float]], str]:
    """
    Computes conservative visual bone-scale ratios from user-entered measurements.
    Returns (None, reason) when no relevant measurements are available.
    """
    ref = _REFERENCE_MEASUREMENTS["female" if avatar_gender == "female" else "male"]
    scales: Dict[str, float] = {}
    used_fields: List[str] = []

    if effective_height_cm and effective_height_cm > 0:
        scales["height_scale"] = round(_clamp(float(effective_height_cm) / ref["height_cm"], 0.90, 1.12), 3)
        used_fields.append("height_cm")

    if latest:
        mapping = [
            ("chest_cm", "chest_scale", 0.86, 1.18),
            ("waist_cm", "waist_scale", 0.86, 1.18),
            ("arm_cm", "arm_scale", 0.86, 1.18),
            ("thigh_cm", "thigh_scale", 0.86, 1.18),
            ("shoulder_cm", "shoulder_scale", 0.90, 1.15),
        ]
        for col, scale_key, lo, hi in mapping:
            val = getattr(latest, col, None)
            if val is not None and val > 0:
                scales[scale_key] = round(_clamp(float(val) / ref[col], lo, hi), 3)
                used_fields.append(col)

    if not scales:
        return None, "no_measurements_entered"

    if len(used_fields) == 1 and used_fields[0] == "height_cm":
        return scales, "bone_height_scale_only"
    return scales, f"bone_xz_scale_from:{','.join(used_fields)}"


def _resolve_exercise_mapping(name: str) -> Optional[Tuple[str, Dict[str, List[str]]]]:
    if not name:
        return None
    cleaned = str(name).strip().lower()
    if cleaned in _EXERCISE_LOOKUP:
        return _EXERCISE_LOOKUP[cleaned]
    # Soft substring fallback for workout names like "AI Squat Session" or "Push-up (AI)"
    for key, pair in _EXERCISE_LOOKUP.items():
        if key in cleaned:
            return pair
    return None


def _get_related_exercises_for_muscle(muscle_id: str) -> Tuple[List[str], List[str]]:
    primary: List[str] = []
    secondary: List[str] = []
    for ex_name, groups in EXERCISE_TO_MUSCLES.items():
        if muscle_id in groups["primary"]:
            primary.append(ex_name)
        elif muscle_id in groups["secondary"]:
            secondary.append(ex_name)
    # Show AI-supported exercises first for quick launch convenience
    primary.sort(key=lambda n: (0 if n in AI_SUPPORTED_EXERCISES else 1, n))
    secondary.sort(key=lambda n: (0 if n in AI_SUPPORTED_EXERCISES else 1, n))
    return primary, secondary


def _extract_workout_muscle_events(workout: WorkoutHistory) -> List[Dict[str, Any]]:
    """
    Turns a WorkoutHistory row into structured per-exercise entries using actual stored rep_history
    when available, otherwise falling back to the session's workout_name.
    """
    rep_history = workout.rep_history if isinstance(workout.rep_history, list) else []
    grouped: Dict[str, Dict[str, int]] = {}
    for entry in rep_history:
        if not isinstance(entry, dict):
            continue
        ex_name = entry.get("exercise") or workout.workout_name
        resolved = _resolve_exercise_mapping(ex_name)
        if not resolved:
            continue
        canon_name = resolved[0]
        bucket = grouped.setdefault(canon_name, {"valid": 0, "invalid": 0, "incomplete": 0})
        outcome = str(entry.get("outcome") or entry.get("status") or "valid").lower()
        if "invalid" in outcome or "wrong" in outcome or "incorrect" in outcome:
            bucket["invalid"] += 1
        elif "incomplete" in outcome or "partial" in outcome:
            bucket["incomplete"] += 1
        else:
            bucket["valid"] += 1

    if grouped:
        events = []
        for canon_name, counts in grouped.items():
            events.append(
                {
                    "exercise": canon_name,
                    "valid_reps": counts["valid"],
                    "invalid_reps": counts["invalid"],
                    "incomplete_reps": counts["incomplete"],
                    "avg_form_score": workout.avg_form_score if workout.avg_form_score and workout.avg_form_score > 0 else None,
                    "duration_seconds": workout.duration_seconds,
                    "workout_id": workout.id,
                    "created_at": _normalize_dt_utc(workout.created_at),
                }
            )
        return events

    resolved = _resolve_exercise_mapping(workout.workout_name)
    if not resolved:
        return []
    return [
        {
            "exercise": resolved[0],
            "valid_reps": int(workout.total_reps or 0),
            "invalid_reps": int(workout.invalid_reps or 0),
            "incomplete_reps": int(workout.incomplete_reps or 0),
            "avg_form_score": workout.avg_form_score if workout.avg_form_score and workout.avg_form_score > 0 else None,
            "duration_seconds": workout.duration_seconds,
            "workout_id": workout.id,
            "created_at": _normalize_dt_utc(workout.created_at),
        }
    ]


def build_muscle_analytics(
    workouts: List[WorkoutHistory], window_days: int = 30
) -> Tuple[List[Dict[str, Any]], Dict[str, List[Dict[str, Any]]]]:
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=window_days)

    stats: Dict[str, Dict[str, Any]] = {}
    history_by_muscle: Dict[str, List[Dict[str, Any]]] = {}

    for m in MUSCLE_GROUPS:
        mid = m["id"]
        primary_ex, secondary_ex = _get_related_exercises_for_muscle(mid)
        stats[mid] = {
            **m,
            "sessions_count": 0,
            "valid_reps": 0,
            "invalid_reps": 0,
            "incomplete_reps": 0,
            "primary_hits": 0,
            "secondary_hits": 0,
            "_form_scores": [],
            "_seen_workouts": set(),
            "last_trained_at": None,
            "primary_exercises": primary_ex,
            "secondary_exercises": secondary_ex,
            "related_exercises": primary_ex + secondary_ex,
        }
        history_by_muscle[mid] = []

    for w in workouts:
        w_dt = _normalize_dt_utc(w.created_at)
        if w_dt and w_dt < cutoff:
            continue
        events = _extract_workout_muscle_events(w)
        for ev in events:
            mapping = EXERCISE_TO_MUSCLES.get(ev["exercise"])
            if not mapping:
                continue
            for role, mids in (("primary", mapping["primary"]), ("secondary", mapping["secondary"])):
                for mid in mids:
                    st = stats[mid]
                    if ev["workout_id"] not in st["_seen_workouts"]:
                        st["_seen_workouts"].add(ev["workout_id"])
                        st["sessions_count"] += 1
                    st["valid_reps"] += ev["valid_reps"]
                    st["invalid_reps"] += ev["invalid_reps"]
                    st["incomplete_reps"] += ev["incomplete_reps"]
                    if role == "primary":
                        st["primary_hits"] += 1
                    else:
                        st["secondary_hits"] += 1
                    if ev["avg_form_score"] is not None:
                        st["_form_scores"].append(float(ev["avg_form_score"]))
                    if w_dt is not None:
                        iso = w_dt.isoformat()
                        if st["last_trained_at"] is None or iso > st["last_trained_at"]:
                            st["last_trained_at"] = iso
                    history_by_muscle[mid].append(
                        {
                            "workout_id": ev["workout_id"],
                            "exercise": ev["exercise"],
                            "role": role,
                            "valid_reps": ev["valid_reps"],
                            "invalid_reps": ev["invalid_reps"],
                            "incomplete_reps": ev["incomplete_reps"],
                            "avg_form_score": round(float(ev["avg_form_score"]), 1) if ev["avg_form_score"] is not None else None,
                            "duration_seconds": int(ev["duration_seconds"] or 0),
                            "recorded_at": w_dt.isoformat() if w_dt else None,
                        }
                    )

    summaries: List[Dict[str, Any]] = []
    for m in MUSCLE_GROUPS:
        mid = m["id"]
        st = stats[mid]
        scores = st.pop("_form_scores")
        st.pop("_seen_workouts")
        st["avg_form_score"] = round(sum(scores) / len(scores), 1) if scores else None
        history_by_muscle[mid].sort(key=lambda item: item["recorded_at"] or "", reverse=True)
        summaries.append(st)

    return summaries, history_by_muscle


def build_consistency(workouts: List[WorkoutHistory]) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    today = now.date()

    by_day: Dict[str, Dict[str, Any]] = {}
    for w in workouts:
        dt = _normalize_dt_utc(w.created_at)
        if not dt:
            continue
        day_str = dt.date().isoformat()
        bucket = by_day.setdefault(
            day_str, {"sessions": 0, "valid_reps": 0, "invalid_reps": 0, "duration_minutes": 0.0}
        )
        bucket["sessions"] += 1
        bucket["valid_reps"] += int(w.total_reps or 0)
        bucket["invalid_reps"] += int(w.invalid_reps or 0)
        bucket["duration_minutes"] += float(w.duration_seconds or 0) / 60.0

    weekly_series = []
    weekly_active_days = 0
    weekly_sessions = 0
    weekly_valid_reps = 0
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        ds = d.isoformat()
        b = by_day.get(ds, {"sessions": 0, "valid_reps": 0, "invalid_reps": 0, "duration_minutes": 0.0})
        if b["sessions"] > 0:
            weekly_active_days += 1
        weekly_sessions += b["sessions"]
        weekly_valid_reps += b["valid_reps"]
        weekly_series.append(
            {
                "date": ds,
                "label": d.strftime("%a"),
                "sessions": b["sessions"],
                "valid_reps": b["valid_reps"],
                "invalid_reps": b["invalid_reps"],
                "duration_minutes": round(b["duration_minutes"], 1),
            }
        )

    monthly_series = []
    monthly_active_days = 0
    monthly_sessions = 0
    monthly_valid_reps = 0
    for offset in range(29, -1, -1):
        d = today - timedelta(days=offset)
        ds = d.isoformat()
        b = by_day.get(ds, {"sessions": 0, "valid_reps": 0, "invalid_reps": 0, "duration_minutes": 0.0})
        if b["sessions"] > 0:
            monthly_active_days += 1
        monthly_sessions += b["sessions"]
        monthly_valid_reps += b["valid_reps"]
        monthly_series.append(
            {
                "date": ds,
                "label": d.strftime("%d %b"),
                "sessions": b["sessions"],
                "valid_reps": b["valid_reps"],
                "invalid_reps": b["invalid_reps"],
                "duration_minutes": round(b["duration_minutes"], 1),
            }
        )

    return {
        "weekly": {
            "active_days": weekly_active_days,
            "total_days": 7,
            "sessions": weekly_sessions,
            "valid_reps": weekly_valid_reps,
            "series": weekly_series,
        },
        "monthly": {
            "active_days": monthly_active_days,
            "total_days": 30,
            "sessions": monthly_sessions,
            "valid_reps": monthly_valid_reps,
            "series": monthly_series,
        },
    }


def build_weight_history(
    db: Session, user_id: int, measurements: List[BodyMeasurementLog]
) -> List[Dict[str, Any]]:
    """Merges real WeightLog records and BodyMeasurementLog weight entries by date (zero fabricated points)."""
    by_date: Dict[str, Dict[str, Any]] = {}

    weight_logs = (
        db.query(WeightLog)
        .filter(WeightLog.user_id == user_id)
        .order_by(WeightLog.date.asc())
        .all()
    )
    for wl in weight_logs:
        if wl.weight_kg is not None and wl.weight_kg > 0:
            by_date[wl.date] = {
                "date": wl.date,
                "weight_kg": round(float(wl.weight_kg), 2),
                "source": "weight_log",
            }

    for m in sorted(measurements, key=lambda x: (x.measured_date, x.id)):
        if m.weight_kg is not None and m.weight_kg > 0:
            by_date[m.measured_date] = {
                "date": m.measured_date,
                "weight_kg": round(float(m.weight_kg), 2),
                "source": "measurement_log",
            }

    return [by_date[k] for k in sorted(by_date.keys())]


def sync_user_profile_from_latest_measurement(db: Session, user: User, entry: BodyMeasurementLog) -> None:
    """Keeps WeightLog and User profile current only when the updated/created record is the latest."""
    if entry.weight_kg is not None and entry.weight_kg > 0:
        existing_wt = (
            db.query(WeightLog)
            .filter(WeightLog.user_id == user.id, WeightLog.date == entry.measured_date)
            .first()
        )
        if existing_wt:
            existing_wt.weight_kg = float(entry.weight_kg)
        else:
            db.add(WeightLog(user_id=user.id, date=entry.measured_date, weight_kg=float(entry.weight_kg)))

    latest_any = (
        db.query(BodyMeasurementLog)
        .filter(BodyMeasurementLog.user_id == user.id)
        .order_by(BodyMeasurementLog.measured_date.desc(), BodyMeasurementLog.id.desc())
        .first()
    )
    if latest_any and latest_any.id == entry.id:
        if entry.weight_kg is not None and entry.weight_kg > 0:
            user.weight = float(entry.weight_kg)
        if entry.height_cm is not None and entry.height_cm > 0:
            user.height = float(entry.height_cm)


def ensure_digital_twin_schema(engine) -> None:
    """
    Idempotently migrates legacy digital_twin_profiles and body_measurement_logs tables
    (e.g., older NOT NULL columns like body_preset, consent_given, recorded_date)
    while preserving all existing user records.
    """
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    dialect = engine.dialect.name

    with engine.begin() as conn:
        if "digital_twin_profiles" in tables:
            cols = {c["name"] for c in inspector.get_columns("digital_twin_profiles")}
            is_legacy = (
                "body_preset" in cols
                or "consent_given" in cols
                or "fitness_level" in cols
                or "body_type" not in cols
                or "preferred_view" not in cols
                or "show_muscle_highlights" not in cols
            )
            if is_legacy and dialect == "sqlite":
                conn.execute(
                    text(
                        """
                        CREATE TABLE IF NOT EXISTS digital_twin_profiles_new (
                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                            user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
                            avatar_gender VARCHAR NOT NULL DEFAULT 'male',
                            body_type VARCHAR NOT NULL DEFAULT 'athletic',
                            skin_tone VARCHAR NOT NULL DEFAULT '#d8a17d',
                            outfit_color VARCHAR NOT NULL DEFAULT '#1e293b',
                            preferred_view VARCHAR NOT NULL DEFAULT 'front',
                            show_muscle_highlights BOOLEAN NOT NULL DEFAULT 1,
                            updated_at DATETIME
                        )
                        """
                    )
                )
                body_expr = "body_type" if "body_type" in cols else ("body_preset" if "body_preset" in cols else "'athletic'")
                view_expr = "preferred_view" if "preferred_view" in cols else "'front'"
                hl_expr = "show_muscle_highlights" if "show_muscle_highlights" in cols else "1"
                gender_expr = "avatar_gender" if "avatar_gender" in cols else "'male'"
                skin_expr = "skin_tone" if "skin_tone" in cols else "'#d8a17d'"
                outfit_expr = "outfit_color" if "outfit_color" in cols else "'#1e293b'"
                upd_expr = "updated_at" if "updated_at" in cols else "NULL"

                conn.execute(
                    text(
                        f"""
                        INSERT OR REPLACE INTO digital_twin_profiles_new
                            (id, user_id, avatar_gender, body_type, skin_tone, outfit_color, preferred_view, show_muscle_highlights, updated_at)
                        SELECT
                            id,
                            user_id,
                            CASE WHEN lower(COALESCE({gender_expr}, 'male')) = 'female' THEN 'female' ELSE 'male' END,
                            CASE WHEN lower(COALESCE({body_expr}, 'athletic')) IN ('lean', 'athletic', 'muscular') THEN lower({body_expr}) ELSE 'athletic' END,
                            COALESCE(NULLIF({skin_expr}, ''), '#d8a17d'),
                            COALESCE({outfit_expr}, '#1e293b'),
                            CASE WHEN lower(COALESCE({view_expr}, 'front')) IN ('front', 'back', 'left', 'right') THEN lower({view_expr}) ELSE 'front' END,
                            COALESCE({hl_expr}, 1),
                            {upd_expr}
                        FROM digital_twin_profiles
                        """
                    )
                )
                conn.execute(text("DROP TABLE digital_twin_profiles"))
                conn.execute(text("ALTER TABLE digital_twin_profiles_new RENAME TO digital_twin_profiles"))
                conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_digital_twin_profiles_user_id ON digital_twin_profiles (user_id)"))
            elif is_legacy:
                if "body_type" not in cols:
                    conn.execute(text("ALTER TABLE digital_twin_profiles ADD COLUMN body_type VARCHAR(32) NOT NULL DEFAULT 'athletic'"))
                if "preferred_view" not in cols:
                    conn.execute(text("ALTER TABLE digital_twin_profiles ADD COLUMN preferred_view VARCHAR(16) NOT NULL DEFAULT 'front'"))
                if "show_muscle_highlights" not in cols:
                    conn.execute(text("ALTER TABLE digital_twin_profiles ADD COLUMN show_muscle_highlights BOOLEAN NOT NULL DEFAULT 1"))

        if "body_measurement_logs" in tables:
            cols = {c["name"] for c in inspector.get_columns("body_measurement_logs")}
            is_legacy = (
                "recorded_date" in cols
                or "measured_date" not in cols
                or "shoulder_cm" not in cols
            )
            if is_legacy and dialect == "sqlite":
                conn.execute(
                    text(
                        """
                        CREATE TABLE IF NOT EXISTS body_measurement_logs_new (
                            id INTEGER PRIMARY KEY AUTOINCREMENT,
                            user_id INTEGER NOT NULL REFERENCES users(id),
                            measured_date VARCHAR NOT NULL,
                            height_cm FLOAT,
                            weight_kg FLOAT,
                            chest_cm FLOAT,
                            waist_cm FLOAT,
                            hip_cm FLOAT,
                            arm_cm FLOAT,
                            thigh_cm FLOAT,
                            shoulder_cm FLOAT,
                            notes TEXT DEFAULT '',
                            created_at DATETIME,
                            updated_at DATETIME
                        )
                        """
                    )
                )
                date_expr = "measured_date" if "measured_date" in cols else ("recorded_date" if "recorded_date" in cols else "date('now')")
                shoulder_expr = "shoulder_cm" if "shoulder_cm" in cols else ("shoulders_cm" if "shoulders_cm" in cols else "NULL")
                notes_expr = "COALESCE(notes, '')" if "notes" in cols else "''"
                created_expr = "created_at" if "created_at" in cols else "NULL"
                updated_expr = "updated_at" if "updated_at" in cols else "NULL"
                col_or_null = lambda name: name if name in cols else "NULL"

                conn.execute(
                    text(
                        f"""
                        INSERT INTO body_measurement_logs_new
                            (id, user_id, measured_date, height_cm, weight_kg, chest_cm, waist_cm, hip_cm, arm_cm, thigh_cm, shoulder_cm, notes, created_at, updated_at)
                        SELECT
                            id,
                            user_id,
                            COALESCE(NULLIF({date_expr}, ''), date('now')),
                            {col_or_null('height_cm')},
                            {col_or_null('weight_kg')},
                            {col_or_null('chest_cm')},
                            {col_or_null('waist_cm')},
                            {col_or_null('hip_cm')},
                            {col_or_null('arm_cm')},
                            {col_or_null('thigh_cm')},
                            {shoulder_expr},
                            {notes_expr},
                            {created_expr},
                            {updated_expr}
                        FROM body_measurement_logs
                        """
                    )
                )
                conn.execute(text("DROP TABLE body_measurement_logs"))
                conn.execute(text("ALTER TABLE body_measurement_logs_new RENAME TO body_measurement_logs"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_body_measurement_logs_user_id ON body_measurement_logs (user_id)"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_body_measurement_logs_measured_date ON body_measurement_logs (measured_date)"))
            elif is_legacy:
                if "measured_date" not in cols:
                    conn.execute(text("ALTER TABLE body_measurement_logs ADD COLUMN measured_date VARCHAR(16)"))
                    if "recorded_date" in cols:
                        conn.execute(text("UPDATE body_measurement_logs SET measured_date = recorded_date WHERE measured_date IS NULL"))
                if "shoulder_cm" not in cols:
                    conn.execute(text("ALTER TABLE body_measurement_logs ADD COLUMN shoulder_cm FLOAT"))


def get_digital_twin_dashboard(db: Session, user: User, window_days: int = 30) -> Dict[str, Any]:
    window_days = max(7, min(365, int(window_days)))
    prefs = get_or_create_preferences(db, user)

    measurements = (
        db.query(BodyMeasurementLog)
        .filter(BodyMeasurementLog.user_id == user.id)
        .order_by(BodyMeasurementLog.measured_date.desc(), BodyMeasurementLog.id.desc())
        .all()
    )
    latest = measurements[0] if measurements else None
    previous = measurements[1] if len(measurements) > 1 else None

    effective_height = (
        float(latest.height_cm)
        if latest and latest.height_cm is not None and latest.height_cm > 0
        else (float(user.height) if user.height and user.height > 0 else None)
    )
    effective_weight = (
        float(latest.weight_kg)
        if latest and latest.weight_kg is not None and latest.weight_kg > 0
        else (float(user.weight) if user.weight and user.weight > 0 else None)
    )

    bmi = compute_bmi_dict(effective_height, effective_weight)
    deltas = compute_measurement_deltas(latest, previous)
    proportion_scales, scale_basis = compute_proportion_scales(prefs.avatar_gender, effective_height, latest)

    workouts = (
        db.query(WorkoutHistory)
        .filter(WorkoutHistory.user_id == user.id)
        .order_by(WorkoutHistory.created_at.desc())
        .all()
    )
    muscles, _ = build_muscle_analytics(workouts, window_days=window_days)
    consistency = build_consistency(workouts)
    weight_history = build_weight_history(db, user.id, measurements)

    return {
        "window_days": window_days,
        "preferences": prefs,
        "profile_snapshot": {
            "full_name": user.full_name,
            "gender": user.gender,
            "age": user.age,
            "fitness_goal": user.fitness_goal,
            "height_cm": effective_height,
            "weight_kg": effective_weight,
            "target_weight_kg": user.target_weight,
            "height_source": "measurement_log" if (latest and latest.height_cm is not None) else "user_profile",
            "weight_source": "measurement_log" if (latest and latest.weight_kg is not None) else "user_profile",
        },
        "bmi": bmi,
        "latest_measurements": latest,
        "previous_measurements": previous,
        "measurement_deltas": deltas,
        "measurement_history": list(reversed(measurements)),  # chronological for charts
        "weight_history": weight_history,
        "proportion_scales": proportion_scales,
        "proportion_scale_basis": scale_basis,
        "muscles": muscles,
        "consistency": consistency,
        "disclaimers": _STANDARD_DISCLAIMERS,
    }
