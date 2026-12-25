import os
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from typing import List, Optional
from app.db.session import get_db
from app.models.user import User
from app.models.workout import WorkoutHistory, ExerciseDefinition, WorkoutPlanTemplate, WorkoutDayCompletion
from app.models.progress import DailyLog, HealthMetricLog
from app.models.diet import FoodItem
from app.schemas.schemas import WorkoutLogCreate, WorkoutHistoryOut
from app.core.deps import get_current_user, require_admin
from app.services.workout_catalog import (
    AI_SUPPORTED_EXERCISES,
    build_personalized_program,
    _build_exercise_entry,
)
from app.services.diet_engine import (
    normalize_goal,
    compute_nutrition_targets,
    generate_weekly_plan_for_user,
    get_monday_of_week,
    today_local_str,
    serialize_planned_meal,
)

router = APIRouter(prefix="/workouts", tags=["Workouts"])

EX_UPLOAD_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "exercises"))


class GoalSwitchRequest(BaseModel):
    fitness_goal: str
    sync_diet: bool = True
    fitness_experience: Optional[str] = None
    available_equipment: Optional[str] = None
    workout_duration_min: Optional[int] = Field(None, ge=15, le=120)


class AdminExerciseUpsert(BaseModel):
    name: str
    goal_categories: List[str] = ["General Fitness"]
    difficulty: str = "Beginner"
    equipment: str = "Bodyweight"
    target_muscles: str = "Full Body"
    default_sets: int = Field(3, ge=1, le=10)
    default_reps: int = Field(12, ge=1, le=100)
    default_rest: str = "45s"
    instructions: str = ""
    mistakes: str = ""
    image_url: str = ""


class AdminWorkoutPlanUpsert(BaseModel):
    id: Optional[str] = None
    goal: str
    name: str
    difficulty: str = "Intermediate"
    duration: str = "35 min"
    duration_seconds: int = 2100
    equipment: str = "Bodyweight / Dumbbells"
    target_muscles: List[str] = ["Full Body"]
    description: str = ""
    objective: str = ""
    weekly_schedule: List[dict] = []
    exercise_names: List[str] = []


def _plan_to_dict(plan: WorkoutPlanTemplate, ex_map: dict) -> dict:
    exs = []
    for item in (plan.exercises or []):
        if isinstance(item, dict):
            name = item.get("name", "")
            ex_def = ex_map.get(name)
            entry = dict(item)
            entry["ai_supported"] = name in AI_SUPPORTED_EXERCISES or bool(ex_def and ex_def.ai_supported)
            entry["image_url"] = entry.get("image_url") or (ex_def.image_url if ex_def else "")
            exs.append(entry)
        else:
            name = str(item)
            exs.append(_build_exercise_entry(ex_map.get(name), name))

    return {
        "id": plan.id,
        "goal": plan.goal,
        "name": plan.name,
        "difficulty": plan.difficulty,
        "duration": plan.duration,
        "duration_seconds": plan.duration_seconds,
        "exercise_count": len(exs),
        "estimated_calories": 420 if plan.goal in ("Weight Loss", "Muscle Building") else (380 if plan.goal == "Weight Gain" else 280),
        "equipment": plan.equipment,
        "target_muscles": plan.target_muscles or [],
        "description": plan.description,
        "objective": plan.objective,
        "weekly_schedule": plan.weekly_schedule or [],
        "exercises": exs,
    }


@router.get("", response_model=List[dict])
def get_workouts(goal: Optional[str] = None, db: Session = Depends(get_db)):
    ex_map = {e.name: e for e in db.query(ExerciseDefinition).all()}
    q = db.query(WorkoutPlanTemplate).filter(WorkoutPlanTemplate.is_active == True)
    plans = q.all()
    items = [_plan_to_dict(p, ex_map) for p in plans]
    if goal and goal.lower() != "all":
        norm = normalize_goal(goal) if goal.lower() in ("weight gain", "weight loss", "muscle building", "general fitness", "general workout") else goal
        items = [w for w in items if w["goal"].lower() == norm.lower()]
    return items


