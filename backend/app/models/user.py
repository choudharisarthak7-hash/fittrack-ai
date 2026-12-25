from sqlalchemy import Column, Integer, String, Float, DateTime, Boolean, JSON
from datetime import datetime, timezone
from app.db.session import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String, nullable=False)
    age = Column(Integer, nullable=False)
    gender = Column(String, nullable=False)
    height = Column(Float, nullable=False)  # in cm
    weight = Column(Float, nullable=False)  # in kg
    target_weight = Column(Float, nullable=True)  # in kg
    fitness_goal = Column(String, nullable=False)  # Weight Gain, Weight Loss, Muscle Building, General Fitness
    is_admin = Column(Boolean, default=False)
    intro_completed = Column(Boolean, default=False)

    # Nutrition & Lifestyle Profile
    activity_level = Column(String, default="Moderate")  # Sedentary, Light, Moderate, Active, Athlete
    diet_preference = Column(String, default="Both")  # Veg, Non-Veg, Eggetarian, Vegan, Both
    allergies = Column(JSON, default=list)  # e.g. ["Dairy", "Peanuts"]
    dietary_restrictions = Column(String, default="")
    workout_schedule = Column(String, default="Morning")  # Morning, Afternoon, Evening, Rest Day
    fitness_experience = Column(String, default="Intermediate")  # Beginner, Intermediate, Advanced
    available_equipment = Column(String, default="Dumbbells")  # Bodyweight, Dumbbells, Full Gym
    workout_duration_min = Column(Integer, default=35)
    budget_level = Column(String, default="Moderate")  # Budget, Moderate, Flexible
    preferred_cuisine = Column(String, default="All")  # All, Maharashtrian, Indian, Global
    
    # Dynamic Gamification & Tracking
    xp = Column(Integer, default=150)
    streak = Column(Integer, default=3)
    water_ml = Column(Integer, default=1750)  # Daily water logged in ml
    water_target = Column(Integer, default=3000)
    sleep_hrs = Column(Float, default=7.5)     # Daily sleep logged
    sleep_target = Column(Float, default=8.0)
    calories_burned = Column(Integer, default=420)
    calorie_target = Column(Integer, default=2400)
    
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
