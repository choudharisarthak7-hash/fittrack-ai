from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.user import User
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
    if data.fitness_goal is not None:
        current_user.fitness_goal = data.fitness_goal
    if data.water_target is not None:
        current_user.water_target = data.water_target
    if data.sleep_target is not None:
        current_user.sleep_target = data.sleep_target
    if data.calorie_target is not None:
        current_user.calorie_target = data.calorie_target
        
    db.commit()
    db.refresh(current_user)
    
    bmi, category = calculate_bmi_info(current_user.height, current_user.weight)
    user_dict = current_user.__dict__.copy()
    user_dict["bmi"] = bmi
    user_dict["bmi_category"] = category
    return user_dict
