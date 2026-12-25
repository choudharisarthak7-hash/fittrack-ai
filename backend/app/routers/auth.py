from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.user import User
from app.schemas.schemas import UserRegister, UserLogin, Token, UserOut
from app.core.security import hash_password, verify_password, create_access_token
from app.core.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])

def calculate_bmi_info(height_cm: float, weight_kg: float):
    if height_cm <= 0:
        return 0.0, "Unknown"
    height_m = height_cm / 100.0
    bmi = round(weight_kg / (height_m * height_m), 1)
    if bmi < 18.5:
        category = "Underweight"
    elif bmi < 24.9:
        category = "Normal Weight"
    elif bmi < 29.9:
        category = "Overweight"
    else:
        category = "Obese"
    return bmi, category

@router.post("/register", response_model=Token)
def register(user_data: UserRegister, db: Session = Depends(get_db)):
    if user_data.password != user_data.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Passwords do not match"
        )
    
    existing_user = db.query(User).filter(User.email == user_data.email.lower()).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email already exists"
        )
    
    hashed_pwd = hash_password(user_data.password)
    new_user = User(
        email=user_data.email.lower(),
        hashed_password=hashed_pwd,
        full_name=user_data.full_name,
        age=user_data.age,
        gender=user_data.gender,
        height=user_data.height,
        weight=user_data.weight,
        target_weight=user_data.target_weight,
        fitness_goal=user_data.fitness_goal,
        activity_level=user_data.activity_level or "Moderate",
        diet_preference=user_data.diet_preference or "Both",
        allergies=[],
    )
    
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    access_token = create_access_token(data={"sub": str(new_user.id)})
    return {"access_token": access_token, "token_type": "bearer"}

@router.post("/login", response_model=Token)
def login(login_data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == login_data.email.lower()).first()
    if not user or not verify_password(login_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token = create_access_token(data={"sub": str(user.id)})
    return {"access_token": access_token, "token_type": "bearer"}

@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    bmi, category = calculate_bmi_info(current_user.height, current_user.weight)
    user_dict = current_user.__dict__.copy()
    user_dict["bmi"] = bmi
    user_dict["bmi_category"] = category
    if user_dict.get("allergies") is None:
        user_dict["allergies"] = []
    if not user_dict.get("activity_level"):
        user_dict["activity_level"] = "Moderate"
    if not user_dict.get("diet_preference"):
        user_dict["diet_preference"] = "Both"
    if user_dict.get("dietary_restrictions") is None:
        user_dict["dietary_restrictions"] = ""
    if not user_dict.get("workout_schedule"):
        user_dict["workout_schedule"] = "Morning"
    if not user_dict.get("fitness_experience"):
        user_dict["fitness_experience"] = "Intermediate"
    if not user_dict.get("available_equipment"):
        user_dict["available_equipment"] = "Dumbbells"
    if not user_dict.get("workout_duration_min"):
        user_dict["workout_duration_min"] = 35
    if not user_dict.get("budget_level"):
        user_dict["budget_level"] = "Moderate"
    if not user_dict.get("preferred_cuisine"):
        user_dict["preferred_cuisine"] = "All"
    if user_dict.get("is_admin") is None:
        user_dict["is_admin"] = False
    if user_dict.get("intro_completed") is None:
        user_dict["intro_completed"] = False
    return user_dict
