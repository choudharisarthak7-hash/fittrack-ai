from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from datetime import datetime, timezone
from app.db.session import Base

class WorkoutHistory(Base):
    __tablename__ = "workout_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    workout_name = Column(String, nullable=False)
    goal = Column(String, nullable=False)
    duration_seconds = Column(Integer, nullable=False)
    total_reps = Column(Integer, nullable=False)
    avg_form_score = Column(Float, nullable=False)
    calories_burned = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
