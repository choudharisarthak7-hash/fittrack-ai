from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from app.db.session import get_db
from app.models.user import User
from app.models.diet import WeightLog
from app.schemas.schemas import UserUpdate, UserOut
from app.core.deps import get_current_user
from app.routers.auth import calculate_bmi_info

router = APIRouter(prefix="/user", tags=["User Profile"])

@router.put("/profile", response_model=UserOut)
def update_profile(data: UserUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if data.full_name is not None:
        current_user.full_name = data.full_name
    if data.age is not None:
        current_user.age = data.age
    if data.height is not None:
        current_user.height = data.height
    if data.weight is not None:
        current_user.weight = data.weight
        today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        existing_wt = (
            db.query(WeightLog)
            .filter(WeightLog.user_id == current_user.id, WeightLog.date == today_str)
            .first()
        )
        if existing_wt:
            existing_wt.weight_kg = data.weight
        else:
            db.add(WeightLog(user_id=current_user.id, date=today_str, weight_kg=data.weight))
    if data.target_weight is not None:
        current_user.target_weight = data.target_weight
    if data.fitness_goal is not None:
        current_user.fitness_goal = data.fitness_goal
    if data.activity_level is not None:
        current_user.activity_level = data.activity_level
    if data.diet_preference is not None:
        current_user.diet_preference = data.diet_preference
    if data.allergies is not None:
        current_user.allergies = data.allergies
    if data.dietary_restrictions is not None:
        current_user.dietary_restrictions = data.dietary_restrictions
    if data.workout_schedule is not None:
        current_user.workout_schedule = data.workout_schedule
    if data.fitness_experience is not None:
        current_user.fitness_experience = data.fitness_experience
    if data.available_equipment is not None:
        current_user.available_equipment = data.available_equipment
    if data.workout_duration_min is not None:
        current_user.workout_duration_min = data.workout_duration_min
    if data.budget_level is not None:
        current_user.budget_level = data.budget_level
    if data.preferred_cuisine is not None:
        current_user.preferred_cuisine = data.preferred_cuisine
    if data.water_target is not None:
        current_user.water_target = data.water_target
    if data.sleep_target is not None:
        current_user.sleep_target = data.sleep_target
    if data.calorie_target is not None:
        current_user.calorie_target = data.calorie_target
    if data.intro_completed is not None:
        current_user.intro_completed = data.intro_completed
        
    db.commit()
    db.refresh(current_user)
    
    bmi, category = calculate_bmi_info(current_user.height, current_user.weight)
    user_dict = current_user.__dict__.copy()
    user_dict["bmi"] = bmi
    user_dict["bmi_category"] = category
    if user_dict.get("allergies") is None:
        user_dict["allergies"] = []
    return user_dict
