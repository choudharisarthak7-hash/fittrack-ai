from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
from typing import List
from app.db.session import get_db
from app.models.user import User
from app.models.workout import WorkoutHistory
from app.models.progress import DailyLog
from app.schemas.schemas import WaterLogCreate, SleepLogCreate, CalorieLogCreate, UserOut, DashboardSummaryOut
from app.core.deps import get_current_user
from app.routers.auth import calculate_bmi_info

router = APIRouter(prefix="/progress", tags=["Progress & Dashboard"])

@router.get("/summary", response_model=DashboardSummaryOut)
def get_dashboard_summary(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    bmi, category = calculate_bmi_info(current_user.height, current_user.weight)
    
    user_dict = current_user.__dict__.copy()
    user_dict["bmi"] = bmi
    user_dict["bmi_category"] = category
    
    # Recent workouts
    recent_workouts = (
        db.query(WorkoutHistory)
        .filter(WorkoutHistory.user_id == current_user.id)
        .order_by(WorkoutHistory.created_at.desc())
        .limit(5)
        .all()
    )
    
    # Generate weekly progress mock/live chart data (7 days)
    days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    today_idx = datetime.now(timezone.utc).weekday()
    weekly_progress = []
    
    for i, day in enumerate(days):
        # Generate clean baseline curve matching current goal
        cals = 250 + (i * 45) if i <= today_idx else 0
        reps = 40 + (i * 8) if i <= today_idx else 0
        weekly_progress.append({
            "day": day,
            "calories": cals,
            "reps": reps,
            "isToday": i == today_idx
        })
        
    # AI Recommendations tailored to goal
    goal = current_user.fitness_goal
    if goal == "Weight Loss":
        recs = [
            "Maintain a 400 kcal caloric deficit while targeting 30 mins of daily HIIT.",
            "Form alert: Keep knees tracking in-line with toes during burpees and squats.",
            "Water goal tip: Drink 500ml water 30 mins before every cardio workout."
        ]
    elif goal == "Weight Gain":
        recs = [
            "Target progressive weight resistance on upper body push-ups and squats.",
            "Form alert: Focus on slow 3-second eccentric down-phases to maximize muscle hypertrophy.",
            "Aim for 1.8g protein per kg of bodyweight to accelerate weight recovery."
        ]
    elif goal == "Muscle Building":
        recs = [
            "Maintain strict joint alignment: keep elbows pinned during bicep curls.",
            "Form score analysis: Your squat form score is 92%. Aim to deepen hip flex by 5 degrees.",
            "Sleep recommendation: Ensure at least 8 hours of continuous sleep for optimal growth hormone release."
        ]
    else:
        recs = [
            "Consistency is key! Aim to complete 4 sessions this week to build your workout streak.",
            "Form tip: Engage core muscles during all upper and lower body movements.",
            "Keep hydration level high to maintain peak neuromuscular coordination."
        ]

    # Today's workout recommendation
    today_workout_name = "Hypertrophy Upper Body" if goal == "Weight Gain" else "Fat Burning HIIT Blast" if goal == "Weight Loss" else "Chest & Triceps Sculptor" if goal == "Muscle Building" else "Beginner Full Body"
    
    return {
        "user": user_dict,
        "bmi": bmi,
        "bmi_category": category,
        "today_workout_name": today_workout_name,
        "today_workout_duration": "30 min",
        "weekly_progress": weekly_progress,
        "recent_workouts": recent_workouts,
        "ai_recommendations": recs
    }

@router.post("/water", response_model=dict)
def log_water(data: WaterLogCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    current_user.water_ml = max(0, current_user.water_ml + data.amount_ml)
    db.commit()
    db.refresh(current_user)
    return {"water_ml": current_user.water_ml, "water_target": current_user.water_target}

@router.post("/sleep", response_model=dict)
def log_sleep(data: SleepLogCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    val = max(0.0, round(data.hours, 1))
    current_user.sleep_hrs = val
    today_str = datetime.now(timezone.utc).date().isoformat()
    daily = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
    if not daily:
        daily = DailyLog(user_id=current_user.id, date=today_str, sleep_hrs=val, sleep_source="manual")
        db.add(daily)
    else:
        daily.sleep_hrs = val
        daily.sleep_source = "manual"
    db.commit()
    db.refresh(current_user)
    return {"sleep_hrs": current_user.sleep_hrs, "sleep_target": current_user.sleep_target, "source": "manual"}

@router.post("/calories", response_model=dict)
def log_calories(data: CalorieLogCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if data.type == "burned":
        current_user.calories_burned += data.calories
        today_str = datetime.now(timezone.utc).date().isoformat()
        daily = db.query(DailyLog).filter(DailyLog.user_id == current_user.id, DailyLog.date == today_str).first()
        if not daily:
            daily = DailyLog(user_id=current_user.id, date=today_str, calories_burned=data.calories, calories_source="manual")
            db.add(daily)
        else:
            daily.calories_burned = (daily.calories_burned or 0) + data.calories
            daily.calories_source = "manual"
    db.commit()
    db.refresh(current_user)
    return {"calories_burned": current_user.calories_burned, "calorie_target": current_user.calorie_target, "source": "manual"}
