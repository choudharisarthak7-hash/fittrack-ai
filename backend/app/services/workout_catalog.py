from typing import List, Dict, Optional
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models.workout import ExerciseDefinition, WorkoutPlanTemplate, WorkoutHistory, WorkoutDayCompletion
from app.models.user import User
from app.services.diet_engine import normalize_goal

# Strictly matches the 26 exercises implemented & tested in frontend/src/utils/exerciseRegistry.js
AI_SUPPORTED_EXERCISES = {
    "Push-up",
    "Bicep Curl",
    "Hammer Curl",
    "Tricep Dip",
    "Tricep Extension",
    "Shoulder Press",
    "Lateral Raise",
    "Front Raise",
    "Arm Circles",
    "Shoulder Warm-up",
    "Squat",
    "Lunge",
    "Calf Raise",
    "Glute Bridge",
    "Leg Raise",
    "Wall Sit",
    "Plank",
    "Crunch",
    "Sit-up",
    "Bicycle Crunch",
    "Mountain Climber",
    "Russian Twist",
    "Jumping Jack",
    "High Knees",
    "Marching in Place",
    "Burpee",
}

INITIAL_EXERCISES = [
    {"name": "Squat", "goal_categories": ["Weight Gain", "Weight Loss", "Muscle Building", "General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Quadriceps, Glutes, Hamstrings", "default_sets": 4, "default_reps": 12, "default_rest": "60s", "instructions": "Stand feet shoulder-width apart, hinge hips back and lower until thighs are parallel, drive through heels.", "mistakes": "Knees caving inward, lifting heels, rounding lower back."},
    {"name": "Push-up", "goal_categories": ["Weight Gain", "Weight Loss", "Muscle Building", "General Fitness"], "difficulty": "Intermediate", "equipment": "Bodyweight", "target_muscles": "Chest, Triceps, Core", "default_sets": 4, "default_reps": 12, "default_rest": "60s", "instructions": "Keep rigid plank line, lower chest until elbows bend to 90 degrees, press up cleanly.", "mistakes": "Sagging hips, raised hips, flaring elbows."},
    {"name": "Lunge", "goal_categories": ["Weight Gain", "Muscle Building", "General Fitness"], "difficulty": "Intermediate", "equipment": "Bodyweight", "target_muscles": "Quads, Glutes, Hamstrings", "default_sets": 3, "default_reps": 12, "default_rest": "60s", "instructions": "Step forward keeping torso upright, lower back knee toward floor to 90 degrees.", "mistakes": "Front knee collapsing inward, torso leaning forward."},
    {"name": "Glute Bridge", "goal_categories": ["Weight Gain", "Muscle Building", "General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Glutes, Hamstrings, Lower Back", "default_sets": 3, "default_reps": 15, "default_rest": "45s", "instructions": "Lie supine with knees bent, squeeze glutes to lift hips into a straight shoulder-to-knee line.", "mistakes": "Overarching lower back, rushing downward."},
    {"name": "Dumbbell Row", "goal_categories": ["Weight Gain", "Muscle Building"], "difficulty": "Intermediate", "equipment": "Dumbbells", "target_muscles": "Lats, Rhomboids, Biceps", "default_sets": 4, "default_reps": 12, "default_rest": "60s", "instructions": "Hinge torso 45 degrees with flat spine, pull dumbbells toward lower ribs squeezing shoulder blades.", "mistakes": "Rounding back, jerking torso upward."},
    {"name": "Shoulder Press", "goal_categories": ["Weight Gain", "Muscle Building"], "difficulty": "Intermediate", "equipment": "Dumbbells", "target_muscles": "Deltoids, Triceps", "default_sets": 4, "default_reps": 10, "default_rest": "60s", "instructions": "Brace core and press overhead inline with ears without arching lumbar spine.", "mistakes": "Lower back hyperextension, asymmetric arms."},
    {"name": "Bicep Curl", "goal_categories": ["Weight Gain", "Muscle Building"], "difficulty": "Beginner", "equipment": "Dumbbells", "target_muscles": "Biceps", "default_sets": 4, "default_reps": 12, "default_rest": "45s", "instructions": "Pin elbows to ribs and curl smoothly to full contraction, then extend completely.", "mistakes": "Swinging torso, partial bottom extension."},
    {"name": "Hammer Curl", "goal_categories": ["Muscle Building", "Weight Gain"], "difficulty": "Beginner", "equipment": "Dumbbells", "target_muscles": "Brachialis, Forearms, Biceps", "default_sets": 4, "default_reps": 12, "default_rest": "45s", "instructions": "Hold neutral thumb-up grip and curl steadily without moving upper arm.", "mistakes": "Elbows drifting forward."},
    {"name": "Tricep Extension", "goal_categories": ["Weight Gain", "Muscle Building"], "difficulty": "Beginner", "equipment": "Dumbbells", "target_muscles": "Triceps", "default_sets": 3, "default_reps": 12, "default_rest": "45s", "instructions": "Keep upper arms stationary and extend forearms cleanly to lock out triceps.", "mistakes": "Flaring elbows outward."},
    {"name": "Calf Raise", "goal_categories": ["Weight Gain", "Muscle Building", "General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Gastrocnemius, Soleus", "default_sets": 4, "default_reps": 18, "default_rest": "30s", "instructions": "Rise onto balls of feet with full pause at peak height, lower heels with control.", "mistakes": "Bouncing without pausing."},
    {"name": "Plank", "goal_categories": ["Weight Gain", "Weight Loss", "Muscle Building", "General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Core, Transverse Abdominis", "default_sets": 3, "default_reps": 1, "default_rest": "45s", "instructions": "Hold straight line from shoulders to ankles for 40–60s keeping core braced.", "mistakes": "Sagging or piking hips."},
    {"name": "Jumping Jack", "goal_categories": ["Weight Loss", "General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Cardio, Full Body", "default_sets": 4, "default_reps": 30, "default_rest": "30s", "instructions": "Jump feet wide while clapping arms overhead; step out laterally for low-impact option.", "mistakes": "Half-raised arms, stiff landing."},
    {"name": "High Knees", "goal_categories": ["Weight Loss", "General Fitness"], "difficulty": "Intermediate", "equipment": "Bodyweight", "target_muscles": "Cardio, Hip Flexors, Core", "default_sets": 4, "default_reps": 24, "default_rest": "30s", "instructions": "Drive knees rapidly above hip level while pumping arms rhythmically.", "mistakes": "Leaning back, low knee lift."},
    {"name": "Mountain Climber", "goal_categories": ["Weight Loss", "Muscle Building"], "difficulty": "Intermediate", "equipment": "Bodyweight", "target_muscles": "Core, Shoulders, Cardio", "default_sets": 4, "default_reps": 24, "default_rest": "30s", "instructions": "Hold solid plank and alternate driving knees swiftly toward chest.", "mistakes": "Hips bouncing high."},
    {"name": "Reverse Lunge", "goal_categories": ["Weight Loss", "General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Glutes, Quads", "default_sets": 3, "default_reps": 12, "default_rest": "45s", "instructions": "Step one leg backward smoothly, lower both knees to 90 degrees, push forward through front heel.", "mistakes": "Front knee caving inward."},
    {"name": "Step-up", "goal_categories": ["Weight Loss", "General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight / Step", "target_muscles": "Quads, Glutes, Cardio", "default_sets": 3, "default_reps": 14, "default_rest": "40s", "instructions": "Step firmly onto sturdy bench/step driving through heel, step down cleanly alternating legs.", "mistakes": "Pushing off trailing toe."},
    {"name": "Marching in Place", "goal_categories": ["Weight Loss", "General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Low-Impact Cardio, Hips", "default_sets": 3, "default_reps": 30, "default_rest": "25s", "instructions": "Low-impact rhythmic high march lifting knees toward hip height with upright posture.", "mistakes": "Slouching shoulders."},
    {"name": "Burpee", "goal_categories": ["Weight Loss"], "difficulty": "Advanced", "equipment": "Bodyweight", "target_muscles": "Full Body MetCon", "default_sets": 3, "default_reps": 10, "default_rest": "45s", "instructions": "Squat down, step or hop to plank, return feet and stand/jump. Alternative: Step-back Burpee without jump.", "mistakes": "Collapsing lower back in plank."},
    {"name": "Incline Push-up", "goal_categories": ["Muscle Building", "Weight Gain"], "difficulty": "Beginner", "equipment": "Bench / Elevated Surface", "target_muscles": "Lower Chest, Triceps", "default_sets": 3, "default_reps": 14, "default_rest": "45s", "instructions": "Hands on sturdy elevated surface, lower chest cleanly while keeping straight body line.", "mistakes": "Bending at waist."},
    {"name": "Dumbbell Bench Press", "goal_categories": ["Muscle Building", "Weight Gain"], "difficulty": "Intermediate", "equipment": "Dumbbells", "target_muscles": "Pectorals, Triceps, Front Delts", "default_sets": 4, "default_reps": 10, "default_rest": "75s", "instructions": "Lie flat with shoulder blades tucked, lower dumbbells to mid-chest level at 45° elbow angle, press up.", "mistakes": "Bouncing weights, flaring elbows 90°."},
    {"name": "Lateral Raise", "goal_categories": ["Muscle Building", "Weight Gain"], "difficulty": "Beginner", "equipment": "Dumbbells", "target_muscles": "Lateral Deltoids", "default_sets": 4, "default_reps": 15, "default_rest": "45s", "instructions": "Raise arms sideways to shoulder height with soft elbows, lower slowly.", "mistakes": "Swinging torso or shrugging traps."},
    {"name": "Romanian Deadlift", "goal_categories": ["Muscle Building", "Weight Gain"], "difficulty": "Intermediate", "equipment": "Dumbbells", "target_muscles": "Hamstrings, Glutes, Lower Back", "default_sets": 4, "default_reps": 10, "default_rest": "75s", "instructions": "Soft knees, push hips backward sliding dumbbells down shins until deep hamstring stretch, drive hips forward.", "mistakes": "Rounding lumbar spine."},
    {"name": "Wall Push-up", "goal_categories": ["General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Chest, Shoulders, Triceps", "default_sets": 3, "default_reps": 14, "default_rest": "30s", "instructions": "Stand arm's length from wall, bend elbows lowering chest toward wall, press back cleanly.", "mistakes": "Arching lower back."},
    {"name": "Arm Circles", "goal_categories": ["General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Shoulders, Upper Back", "default_sets": 3, "default_reps": 15, "default_rest": "25s", "instructions": "Extend both arms out to T-shape and trace controlled circular arcs forward and backward.", "mistakes": "Dropping elbows."},
    {"name": "Shoulder Warm-up", "goal_categories": ["General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Rotator Cuff, Deltoids", "default_sets": 2, "default_reps": 12, "default_rest": "25s", "instructions": "Perform controlled shoulder circles and overhead mobility reaches without shrugging.", "mistakes": "Shrugging neck."},
    {"name": "Bird Dog", "goal_categories": ["General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Core, Spine Stabilizers, Glutes", "default_sets": 3, "default_reps": 10, "default_rest": "30s", "instructions": "From tabletop, extend opposite arm and leg straight holding 2 seconds while keeping hips level.", "mistakes": "Twisting pelvis or arching back."},
    {"name": "Cat-Cow Stretch", "goal_categories": ["General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Spine Mobility, Core", "default_sets": 2, "default_reps": 10, "default_rest": "20s", "instructions": "On hands and knees, inhale dropping belly and lifting chest (Cow), exhale rounding spine upward (Cat).", "mistakes": "Moving too fast without breath."},
    {"name": "Hamstring Stretch", "goal_categories": ["General Fitness"], "difficulty": "Beginner", "equipment": "Bodyweight", "target_muscles": "Hamstrings, Calves", "default_sets": 2, "default_reps": 2, "default_rest": "20s", "instructions": "Extend one leg forward with heel planted, hinge gently at hips with flat back holding 25s per side.", "mistakes": "Rounding back forcefully."},
]


INITIAL_WORKOUT_PLANS = [
    # 1. WEIGHT GAIN PROGRAM
    {
        "id": "wg-1",
        "goal": "Weight Gain",
        "name": "Weight Gain Strength & Mass Program",
        "difficulty": "Intermediate",
        "duration": "45 min",
        "duration_seconds": 2700,
        "equipment": "Bodyweight / Dumbbells",
        "target_muscles": ["Full Body", "Quadriceps", "Chest", "Back", "Arms"],
        "description": "Structured compound strength training paired with adequate recovery days to build healthy bodyweight and lean muscle mass.",
        "objective": "Support healthy weight gain through compound strength training, controlled eccentric reps, and adequate recovery.",
        "weekly_schedule": [
            {"day": "Monday", "focus": "Full-Body Strength", "exercises": ["Squat", "Push-up", "Dumbbell Row", "Plank"]},
            {"day": "Tuesday", "focus": "Lower Body", "exercises": ["Squat", "Lunge", "Glute Bridge", "Calf Raise"]},
            {"day": "Wednesday", "focus": "Recovery & Mobility", "exercises": ["Glute Bridge", "Plank", "Calf Raise"]},
            {"day": "Thursday", "focus": "Upper Body", "exercises": ["Push-up", "Dumbbell Row", "Shoulder Press", "Bicep Curl", "Tricep Extension"]},
            {"day": "Friday", "focus": "Full-Body Strength", "exercises": ["Squat", "Push-up", "Lunge", "Shoulder Press", "Bicep Curl"]},
            {"day": "Saturday", "focus": "Core & Mobility", "exercises": ["Plank", "Glute Bridge", "Calf Raise"]},
            {"day": "Sunday", "focus": "Rest", "exercises": []},
        ],
        "exercises": [
            "Squat", "Push-up", "Lunge", "Glute Bridge", "Dumbbell Row",
            "Shoulder Press", "Bicep Curl", "Tricep Extension", "Calf Raise", "Plank",
        ],
    },
    # 2. WEIGHT LOSS PROGRAM
    {
        "id": "wl-1",
        "goal": "Weight Loss",
        "name": "Weight Loss Fat-Burn & Cardio Program",
        "difficulty": "Intermediate",
        "duration": "30 min",
        "duration_seconds": 1800,
        "equipment": "Bodyweight",
        "target_muscles": ["Cardio", "Full Body", "Lower Body", "Core"],
        "description": "High-calorie-expenditure cardio intervals combined with lean muscle preservation exercises and low-impact beginner swaps.",
        "objective": "Support sustainable fat loss, cardiovascular fitness, and lean muscle preservation without crash fatigue.",
        "weekly_schedule": [
            {"day": "Monday", "focus": "Full-Body Cardio", "exercises": ["Jumping Jack", "High Knees", "Mountain Climber", "Burpee"]},
            {"day": "Tuesday", "focus": "Strength & Lower Body", "exercises": ["Squat", "Reverse Lunge", "Step-up", "Push-up"]},
            {"day": "Wednesday", "focus": "Low-Impact Cardio", "exercises": ["Marching in Place", "Step-up", "Plank"]},
            {"day": "Thursday", "focus": "Cardio & Strength", "exercises": ["Jumping Jack", "Squat", "Push-up", "Mountain Climber"]},
            {"day": "Friday", "focus": "Full-Body Strength", "exercises": ["Squat", "Reverse Lunge", "Push-up", "Plank"]},
            {"day": "Saturday", "focus": "Cardio & Core", "exercises": ["High Knees", "Marching in Place", "Mountain Climber", "Plank"]},
            {"day": "Sunday", "focus": "Recovery", "exercises": []},
        ],
        "exercises": [
            "Jumping Jack", "High Knees", "Mountain Climber", "Squat", "Reverse Lunge",
            "Step-up", "Push-up", "Plank", "Marching in Place", "Burpee",
        ],
    },
    # 3. MUSCLE BUILDING PROGRAM
    {
        "id": "mb-1",
        "goal": "Muscle Building",
        "name": "Muscle Building Hypertrophy Split",
        "difficulty": "Advanced",
        "duration": "45 min",
        "duration_seconds": 2700,
        "equipment": "Dumbbells / Bench / Bodyweight",
        "target_muscles": ["Chest", "Back", "Legs", "Shoulders", "Arms", "Core"],
        "description": "Dedicated bodybuilding split targeting progressive mechanical tension across chest, back, legs, shoulders, and arms.",
        "objective": "Develop strength and lean muscle hypertrophy through progressive resistance training and structured muscle splits.",
        "weekly_schedule": [
            {"day": "Monday", "focus": "Chest & Triceps", "exercises": ["Push-up", "Incline Push-up", "Dumbbell Bench Press", "Tricep Extension"]},
            {"day": "Tuesday", "focus": "Back & Biceps", "exercises": ["Bicep Curl", "Hammer Curl", "Dumbbell Row", "Plank"]},
            {"day": "Wednesday", "focus": "Legs", "exercises": ["Squat", "Lunge", "Romanian Deadlift", "Glute Bridge", "Calf Raise"]},
            {"day": "Thursday", "focus": "Recovery & Mobility", "exercises": ["Glute Bridge", "Plank"]},
            {"day": "Friday", "focus": "Shoulders & Core", "exercises": ["Shoulder Press", "Lateral Raise", "Plank"]},
            {"day": "Saturday", "focus": "Full-Body Strength", "exercises": ["Squat", "Push-up", "Bicep Curl", "Shoulder Press", "Plank"]},
            {"day": "Sunday", "focus": "Rest", "exercises": []},
        ],
        "exercises": [
            "Push-up", "Incline Push-up", "Dumbbell Bench Press", "Shoulder Press", "Lateral Raise",
            "Bicep Curl", "Hammer Curl", "Tricep Extension", "Squat", "Lunge",
            "Romanian Deadlift", "Glute Bridge", "Calf Raise", "Plank",
        ],
    },
    # 4. GENERAL FITNESS PROGRAM
    {
        "id": "gen-1",
        "goal": "General Fitness",
        "name": "General Fitness Strength, Stamina & Mobility",
        "difficulty": "Beginner",
        "duration": "30 min",
        "duration_seconds": 1800,
        "equipment": "Bodyweight",
        "target_muscles": ["Full Body", "Mobility", "Cardio", "Core"],
        "description": "Balanced everyday wellness plan combining stamina cardio, joint mobility stretches, and foundational functional strength.",
        "objective": "Improve overall strength, flexibility, stamina, posture mobility, and everyday fitness.",
        "weekly_schedule": [
            {"day": "Monday", "focus": "Full-Body Fitness", "exercises": ["Marching in Place", "Squat", "Push-up", "Plank"]},
            {"day": "Tuesday", "focus": "Cardio & Stamina", "exercises": ["Marching in Place", "Jumping Jack", "Arm Circles"]},
            {"day": "Wednesday", "focus": "Mobility & Flexibility", "exercises": ["Shoulder Warm-up", "Cat-Cow Stretch", "Bird Dog", "Hamstring Stretch"]},
            {"day": "Thursday", "focus": "Strength Training", "exercises": ["Squat", "Wall Push-up", "Lunge", "Glute Bridge"]},
            {"day": "Friday", "focus": "Full-Body Fitness", "exercises": ["Jumping Jack", "Squat", "Push-up", "Glute Bridge", "Plank"]},
            {"day": "Saturday", "focus": "Light Cardio & Stretching", "exercises": ["Marching in Place", "Arm Circles", "Cat-Cow Stretch", "Hamstring Stretch"]},
            {"day": "Sunday", "focus": "Recovery", "exercises": []},
        ],
        "exercises": [
            "Marching in Place", "Jumping Jack", "Squat", "Wall Push-up", "Push-up",
            "Lunge", "Arm Circles", "Shoulder Warm-up", "Glute Bridge", "Plank",
            "Bird Dog", "Cat-Cow Stretch", "Hamstring Stretch",
        ],
    },
    # 5. YOGA & MOBILITY PROGRAM
    {
        "id": "yoga-1",
        "goal": "Yoga",
        "name": "Yoga Flow, Flexibility & Mindful Core",
        "difficulty": "Beginner",
        "duration": "30 min",
        "duration_seconds": 1800,
        "equipment": "Bodyweight / Yoga Mat",
        "target_muscles": ["Spine Mobility", "Core", "Hamstrings", "Hips", "Shoulders"],
        "description": "Calm, breath-led yoga flow focusing on spinal mobility, hip opening, core stability, and active flexibility.",
        "objective": "Improve joint range of motion, posture alignment, breathing control, and nervous system recovery.",
        "weekly_schedule": [
            {"day": "Monday", "focus": "Spine & Posture Flow", "exercises": ["Cat-Cow Stretch", "Shoulder Warm-up", "Bird Dog", "Hamstring Stretch"]},
            {"day": "Tuesday", "focus": "Core Stability & Breath", "exercises": ["Plank", "Glute Bridge", "Bird Dog", "Cat-Cow Stretch"]},
            {"day": "Wednesday", "focus": "Lower Body Opening", "exercises": ["Hamstring Stretch", "Lunge", "Glute Bridge", "Calf Raise"]},
            {"day": "Thursday", "focus": "Shoulder & Upper Mobility", "exercises": ["Shoulder Warm-up", "Arm Circles", "Wall Push-up", "Cat-Cow Stretch"]},
            {"day": "Friday", "focus": "Balance & Full-Body Flow", "exercises": ["Squat", "Bird Dog", "Glute Bridge", "Hamstring Stretch", "Plank"]},
            {"day": "Saturday", "focus": "Gentle Recovery Sequence", "exercises": ["Cat-Cow Stretch", "Hamstring Stretch", "Shoulder Warm-up"]},
            {"day": "Sunday", "focus": "Rest & Meditation", "exercises": []},
        ],
        "exercises": [
            "Cat-Cow Stretch", "Hamstring Stretch", "Bird Dog", "Shoulder Warm-up",
            "Arm Circles", "Plank", "Glute Bridge", "Squat", "Lunge", "Calf Raise", "Wall Push-up",
        ],
    },
    # 6. SPORTS TRAINING PROGRAM
    {
        "id": "sports-1",
        "goal": "Sports Training",
        "name": "Sports Athletic Conditioning & Power",
        "difficulty": "Intermediate",
        "duration": "40 min",
        "duration_seconds": 2400,
        "equipment": "Bodyweight / Dumbbells",
        "target_muscles": ["Power", "Agility", "Lower Body", "Core", "Cardio"],
        "description": "Athletic conditioning combining explosive cardio drills, single-leg stability, rotational core strength, and upper-body power.",
        "objective": "Develop agility, stamina, single-leg stability, core rotation, and injury-resilient athletic conditioning.",
        "weekly_schedule": [
            {"day": "Monday", "focus": "Speed & Agility Cardio", "exercises": ["Jumping Jack", "High Knees", "Mountain Climber", "Burpee", "Plank"]},
            {"day": "Tuesday", "focus": "Lower-Body Power & Balance", "exercises": ["Squat", "Lunge", "Reverse Lunge", "Step-up", "Calf Raise"]},
            {"day": "Wednesday", "focus": "Rotational Core & Mobility", "exercises": ["Russian Twist", "Bicycle Crunch", "Bird Dog", "Hamstring Stretch"]},
            {"day": "Thursday", "focus": "Upper-Body Strength & Push", "exercises": ["Push-up", "Shoulder Press", "Dumbbell Row", "Tricep Dip", "Plank"]},
            {"day": "Friday", "focus": "Athletic Conditioning Circuit", "exercises": ["High Knees", "Squat", "Push-up", "Mountain Climber", "Burpee"]},
            {"day": "Saturday", "focus": "Active Recovery & Mobility", "exercises": ["Marching in Place", "Arm Circles", "Cat-Cow Stretch", "Hamstring Stretch"]},
            {"day": "Sunday", "focus": "Rest", "exercises": []},
        ],
        "exercises": [
            "Jumping Jack", "High Knees", "Mountain Climber", "Burpee", "Squat",
            "Lunge", "Reverse Lunge", "Step-up", "Calf Raise", "Russian Twist",
            "Bicycle Crunch", "Push-up", "Shoulder Press", "Dumbbell Row", "Tricep Dip",
            "Plank", "Bird Dog", "Cat-Cow Stretch", "Hamstring Stretch",
        ],
    },
]


def _build_exercise_entry(ex_def: Optional[ExerciseDefinition], name: str, exp: str = "Intermediate", perf_bonus: int = 0) -> Dict:
    base_sets = ex_def.default_sets if ex_def else 3
    base_reps = ex_def.default_reps if ex_def else 12
    base_rest = ex_def.default_rest if ex_def else "45s"

    if exp == "Beginner":
        sets = max(2, base_sets - 1)
        reps = max(6, round(base_reps * 0.75)) if base_reps > 1 else 1
        rest = "60s" if "30" in base_rest or "45" in base_rest else base_rest
        prog_note = "Beginner pace: focus on clean control before increasing speed."
    elif exp == "Advanced":
        sets = min(5, base_sets + 1)
        reps = (base_reps + 3 + perf_bonus) if base_reps > 1 else 1
        rest = "40s" if "60" in base_rest else base_rest
        prog_note = "Advanced progression: slow 3s eccentric lowering + minimal rest."
    else:
        sets = base_sets
        reps = (base_reps + perf_bonus) if base_reps > 1 else 1
        rest = base_rest
        prog_note = "Intermediate progression: add +2 reps next week once all sets reach >85% form."

    ai_ok = name in AI_SUPPORTED_EXERCISES or bool(ex_def and ex_def.ai_supported)
    return {
        "name": name,
        "sets": sets,
        "reps": reps,
        "rest": rest,
        "difficulty": ex_def.difficulty if ex_def else "Intermediate",
        "equipment": ex_def.equipment if ex_def else "Bodyweight",
        "target_muscles": ex_def.target_muscles if ex_def else "Full Body",
        "instructions": ex_def.instructions if ex_def else "",
        "mistakes": ex_def.mistakes if ex_def else "",
        "ai_supported": ai_ok,
        "ai_exercise_key": (ex_def.ai_exercise_key if ex_def and ex_def.ai_exercise_key else name) if ai_ok else None,
        "image_url": ex_def.image_url if ex_def else "",
        "progression_note": prog_note,
    }


def seed_workout_catalog(db: Session):
    """Seed exercises & the 4 goal workout templates cleanly into SQLite."""
    existing_ex = {e.name: e for e in db.query(ExerciseDefinition).all()}
    for item in INITIAL_EXERCISES:
        if item["name"] not in existing_ex:
            is_ai = item["name"] in AI_SUPPORTED_EXERCISES
            ex = ExerciseDefinition(
                name=item["name"],
                goal_categories=item["goal_categories"],
                difficulty=item["difficulty"],
                equipment=item["equipment"],
                target_muscles=item["target_muscles"],
                default_sets=item["default_sets"],
                default_reps=item["default_reps"],
                default_rest=item["default_rest"],
                instructions=item["instructions"],
                mistakes=item["mistakes"],
                ai_supported=is_ai,
                ai_exercise_key=item["name"] if is_ai else None,
            )
            db.add(ex)
    db.flush()

    ex_map = {e.name: e for e in db.query(ExerciseDefinition).all()}
    existing_plans = {p.id: p for p in db.query(WorkoutPlanTemplate).all()}
    for p in INITIAL_WORKOUT_PLANS:
        if p["id"] not in existing_plans:
            detailed_exs = [_build_exercise_entry(ex_map.get(n), n) for n in p["exercises"]]
            db.add(
                WorkoutPlanTemplate(
                    id=p["id"],
                    goal=p["goal"],
                    name=p["name"],
                    difficulty=p["difficulty"],
                    duration=p["duration"],
                    duration_seconds=p["duration_seconds"],
                    equipment=p["equipment"],
                    target_muscles=p["target_muscles"],
                    description=p["description"],
                    objective=p["objective"],
                    weekly_schedule=p["weekly_schedule"],
                    exercises=detailed_exs,
                    is_active=True,
                )
            )
    db.commit()


def build_personalized_program(db: Session, user: User, override_goal: Optional[str] = None) -> Dict:
    goal = normalize_goal(override_goal or user.fitness_goal)
    exp = user.fitness_experience or "Intermediate"
    equip = user.available_equipment or "Dumbbells"
    dur_min = int(user.workout_duration_min or 35)

    template = (
        db.query(WorkoutPlanTemplate)
        .filter(WorkoutPlanTemplate.goal == goal, WorkoutPlanTemplate.is_active == True)
        .first()
    )
    if not template:
        template = db.query(WorkoutPlanTemplate).first()

    # Inspect previous performance to tune progressive overload or recovery guidance
    recent = (
        db.query(WorkoutHistory)
        .filter(WorkoutHistory.user_id == user.id)
        .order_by(WorkoutHistory.created_at.desc())
        .limit(7)
        .all()
    )
    avg_prev_score = sum(float(r.avg_form_score or 0.0) for r in recent) / len(recent) if recent else None
    total_valid = sum(int(r.total_reps or 0) for r in recent)
    total_invalid = sum(int(r.invalid_reps or 0) for r in recent)
    error_rate = round((total_invalid / max(1, total_valid + total_invalid)) * 100, 1) if recent else 0.0

    perf_bonus = 0
    adjustment_reason = "Baseline personalized volume matched to your experience level and available time."
    deload_recommended = False
    if len(recent) >= 3 and avg_prev_score is not None and avg_prev_score >= 88.0 and error_rate <= 15.0:
        perf_bonus = 2
        adjustment_reason = (
            f"Progressive overload active (+2 reps): recent {len(recent)} sessions averaged "
            f"{avg_prev_score:.1f}% form score with low error rate ({error_rate}%)."
        )
    elif len(recent) >= 2 and avg_prev_score is not None and (avg_prev_score < 72.0 or error_rate >= 30.0):
        deload_recommended = True
        adjustment_reason = (
            f"Form-focus recovery adjustment: recent sessions averaged {avg_prev_score:.1f}% form "
            f"({error_rate}% invalid reps). Reduce tempo and prioritize posture over volume."
        )

    ex_map = {e.name: e for e in db.query(ExerciseDefinition).all()}

    # Bodyweight substitution map when user has no dumbbells/bench
    bodyweight_swaps = {
        "Dumbbell Row": "Plank",
        "Dumbbell Bench Press": "Push-up",
        "Romanian Deadlift": "Glute Bridge",
        "Shoulder Press": "Push-up",
        "Bicep Curl": "Tricep Dip",
        "Hammer Curl": "Push-up",
        "Lateral Raise": "Arm Circles",
    }

    adapted_exercises = []
    seen_names = set()
    for raw_ex in (template.exercises or []):
        name = raw_ex["name"] if isinstance(raw_ex, dict) else str(raw_ex)
        if equip == "Bodyweight" and name in bodyweight_swaps:
            name = bodyweight_swaps[name]
        if name in seen_names:
            continue
        seen_names.add(name)
        entry = _build_exercise_entry(ex_map.get(name), name, exp=exp, perf_bonus=perf_bonus)
        if deload_recommended:
            entry["sets"] = max(2, entry["sets"] - 1)
            entry["progression_note"] = "Form-first week: slow controlled reps, prioritize depth & alignment."
        adapted_exercises.append(entry)

    # Scale exercise count cleanly to match user's available workout duration
    max_ex = 5 if dur_min <= 20 else (7 if dur_min <= 30 else (10 if dur_min <= 45 else len(adapted_exercises)))
    session_exercises = adapted_exercises[:max_ex]

    from datetime import timedelta
    ist = timezone(timedelta(hours=5, minutes=30))
    now_ist = datetime.now(ist)
    today_str = now_ist.strftime("%Y-%m-%d")
    today_day = now_ist.strftime("%A")

    # Fetch completion tracking for current week (Mon..Sun)
    monday_dt = now_ist - timedelta(days=now_ist.weekday())
    monday_str = monday_dt.strftime("%Y-%m-%d")
    week_completions = (
        db.query(WorkoutDayCompletion)
        .filter(
            WorkoutDayCompletion.user_id == user.id,
            WorkoutDayCompletion.date >= monday_str,
            WorkoutDayCompletion.completed == True,
        )
        .all()
    )
    completed_dates = {c.date for c in week_completions}
    completed_days_map = {c.day_of_week.lower(): c.date for c in week_completions}

    enriched_schedule = []
    for idx, day_row in enumerate(template.weekly_schedule or []):
        row_copy = dict(day_row)
        d_name = row_copy.get("day", "")
        day_date = (monday_dt + timedelta(days=idx)).strftime("%Y-%m-%d")
        row_copy["date"] = day_date
        row_copy["is_today"] = d_name.lower() == today_day.lower()
        row_copy["completed"] = (day_date in completed_dates) or (d_name.lower() in completed_days_map)
        # Swap bodyweight exercises inside weekly schedule preview cleanly & deduplicate
        raw_day_exs = row_copy.get("exercises", []) or []
        if equip == "Bodyweight":
            dedup = []
            for n in raw_day_exs:
                swapped = bodyweight_swaps.get(n, n)
                if swapped not in dedup:
                    dedup.append(swapped)
            row_copy["exercises"] = dedup
        enriched_schedule.append(row_copy)

    today_sched = next((d for d in enriched_schedule if d["day"].lower() == today_day.lower()), None)
    if not today_sched and enriched_schedule:
        today_sched = enriched_schedule[0]

    today_ex_names = []
    for n in (today_sched.get("exercises", []) if today_sched else []):
        swapped = bodyweight_swaps.get(n, n) if equip == "Bodyweight" else n
        if swapped not in today_ex_names:
            today_ex_names.append(swapped)

    today_detailed = []
    for n in today_ex_names:
        entry = _build_exercise_entry(ex_map.get(n), n, exp=exp, perf_bonus=perf_bonus)
        if deload_recommended:
            entry["sets"] = max(2, entry["sets"] - 1)
            entry["progression_note"] = "Form-first week: slow controlled reps, prioritize depth & alignment."
        today_detailed.append(entry)

    recommendations = [adjustment_reason]
    if equip == "Bodyweight":
        recommendations.append("Dumbbell movements were automatically swapped with equivalent bodyweight exercises.")
    elif equip == "Full Gym":
        recommendations.append("Full Gym profile: you may progressively add light-to-moderate cable/barbell resistance once form stays >85%.")
    if dur_min <= 20:
        recommendations.append(f"Compact {dur_min}-min circuit mode enabled: keep rest intervals tight at 30–45s.")

    return {
        "id": template.id,
        "goal": template.goal,
        "name": template.name,
        "objective": template.objective,
        "description": template.description,
        "difficulty": exp,
        "duration": f"{dur_min} min",
        "duration_seconds": dur_min * 60,
        "equipment": equip,
        "target_muscles": template.target_muscles or [],
        "personalization": {
            "experience": exp,
            "equipment": equip,
            "duration_min": dur_min,
            "avg_recent_form_score": round(avg_prev_score, 1) if avg_prev_score is not None else None,
            "recent_sessions_analyzed": len(recent),
            "error_rate_pct": error_rate,
            "progression_bonus_reps": perf_bonus,
            "deload_recommended": deload_recommended,
            "adjustment_reason": adjustment_reason,
        },
        "today_date": today_str,
        "today_day": today_day,
        "today_focus": today_sched.get("focus", "Rest / Recovery") if today_sched else "Full Body",
        "completed_today": bool(today_sched and today_sched.get("completed")),
        "completed_days_this_week": len(completed_dates),
        "today_exercises": today_detailed,
        "weekly_schedule": enriched_schedule,
        "exercises": adapted_exercises,
        "featured_session": session_exercises,
        "recommendations": recommendations,
    }
