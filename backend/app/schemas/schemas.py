from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime

class UserRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    confirm_password: str
    age: int
    gender: str
    height: float
    weight: float
    fitness_goal: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    age: int
    gender: str
    height: float
    weight: float
    fitness_goal: str
    xp: int
    streak: int
    water_ml: int
    water_target: int
    sleep_hrs: float
    sleep_target: float
    calories_burned: int
    calorie_target: int
    bmi: float
    bmi_category: str
    created_at: datetime

    class Config:
        from_attributes = True

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    age: Optional[int] = None
    height: Optional[float] = None
    weight: Optional[float] = None
    fitness_goal: Optional[str] = None
    water_target: Optional[int] = None
    sleep_target: Optional[float] = None
    calorie_target: Optional[int] = None

class WaterLogCreate(BaseModel):
    amount_ml: int

class SleepLogCreate(BaseModel):
    hours: float

class CalorieLogCreate(BaseModel):
    calories: int
    type: str  # consumed or burned

class WorkoutLogCreate(BaseModel):
    workout_name: str
    goal: str
    duration_seconds: int
    total_reps: int
    avg_form_score: float
    calories_burned: int

class WorkoutHistoryOut(BaseModel):
    id: int
    user_id: int
    workout_name: str
    goal: str
    duration_seconds: int
    total_reps: int
    avg_form_score: float
    calories_burned: int
    created_at: datetime

    class Config:
        from_attributes = True

class DashboardSummaryOut(BaseModel):
    user: UserOut
    bmi: float
    bmi_category: str
    today_workout_name: str
    today_workout_duration: str
    weekly_progress: List[dict]
    recent_workouts: List[WorkoutHistoryOut]
    ai_recommendations: List[str]
