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
    target_weight: Optional[float] = None
    activity_level: Optional[str] = "Moderate"
    diet_preference: Optional[str] = "Both"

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
    target_weight: Optional[float] = None
    fitness_goal: str
    is_admin: bool = False
    intro_completed: bool = False
    activity_level: str = "Moderate"
    diet_preference: str = "Both"
    allergies: List[str] = []
    dietary_restrictions: str = ""
    workout_schedule: str = "Morning"
    fitness_experience: str = "Intermediate"
    available_equipment: str = "Dumbbells"
    workout_duration_min: int = 35
    budget_level: str = "Moderate"
    preferred_cuisine: str = "All"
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
    target_weight: Optional[float] = None
    fitness_goal: Optional[str] = None
    activity_level: Optional[str] = None
    diet_preference: Optional[str] = None
    allergies: Optional[List[str]] = None
    dietary_restrictions: Optional[str] = None
    workout_schedule: Optional[str] = None
    fitness_experience: Optional[str] = None
    available_equipment: Optional[str] = None
    workout_duration_min: Optional[int] = None
    budget_level: Optional[str] = None
    preferred_cuisine: Optional[str] = None
    water_target: Optional[int] = None
    sleep_target: Optional[float] = None
    calorie_target: Optional[int] = None
    intro_completed: Optional[bool] = None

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
    invalid_reps: int = 0
    incomplete_reps: int = 0
    avg_form_score: float
    calories_burned: int
    rep_history: List[dict] = []

class WorkoutHistoryOut(BaseModel):
    id: int
    user_id: int
    workout_name: str
    goal: str
    duration_seconds: int
    total_reps: int
    invalid_reps: int = 0
    incomplete_reps: int = 0
    avg_form_score: float
    calories_burned: int
    rep_history: Optional[List[dict]] = []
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
