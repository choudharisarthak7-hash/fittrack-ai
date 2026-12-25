from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, JSON
from datetime import datetime, timezone
from app.db.session import Base


def _utcnow_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class WorkoutHistory(Base):
    __tablename__ = "workout_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    workout_name = Column(String, nullable=False)
    goal = Column(String, nullable=False)
    duration_seconds = Column(Integer, nullable=False)
    total_reps = Column(Integer, nullable=False)
    invalid_reps = Column(Integer, nullable=False, default=0)
    incomplete_reps = Column(Integer, nullable=False, default=0)
    avg_form_score = Column(Float, nullable=False)
    calories_burned = Column(Integer, nullable=False)
    rep_history = Column(JSON, nullable=False, default=list)
    exercise_key = Column(String, nullable=True)
    completed_sets = Column(Integer, nullable=False, default=1)
    avg_rep_speed_ms = Column(Float, nullable=False, default=0.0)
    rest_duration_seconds = Column(Integer, nullable=False, default=45)
    fatigue_level = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class ExerciseDefinition(Base):
    __tablename__ = "exercise_definitions"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True, nullable=False)
    goal_categories = Column(JSON, nullable=False, default=list)
    difficulty = Column(String, nullable=False, default="Beginner")  # Beginner, Intermediate, Advanced
    equipment = Column(String, nullable=False, default="Bodyweight")
    target_muscles = Column(String, nullable=False, default="Full Body")
    default_sets = Column(Integer, nullable=False, default=3)
    default_reps = Column(Integer, nullable=False, default=12)
    default_rest = Column(String, nullable=False, default="45s")
    instructions = Column(Text, nullable=False, default="")
    mistakes = Column(Text, nullable=False, default="")
    ai_supported = Column(Boolean, default=False)
    ai_exercise_key = Column(String, nullable=True)
    image_url = Column(String, default="")
    created_at = Column(DateTime, default=_utcnow_naive)
    updated_at = Column(DateTime, default=_utcnow_naive, onupdate=_utcnow_naive)


class WorkoutPlanTemplate(Base):
    __tablename__ = "workout_plan_templates"

    id = Column(String, primary_key=True, index=True)  # e.g. wg-1, wl-1, mb-1, gen-1
    goal = Column(String, nullable=False, index=True)  # Weight Gain, Weight Loss, Muscle Building, General Fitness
    name = Column(String, nullable=False)
    difficulty = Column(String, nullable=False, default="Intermediate")
    duration = Column(String, nullable=False, default="35 min")
    duration_seconds = Column(Integer, nullable=False, default=2100)
    equipment = Column(String, nullable=False, default="Bodyweight / Dumbbells")
    target_muscles = Column(JSON, nullable=False, default=list)
    description = Column(Text, nullable=False, default="")
    objective = Column(Text, nullable=False, default="")
    weekly_schedule = Column(JSON, nullable=False, default=list)
    exercises = Column(JSON, nullable=False, default=list)
    is_active = Column(Boolean, default=True)
    updated_at = Column(DateTime, default=_utcnow_naive, onupdate=_utcnow_naive)


class WorkoutDayCompletion(Base):
    """Persists daily completion of scheduled workouts per user."""
    __tablename__ = "workout_day_completions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    date = Column(String(16), index=True, nullable=False)  # YYYY-MM-DD
    day_of_week = Column(String(20), nullable=False)  # Monday..Sunday
    workout_plan_id = Column(String(64), nullable=False)
    workout_focus = Column(String(160), nullable=False, default="")
    completed = Column(Boolean, nullable=False, default=True)
    workout_history_id = Column(Integer, ForeignKey("workout_history.id", ondelete="SET NULL"), nullable=True)
    notes = Column(String(255), nullable=True)
    completed_at = Column(DateTime, default=_utcnow_naive)