@router.get("/program/personalized", response_model=dict)
def get_personalized_program(
    goal: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    program = build_personalized_program(db, current_user, override_goal=goal)
    target_goal = program["goal"]

    # Synchronized Diet & Pre/Post Workout Meal Context
    targets = compute_nutrition_targets(current_user)
    today_str = today_local_str()
    plan, planned_meals = generate_weekly_plan_for_user(db, current_user, get_monday_of_week(today_str), force_regenerate=False)
    food_map = {f.id: f for f in db.query(FoodItem).all()}
    today_meals = [
        serialize_planned_meal(pm, food_map[pm.food_id], set())
        for pm in planned_meals
        if pm.date == today_str and pm.food_id in food_map
    ]

    pre_post_meals = [
        m for m in today_meals
        if m["meal_slot"] in ("Pre-Workout", "Post-Workout", "Evening", "Mid-Morning")
    ] or today_meals[:2]

    return {
        "program": program,
        "nutrition_sync": {
            "user_fitness_goal": normalize_goal(current_user.fitness_goal),
            "diet_plan_goal": plan.fitness_goal if plan else targets["goal"],
            "goal_matches_diet": (plan.fitness_goal == target_goal) if plan else False,
            "daily_calories": targets["daily_calories"],
            "protein_g": targets["protein_g"],
            "carbs_g": targets["carbs_g"],
            "fats_g": targets["fats_g"],
            "strategy_summary": targets["strategy_summary"],
            "pre_post_recommendations": pre_post_meals,
            "today_meals_count": len(today_meals),
        },
        "user_settings": {
            "fitness_goal": normalize_goal(current_user.fitness_goal),
            "fitness_experience": current_user.fitness_experience or "Intermediate",
            "available_equipment": current_user.available_equipment or "Dumbbells",
            "workout_duration_min": int(current_user.workout_duration_min or 35),
            "is_admin": bool(getattr(current_user, "is_admin", False)),
        },
    }


@router.post("/goal/switch", response_model=dict)
def switch_fitness_goal(
    data: GoalSwitchRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    new_goal = normalize_goal(data.fitness_goal)
    current_user.fitness_goal = new_goal
    if data.fitness_experience:
        current_user.fitness_experience = data.fitness_experience
    if data.available_equipment:
        current_user.available_equipment = data.available_equipment
    if data.workout_duration_min is not None:
        current_user.workout_duration_min = data.workout_duration_min

    # Preserve ALL WorkoutHistory, MealConsumptionLog, WaterLog, WeightLog!
    diet_synced = False
    if data.sync_diet:
        targets = compute_nutrition_targets(current_user)
        current_user.calorie_target = targets["daily_calories"]
        current_user.water_target = targets["recommended_water_ml"]
        generate_weekly_plan_for_user(db, current_user, get_monday_of_week(), force_regenerate=True)
        diet_synced = True

    db.commit()
    db.refresh(current_user)
    return {
        "status": "updated",
        "fitness_goal": new_goal,
        "diet_synced": diet_synced,
        "history_preserved": True,
    }


@router.get("/admin/exercises")
def admin_list_exercises(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    exs = db.query(ExerciseDefinition).order_by(ExerciseDefinition.name.asc()).all()
    return {
        "exercises": [
            {
                "id": e.id,
                "name": e.name,
                "goal_categories": e.goal_categories or [],
                "difficulty": e.difficulty,
                "equipment": e.equipment,
                "target_muscles": e.target_muscles,
                "default_sets": e.default_sets,
                "default_reps": e.default_reps,
                "default_rest": e.default_rest,
                "instructions": e.instructions,
                "mistakes": e.mistakes,
                "ai_supported": bool(e.ai_supported),
                "image_url": e.image_url or "",
            }
            for e in exs
        ]
    }


@router.post("/admin/exercises/upload")
async def admin_upload_exercise_image(
    file: UploadFile = File(...),
    admin_user: User = Depends(require_admin),
):
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"):
        raise HTTPException(status_code=400, detail="Only .jpg, .jpeg, .png, or .webp images are allowed")
    os.makedirs(EX_UPLOAD_DIR, exist_ok=True)
    safe_name = f"ex_{uuid.uuid4().hex[:12]}{ext}"
    dest = os.path.join(EX_UPLOAD_DIR, safe_name)
    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image size must be under 5 MB")
    with open(dest, "wb") as f:
        f.write(content)
    return {"image_url": f"/uploads/exercises/{safe_name}"}


@router.post("/admin/exercises")
def admin_create_exercise(
    data: AdminExerciseUpsert,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    existing = db.query(ExerciseDefinition).filter(ExerciseDefinition.name == data.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="An exercise with this name already exists")
    is_ai = data.name in AI_SUPPORTED_EXERCISES
    ex = ExerciseDefinition(
        **data.model_dump(),
        ai_supported=is_ai,
        ai_exercise_key=data.name if is_ai else None,
    )
    db.add(ex)
    db.commit()
    db.refresh(ex)
    return {"id": ex.id, "name": ex.name, "ai_supported": ex.ai_supported}


@router.put("/admin/exercises/{ex_id}")
def admin_update_exercise(
    ex_id: int,
    data: AdminExerciseUpsert,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    ex = db.query(ExerciseDefinition).filter(ExerciseDefinition.id == ex_id).first()
    if not ex:
        raise HTTPException(status_code=404, detail="Exercise not found")
    for k, v in data.model_dump().items():
        setattr(ex, k, v)
    ex.ai_supported = ex.name in AI_SUPPORTED_EXERCISES
    ex.ai_exercise_key = ex.name if ex.ai_supported else None
    db.commit()
    db.refresh(ex)
    return {"id": ex.id, "name": ex.name, "ai_supported": ex.ai_supported}


@router.delete("/admin/exercises/{ex_id}")
def admin_delete_exercise(
    ex_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    ex = db.query(ExerciseDefinition).filter(ExerciseDefinition.id == ex_id).first()
    if not ex:
        raise HTTPException(status_code=404, detail="Exercise not found")
    db.delete(ex)
    db.commit()
    return {"status": "deleted", "id": ex_id}


@router.get("/admin/plans")
def admin_list_workout_plans(
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    ex_map = {e.name: e for e in db.query(ExerciseDefinition).all()}
    plans = db.query(WorkoutPlanTemplate).all()
    return {"plans": [_plan_to_dict(p, ex_map) for p in plans]}


@router.post("/admin/plans")
def admin_upsert_workout_plan(
    data: AdminWorkoutPlanUpsert,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    ex_map = {e.name: e for e in db.query(ExerciseDefinition).all()}
    detailed = [_build_exercise_entry(ex_map.get(n), n) for n in data.exercise_names]
    plan_id = data.id or f"custom-{uuid.uuid4().hex[:6]}"
    plan = db.query(WorkoutPlanTemplate).filter(WorkoutPlanTemplate.id == plan_id).first()
    if plan:
        plan.goal = normalize_goal(data.goal)
        plan.name = data.name
        plan.difficulty = data.difficulty
        plan.duration = data.duration
        plan.duration_seconds = data.duration_seconds
        plan.equipment = data.equipment
        plan.target_muscles = data.target_muscles
        plan.description = data.description
        plan.objective = data.objective
        plan.weekly_schedule = data.weekly_schedule
        plan.exercises = detailed
    else:
        plan = WorkoutPlanTemplate(
            id=plan_id,
            goal=normalize_goal(data.goal),
            name=data.name,
            difficulty=data.difficulty,
            duration=data.duration,
            duration_seconds=data.duration_seconds,
            equipment=data.equipment,
            target_muscles=data.target_muscles,
            description=data.description,
            objective=data.objective,
            weekly_schedule=data.weekly_schedule,
            exercises=detailed,
            is_active=True,
        )
        db.add(plan)
    db.commit()
    db.refresh(plan)
    return _plan_to_dict(plan, ex_map)


class ScheduleCompleteRequest(BaseModel):
    date: str
    day_of_week: str
    workout_plan_id: str
    workout_focus: str = ""
    completed: bool = True
    workout_history_id: Optional[int] = None
    notes: Optional[str] = None


@router.post("/schedule/complete", response_model=dict)
def toggle_schedule_day_completion(
    data: ScheduleCompleteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = (
        db.query(WorkoutDayCompletion)
        .filter(
            WorkoutDayCompletion.user_id == current_user.id,
            WorkoutDayCompletion.date == data.date,
        )
        .first()
    )
    if existing:
        existing.completed = data.completed
        existing.day_of_week = data.day_of_week
        existing.workout_plan_id = data.workout_plan_id
        existing.workout_focus = data.workout_focus
        existing.workout_history_id = data.workout_history_id
        existing.notes = (data.notes or "").strip()[:255] or None
    else:
        existing = WorkoutDayCompletion(
            user_id=current_user.id,
            date=data.date,
            day_of_week=data.day_of_week,
            workout_plan_id=data.workout_plan_id,
            workout_focus=data.workout_focus,
            completed=data.completed,
            workout_history_id=data.workout_history_id,
            notes=(data.notes or "").strip()[:255] or None,
        )
        db.add(existing)
        if data.completed:
            current_user.xp = int(current_user.xp or 0) + 20
    db.commit()
    db.refresh(existing)
    return {
        "id": existing.id,
        "date": existing.date,
        "day_of_week": existing.day_of_week,
        "completed": existing.completed,
    }


@router.get("/history", response_model=dict)
def get_workout_history(
    days: int = 30,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    from datetime import datetime, timedelta, timezone
    clamped = max(1, min(180, days))
    cutoff = datetime.now(timezone.utc) - timedelta(days=clamped)
    rows = (
        db.query(WorkoutHistory)
        .filter(WorkoutHistory.user_id == current_user.id)
        .order_by(WorkoutHistory.created_at.desc())
        .limit(100)
        .all()
    )
    filtered = []
    for r in rows:
        dt = r.created_at
        if dt and dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        if not dt or dt >= cutoff:
            filtered.append(
                {
                    "id": r.id,
                    "workout_name": r.workout_name,
                    "goal": r.goal,
                    "duration_seconds": r.duration_seconds,
                    "total_reps": r.total_reps,
                    "invalid_reps": r.invalid_reps,
                    "incomplete_reps": r.incomplete_reps,
                    "avg_form_score": r.avg_form_score,
                    "calories_burned": r.calories_burned,
                    "created_at": dt.isoformat() if dt else None,
                }
            )
    total_reps = sum(x["total_reps"] for x in filtered)
    total_kcal = sum(x["calories_burned"] for x in filtered)
    avg_form = round(sum(x["avg_form_score"] for x in filtered) / len(filtered), 1) if filtered else None
    return {
        "days": clamped,
        "count": len(filtered),
        "total_reps": total_reps,
        "total_calories_burned": total_kcal,
        "avg_form_score": avg_form,
        "sessions": filtered,
    }


@router.get("/{workout_id}", response_model=dict)
def get_workout_by_id(workout_id: str, db: Session = Depends(get_db)):
    alias_map = {"cardio-1": "sports-1", "stretch-1": "yoga-1"}
    resolved_id = alias_map.get(workout_id, workout_id)
    ex_map = {e.name: e for e in db.query(ExerciseDefinition).all()}
    plan = db.query(WorkoutPlanTemplate).filter(WorkoutPlanTemplate.id == resolved_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Workout not found")
    return _plan_to_dict(plan, ex_map)


@router.post("/log", response_model=WorkoutHistoryOut)
def log_workout(data: WorkoutLogCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    from datetime import datetime, timedelta, timezone
    duration_sec = max(0, min(86400, int(data.duration_seconds or 0)))
    total_reps = max(0, min(5000, int(data.total_reps or 0)))
    invalid_reps = max(0, min(5000, int(data.invalid_reps or 0)))
    incomplete_reps = max(0, min(5000, int(data.incomplete_reps or 0)))
    form_score = max(0.0, min(100.0, float(data.avg_form_score or 0.0)))
    kcal = max(0, min(5000, int(data.calories_burned or 0)))

    new_log = WorkoutHistory(
        user_id=current_user.id,
        workout_name=data.workout_name,
        goal=data.goal,
        duration_seconds=duration_sec,
        total_reps=total_reps,
        invalid_reps=invalid_reps,
        incomplete_reps=incomplete_reps,
        avg_form_score=form_score,
        calories_burned=kcal,
        rep_history=data.rep_history or [],
        completed_sets=1,
        avg_rep_speed_ms=0.0,
        rest_duration_seconds=45,
    )
    db.add(new_log)

    # Sync DailyLog & HealthMetricLog so Calories Burned flows cleanly across Dashboard & Progress
    ist = timezone(timedelta(hours=5, minutes=30))
    today_str = datetime.now(ist).strftime("%Y-%m-%d")
    dl = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
    if dl:
        dl.calories_burned = int(dl.calories_burned or 0) + kcal
    else:
        db.add(DailyLog(user_id=current_user.id, date=today_str, calories_burned=kcal))

    if kcal > 0:
        db.add(
            HealthMetricLog(
                user_id=current_user.id,
                metric_type="calories_burned",
                value=float(kcal),
                unit="kcal",
                date=today_str,
                provenance="estimated",
                source_name="AI Workout Tracker",
                notes=f"{data.workout_name} ({total_reps} reps)",
            )
        )

    # Update user XP and compute consecutive-day streak cleanly
    current_user.xp = int(current_user.xp or 0) + int(total_reps * 2 + form_score * 0.5)
    current_user.calories_burned = int(current_user.calories_burned or 0) + kcal

    past_workouts = (
        db.query(WorkoutHistory.created_at)
        .filter(WorkoutHistory.user_id == current_user.id)
        .order_by(WorkoutHistory.created_at.desc())
        .limit(60)
        .all()
    )
    active_dates = {today_str}
    for (created,) in past_workouts:
        if created:
            dt = created if created.tzinfo else created.replace(tzinfo=timezone.utc)
            active_dates.add(dt.astimezone(ist).strftime("%Y-%m-%d"))
    streak = 0
    cursor = datetime.now(ist).date()
    while cursor.isoformat() in active_dates:
        streak += 1
        cursor -= timedelta(days=1)
    current_user.streak = max(1, streak)

    db.commit()
    db.refresh(new_log)
    db.refresh(current_user)
    return new_log
