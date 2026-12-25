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


class HealthMetricLog(Base):
    """Stores time-series health & wearable metrics with explicit provenance."""
    __tablename__ = "health_metric_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    metric_type = Column(String(40), index=True, nullable=False)  # heart_rate | spo2 | sleep | steps | water | calories_burned | calories_consumed
    value = Column(Float, nullable=False)
    unit = Column(String(24), nullable=False)  # bpm | % | hrs | steps | ml | kcal
    date = Column(String(16), index=True, nullable=False)  # YYYY-MM-DD
    provenance = Column(String(24), nullable=False, default="manual")  # live | synchronized | manual | estimated
    source_name = Column(String(80), nullable=False, default="Manual Entry")
    notes = Column(String(255), nullable=True)
    recorded_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
