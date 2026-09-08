from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from app.db.session import get_db
from app.models.user import User
from app.models.workout import WorkoutHistory
from app.schemas.schemas import WorkoutLogCreate, WorkoutHistoryOut
from app.core.deps import get_current_user

router = APIRouter(prefix="/workouts", tags=["Workouts"])

WORKOUT_DATABASE = [
    # --- WEIGHT GAIN ---
    {
        "id": "wg-1",
        "name": "Hypertrophy Upper Body Heavy",
        "goal": "Weight Gain",
        "difficulty": "Intermediate",
        "duration": "45 min",
        "duration_seconds": 2700,
        "exercise_count": 5,
        "estimated_calories": 480,
        "equipment": "Dumbbells / Barbell",
        "target_muscles": ["Chest", "Biceps", "Shoulders", "Triceps"],
        "description": "Progressive overload focused upper body session designed to stimulate maximum muscle tissue hypertrophy.",
        "exercises": [
            {
                "name": "Push-up",
                "sets": 4,
                "reps": 12,
                "rest": "60s",
                "target_muscles": "Chest, Triceps, Core",
                "instructions": "Keep hands shoulder-width apart, lower chest until elbows reach 90 degrees, press up explosively.",
                "mistakes": "Flaring elbows outward, sagging lower back, partial depth."
            },
            {
                "name": "Bicep Curl",
                "sets": 4,
                "reps": 12,
                "rest": "45s",
                "target_muscles": "Biceps",
                "instructions": "Pin elbows to ribs, curl palms upward with controlled eccentric lower.",
                "mistakes": "Swinging hips for momentum, incomplete elbow extension."
            },
            {
                "name": "Hammer Curl",
                "sets": 3,
                "reps": 12,
                "rest": "45s",
                "target_muscles": "Brachialis, Forearms, Biceps",
                "instructions": "Maintain neutral grip with thumbs facing up throughout motion.",
                "mistakes": "Shoulder shrugging, rushing the movement."
            },
            {
                "name": "Shoulder Press",
                "sets": 4,
                "reps": 10,
                "rest": "60s",
                "target_muscles": "Deltoids, Triceps",
                "instructions": "Press weights overhead directly inline with ears without arching back.",
                "mistakes": "Excessive lumbar spine arching, partial range overhead."
            },
            {
                "name": "Tricep Dip",
                "sets": 3,
                "reps": 15,
                "rest": "45s",
                "target_muscles": "Triceps",
                "instructions": "Lower hips vertically keeping shoulders back until upper arms are parallel to floor.",
                "mistakes": "Slouching shoulders forward, shallow dip."
            }
        ]
    },
    {
        "id": "wg-2",
        "name": "Mass Builder Lower Body",
        "goal": "Weight Gain",
        "difficulty": "Advanced",
        "duration": "50 min",
        "duration_seconds": 3000,
        "exercise_count": 4,
        "estimated_calories": 550,
        "equipment": "Barbell / Dumbbells",
        "target_muscles": ["Quadriceps", "Hamstrings", "Glutes"],
        "description": "Heavy quad and glute compound volume targeting leg hypertrophy and power.",
        "exercises": [
            {
                "name": "Squat",
                "sets": 4,
                "reps": 10,
                "rest": "90s",
                "target_muscles": "Quads, Glutes",
                "instructions": "Hinge hips backward, keep knees inline with toes, descend below 90 degree knee flex.",
                "mistakes": "Knee valgus collapse, lifting heels off floor."
            },
            {
                "name": "Lunge",
                "sets": 3,
                "reps": 12,
                "rest": "60s",
                "target_muscles": "Quads, Hamstrings, Glutes",
                "instructions": "Step forward into a clean 90-degree bend on both knees, drive through front heel.",
                "mistakes": "Front knee driving past toes, torso leaning forward."
            },
            {
                "name": "Leg Raise",
                "sets": 3,
                "reps": 15,
                "rest": "45s",
                "target_muscles": "Lower Abdominals",
                "instructions": "Lie flat, raise legs straight to 90 degrees, lower slowly without touching ground.",
                "mistakes": "Arching lower back off the floor."
            },
            {
                "name": "Plank",
                "sets": 3,
                "reps": 1,
                "rest": "45s",
                "target_muscles": "Core, Glutes",
                "instructions": "Hold straight rigid plank position for 60 seconds.",
                "mistakes": "Sagging hips, piking hips upward."
            }
        ]
    },
    {
        "id": "wg-3",
        "name": "Upper Body Strength",
        "goal": "Weight Gain",
        "difficulty": "Intermediate",
        "duration": "40 min",
        "duration_seconds": 2400,
        "exercise_count": 4,
        "estimated_calories": 420,
        "equipment": "Dumbbells",
        "target_muscles": ["Chest", "Shoulders", "Arms"],
        "description": "Strength overload training for shoulders, chest, and arms.",
        "exercises": [
            { "name": "Push-up", "sets": 4, "reps": 12, "rest": "60s", "target_muscles": "Chest, Triceps", "instructions": "Full depth push-ups with locked core.", "mistakes": "Bent hips." },
            { "name": "Shoulder Press", "sets": 4, "reps": 10, "rest": "60s", "target_muscles": "Shoulders", "instructions": "Overhead extension.", "mistakes": "Arching back." },
            { "name": "Bicep Curl", "sets": 4, "reps": 12, "rest": "45s", "target_muscles": "Biceps", "instructions": "Strict bicep curls.", "mistakes": "Swinging." },
            { "name": "Lateral Raise", "sets": 3, "reps": 15, "rest": "45s", "target_muscles": "Side Deltoids", "instructions": "Raise arms sideways to shoulder height.", "mistakes": "Shrugging neck." }
        ]
    },

    # --- WEIGHT LOSS ---
    {
        "id": "wl-1",
        "name": "Fat Burning HIIT Blast",
        "goal": "Weight Loss",
        "difficulty": "High Intensity",
        "duration": "30 min",
        "duration_seconds": 1800,
        "exercise_count": 5,
        "estimated_calories": 520,
        "equipment": "No Equipment / Bodyweight",
        "target_muscles": ["Full Body", "Cardio", "Core"],
        "description": "High tempo metabolic circuit targeting continuous fat oxidation and cardiovascular endurance.",
        "exercises": [
            { "name": "Jumping Jack", "sets": 4, "reps": 30, "rest": "30s", "target_muscles": "Full Body Cardio", "instructions": "Jump feet wide while overhead clapping.", "mistakes": "Sluggish arms." },
            { "name": "Burpee", "sets": 4, "reps": 10, "rest": "45s", "target_muscles": "Full Body", "instructions": "Squat down, kick back to plank, push-up, jump up explosively.", "mistakes": "Skipping push-up." },
            { "name": "Mountain Climber", "sets": 4, "reps": 25, "rest": "30s", "target_muscles": "Core, Shoulders", "instructions": "Drive knees rapidly to chest in plank stance.", "mistakes": "Bouncing hips up." },
            { "name": "Squat", "sets": 4, "reps": 20, "rest": "30s", "target_muscles": "Quads, Glutes", "instructions": "Fast tempo bodyweight squats.", "mistakes": "Shallow depth." },
            { "name": "Crunch", "sets": 4, "reps": 20, "rest": "30s", "target_muscles": "Abdominals", "instructions": "Contract abs to lift shoulder blades off ground.", "mistakes": "Pulling on neck." }
        ]
    },
    {
        "id": "wl-2",
        "name": "HIIT Workout Cardio MetCon",
        "goal": "Weight Loss",
        "difficulty": "Intermediate",
        "duration": "25 min",
        "duration_seconds": 1500,
        "exercise_count": 4,
        "estimated_calories": 410,
        "equipment": "Bodyweight",
        "target_muscles": ["Cardio", "Lower Body", "Core"],
        "description": "Fast-paced interval conditioning designed to boost excess post-exercise oxygen consumption (EPOC).",
        "exercises": [
            { "name": "Jumping Jack", "sets": 4, "reps": 35, "rest": "20s", "target_muscles": "Cardio", "instructions": "Rhythmic full jumps.", "mistakes": "Landing hard." },
            { "name": "Mountain Climber", "sets": 4, "reps": 30, "rest": "20s", "target_muscles": "Core", "instructions": "Rapid alternating knee drives.", "mistakes": "Sagging back." },
            { "name": "Lunge", "sets": 3, "reps": 16, "rest": "30s", "target_muscles": "Legs", "instructions": "Alternating forward lunges.", "mistakes": "Knee touching floor hard." },
            { "name": "Leg Raise", "sets": 3, "reps": 15, "rest": "30s", "target_muscles": "Lower Abs", "instructions": "Controlled leg raises.", "mistakes": "Swinging legs." }
        ]
    },
    {
        "id": "wl-3",
        "name": "Core Workout Shredder",
        "goal": "Weight Loss",
        "difficulty": "Beginner",
        "duration": "20 min",
        "duration_seconds": 1200,
        "exercise_count": 4,
        "estimated_calories": 300,
        "equipment": "Mat",
        "target_muscles": ["Abs", "Obliques", "Core"],
        "description": "Targeted abdominal conditioning to tone midsection and improve posture stability.",
        "exercises": [
            { "name": "Sit-up", "sets": 3, "reps": 15, "rest": "30s", "target_muscles": "Rectus Abdominis", "instructions": "Full sit-up contracting abdominals.", "mistakes": "Using arm momentum." },
            { "name": "Crunch", "sets": 3, "reps": 20, "rest": "30s", "target_muscles": "Upper Abs", "instructions": "Focus squeeze at top of movement.", "mistakes": "Yanking head." },
            { "name": "Leg Raise", "sets": 3, "reps": 12, "rest": "30s", "target_muscles": "Lower Abs", "instructions": "Smooth vertical raise.", "mistakes": "Bending knees." },
            { "name": "Plank", "sets": 3, "reps": 1, "rest": "45s", "target_muscles": "Core", "instructions": "Hold rigid plank position for 45s.", "mistakes": "Dropping head." }
        ]
    },

    # --- MUSCLE BUILDING ---
    {
        "id": "mb-1",
        "name": "Chest & Triceps Sculptor",
        "goal": "Muscle Building",
        "difficulty": "Advanced",
        "duration": "45 min",
        "duration_seconds": 2700,
        "exercise_count": 4,
        "estimated_calories": 440,
        "equipment": "Dumbbells / Bench",
        "target_muscles": ["Pectorals", "Triceps", "Anterior Deltoids"],
        "description": "Focused pushing muscle building routine to pack size onto chest and arms.",
        "exercises": [
            { "name": "Push-up", "sets": 4, "reps": 15, "rest": "60s", "target_muscles": "Chest, Triceps", "instructions": "Squeeze chest at peak contraction.", "mistakes": "Partial depth." },
            { "name": "Tricep Dip", "sets": 4, "reps": 12, "rest": "45s", "target_muscles": "Triceps", "instructions": "Vertical dip focusing on tricep stretch.", "mistakes": "Leaning too far forward." },
            { "name": "Shoulder Press", "sets": 4, "reps": 10, "rest": "60s", "target_muscles": "Shoulders, Triceps", "instructions": "Overhead extension with strict form.", "mistakes": "Using leg drive." },
            { "name": "Plank", "sets": 3, "reps": 1, "rest": "45s", "target_muscles": "Core", "instructions": "Hold strong plank for 60s.", "mistakes": "Arching spine." }
        ]
    },
    {
        "id": "mb-2",
        "name": "Back & Biceps Pull Power",
        "goal": "Muscle Building",
        "difficulty": "Intermediate",
        "duration": "40 min",
        "duration_seconds": 2400,
        "exercise_count": 4,
        "estimated_calories": 420,
        "equipment": "Dumbbells",
        "target_muscles": ["Latissimus Dorsi", "Biceps", "Rear Deltoids"],
        "description": "Comprehensive pulling workout designed for V-taper back development and peak bicep curls.",
        "exercises": [
            { "name": "Bicep Curl", "sets": 4, "reps": 12, "rest": "45s", "target_muscles": "Biceps", "instructions": "Supinated curling motion.", "mistakes": "Elbows moving forward." },
            { "name": "Hammer Curl", "sets": 4, "reps": 12, "rest": "45s", "target_muscles": "Brachialis", "instructions": "Neutral grip curling.", "mistakes": "Wrist curling." },
            { "name": "Lateral Raise", "sets": 3, "reps": 15, "rest": "45s", "target_muscles": "Deltoids", "instructions": "Control the descent.", "mistakes": "Swinging waist." },
            { "name": "Mountain Climber", "sets": 3, "reps": 20, "rest": "30s", "target_muscles": "Core", "instructions": "Keep posture level.", "mistakes": "Raising hips." }
        ]
    },
    {
        "id": "mb-3",
        "name": "Shoulder Workout Crusher",
        "goal": "Muscle Building",
        "difficulty": "Intermediate",
        "duration": "35 min",
        "duration_seconds": 2100,
        "exercise_count": 3,
        "estimated_calories": 360,
        "equipment": "Dumbbells",
        "target_muscles": ["Deltoids", "Traps"],
        "description": "3D shoulder builder focusing on lateral, anterior, and posterior deltoids.",
        "exercises": [
            { "name": "Shoulder Press", "sets": 4, "reps": 12, "rest": "60s", "target_muscles": "Anterior Deltoid", "instructions": "Press overhead under full control.", "mistakes": "Arching back." },
            { "name": "Lateral Raise", "sets": 4, "reps": 15, "rest": "45s", "target_muscles": "Lateral Deltoid", "instructions": "Strict lateral arm elevation.", "mistakes": "Shrugging shoulders." },
            { "name": "Push-up", "sets": 3, "reps": 12, "rest": "45s", "target_muscles": "Chest & Shoulders", "instructions": "Standard shoulder-width push-ups.", "mistakes": "Dropping head." }
        ]
    },

    # --- GENERAL WORKOUT ---
    {
        "id": "gen-1",
        "name": "Beginner Full Body",
        "goal": "General Workout",
        "difficulty": "Beginner",
        "duration": "30 min",
        "duration_seconds": 1800,
        "exercise_count": 5,
        "estimated_calories": 320,
        "equipment": "No Equipment",
        "target_muscles": ["Full Body"],
        "description": "Perfect baseline routine designed to establish movement fundamentals and functional mobility.",
        "exercises": [
            { "name": "Squat", "sets": 3, "reps": 12, "rest": "45s", "target_muscles": "Quads, Glutes", "instructions": "Bodyweight squats focusing on depth.", "mistakes": "Knees inward." },
            { "name": "Push-up", "sets": 3, "reps": 10, "rest": "45s", "target_muscles": "Chest, Triceps", "instructions": "Modified or regular push-ups.", "mistakes": "Sagging torso." },
            { "name": "Lunge", "sets": 3, "reps": 10, "rest": "45s", "target_muscles": "Legs", "instructions": "Controlled forward stepping lunges.", "mistakes": "Torso collapse." },
            { "name": "Bicep Curl", "sets": 3, "reps": 12, "rest": "45s", "target_muscles": "Biceps", "instructions": "Light dumbbell or band curls.", "mistakes": "Swinging elbows." },
            { "name": "Plank", "sets": 3, "reps": 1, "rest": "45s", "target_muscles": "Core", "instructions": "30-second plank hold.", "mistakes": "Piking hips." }
        ]
    },
    {
        "id": "gen-2",
        "name": "Home Workout Functional",
        "goal": "General Workout",
        "difficulty": "Beginner",
        "duration": "25 min",
        "duration_seconds": 1500,
        "exercise_count": 4,
        "estimated_calories": 280,
        "equipment": "Home / Bodyweight",
        "target_muscles": ["Full Body", "Core"],
        "description": "Convenient zero-equipment workout that can be performed anywhere in 25 minutes.",
        "exercises": [
            { "name": "Jumping Jack", "sets": 3, "reps": 25, "rest": "30s", "target_muscles": "Cardio", "instructions": "Light warm-up jumping jacks.", "mistakes": "Incomplete arm range." },
            { "name": "Squat", "sets": 3, "reps": 15, "rest": "45s", "target_muscles": "Legs", "instructions": "Standard air squats.", "mistakes": "Heels lifting." },
            { "name": "Push-up", "sets": 3, "reps": 12, "rest": "45s", "target_muscles": "Chest", "instructions": "Strict form push-ups.", "mistakes": "Incomplete depth." },
            { "name": "Crunch", "sets": 3, "reps": 15, "rest": "30s", "target_muscles": "Abs", "instructions": "Controlled abdominal crunch.", "mistakes": "Straining neck." }
        ]
    },
    {
        "id": "gen-3",
        "name": "No Equipment Workout",
        "goal": "General Workout",
        "difficulty": "Beginner",
        "duration": "20 min",
        "duration_seconds": 1200,
        "exercise_count": 4,
        "estimated_calories": 250,
        "equipment": "None",
        "target_muscles": ["Full Body"],
        "description": "Pure bodyweight session focusing on core strength, leg stability, and stamina.",
        "exercises": [
            { "name": "Burpee", "sets": 3, "reps": 8, "rest": "45s", "target_muscles": "Full Body", "instructions": "Controlled bodyweight burpees.", "mistakes": "Slouching back." },
            { "name": "Lunge", "sets": 3, "reps": 12, "rest": "45s", "target_muscles": "Legs", "instructions": "Alternating leg lunges.", "mistakes": "Knee over toe." },
            { "name": "Mountain Climber", "sets": 3, "reps": 20, "rest": "30s", "target_muscles": "Core", "instructions": "Steady knee drives.", "mistakes": "Bouncing." },
            { "name": "Sit-up", "sets": 3, "reps": 12, "rest": "30s", "target_muscles": "Core", "instructions": "Smooth sit-up movement.", "mistakes": "Swinging arms." }
        ]
    }
]

@router.get("", response_model=List[dict])
def get_workouts(goal: Optional[str] = None):
    if goal:
        filtered = [w for w in WORKOUT_DATABASE if w["goal"].lower() == goal.lower()]
        return filtered
    return WORKOUT_DATABASE

@router.get("/{workout_id}", response_model=dict)
def get_workout_by_id(workout_id: str):
    for w in WORKOUT_DATABASE:
        if w["id"] == workout_id:
            return w
    raise HTTPException(status_code=404, detail="Workout not found")

@router.post("/log", response_model=WorkoutHistoryOut)
def log_workout(data: WorkoutLogCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    new_log = WorkoutHistory(
        user_id=current_user.id,
        workout_name=data.workout_name,
        goal=data.goal,
        duration_seconds=data.duration_seconds,
        total_reps=data.total_reps,
        avg_form_score=data.avg_form_score,
        calories_burned=data.calories_burned
    )
    db.add(new_log)
    
    # Update user XP, streak, and calories
    current_user.xp += int(data.total_reps * 2 + data.avg_form_score * 0.5)
    current_user.calories_burned += data.calories_burned
    
    db.commit()
    db.refresh(new_log)
    db.refresh(current_user)
    return new_log
