from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from datetime import datetime, timezone
from app.db.session import Base

class DailyLog(Base):
    __tablename__ = "daily_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    date = Column(String, nullable=False)  # YYYY-MM-DD
    weight = Column(Float, nullable=True)
    water_ml = Column(Integer, default=0)
    sleep_hrs = Column(Float, default=0.0)
    calories_consumed = Column(Integer, default=0)
    calories_burned = Column(Integer, default=0)
    sleep_source = Column(String, default="manual")
    calories_source = Column(String, default="manual")
    wearable_sleep_hrs = Column(Float, default=0.0)
    wearable_active_calories = Column(Integer, default=0)
    steps = Column(Integer, default=0)
    steps_source = Column(String, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

class UserAchievement(Base):
    __tablename__ = "user_achievements"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    achievement_key = Column(String, nullable=False)
    title = Column(String, nullable=False)
    description = Column(String, nullable=False)
    icon_name = Column(String, default="Trophy")
    unlocked_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
