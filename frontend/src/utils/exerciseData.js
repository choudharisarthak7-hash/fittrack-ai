/**
 * Detailed Exercise Data & 3D Figure Poses for 15 Exercises
 * Figure 1: START position
 * Figure 2: MIDDLE / PEAK ROM position
 * Figure 3: END / RETURN position
 */

export const EXERCISE_GUIDES = {
  "Squat": {
    name: "Squat",
    targetMuscles: "Quadriceps, Glutes, Hamstrings, Core",
    equipment: "Bodyweight / Dumbbells / Barbell",
    difficulty: "Beginner / Intermediate",
    breathing: "Inhale while descending, exhale while pressing back up.",
    correctPosture: "Keep chest tall, weight balanced over mid-foot, knees tracking inline with toes.",
    commonMistakes: [
      "Knee valgus collapse (knees caving inward)",
      "Lifting heels off the ground",
      "Excessive forward torso leaning"
    ],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Tall upright standing stance with feet shoulder-width apart", pose: { hipAngle: 180, kneeAngle: 180, armAngle: 90 } },
      fig2: { label: "Figure 2 - Middle", desc: "Deep squat downward stance with knees bent to 90 degrees", pose: { hipAngle: 95, kneeAngle: 90, armAngle: 90 } },
      fig3: { label: "Figure 3 - End", desc: "Explosive return to upright starting standing position", pose: { hipAngle: 180, kneeAngle: 180, armAngle: 90 } }
    }
  },
  "Push-up": {
    name: "Push-up",
    targetMuscles: "Chest, Anterior Deltoids, Triceps, Core",
    equipment: "Bodyweight",
    difficulty: "Beginner / Intermediate",
    breathing: "Inhale lowering chest to floor, exhale pressing upward.",
    correctPosture: "Straight rigid plank line from head to heels, elbows angled 45 degrees back.",
    commonMistakes: [
      "Sagging lower back or hips",
      "Flaring elbows 90 degrees outward",
      "Partial depth range of motion"
    ],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "High plank position with arms extended beneath shoulders", pose: { elbowAngle: 180, bodyAngle: 180, armAngle: 90 } },
      fig2: { label: "Figure 2 - Middle", desc: "Chest lowered near floor with elbows flexed to 90 degrees", pose: { elbowAngle: 90, bodyAngle: 180, armAngle: 90 } },
      fig3: { label: "Figure 3 - End", desc: "Press body back up into full arm lock high plank", pose: { elbowAngle: 180, bodyAngle: 180, armAngle: 90 } }
    }
  },
  "Lunge": {
    name: "Lunge",
    targetMuscles: "Quadriceps, Glutes, Hamstrings, Calves",
    equipment: "Bodyweight / Dumbbells",
    difficulty: "Intermediate",
    breathing: "Inhale stepping down into lunge, exhale driving backward.",
    correctPosture: "Torso stays upright, front knee bent to 90 degrees directly above ankle.",
    commonMistakes: [
      "Front knee pushing past toes",
      "Torso collapsing forward",
      "Back knee slamming hard on ground"
    ],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Standing feet hip-width apart with arms by sides", pose: { kneeAngle: 180, hipAngle: 180 } },
      fig2: { label: "Figure 2 - Middle", desc: "Front knee flexed 90 degrees, back knee lowered toward floor", pose: { kneeAngle: 90, hipAngle: 100 } },
      fig3: { label: "Figure 3 - End", desc: "Drive off front heel to return to tall standing position", pose: { kneeAngle: 180, hipAngle: 180 } }
    }
  },
  "Bicep Curl": {
    name: "Bicep Curl",
    targetMuscles: "Biceps Brachii, Brachialis",
    equipment: "Dumbbells / Resistance Band",
    difficulty: "Beginner",
    breathing: "Exhale curling weight upward, inhale controlled lower.",
    correctPosture: "Keep elbows pinned tightly against ribs, refrain from swinging torso.",
    commonMistakes: [
      "Swinging hips or back for momentum",
      "Elbows drifting forward",
      "Dropping weight quickly without eccentric tension"
    ],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Arms fully extended downward holding dumbbells at thighs", pose: { elbowAngle: 175, shoulderAngle: 0 } },
      fig2: { label: "Figure 2 - Middle", desc: "Palms curled upward toward shoulders with bicep peak contraction", pose: { elbowAngle: 40, shoulderAngle: 0 } },
      fig3: { label: "Figure 3 - End", desc: "Smooth controlled eccentric lower back to extended start position", pose: { elbowAngle: 175, shoulderAngle: 0 } }
    }
  },
  "Hammer Curl": {
    name: "Hammer Curl",
    targetMuscles: "Brachialis, Forearms, Biceps",
    equipment: "Dumbbells",
    difficulty: "Beginner",
    breathing: "Exhale on upward curl, inhale lowering.",
    correctPosture: "Neutral wrist grip with thumbs pointing up throughout curl.",
    commonMistakes: ["Curling wrists inward", "Swinging elbows"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Neutral grip extended downward", pose: { elbowAngle: 170 } },
      fig2: { label: "Figure 2 - Middle", desc: "Curled to 45 degrees maintaining neutral thumb-up grip", pose: { elbowAngle: 45 } },
      fig3: { label: "Figure 3 - End", desc: "Lowered back to starting neutral stance", pose: { elbowAngle: 170 } }
    }
  },
  "Shoulder Press": {
    name: "Shoulder Press",
    targetMuscles: "Anterior Deltoid, Lateral Deltoid, Triceps",
    equipment: "Dumbbells / Barbell",
    difficulty: "Intermediate",
    breathing: "Exhale pressing overhead, inhale lowering to chin level.",
    correctPosture: "Keep core locked, press directly overhead inline with ear canal.",
    commonMistakes: ["Arching lumbar spine backward", "Partial overhead lockout"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Dumbbells at ear/shoulder height with elbows flexed 90 degrees", pose: { elbowAngle: 90, shoulderAngle: 90 } },
      fig2: { label: "Figure 2 - Middle", desc: "Dumbbells pressed fully overhead with extended arms", pose: { elbowAngle: 175, shoulderAngle: 165 } },
      fig3: { label: "Figure 3 - End", desc: "Controlled lower back to shoulder height starting point", pose: { elbowAngle: 90, shoulderAngle: 90 } }
    }
  },
  "Lateral Raise": {
    name: "Lateral Raise",
    targetMuscles: "Lateral Deltoid (Side Shoulder)",
    equipment: "Dumbbells",
    difficulty: "Beginner",
    breathing: "Exhale raising arms sideways, inhale lowering.",
    correctPosture: "Raise arms out to sides until parallel with floor, slight elbow bend.",
    commonMistakes: ["Shrugging neck muscles", "Swinging waist for momentum"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Dumbbells hanging in front of thighs", pose: { armAngle: 10 } },
      fig2: { label: "Figure 2 - Middle", desc: "Arms raised laterally out to shoulder height parallel to floor", pose: { armAngle: 90 } },
      fig3: { label: "Figure 3 - End", desc: "Lowered slowly back to front of thighs", pose: { armAngle: 10 } }
    }
  },
  "Tricep Dip": {
    name: "Tricep Dip",
    targetMuscles: "Triceps, Chest, Deltoids",
    equipment: "Chair / Bench / Parallel Bars",
    difficulty: "Intermediate",
    breathing: "Inhale lowering hips, exhale pressing back up.",
    correctPosture: "Keep torso vertical and close to bench, lower until elbows reach 90 degrees.",
    commonMistakes: ["Slouching shoulders forward", "Shallow dip depth"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Arms locked straight supporting body on bench edge", pose: { elbowAngle: 175 } },
      fig2: { label: "Figure 2 - Middle", desc: "Hips lowered vertically with elbows bent to 90 degrees", pose: { elbowAngle: 90 } },
      fig3: { label: "Figure 3 - End", desc: "Press back upward to full arm extension lockout", pose: { elbowAngle: 175 } }
    }
  },
  "Plank": {
    name: "Plank",
    targetMuscles: "Transverse Abdominis, Glutes, Shoulders",
    equipment: "Mat",
    difficulty: "Beginner",
    breathing: "Rhythmic deep breathing while maintaining tension.",
    correctPosture: "Rigid straight line from head to heels, forearms flat on floor.",
    commonMistakes: ["Sagging hips down", "Piking butt up into air"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Set forearms shoulder-width apart on mat", pose: { bodyAngle: 180 } },
      fig2: { label: "Figure 2 - Middle", desc: "Hold rigid straight plank line engaging abdominals", pose: { bodyAngle: 180 } },
      fig3: { label: "Figure 3 - End", desc: "Maintain solid posture for targeted hold duration", pose: { bodyAngle: 180 } }
    }
  },
  "Sit-up": {
    name: "Sit-up",
    targetMuscles: "Rectus Abdominis, Hip Flexors",
    equipment: "Mat",
    difficulty: "Beginner",
    breathing: "Exhale curling trunk upward, inhale lowering down.",
    correctPosture: "Feet flat on floor, curl spine up smoothly until chest reaches knees.",
    commonMistakes: ["Yanking neck with hands", "Lifting feet off floor"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Lying flat on back with knees bent and feet flat", pose: { trunkAngle: 180 } },
      fig2: { label: "Figure 2 - Middle", desc: "Abdominals contracted lifting torso upright to knees", pose: { trunkAngle: 65 } },
      fig3: { label: "Figure 3 - End", desc: "Lower upper back smoothly back down to mat", pose: { trunkAngle: 180 } }
    }
  },
  "Crunch": {
    name: "Crunch",
    targetMuscles: "Upper Abdominals",
    equipment: "Mat",
    difficulty: "Beginner",
    breathing: "Exhale on crunch flex, inhale on release.",
    correctPosture: "Contract abs to lift shoulder blades off ground without straining neck.",
    commonMistakes: ["Pulling neck with hands", "Lifting lower back off mat"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Lying supine with knees flexed", pose: { trunkAngle: 180 } },
      fig2: { label: "Figure 2 - Middle", desc: "Upper back lifted 30 degrees squeezing upper abs", pose: { trunkAngle: 135 } },
      fig3: { label: "Figure 3 - End", desc: "Return upper back to floor mat", pose: { trunkAngle: 180 } }
    }
  },
  "Leg Raise": {
    name: "Leg Raise",
    targetMuscles: "Lower Abdominals, Hip Flexors",
    equipment: "Mat",
    difficulty: "Intermediate",
    breathing: "Exhale raising legs vertically, inhale lowering down.",
    correctPosture: "Keep lower back pressed firmly into floor as legs raise and lower.",
    commonMistakes: ["Arching lower back off floor", "Bending knees excessively"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Lying flat with legs extended hovering slightly above floor", pose: { legAngle: 170 } },
      fig2: { label: "Figure 2 - Middle", desc: "Legs raised straight up to 90 degree vertical position", pose: { legAngle: 90 } },
      fig3: { label: "Figure 3 - End", desc: "Controlled lower back down without touching floor", pose: { legAngle: 170 } }
    }
  },
  "Jumping Jack": {
    name: "Jumping Jack",
    targetMuscles: "Full Body, Calves, Shoulders, Cardio",
    equipment: "None",
    difficulty: "Beginner",
    breathing: "Continuous rhythmic breathing.",
    correctPosture: "Land softly on balls of feet, full overhead arm range.",
    commonMistakes: ["Landing heavily on heels", "Incomplete arm clap overhead"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Standing feet together, arms by sides", pose: { open: false } },
      fig2: { label: "Figure 2 - Middle", desc: "Jumping feet wide while clapping hands overhead", pose: { open: true } },
      fig3: { label: "Figure 3 - End", desc: "Jump back to starting feet-together stance", pose: { open: false } }
    }
  },
  "Mountain Climber": {
    name: "Mountain Climber",
    targetMuscles: "Core, Shoulders, Hip Flexors, Cardio",
    equipment: "Mat",
    difficulty: "Intermediate",
    breathing: "Rhythmic rapid breathing.",
    correctPosture: "Hold tight push-up plank position while driving knees rapidly.",
    commonMistakes: ["Bouncing hips up into air", "Short knee drives"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "High plank position ready for movement", pose: { knee: "back" } },
      fig2: { label: "Figure 2 - Middle", desc: "Right knee driven forward close to chest", pose: { knee: "right_forward" } },
      fig3: { label: "Figure 3 - End", desc: "Rapid switch driving left knee to chest", pose: { knee: "left_forward" } }
    }
  },
  "Burpee": {
    name: "Burpee",
    targetMuscles: "Full Body, Chest, Quads, Core, Cardio",
    equipment: "None",
    difficulty: "Advanced",
    breathing: "Exhale on overhead jump, inhale dropping into squat plank.",
    correctPosture: "Fluid transition: Squat -> Plank -> Push-up -> Jump.",
    commonMistakes: ["Skipping push-up phase", "Slouching lower back during plank"],
    figures: {
      fig1: { label: "Figure 1 - Start", desc: "Standing tall position ready to drop", pose: { stage: 1 } },
      fig2: { label: "Figure 2 - Middle", desc: "Plank push-up position down on mat", pose: { stage: 2 } },
      fig3: { label: "Figure 3 - End", desc: "Explosive vertical jump with arms overhead", pose: { stage: 3 } }
    }
  }
};

// Detailed reference card configuration matching reference layout
export const EXERCISE_CARD_DATA = {
  "Push-up": {
    name: "Push-up",
    instructions: [
      "Keep your body straight",
      "Lower your chest toward the floor",
      "Keep your elbows controlled",
      "Push through your hands",
      "Return to the starting position"
    ],
    primaryMuscles: ["Chest", "Triceps", "Shoulders"],
    secondaryMuscles: ["Core"],
    primaryRegionKeys: ["chest", "triceps", "deltoids"],
    secondaryRegionKeys: ["abs"]
  },
  "Squat": {
    name: "Squat",
    instructions: [
      "Keep your back straight",
      "Push your hips back",
      "Go down until your thighs are parallel",
      "Keep your knees aligned with your toes",
      "Return to the starting position"
    ],
    primaryMuscles: ["Quadriceps", "Glutes"],
    secondaryMuscles: ["Hamstrings", "Core"],
    primaryRegionKeys: ["quads", "glutes"],
    secondaryRegionKeys: ["hamstrings", "abs"]
  },
  "Lunge": {
    name: "Lunge",
    instructions: [
      "Keep your torso upright",
      "Step forward with one leg",
      "Lower your hips until both knees are 90°",
      "Keep your front knee aligned",
      "Push back to the starting position"
    ],
    primaryMuscles: ["Quadriceps", "Glutes"],
    secondaryMuscles: ["Hamstrings", "Core"],
    primaryRegionKeys: ["quads", "glutes"],
    secondaryRegionKeys: ["hamstrings", "calves", "abs"]
  },
  "Bicep Curl": {
    name: "Bicep Curl",
    instructions: [
      "Keep your elbows close to your body",
      "Curl the weights up",
      "Squeeze your biceps",
      "Lower the weights slowly",
      "Fully extend your arms"
    ],
    primaryMuscles: ["Biceps"],
    secondaryMuscles: ["Forearms", "Shoulders"],
    primaryRegionKeys: ["biceps"],
    secondaryRegionKeys: ["forearms", "deltoids"]
  },
  "Hammer Curl": {
    name: "Hammer Curl",
    instructions: [
      "Keep your elbows close to your body",
      "Hold weights with palms facing in",
      "Curl up without rotating your hands",
      "Squeeze your forearms",
      "Lower slowly"
    ],
    primaryMuscles: ["Biceps", "Forearms"],
    secondaryMuscles: ["Brachialis", "Shoulders"],
    primaryRegionKeys: ["biceps", "forearms"],
    secondaryRegionKeys: ["brachialis", "deltoids"]
  },
  "Shoulder Press": {
    name: "Shoulder Press",
    instructions: [
      "Keep your back straight",
      "Start with weights at shoulder level",
      "Press up until arms are extended",
      "Keep your core tight",
      "Lower with control"
    ],
    primaryMuscles: ["Shoulders"],
    secondaryMuscles: ["Triceps", "Core"],
    primaryRegionKeys: ["deltoids"],
    secondaryRegionKeys: ["triceps", "chest", "abs"]
  },
  "Lateral Raise": {
    name: "Lateral Raise",
    instructions: [
      "Keep a slight bend in your elbows",
      "Raise your arms to the side",
      "Stop at shoulder height",
      "Keep your back straight",
      "Lower with control"
    ],
    primaryMuscles: ["Shoulders"],
    secondaryMuscles: ["Traps", "Core"],
    primaryRegionKeys: ["deltoids"],
    secondaryRegionKeys: ["traps", "abs"]
  },
  "Tricep Dip": {
    name: "Tricep Dip",
    instructions: [
      "Keep your hands on the bench",
      "Lower your body by bending elbows",
      "Keep your back close to the bench",
      "Push up to the starting position",
      "Don't flare your elbows"
    ],
    primaryMuscles: ["Triceps"],
    secondaryMuscles: ["Shoulders", "Chest"],
    primaryRegionKeys: ["triceps"],
    secondaryRegionKeys: ["deltoids", "chest"]
  },
  "Plank": {
    name: "Plank",
    instructions: [
      "Keep your body in a straight line",
      "Engage your core",
      "Keep your elbows under shoulders",
      "Hold the position",
      "Breathe normally"
    ],
    primaryMuscles: ["Core"],
    secondaryMuscles: ["Shoulders", "Glutes"],
    primaryRegionKeys: ["abs"],
    secondaryRegionKeys: ["deltoids", "glutes"]
  },
  "Sit-up": {
    name: "Sit-up",
    instructions: [
      "Lie on your back with knees bent",
      "Keep your feet flat",
      "Lift your upper body",
      "Squeeze your abs",
      "Lower with control"
    ],
    primaryMuscles: ["Abs"],
    secondaryMuscles: ["Hip Flexors", "Lower Back"],
    primaryRegionKeys: ["abs"],
    secondaryRegionKeys: ["hipFlexors"]
  },
  "Crunch": {
    name: "Crunch",
    instructions: [
      "Lie on your back with knees bent",
      "Keep your hands behind your head",
      "Lift your shoulders",
      "Squeeze your abs",
      "Lower with control"
    ],
    primaryMuscles: ["Abs"],
    secondaryMuscles: ["Hip Flexors", "Lower Back"],
    primaryRegionKeys: ["abs"],
    secondaryRegionKeys: ["hipFlexors"]
  },
  "Leg Raise": {
    name: "Leg Raise",
    instructions: [
      "Lie on your back",
      "Keep your lower back on the floor",
      "Raise your legs slowly",
      "Stop at the top",
      "Lower with control"
    ],
    primaryMuscles: ["Lower Abs"],
    secondaryMuscles: ["Hip Flexors", "Core"],
    primaryRegionKeys: ["lowerAbs"],
    secondaryRegionKeys: ["hipFlexors", "abs"]
  },
  "Jumping Jack": {
    name: "Jumping Jack",
    instructions: [
      "Start with feet together",
      "Jump while spreading your legs",
      "Raise your arms overhead",
      "Return to starting position",
      "Keep a steady pace"
    ],
    primaryMuscles: ["Full Body"],
    secondaryMuscles: ["Legs", "Shoulders"],
    primaryRegionKeys: ["deltoids", "quads"],
    secondaryRegionKeys: ["calves", "abs"]
  },
  "Mountain Climber": {
    name: "Mountain Climber",
    instructions: [
      "Start in a high plank position",
      "Bring one knee to your chest",
      "Switch legs quickly",
      "Keep your core tight",
      "Maintain a steady rhythm"
    ],
    primaryMuscles: ["Core", "Legs"],
    secondaryMuscles: ["Shoulders", "Chest"],
    primaryRegionKeys: ["abs", "quads"],
    secondaryRegionKeys: ["deltoids", "chest"]
  },
  "Burpee": {
    name: "Burpee",
    instructions: [
      "Start in a squat position",
      "Place hands on the floor",
      "Kick your feet back (plank)",
      "Return feet forward",
      "Jump up with arms overhead"
    ],
    primaryMuscles: ["Full Body"],
    secondaryMuscles: ["Legs", "Core"],
    primaryRegionKeys: ["chest", "quads", "deltoids"],
    secondaryRegionKeys: ["abs", "glutes"]
  }
};

