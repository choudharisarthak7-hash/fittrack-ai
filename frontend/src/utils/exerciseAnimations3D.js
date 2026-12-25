import * as THREE from 'three';

/**
 * Bone names inside AthleticHumanTrainer3D skeleton hierarchy.
 * All Euler keyframes use XYZ rotation order in radians.
 */
export const TRAINER_BONES = [
  'pelvis',
  'spine',
  'chest',
  'head',
  'leftShoulder',
  'leftElbow',
  'rightShoulder',
  'rightElbow',
  'leftHip',
  'leftKnee',
  'leftAnkle',
  'rightHip',
  'rightKnee',
  'rightAnkle',
];

const ZERO_ROT = [0, 0, 0];
const DEFAULT_STAND_POS = [0, 0.94, 0];

const STAND_BASE = {
  pelvisPos: DEFAULT_STAND_POS,
  pelvis: ZERO_ROT,
  spine: ZERO_ROT,
  chest: ZERO_ROT,
  head: ZERO_ROT,
  leftShoulder: [-0.08, 0, -0.08],
  leftElbow: [-0.14, 0, 0],
  rightShoulder: [-0.08, 0, 0.08],
  rightElbow: [-0.14, 0, 0],
  leftHip: [0, 0, -0.03],
  leftKnee: [0.05, 0, 0],
  leftAnkle: [-0.05, 0, 0],
  rightHip: [0, 0, 0.03],
  rightKnee: [0.05, 0, 0],
  rightAnkle: [-0.05, 0, 0],
};

function mergePose(base, patch = {}) {
  return {
    pelvisPos: patch.pelvisPos || base.pelvisPos || DEFAULT_STAND_POS,
    pelvis: patch.pelvis || base.pelvis || ZERO_ROT,
    spine: patch.spine || base.spine || ZERO_ROT,
    chest: patch.chest || base.chest || ZERO_ROT,
    head: patch.head || base.head || ZERO_ROT,
    leftShoulder: patch.leftShoulder || base.leftShoulder || ZERO_ROT,
    leftElbow: patch.leftElbow || base.leftElbow || ZERO_ROT,
    rightShoulder: patch.rightShoulder || base.rightShoulder || ZERO_ROT,
    rightElbow: patch.rightElbow || base.rightElbow || ZERO_ROT,
    leftHip: patch.leftHip || base.leftHip || ZERO_ROT,
    leftKnee: patch.leftKnee || base.leftKnee || ZERO_ROT,
    leftAnkle: patch.leftAnkle || base.leftAnkle || ZERO_ROT,
    rightHip: patch.rightHip || base.rightHip || ZERO_ROT,
    rightKnee: patch.rightKnee || base.rightKnee || ZERO_ROT,
    rightAnkle: patch.rightAnkle || base.rightAnkle || ZERO_ROT,
  };
}

function degPose(p) {
  return mergePose(STAND_BASE, p);
}

/**
 * Full 33+ Exercise 3D Animation Specifications aligned with backend workout_catalog.py & exerciseRegistry.js
 */
export const EXERCISE_3D_CATALOG = {
  'Push-up': {
    id: 'Push-up',
    category: 'Upper Body',
    aliases: ['push-up', 'pushup', 'push up'],
    props: 'mat',
    cameraView: [2.3, 1.0, 2.0],
    highlightMuscles: ['chest', 'triceps', 'shoulders'],
    targetMuscles: 'Pectorals, Triceps, Anterior Deltoids, Core',
    equipment: 'Bodyweight / Mat',
    instructions: 'Maintain a rigid plank line from head to heels, lower chest smoothly toward the floor with elbows at 45 degrees, then press to lockout.',
    mistakes: ['Sagging hips or arching lower back', 'Flaring elbows out 90 degrees', 'Half-depth repetitions'],
    stages: {
      start: {
        label: 'High Plank Start',
        desc: 'Hands planted beneath shoulders, arms straight, spine & glutes locked in a straight plank line.',
        pose: degPose({
          pelvisPos: [0, 0.25, -0.05],
          pelvis: [1.31, 0, 0],
          head: [-0.62, 0, 0],
          leftShoulder: [-1.31, 0, -0.06],
          rightShoulder: [-1.31, 0, 0.06],
          leftElbow: [-0.08, 0, 0],
          rightElbow: [-0.08, 0, 0],
        }),
      },
      middle: {
        label: 'Lowered Chest (Peak Tension)',
        desc: 'Chest lowered near the mat with elbows bent ~90 degrees back at 45 degrees and core engaged.',
        pose: degPose({
          pelvisPos: [0, 0.16, -0.02],
          pelvis: [1.49, 0, 0],
          head: [-0.75, 0, 0],
          leftShoulder: [-0.92, 0, -0.58],
          rightShoulder: [-0.92, 0, 0.58],
          leftElbow: [-1.55, 0, 0],
          rightElbow: [-1.55, 0, 0],
        }),
      },
      end: {
        label: 'Full Lockout Return',
        desc: 'Drive forcefully through palms to extend both arms back to high plank without locking neck or sagging hips.',
        pose: degPose({
          pelvisPos: [0, 0.25, -0.05],
          pelvis: [1.31, 0, 0],
          head: [-0.62, 0, 0],
          leftShoulder: [-1.31, 0, -0.06],
          rightShoulder: [-1.31, 0, 0.06],
          leftElbow: [-0.06, 0, 0],
          rightElbow: [-0.06, 0, 0],
        }),
      },
    },
  },

  'Incline Push-up': {
    id: 'Incline Push-up',
    category: 'Upper Body',
    aliases: ['incline push-up', 'incline pushup'],
    props: 'bench',
    cameraView: [2.3, 1.15, 2.0],
    highlightMuscles: ['chest', 'triceps'],
    targetMuscles: 'Lower Chest, Triceps, Core',
    equipment: 'Bench / Elevated Surface',
    instructions: 'Place hands firmly on bench edge, keep body straight and lower chest cleanly to bench height before pressing back up.',
    mistakes: ['Hingeing at hips', 'Rounding shoulders toward ears'],
    stages: {
      start: {
        label: 'Incline Plank Setup',
        desc: 'Hands fixed on bench with straight body angled cleanly down to toes.',
        pose: degPose({
          pelvisPos: [0, 0.44, -0.1],
          pelvis: [0.95, 0, 0],
          head: [-0.45, 0, 0],
          leftShoulder: [-1.1, 0, -0.06],
          rightShoulder: [-1.1, 0, 0.06],
          leftElbow: [-0.08, 0, 0],
          rightElbow: [-0.08, 0, 0],
        }),
      },
      middle: {
        label: 'Chest to Bench',
        desc: 'Bend elbows smoothly lowering lower chest toward bench edge while holding tight core alignment.',
        pose: degPose({
          pelvisPos: [0, 0.34, 0.0],
          pelvis: [1.14, 0, 0],
          head: [-0.55, 0, 0],
          leftShoulder: [-0.82, 0, -0.45],
          rightShoulder: [-0.82, 0, 0.45],
          leftElbow: [-1.45, 0, 0],
          rightElbow: [-1.45, 0, 0],
        }),
      },
      end: {
        label: 'Press to Extension',
        desc: 'Press upward through bench evenly back to full arm extension.',
        pose: degPose({
          pelvisPos: [0, 0.44, -0.1],
          pelvis: [0.95, 0, 0],
          head: [-0.45, 0, 0],
          leftShoulder: [-1.1, 0, -0.06],
          rightShoulder: [-1.1, 0, 0.06],
          leftElbow: [-0.08, 0, 0],
          rightElbow: [-0.08, 0, 0],
        }),
      },
    },
  },

  'Wall Push-up': {
    id: 'Wall Push-up',
    category: 'Upper Body',
    aliases: ['wall push-up', 'wall pushup'],
    props: 'wall',
    cameraView: [2.25, 1.25, 2.1],
    highlightMuscles: ['chest', 'triceps', 'shoulders'],
    targetMuscles: 'Chest, Anterior Deltoids, Triceps',
    equipment: 'Wall / Bodyweight',
    instructions: 'Stand arm’s length from wall with palms pressed flat at chest level; bend elbows smoothly and press back.',
    mistakes: ['Arching lower back', 'Bouncing off wall'],
    stages: {
      start: {
        label: 'Wall Stance Start',
        desc: 'Stand tall leaning slightly forward with straight arms flat against the wall.',
        pose: degPose({
          pelvisPos: [0, 0.93, -0.05],
          pelvis: [0.16, 0, 0],
          leftShoulder: [-1.32, 0, -0.08],
          rightShoulder: [-1.32, 0, 0.08],
          leftElbow: [-0.08, 0, 0],
          rightElbow: [-0.08, 0, 0],
        }),
      },
      middle: {
        label: 'Lower Toward Wall',
        desc: 'Flex elbows smoothly bringing chest close to hands while heels stay planted.',
        pose: degPose({
          pelvisPos: [0, 0.91, 0.14],
          pelvis: [0.34, 0, 0],
          leftShoulder: [-1.05, 0, -0.45],
          rightShoulder: [-1.05, 0, 0.45],
          leftElbow: [-1.45, 0, 0],
          rightElbow: [-1.45, 0, 0],
        }),
      },
      end: {
        label: 'Push Back Upright',
        desc: 'Extend elbows cleanly back to starting wall stance.',
        pose: degPose({
          pelvisPos: [0, 0.93, -0.05],
          pelvis: [0.16, 0, 0],
          leftShoulder: [-1.32, 0, -0.08],
          rightShoulder: [-1.32, 0, 0.08],
          leftElbow: [-0.08, 0, 0],
          rightElbow: [-0.08, 0, 0],
        }),
      },
    },
  },

  'Squat': {
    id: 'Squat',
    category: 'Lower Body',
    aliases: ['squat', 'squats', 'bodyweight squat'],
    props: 'none',
    cameraView: [2.1, 1.2, 2.3],
    highlightMuscles: ['quads', 'glutes', 'hamstrings'],
    targetMuscles: 'Quadriceps, Glutes, Hamstrings, Core',
    equipment: 'Bodyweight / Dumbbells',
    instructions: 'Stand shoulder-width apart, hinge hips backward and bend knees until thighs reach parallel, then drive through heels to stand.',
    mistakes: ['Knees caving inward', 'Lifting heels off ground', 'Rounding lower back'],
    stages: {
      start: {
        label: 'Upright Athletic Stance',
        desc: 'Feet shoulder-width apart, chest tall, core braced with balanced posture.',
        pose: degPose({
          leftShoulder: [-0.14, 0, -0.1],
          rightShoulder: [-0.14, 0, 0.1],
          leftElbow: [-0.28, 0, 0],
          rightElbow: [-0.28, 0, 0],
          leftHip: [-0.05, 0, -0.1],
          rightHip: [-0.05, 0, 0.1],
        }),
      },
      middle: {
        label: '90-Degree Squat Depth',
        desc: 'Hips driven back and down until thighs are parallel to the floor with knees tracking over toes.',
        pose: degPose({
          pelvisPos: [0, 0.59, -0.08],
          spine: [0.24, 0, 0],
          chest: [0.16, 0, 0],
          head: [-0.22, 0, 0],
          leftShoulder: [-1.42, 0, 0.04],
          rightShoulder: [-1.42, 0, -0.04],
          leftElbow: [-0.3, 0, 0],
          rightElbow: [-0.3, 0, 0],
          leftHip: [-1.42, 0, -0.14],
          rightHip: [-1.42, 0, 0.14],
          leftKnee: [1.72, 0, 0],
          rightKnee: [1.72, 0, 0],
          leftAnkle: [-0.3, 0, 0],
          rightAnkle: [-0.3, 0, 0],
        }),
      },
      end: {
        label: 'Full Hip & Knee Lockout',
        desc: 'Drive upward evenly through mid-foot and heels back into tall upright standing.',
        pose: degPose({
          leftShoulder: [-0.12, 0, -0.09],
          rightShoulder: [-0.12, 0, 0.09],
          leftHip: [-0.04, 0, -0.1],
          rightHip: [-0.04, 0, 0.1],
        }),
      },
    },
  },

  'Barbell Squat': {
    id: 'Barbell Squat',
    category: 'Lower Body',
    aliases: ['barbell squat', 'barbell back squat', 'back squat', 'bb squat'],
    props: 'barbell',
    cameraView: [1.85, 1.05, 2.35],
    highlightMuscles: ['quads', 'glutes', 'hamstrings', 'back'],
    targetMuscles: 'Quadriceps, Gluteus Maximus, Adductor Magnus, Hamstrings, Erector Spinae',
    equipment: 'Barbell',
    instructions: 'Rest the barbell across the upper trapezius, hinge hips back and bend knees to parallel with neutral spine, then drive evenly upward.',
    mistakes: ['Knees caving inward', 'Lifting heels off ground', 'Rounding lower back'],
    stages: {
      start: {
        label: 'Upright Rack Stance',
        desc: 'Barbell rests securely across upper back shelf with braced core.',
        pose: degPose({
          leftShoulder: [-0.45, 0, -0.95],
          rightShoulder: [-0.45, 0, 0.95],
          leftElbow: [-1.7, 0, 0],
          rightElbow: [-1.7, 0, 0],
          leftHip: [-0.05, 0, -0.1],
          rightHip: [-0.05, 0, 0.1],
        }),
      },
      middle: {
        label: 'Full Squat Depth',
        desc: 'Hips and knees flexed together with barbell balanced over mid-foot.',
        pose: degPose({
          pelvisPos: [0, 0.59, -0.08],
          spine: [0.24, 0, 0],
          chest: [0.16, 0, 0],
          head: [-0.22, 0, 0],
          leftShoulder: [-0.45, 0, -0.95],
          rightShoulder: [-0.45, 0, 0.95],
          leftElbow: [-1.7, 0, 0],
          rightElbow: [-1.7, 0, 0],
          leftHip: [-1.42, 0, -0.14],
          rightHip: [-1.42, 0, 0.14],
          leftKnee: [1.72, 0, 0],
          rightKnee: [1.72, 0, 0],
          leftAnkle: [-0.3, 0, 0],
          rightAnkle: [-0.3, 0, 0],
        }),
      },
      end: {
        label: 'Lockout Return',
        desc: 'Extend hips and knees smoothly to upright rack stance.',
        pose: degPose({
          leftShoulder: [-0.45, 0, -0.95],
          rightShoulder: [-0.45, 0, 0.95],
          leftElbow: [-1.7, 0, 0],
          rightElbow: [-1.7, 0, 0],
          leftHip: [-0.04, 0, -0.1],
          rightHip: [-0.04, 0, 0.1],
        }),
      },
    },
  },

  'Lunge': {
    id: 'Lunge',
    category: 'Lower Body',
    aliases: ['lunge', 'lunges', 'forward lunge'],
    props: 'none',
    cameraView: [2.35, 1.15, 2.0],
    highlightMuscles: ['quads', 'glutes', 'hamstrings'],
    targetMuscles: 'Quadriceps, Glutes, Hamstrings, Calves',
    equipment: 'Bodyweight / Dumbbells',
    instructions: 'Step forward smoothly with torso upright, lower back knee toward floor until both knees reach 90 degrees, then drive back up.',
    mistakes: ['Front knee pushing far past toes', 'Collapsing torso forward'],
    stages: {
      start: {
        label: 'Neutral Standing Start',
        desc: 'Feet hip-width apart with core tight and eyes focused straight ahead.',
        pose: degPose({
          leftElbow: [-0.2, 0, 0],
          rightElbow: [-0.2, 0, 0],
        }),
      },
      middle: {
        label: 'Split 90° Lunge Depth',
        desc: 'Front knee bent 90 degrees over ankle while back knee drops vertically below hip.',
        pose: degPose({
          pelvisPos: [0, 0.66, 0.04],
          spine: [0.06, 0, 0],
          leftShoulder: [-0.35, 0, -0.08],
          rightShoulder: [0.22, 0, 0.08],
          leftElbow: [-0.85, 0, 0],
          rightElbow: [-0.75, 0, 0],
          rightHip: [-1.22, 0, 0],
          rightKnee: [1.32, 0, 0],
          rightAnkle: [-0.1, 0, 0],
          leftHip: [0.55, 0, 0],
          leftKnee: [1.22, 0, 0],
          leftAnkle: [-0.35, 0, 0],
        }),
      },
      end: {
        label: 'Drive Back to Standing',
        desc: 'Push powerfully off the front heel to return safely to standing balance.',
        pose: degPose({
          leftElbow: [-0.2, 0, 0],
          rightElbow: [-0.2, 0, 0],
        }),
      },
    },
  },

  'Reverse Lunge': {
    id: 'Reverse Lunge',
    category: 'Lower Body',
    aliases: ['reverse lunge', 'reverse lunges'],
    props: 'none',
    cameraView: [2.35, 1.15, 2.0],
    highlightMuscles: ['glutes', 'quads'],
    targetMuscles: 'Glutes, Quadriceps, Hamstrings',
    equipment: 'Bodyweight / Dumbbells',
    instructions: 'Step one leg backward smoothly, lower hips vertically with front knee stacked over ankle, and press back upright.',
    mistakes: ['Short stride cramming knees', 'Leaning backward'],
    stages: {
      start: {
        label: 'Standing Setup',
        desc: 'Tall balanced posture with feet planted hip-width apart.',
        pose: degPose({}),
      },
      middle: {
        label: 'Rear Step 90° Split',
        desc: 'Back leg extended behind hips with both knees bent to 90 degrees.',
        pose: degPose({
          pelvisPos: [0, 0.67, -0.06],
          spine: [0.08, 0, 0],
          leftShoulder: [0.22, 0, -0.08],
          rightShoulder: [-0.35, 0, 0.08],
          leftElbow: [-0.75, 0, 0],
          rightElbow: [-0.85, 0, 0],
          leftHip: [-1.18, 0, 0],
          leftKnee: [1.28, 0, 0],
          leftAnkle: [-0.1, 0, 0],
          rightHip: [0.58, 0, 0],
          rightKnee: [1.22, 0, 0],
          rightAnkle: [-0.35, 0, 0],
        }),
      },
      end: {
        label: 'Return to Start',
        desc: 'Drive through front heel to step rear foot cleanly back beside front foot.',
        pose: degPose({}),
      },
    },
  },

  'Bicep Curl': {
    id: 'Bicep Curl',
    category: 'Upper Body',
    aliases: ['bicep curl', 'bicep curls', 'biceps curl', 'biceps curls', 'dumbbell curl', 'bicep'],
    props: 'dumbbells',
    cameraView: [1.55, 1.32, 2.25],
    highlightMuscles: ['biceps'],
    targetMuscles: 'Biceps Brachii, Brachialis, Forearms',
    equipment: 'Dumbbells',
    instructions: 'Pin elbows stationary at your sides, curl dumbbells smoothly toward shoulders without swinging hips, and lower with control.',
    mistakes: ['Swinging torso backward for momentum', 'Elbows drifting forward'],
    stages: {
      start: {
        label: 'Full Bottom Extension',
        desc: 'Arms extended downward at thighs gripping dumbbells with shoulders relaxed back.',
        pose: degPose({
          leftShoulder: [-0.06, 0, -0.1],
          rightShoulder: [-0.06, 0, 0.1],
          leftElbow: [-0.12, 0, 0],
          rightElbow: [-0.12, 0, 0],
        }),
      },
      middle: {
        label: 'Peak Bicep Contraction',
        desc: 'Elbows fixed beside torso while forearms flex upward past 90 degrees squeezing biceps cleanly.',
        pose: degPose({
          chest: [-0.04, 0, 0],
          leftShoulder: [-0.14, 0, -0.08],
          rightShoulder: [-0.14, 0, 0.08],
          leftElbow: [-2.12, 0, 0],
          rightElbow: [-2.12, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Eccentric Return',
        desc: 'Lower dumbbells steadily under tension all the way down to starting arm extension.',
        pose: degPose({
          leftShoulder: [-0.06, 0, -0.1],
          rightShoulder: [-0.06, 0, 0.1],
          leftElbow: [-0.15, 0, 0],
          rightElbow: [-0.15, 0, 0],
        }),
      },
    },
  },

  'Hammer Curl': {
    id: 'Hammer Curl',
    category: 'Upper Body',
    aliases: ['hammer curl', 'hammer curls', 'hammer'],
    props: 'dumbbells',
    cameraView: [1.6, 1.32, 2.25],
    highlightMuscles: ['biceps', 'forearms'],
    targetMuscles: 'Brachialis, Brachioradialis (Forearms), Biceps',
    equipment: 'Dumbbells',
    instructions: 'Keep palms facing inward in a neutral grip, curl dumbbells upward with stationary elbows, and lower under control.',
    mistakes: ['Twisting wrists inward', 'Leaning back to lift weights'],
    stages: {
      start: {
        label: 'Neutral Extended Start',
        desc: 'Dumbbells held at thighs with thumbs pointing forward in neutral grip.',
        pose: degPose({
          leftShoulder: [-0.04, 0, -0.1],
          rightShoulder: [-0.04, 0, 0.1],
          leftElbow: [-0.1, 0.35, 0],
          rightElbow: [-0.1, -0.35, 0],
        }),
      },
      middle: {
        label: 'Mid-Arm Peak Curl',
        desc: 'Forearms flexed smoothly upward maintaining neutral thumbs-up alignment.',
        pose: degPose({
          leftShoulder: [-0.12, 0, -0.09],
          rightShoulder: [-0.12, 0, 0.09],
          leftElbow: [-1.98, 0.35, 0],
          rightElbow: [-1.98, -0.35, 0],
        }),
      },
      end: {
        label: 'Controlled Return',
        desc: 'Return steadily back down keeping wrists neutral and posture upright.',
        pose: degPose({
          leftShoulder: [-0.04, 0, -0.1],
          rightShoulder: [-0.04, 0, 0.1],
          leftElbow: [-0.12, 0.35, 0],
          rightElbow: [-0.12, -0.35, 0],
        }),
      },
    },
  },

  'Shoulder Press': {
    id: 'Shoulder Press',
    category: 'Upper Body',
    aliases: ['shoulder press', 'overhead press', 'dumbbell shoulder press'],
    props: 'dumbbells',
    cameraView: [1.25, 1.48, 2.95],
    highlightMuscles: ['shoulders', 'triceps'],
    targetMuscles: 'Anterior & Lateral Deltoids, Triceps, Upper Core',
    equipment: 'Dumbbells',
    instructions: 'Start with dumbbells racked at shoulder height, brace core tight, press straight overhead without arching back, and lower cleanly.',
    mistakes: ['Arching lower spine backward', 'Flaring elbows too far forward'],
    stages: {
      start: {
        label: 'Shoulder Rack Position',
        desc: 'Dumbbells balanced at ear/shoulder height with forearms vertical and core braced.',
        pose: degPose({
          leftShoulder: [-0.08, 0, -1.36],
          rightShoulder: [-0.08, 0, 1.36],
          leftElbow: [-0.05, 0, -1.48],
          rightElbow: [-0.05, 0, 1.48],
        }),
      },
      middle: {
        label: 'Overhead Lockout Press',
        desc: 'Press dumbbells directly upward inline with ears until arms reach near full overhead extension.',
        pose: degPose({
          leftShoulder: [-0.08, 0, -2.76],
          rightShoulder: [-0.08, 0, 2.76],
          leftElbow: [-0.05, 0, -0.34],
          rightElbow: [-0.05, 0, 0.34],
        }),
      },
      end: {
        label: 'Controlled Lower to Shoulders',
        desc: 'Lower weights under control back down to the 90-degree shoulder rack position.',
        pose: degPose({
          leftShoulder: [-0.08, 0, -1.36],
          rightShoulder: [-0.08, 0, 1.36],
          leftElbow: [-0.05, 0, -1.48],
          rightElbow: [-0.05, 0, 1.48],
        }),
      },
    },
  },

  'Lateral Raise': {
    id: 'Lateral Raise',
    category: 'Upper Body',
    aliases: ['lateral raise', 'side raise', 'lateral raises'],
    props: 'dumbbells',
    cameraView: [0.95, 1.32, 2.5],
    highlightMuscles: ['shoulders'],
    targetMuscles: 'Lateral Deltoids (Side Shoulders)',
    equipment: 'Dumbbells',
    instructions: 'Stand tall with soft elbows, raise dumbbells out laterally to shoulder height, pause briefly, and lower smoothly.',
    mistakes: ['Shrugging traps upward', 'Swinging hips to lift weights'],
    stages: {
      start: {
        label: 'Low Side Hang',
        desc: 'Dumbbells resting lightly beside thighs with soft 10-degree elbow bend.',
        pose: degPose({
          leftShoulder: [-0.1, 0, -0.14],
          rightShoulder: [-0.1, 0, 0.14],
          leftElbow: [-0.22, 0, 0],
          rightElbow: [-0.22, 0, 0],
        }),
      },
      middle: {
        label: 'Shoulder-Height T-Raise',
        desc: 'Arms lifted laterally parallel to the floor isolating the side deltoid heads cleanly.',
        pose: degPose({
          leftShoulder: [-0.08, 0, -1.52],
          rightShoulder: [-0.08, 0, 1.52],
          leftElbow: [-0.2, 0, 0],
          rightElbow: [-0.2, 0, 0],
        }),
      },
      end: {
        label: 'Slow Eccentric Lower',
        desc: 'Resist gravity lowering dumbbells gradually back alongside hips.',
        pose: degPose({
          leftShoulder: [-0.1, 0, -0.14],
          rightShoulder: [-0.1, 0, 0.14],
          leftElbow: [-0.22, 0, 0],
          rightElbow: [-0.22, 0, 0],
        }),
      },
    },
  },

  'Front Raise': {
    id: 'Front Raise',
    category: 'Upper Body',
    aliases: ['front raise', 'front raises'],
    props: 'dumbbells',
    cameraView: [2.25, 1.25, 1.9],
    highlightMuscles: ['shoulders'],
    targetMuscles: 'Anterior Deltoids, Upper Chest',
    equipment: 'Dumbbells',
    instructions: 'Raise dumbbells smoothly straight in front of shoulders with soft elbows, pause at eye level, and lower cleanly.',
    mistakes: ['Leaning back at waist', 'Raising far past shoulder height'],
    stages: {
      start: {
        label: 'Front Thigh Rest',
        desc: 'Stand tall holding dumbbells gently in front of upper thighs.',
        pose: degPose({
          leftShoulder: [-0.12, 0, -0.06],
          rightShoulder: [-0.12, 0, 0.06],
          leftElbow: [-0.16, 0, 0],
          rightElbow: [-0.16, 0, 0],
        }),
      },
      middle: {
        label: 'Forward Shoulder Height',
        desc: 'Arms extended forward parallel to the floor with core locked against torso sway.',
        pose: degPose({
          leftShoulder: [-1.52, 0, -0.04],
          rightShoulder: [-1.52, 0, 0.04],
          leftElbow: [-0.18, 0, 0],
          rightElbow: [-0.18, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Return',
        desc: 'Lower weights slowly without dropping or swinging torso.',
        pose: degPose({
          leftShoulder: [-0.12, 0, -0.06],
          rightShoulder: [-0.12, 0, 0.06],
          leftElbow: [-0.16, 0, 0],
          rightElbow: [-0.16, 0, 0],
        }),
      },
    },
  },

  'Tricep Extension': {
    id: 'Tricep Extension',
    category: 'Upper Body',
    aliases: ['tricep extension', 'overhead tricep', 'tricep kickback'],
    props: 'dumbbells',
    cameraView: [2.25, 1.45, 2.5],
    highlightMuscles: ['triceps'],
    targetMuscles: 'Triceps Brachii (Long & Lateral Heads)',
    equipment: 'Dumbbells',
    instructions: 'Raise upper arms overhead close to ears, bend elbows cleanly behind head, then lock forearms upward.',
    mistakes: ['Flaring elbows wide outward', 'Arching lower back'],
    stages: {
      start: {
        label: 'Flexed Overhead Stretch',
        desc: 'Upper arms pointing upward beside head with elbows bent so forearms lower behind head.',
        pose: degPose({
          leftShoulder: [-2.85, 0, -0.08],
          rightShoulder: [-2.85, 0, 0.08],
          leftElbow: [1.75, 0, 0],
          rightElbow: [1.75, 0, 0],
        }),
      },
      middle: {
        label: 'Overhead Tricep Lockout',
        desc: 'Extend elbows cleanly upward straightening both forearms to squeeze triceps overhead.',
        pose: degPose({
          leftShoulder: [-2.9, 0, -0.08],
          rightShoulder: [-2.9, 0, 0.08],
          leftElbow: [-0.08, 0, 0],
          rightElbow: [-0.08, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Return',
        desc: 'Keep elbows fixed inline with ears as you bend arms smoothly back to starting stretch.',
        pose: degPose({
          leftShoulder: [-2.85, 0, -0.08],
          rightShoulder: [-2.85, 0, 0.08],
          leftElbow: [1.7, 0, 0],
          rightElbow: [1.7, 0, 0],
        }),
      },
    },
  },

  'Tricep Dip': {
    id: 'Tricep Dip',
    category: 'Upper Body',
    aliases: ['tricep dip', 'dip', 'bench dip'],
    props: 'bench',
    cameraView: [2.35, 1.1, 1.95],
    highlightMuscles: ['triceps', 'chest', 'shoulders'],
    targetMuscles: 'Triceps, Chest, Anterior Deltoids',
    equipment: 'Bench / Chair',
    instructions: 'Support body off bench edge with straight arms, lower hips vertically until elbows bend 90 degrees, then press back up.',
    mistakes: ['Drifting hips far away from bench', 'Shrugging shoulders up'],
    stages: {
      start: {
        label: 'Bench Support Lockout',
        desc: 'Hands gripping bench behind hips with arms locked vertical and heels extended forward.',
        pose: degPose({
          pelvisPos: [0, 0.44, 0.28],
          spine: [-0.08, 0, 0],
          leftShoulder: [0.42, 0, -0.08],
          rightShoulder: [0.42, 0, 0.08],
          leftElbow: [-0.1, 0, 0],
          rightElbow: [-0.1, 0, 0],
          leftHip: [-1.05, 0, 0],
          rightHip: [-1.05, 0, 0],
          leftKnee: [0.95, 0, 0],
          rightKnee: [0.95, 0, 0],
        }),
      },
      middle: {
        label: '90-Degree Dip Depth',
        desc: 'Hips lowered cleanly alongside bench while elbows flex to 90 degrees squeezing triceps.',
        pose: degPose({
          pelvisPos: [0, 0.24, 0.28],
          spine: [-0.06, 0, 0],
          leftShoulder: [0.95, 0, -0.14],
          rightShoulder: [0.95, 0, 0.14],
          leftElbow: [-1.52, 0, 0],
          rightElbow: [-1.52, 0, 0],
          leftHip: [-1.25, 0, 0],
          rightHip: [-1.25, 0, 0],
          leftKnee: [1.15, 0, 0],
          rightKnee: [1.15, 0, 0],
        }),
      },
      end: {
        label: 'Full Arm Extension',
        desc: 'Press down through palms lifting body smoothly back up to locked starting arm height.',
        pose: degPose({
          pelvisPos: [0, 0.44, 0.28],
          spine: [-0.08, 0, 0],
          leftShoulder: [0.42, 0, -0.08],
          rightShoulder: [0.42, 0, 0.08],
          leftElbow: [-0.1, 0, 0],
          rightElbow: [-0.1, 0, 0],
          leftHip: [-1.05, 0, 0],
          rightHip: [-1.05, 0, 0],
          leftKnee: [0.95, 0, 0],
          rightKnee: [0.95, 0, 0],
        }),
      },
    },
  },

  'Dumbbell Row': {
    id: 'Dumbbell Row',
    category: 'Upper Body',
    aliases: ['dumbbell row', 'bent over row', 'bent-over row', 'row'],
    props: 'dumbbells',
    cameraView: [2.35, 1.15, 1.85],
    highlightMuscles: ['back', 'biceps'],
    targetMuscles: 'Latissimus Dorsi, Rhomboids, Biceps, Rear Delts',
    equipment: 'Dumbbells',
    instructions: 'Hinge hips backward with flat back at 45 degrees, pull dumbbells smoothly toward lower ribs squeezing shoulder blades.',
    mistakes: ['Rounding lower back', 'Jerking torso upward'],
    stages: {
      start: {
        label: '45° Hip Hinge Hang',
        desc: 'Flat spine hinged forward at hips with dumbbells hanging straight down beneath shoulders.',
        pose: degPose({
          pelvisPos: [0, 0.88, -0.05],
          spine: [0.45, 0, 0],
          chest: [0.42, 0, 0],
          head: [-0.55, 0, 0],
          leftShoulder: [-0.75, 0, -0.06],
          rightShoulder: [-0.75, 0, 0.06],
          leftElbow: [-0.1, 0, 0],
          rightElbow: [-0.1, 0, 0],
          leftHip: [-0.36, 0, -0.06],
          rightHip: [-0.36, 0, 0.06],
          leftKnee: [0.42, 0, 0],
          rightKnee: [0.42, 0, 0],
          leftAnkle: [-0.06, 0, 0],
          rightAnkle: [-0.06, 0, 0],
        }),
      },
      middle: {
        label: 'Peak Scapular Pull',
        desc: 'Drive elbows back alongside ribs raising dumbbells to waist while squeezing upper back.',
        pose: degPose({
          pelvisPos: [0, 0.88, -0.05],
          spine: [0.45, 0, 0],
          chest: [0.4, 0, 0],
          head: [-0.55, 0, 0],
          leftShoulder: [0.35, 0, -0.14],
          rightShoulder: [0.35, 0, 0.14],
          leftElbow: [-1.58, 0, 0],
          rightElbow: [-1.58, 0, 0],
          leftHip: [-0.36, 0, -0.06],
          rightHip: [-0.36, 0, 0.06],
          leftKnee: [0.42, 0, 0],
          rightKnee: [0.42, 0, 0],
          leftAnkle: [-0.06, 0, 0],
          rightAnkle: [-0.06, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Lower',
        desc: 'Lower weights slowly back below shoulders keeping back neutral and core braced.',
        pose: degPose({
          pelvisPos: [0, 0.88, -0.05],
          spine: [0.45, 0, 0],
          chest: [0.42, 0, 0],
          head: [-0.55, 0, 0],
          leftShoulder: [-0.75, 0, -0.06],
          rightShoulder: [-0.75, 0, 0.06],
          leftElbow: [-0.1, 0, 0],
          rightElbow: [-0.1, 0, 0],
          leftHip: [-0.36, 0, -0.06],
          rightHip: [-0.36, 0, 0.06],
          leftKnee: [0.42, 0, 0],
          rightKnee: [0.42, 0, 0],
        }),
      },
    },
  },

  'Dumbbell Bench Press': {
    id: 'Dumbbell Bench Press',
    category: 'Upper Body',
    aliases: ['dumbbell bench press', 'bench press', 'chest press'],
    props: 'dumbbells_bench',
    cameraView: [2.25, 1.35, 2.0],
    highlightMuscles: ['chest', 'triceps', 'shoulders'],
    targetMuscles: 'Pectorals, Triceps, Front Deltoids',
    equipment: 'Dumbbells & Bench',
    instructions: 'Lie supine on bench with shoulder blades tucked, lower dumbbells cleanly to mid-chest level at 45°, then press directly upward.',
    mistakes: ['Flaring elbows 90 degrees', 'Arching hips off bench'],
    stages: {
      start: {
        label: 'Supine Bench Press Start',
        desc: 'Lying flat on bench with dumbbells held directly over mid-chest.',
        pose: degPose({
          pelvisPos: [0, 0.5, -0.15],
          pelvis: [-1.52, 0, 0],
          leftShoulder: [-0.08, 0, -0.25],
          rightShoulder: [-0.08, 0, 0.25],
          leftElbow: [-0.15, 0, 0],
          rightElbow: [-0.15, 0, 0],
          leftHip: [-0.75, 0, 0],
          rightHip: [-0.75, 0, 0],
          leftKnee: [1.9, 0, 0],
          rightKnee: [1.9, 0, 0],
        }),
      },
      middle: {
        label: 'Chest-Level Bottom Stretch',
        desc: 'Elbows bent cleanly below bench line stretching chest with forearms vertical.',
        pose: degPose({
          pelvisPos: [0, 0.5, -0.15],
          pelvis: [-1.52, 0, 0],
          leftShoulder: [0.3, 0, -1.25],
          rightShoulder: [0.3, 0, 1.25],
          leftElbow: [-1.45, 0, 0],
          rightElbow: [-1.45, 0, 0],
          leftHip: [-0.75, 0, 0],
          rightHip: [-0.75, 0, 0],
          leftKnee: [1.9, 0, 0],
          rightKnee: [1.9, 0, 0],
        }),
      },
      end: {
        label: 'Full Overhead Lockout',
        desc: 'Drive dumbbells back upward until arms lock cleanly over chest.',
        pose: degPose({
          pelvisPos: [0, 0.5, -0.15],
          pelvis: [-1.52, 0, 0],
          leftShoulder: [-0.08, 0, -0.22],
          rightShoulder: [-0.08, 0, 0.22],
          leftElbow: [-0.12, 0, 0],
          rightElbow: [-0.12, 0, 0],
          leftHip: [-0.75, 0, 0],
          rightHip: [-0.75, 0, 0],
          leftKnee: [1.9, 0, 0],
          rightKnee: [1.9, 0, 0],
        }),
      },
    },
  },

  'Romanian Deadlift': {
    id: 'Romanian Deadlift',
    category: 'Lower Body',
    aliases: ['romanian deadlift', 'rdl', 'deadlift'],
    props: 'dumbbells',
    cameraView: [2.3, 1.15, 1.9],
    highlightMuscles: ['hamstrings', 'glutes', 'back'],
    targetMuscles: 'Hamstrings, Glutes, Erector Spinae',
    equipment: 'Dumbbells',
    instructions: 'With soft unlocked knees, push hips straight back keeping dumbbells close to legs until hamstring tension peaks, then thrust hips forward.',
    mistakes: ['Rounding lower spine', 'Squatting deep instead of hip-hinging'],
    stages: {
      start: {
        label: 'Upright Hold Start',
        desc: 'Feet hip-width apart, flat back, holding dumbbells cleanly against front of thighs.',
        pose: degPose({
          leftShoulder: [-0.14, 0, -0.06],
          rightShoulder: [-0.14, 0, 0.06],
          leftElbow: [-0.1, 0, 0],
          rightElbow: [-0.1, 0, 0],
        }),
      },
      middle: {
        label: 'Hip-Hinge Mid-Shin Stretch',
        desc: 'Hips pushed far back with neutral spine and weights grazing along shins.',
        pose: degPose({
          pelvisPos: [0, 0.89, -0.08],
          spine: [0.58, 0, 0],
          chest: [0.54, 0, 0],
          head: [-0.7, 0, 0],
          leftShoulder: [-1.05, 0, -0.05],
          rightShoulder: [-1.05, 0, 0.05],
          leftElbow: [-0.08, 0, 0],
          rightElbow: [-0.08, 0, 0],
          leftHip: [-0.3, 0, 0],
          rightHip: [-0.3, 0, 0],
          leftKnee: [0.36, 0, 0],
          rightKnee: [0.36, 0, 0],
        }),
      },
      end: {
        label: 'Glute Lockout Standing',
        desc: 'Drive hips forward squeezing glutes smoothly back into tall standing posture.',
        pose: degPose({
          leftShoulder: [-0.14, 0, -0.06],
          rightShoulder: [-0.14, 0, 0.06],
        }),
      },
    },
  },

  'Calf Raise': {
    id: 'Calf Raise',
    category: 'Lower Body',
    aliases: ['calf raise', 'calf raises'],
    props: 'none',
    cameraView: [2.15, 0.95, 2.1],
    highlightMuscles: ['calves'],
    targetMuscles: 'Gastrocnemius, Soleus (Calves)',
    equipment: 'Bodyweight',
    instructions: 'Rise tall onto the balls of both feet with a 1-second pause at peak elevation, then lower heels evenly with control.',
    mistakes: ['Bouncing rapidly', 'Bending knees during lift'],
    stages: {
      start: {
        label: 'Flat-Footed Stance',
        desc: 'Both heels planted evenly on floor with upright knees and hips.',
        pose: degPose({}),
      },
      middle: {
        label: 'Peak Tiptione Elevation',
        desc: 'Ankles extended onto balls of feet lifting entire body upward squeezing calves.',
        pose: degPose({
          pelvisPos: [0, 1.03, 0.02],
          leftAnkle: [0.48, 0, 0],
          rightAnkle: [0.48, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Heel Lower',
        desc: 'Lower smoothly back onto flat soles preparing evenly for the next rep.',
        pose: degPose({}),
      },
    },
  },

  'Glute Bridge': {
    id: 'Glute Bridge',
    category: 'Lower Body',
    aliases: ['glute bridge', 'bridge', 'hip bridge'],
    props: 'mat',
    cameraView: [2.35, 0.95, 1.9],
    highlightMuscles: ['glutes', 'hamstrings', 'core'],
    targetMuscles: 'Gluteus Maximus, Hamstrings, Lower Back',
    equipment: 'Mat / Bodyweight',
    instructions: 'Lie supine with knees bent and heels flat; drive through heels squeezing glutes to lift hips until shoulders-to-knees align.',
    mistakes: ['Hyperextending lower back', 'Pushing through toes instead of heels'],
    stages: {
      start: {
        label: 'Supine Mat Setup',
        desc: 'Back flat on mat, knees flexed at 90 degrees with arms braced along sides.',
        pose: degPose({
          pelvisPos: [0, 0.14, -0.15],
          pelvis: [-1.52, 0, 0],
          head: [0.35, 0, 0],
          leftShoulder: [-0.08, 0, -0.16],
          rightShoulder: [-0.08, 0, 0.16],
          leftHip: [-1.25, 0, 0],
          rightHip: [-1.25, 0, 0],
          leftKnee: [2.05, 0, 0],
          rightKnee: [2.05, 0, 0],
        }),
      },
      middle: {
        label: 'Full Hip Extension Bridge',
        desc: 'Glutes tightly squeezed lifting pelvis upward into a crisp straight shoulder-hip-knee line.',
        pose: degPose({
          pelvisPos: [0, 0.34, -0.12],
          pelvis: [-1.18, 0, 0],
          head: [0.15, 0, 0],
          leftShoulder: [-0.36, 0, -0.16],
          rightShoulder: [-0.36, 0, 0.16],
          leftHip: [-0.45, 0, 0],
          rightHip: [-0.45, 0, 0],
          leftKnee: [1.55, 0, 0],
          rightKnee: [1.55, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Lower to Mat',
        desc: 'Lower hips evenly down to the floor without dropping suddenly.',
        pose: degPose({
          pelvisPos: [0, 0.14, -0.15],
          pelvis: [-1.52, 0, 0],
          head: [0.35, 0, 0],
          leftHip: [-1.25, 0, 0],
          rightHip: [-1.25, 0, 0],
          leftKnee: [2.05, 0, 0],
          rightKnee: [2.05, 0, 0],
        }),
      },
    },
  },

  'Wall Sit': {
    id: 'Wall Sit',
    category: 'Lower Body',
    aliases: ['wall sit', 'wall sits'],
    props: 'wall',
    cameraView: [2.3, 1.05, 1.9],
    highlightMuscles: ['quads', 'glutes'],
    targetMuscles: 'Quadriceps, Glutes, Core',
    equipment: 'Wall',
    instructions: 'Slide spine flat down the wall until knees and hips reach 90-degree isometric angles with weight over heels.',
    mistakes: ['Resting hands on thighs', 'Hips sitting higher than knees'],
    stages: {
      start: {
        label: 'Back-Against-Wall Entry',
        desc: 'Back flush against the wall with feet stepped forward shoulder-width apart.',
        pose: degPose({
          pelvisPos: [0, 0.88, -0.2],
          leftHip: [-0.35, 0, 0],
          rightHip: [-0.35, 0, 0],
          leftKnee: [0.42, 0, 0],
          rightKnee: [0.42, 0, 0],
        }),
      },
      middle: {
        label: '90° Isometric Wall Hold',
        desc: 'Thighs parallel to ground, knees stacked 90 degrees over ankles with upright braced spine.',
        pose: degPose({
          pelvisPos: [0, 0.56, -0.16],
          leftShoulder: [-0.25, 0, -0.06],
          rightShoulder: [-0.25, 0, 0.06],
          leftHip: [-1.52, 0, 0],
          rightHip: [-1.52, 0, 0],
          leftKnee: [1.52, 0, 0],
          rightKnee: [1.52, 0, 0],
        }),
      },
      end: {
        label: 'Press Back Standing',
        desc: 'Push smoothly up the wall through heels to finish cleanly.',
        pose: degPose({
          pelvisPos: [0, 0.92, -0.2],
        }),
      },
    },
  },

  'Step-up': {
    id: 'Step-up',
    category: 'Lower Body',
    aliases: ['step-up', 'step up', 'step-ups'],
    props: 'bench',
    cameraView: [2.35, 1.15, 2.0],
    highlightMuscles: ['quads', 'glutes', 'calves'],
    targetMuscles: 'Quadriceps, Glutes, Cardio Endurance',
    equipment: 'Bench / Step Platform',
    instructions: 'Plant whole foot firmly onto platform, drive body upward through lead heel, then step down evenly alternating legs.',
    mistakes: ['Pushing off back toes', 'Leaning chest down'],
    stages: {
      start: {
        label: 'Base Facing Platform',
        desc: 'Stand upright facing platform before placing lead foot cleanly on step.',
        pose: degPose({
          rightHip: [-0.75, 0, 0],
          rightKnee: [1.1, 0, 0],
        }),
      },
      middle: {
        label: 'Elevated Top Lockout',
        desc: 'Drive smoothly through elevated heel until standing tall on platform.',
        pose: degPose({
          pelvisPos: [0, 1.32, 0.12],
          leftShoulder: [-0.25, 0, -0.08],
          rightShoulder: [0.22, 0, 0.08],
          leftHip: [-0.45, 0, 0],
          leftKnee: [0.85, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Step-Down',
        desc: 'Lower trailing leg softly back down to floor with knees aligned.',
        pose: degPose({}),
      },
    },
  },

  'Plank': {
    id: 'Plank',
    category: 'Core',
    aliases: ['plank', 'forearm plank'],
    props: 'mat',
    cameraView: [2.45, 0.95, 1.85],
    highlightMuscles: ['core', 'shoulders'],
    targetMuscles: 'Transverse Abdominis, Rectus Abdominis, Shoulders',
    equipment: 'Mat / Bodyweight',
    instructions: 'Balance on forearms beneath shoulders and toes, holding an unbroken straight plank line from ears to ankles.',
    mistakes: ['Sagging lower back down', 'Raising hips high toward ceiling'],
    stages: {
      start: {
        label: 'Forearm Plank Entry',
        desc: 'Forearms shoulder-width apart on mat with elbows directly beneath shoulders.',
        pose: degPose({
          pelvisPos: [0, 0.23, -0.05],
          pelvis: [1.4, 0, 0],
          head: [-0.55, 0, 0],
          leftShoulder: [-1.4, 0, -0.04],
          rightShoulder: [-1.4, 0, 0.04],
          leftElbow: [-1.52, 0, 0],
          rightElbow: [-1.52, 0, 0],
        }),
      },
      middle: {
        label: 'Rigid Full-Body Alignment',
        desc: 'Core, glutes, and quads engaged holding straight spine alignment with steady breathing.',
        pose: degPose({
          pelvisPos: [0, 0.22, -0.04],
          pelvis: [1.44, 0, 0],
          head: [-0.55, 0, 0],
          leftShoulder: [-1.44, 0, -0.04],
          rightShoulder: [-1.44, 0, 0.04],
          leftElbow: [-1.55, 0, 0],
          rightElbow: [-1.55, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Knee Release',
        desc: 'Lower knees gently to the mat at set completion instead of collapsing spine.',
        pose: degPose({
          pelvisPos: [0, 0.28, -0.05],
          pelvis: [1.18, 0, 0],
          head: [-0.45, 0, 0],
          leftShoulder: [-1.25, 0, -0.05],
          rightShoulder: [-1.25, 0, 0.05],
          leftElbow: [-1.48, 0, 0],
          rightElbow: [-1.48, 0, 0],
          leftKnee: [1.05, 0, 0],
          rightKnee: [1.05, 0, 0],
        }),
      },
    },
  },

  'Crunch': {
    id: 'Crunch',
    category: 'Core',
    aliases: ['crunch', 'crunches'],
    props: 'mat',
    cameraView: [2.25, 1.0, 1.9],
    highlightMuscles: ['core'],
    targetMuscles: 'Rectus Abdominis (Upper Abs)',
    equipment: 'Mat',
    instructions: 'Lie on your back with knees bent, fingertips lightly behind ears, curl shoulder blades up squeezing upper abs.',
    mistakes: ['Yanking head/neck with hands', 'Heaving hips upward'],
    stages: {
      start: {
        label: 'Supine Crunch Start',
        desc: 'Lower back pressed gently into mat with knees flexed and chin tucked naturally.',
        pose: degPose({
          pelvisPos: [0, 0.14, -0.15],
          pelvis: [-1.52, 0, 0],
          leftShoulder: [-1.8, 0, -0.4],
          rightShoulder: [-1.8, 0, 0.4],
          leftElbow: [-1.85, 0, 0],
          rightElbow: [-1.85, 0, 0],
          leftHip: [-1.25, 0, 0],
          rightHip: [-1.25, 0, 0],
          leftKnee: [2.05, 0, 0],
          rightKnee: [2.05, 0, 0],
        }),
      },
      middle: {
        label: 'Peak Upper-Ab Curl',
        desc: 'Ribs pulled toward pelvis lifting shoulder blades off mat cleanly.',
        pose: degPose({
          pelvisPos: [0, 0.15, -0.15],
          pelvis: [-1.48, 0, 0],
          spine: [0.35, 0, 0],
          chest: [0.42, 0, 0],
          head: [0.22, 0, 0],
          leftShoulder: [-1.65, 0, -0.45],
          rightShoulder: [-1.65, 0, 0.45],
          leftElbow: [-1.85, 0, 0],
          rightElbow: [-1.85, 0, 0],
          leftHip: [-1.25, 0, 0],
          rightHip: [-1.25, 0, 0],
          leftKnee: [2.05, 0, 0],
          rightKnee: [2.05, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Spine Lower',
        desc: 'Lower shoulder blades slowly back to mat while keeping core under tension.',
        pose: degPose({
          pelvisPos: [0, 0.14, -0.15],
          pelvis: [-1.52, 0, 0],
          leftShoulder: [-1.8, 0, -0.4],
          rightShoulder: [-1.8, 0, 0.4],
          leftElbow: [-1.85, 0, 0],
          rightElbow: [-1.85, 0, 0],
          leftHip: [-1.25, 0, 0],
          rightHip: [-1.25, 0, 0],
          leftKnee: [2.05, 0, 0],
          rightKnee: [2.05, 0, 0],
        }),
      },
    },
  },

  'Sit-up': {
    id: 'Sit-up',
    category: 'Core',
    aliases: ['sit-up', 'situp', 'sit up'],
    props: 'mat',
    cameraView: [2.3, 1.05, 1.9],
    highlightMuscles: ['core'],
    targetMuscles: 'Rectus Abdominis, Hip Flexors',
    equipment: 'Mat',
    instructions: 'Anchor heels flat on mat with knees bent; curl full torso upward smoothly toward knees and unroll down gently.',
    mistakes: ['Lifting feet off floor', 'Flopping backward fast'],
    stages: {
      start: {
        label: 'Supine Floor Start',
        desc: 'Torso resting on mat, knees bent and feet anchored flat.',
        pose: degPose({
          pelvisPos: [0, 0.14, -0.15],
          pelvis: [-1.52, 0, 0],
          leftShoulder: [-1.4, 0, -0.2],
          rightShoulder: [-1.4, 0, 0.2],
          leftElbow: [-1.6, 0, 0],
          rightElbow: [-1.6, 0, 0],
          leftHip: [-1.25, 0, 0],
          rightHip: [-1.25, 0, 0],
          leftKnee: [2.0, 0, 0],
          rightKnee: [2.0, 0, 0],
        }),
      },
      middle: {
        label: 'Upright Full Curl-Up',
        desc: 'Spine curled smoothly upright bringing torso toward knees with core tight.',
        pose: degPose({
          pelvisPos: [0, 0.15, -0.12],
          pelvis: [-0.25, 0, 0],
          spine: [0.35, 0, 0],
          chest: [0.22, 0, 0],
          leftShoulder: [-1.15, 0, -0.15],
          rightShoulder: [-1.15, 0, 0.15],
          leftElbow: [-0.45, 0, 0],
          rightElbow: [-0.45, 0, 0],
          leftHip: [-1.55, 0, 0],
          rightHip: [-1.55, 0, 0],
          leftKnee: [1.85, 0, 0],
          rightKnee: [1.85, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Roll-Back',
        desc: 'Articulate vertebrae smoothly back onto mat with core braced.',
        pose: degPose({
          pelvisPos: [0, 0.14, -0.15],
          pelvis: [-1.52, 0, 0],
          leftHip: [-1.25, 0, 0],
          rightHip: [-1.25, 0, 0],
          leftKnee: [2.0, 0, 0],
          rightKnee: [2.0, 0, 0],
        }),
      },
    },
  },

  'Bicycle Crunch': {
    id: 'Bicycle Crunch',
    category: 'Core',
    aliases: ['bicycle crunch', 'bicycle crunches', 'bicycle'],
    props: 'mat',
    cameraView: [2.25, 1.15, 2.05],
    highlightMuscles: ['core'],
    targetMuscles: 'Obliques, Rectus Abdominis, Hip Flexors',
    equipment: 'Mat',
    instructions: 'Rotate opposite shoulder cleanly toward elevated bent knee while extending the other leg low without straining neck.',
    mistakes: ['Pulling head sideways', 'Rushing without rotation'],
    stages: {
      start: {
        label: 'Supine Alternating Setup',
        desc: 'Hands lightly at temples, knees lifted at tabletop above hips.',
        pose: degPose({
          pelvisPos: [0, 0.15, -0.15],
          pelvis: [-1.5, 0, 0],
          spine: [0.18, 0, 0],
          leftShoulder: [-1.85, 0, -0.45],
          rightShoulder: [-1.85, 0, 0.45],
          leftElbow: [-1.95, 0, 0],
          rightElbow: [-1.95, 0, 0],
          leftHip: [-1.35, 0, 0],
          rightHip: [-1.35, 0, 0],
          leftKnee: [1.45, 0, 0],
          rightKnee: [1.45, 0, 0],
        }),
      },
      middle: {
        label: 'Cross-Body Oblique Twist',
        desc: 'Drive right shoulder across to left knee while extending right leg cleanly.',
        pose: degPose({
          pelvisPos: [0, 0.16, -0.15],
          pelvis: [-1.45, 0, 0],
          spine: [0.35, -0.45, 0],
          chest: [0.35, -0.35, 0],
          leftShoulder: [-1.85, 0, -0.45],
          rightShoulder: [-1.85, 0, 0.45],
          leftElbow: [-1.95, 0, 0],
          rightElbow: [-1.95, 0, 0],
          leftHip: [-1.75, 0, 0],
          leftKnee: [1.85, 0, 0],
          rightHip: [-0.25, 0, 0],
          rightKnee: [0.15, 0, 0],
        }),
      },
      end: {
        label: 'Opposite Twist Switch',
        desc: 'Switch legs smoothly rotating left shoulder toward incoming right knee.',
        pose: degPose({
          pelvisPos: [0, 0.16, -0.15],
          pelvis: [-1.45, 0, 0],
          spine: [0.35, 0.45, 0],
          chest: [0.35, 0.35, 0],
          leftShoulder: [-1.85, 0, -0.45],
          rightShoulder: [-1.85, 0, 0.45],
          leftElbow: [-1.95, 0, 0],
          rightElbow: [-1.95, 0, 0],
          rightHip: [-1.75, 0, 0],
          rightKnee: [1.85, 0, 0],
          leftHip: [-0.25, 0, 0],
          leftKnee: [0.15, 0, 0],
        }),
      },
    },
  },

  'Leg Raise': {
    id: 'Leg Raise',
    category: 'Core',
    aliases: ['leg raise', 'leg raises', 'lying leg raise'],
    props: 'mat',
    cameraView: [2.35, 1.05, 1.9],
    highlightMuscles: ['core'],
    targetMuscles: 'Lower Abdominals, Hip Flexors',
    equipment: 'Mat',
    instructions: 'Press lower back flat into floor, raise straight legs smoothly to 90 degrees, then lower hovering just above mat.',
    mistakes: ['Arching lumbar gap under lower back', 'Bending knees'],
    stages: {
      start: {
        label: 'Low Hover Start',
        desc: 'Lying flat with legs straight hovering just above the mat.',
        pose: degPose({
          pelvisPos: [0, 0.14, -0.15],
          pelvis: [-1.52, 0, 0],
          leftHip: [-0.15, 0, 0],
          rightHip: [-0.15, 0, 0],
        }),
      },
      middle: {
        label: 'Vertical 90° Peak Lift',
        desc: 'Legs lifted cleanly straight up vertical above hips engaging lower abs.',
        pose: degPose({
          pelvisPos: [0, 0.14, -0.15],
          pelvis: [-1.52, 0, 0],
          leftHip: [-1.52, 0, 0],
          rightHip: [-1.52, 0, 0],
        }),
      },
      end: {
        label: 'Controlled Lower Hover',
        desc: 'Lower legs slowly without letting heels bang the floor or lower back lift.',
        pose: degPose({
          pelvisPos: [0, 0.14, -0.15],
          pelvis: [-1.52, 0, 0],
          leftHip: [-0.15, 0, 0],
          rightHip: [-0.15, 0, 0],
        }),
      },
    },
  },

  'Mountain Climber': {
    id: 'Mountain Climber',
    category: 'Core',
    aliases: ['mountain climber', 'mountain climbers'],
    props: 'mat',
    cameraView: [2.4, 1.0, 1.9],
    highlightMuscles: ['core', 'shoulders', 'quads'],
    targetMuscles: 'Core, Hip Flexors, Shoulders, Cardio',
    equipment: 'Mat',
    instructions: 'Hold high plank hands under shoulders while driving knees swiftly forward toward chest without bouncing hips.',
    mistakes: ['Hips popping high into air', 'Dropping shoulders'],
    stages: {
      start: {
        label: 'High Plank Ready',
        desc: 'Hands anchored under shoulders holding tight high plank posture.',
        pose: degPose({
          pelvisPos: [0, 0.25, -0.05],
          pelvis: [1.31, 0, 0],
          head: [-0.6, 0, 0],
          leftShoulder: [-1.31, 0, -0.06],
          rightShoulder: [-1.31, 0, 0.06],
        }),
      },
      middle: {
        label: 'Right Knee Forward Drive',
        desc: 'Drive right knee tightly toward chest keeping shoulders level over hands.',
        pose: degPose({
          pelvisPos: [0, 0.25, -0.05],
          pelvis: [1.31, 0, 0],
          head: [-0.6, 0, 0],
          leftShoulder: [-1.31, 0, -0.06],
          rightShoulder: [-1.31, 0, 0.06],
          rightHip: [-1.35, 0, 0],
          rightKnee: [1.5, 0, 0],
        }),
      },
      end: {
        label: 'Left Knee Rapid Switch',
        desc: 'Snap legs mid-air driving left knee forward while extending right leg cleanly.',
        pose: degPose({
          pelvisPos: [0, 0.25, -0.05],
          pelvis: [1.31, 0, 0],
          head: [-0.6, 0, 0],
          leftShoulder: [-1.31, 0, -0.06],
          rightShoulder: [-1.31, 0, 0.06],
          leftHip: [-1.35, 0, 0],
          leftKnee: [1.5, 0, 0],
        }),
      },
    },
  },

  'Russian Twist': {
    id: 'Russian Twist',
    category: 'Core',
    aliases: ['russian twist', 'russian twists'],
    props: 'mat',
    cameraView: [1.45, 1.05, 2.3],
    highlightMuscles: ['core'],
    targetMuscles: 'Obliques, Transverse Abdominis',
    equipment: 'Mat / Bodyweight',
    instructions: 'Lean torso back ~45 degrees in a seated V-balance and rotate shoulders side-to-side touching beside hips cleanly.',
    mistakes: ['Moving only arms without rotating ribcage', 'Slouching spine'],
    stages: {
      start: {
        label: 'Seated V-Hold Center',
        desc: 'Seated on mat leaned back with balanced chest and knees softly flexed.',
        pose: degPose({
          pelvisPos: [0, 0.16, 0],
          pelvis: [-0.65, 0, 0],
          leftShoulder: [-0.85, 0, 0.15],
          rightShoulder: [-0.85, 0, -0.15],
          leftElbow: [-1.15, 0, 0],
          rightElbow: [-1.15, 0, 0],
          leftHip: [-1.4, 0, 0],
          rightHip: [-1.4, 0, 0],
          leftKnee: [1.4, 0, 0],
          rightKnee: [1.4, 0, 0],
        }),
      },
      middle: {
        label: 'Full Oblique Side Rotation',
        desc: 'Rotate torso cleanly toward right hip keeping hips grounded and stable.',
        pose: degPose({
          pelvisPos: [0, 0.16, 0],
          pelvis: [-0.65, 0, 0],
          spine: [0, 0.55, 0],
          chest: [0, 0.45, 0],
          leftShoulder: [-0.85, 0, 0.15],
          rightShoulder: [-0.85, 0, -0.15],
          leftElbow: [-1.15, 0, 0],
          rightElbow: [-1.15, 0, 0],
          leftHip: [-1.4, 0, 0],
          rightHip: [-1.4, 0, 0],
          leftKnee: [1.4, 0, 0],
          rightKnee: [1.4, 0, 0],
        }),
      },
      end: {
        label: 'Opposite Side Rotation',
        desc: 'Sweep smoothly across center rotating torso cleanly toward left hip.',
        pose: degPose({
          pelvisPos: [0, 0.16, 0],
          pelvis: [-0.65, 0, 0],
          spine: [0, -0.55, 0],
          chest: [0, -0.45, 0],
          leftShoulder: [-0.85, 0, 0.15],
          rightShoulder: [-0.85, 0, -0.15],
          leftElbow: [-1.15, 0, 0],
          rightElbow: [-1.15, 0, 0],
          leftHip: [-1.4, 0, 0],
          rightHip: [-1.4, 0, 0],
          leftKnee: [1.4, 0, 0],
          rightKnee: [1.4, 0, 0],
        }),
      },
    },
  },

  'Jumping Jack': {
    id: 'Jumping Jack',
    category: 'Cardio',
    aliases: ['jumping jack', 'jumping jacks', 'jack'],
    props: 'none',
    cameraView: [0.95, 1.42, 3.05],
    highlightMuscles: ['shoulders', 'calves', 'core'],
    targetMuscles: 'Full Body, Shoulders, Calves, Cardio',
    equipment: 'Bodyweight',
    instructions: 'Jump feet wide while sweeping both arms smoothly overhead to clap, then spring softly back to narrow standing stance.',
    mistakes: ['Heavy heel landing', 'Partial arm overhead range'],
    stages: {
      start: {
        label: 'Closed Stance Start',
        desc: 'Feet together with both arms resting cleanly down along sides.',
        pose: degPose({
          leftShoulder: [0, 0, -0.05],
          rightShoulder: [0, 0, 0.05],
          leftElbow: [-0.08, 0, 0],
          rightElbow: [-0.08, 0, 0],
        }),
      },
      middle: {
        label: 'Open Star Overhead Clap',
        desc: 'Feet jumped wide while both arms arc overhead cleanly.',
        pose: degPose({
          pelvisPos: [0, 0.99, 0],
          leftShoulder: [0, 0, -2.78],
          rightShoulder: [0, 0, 2.78],
          leftElbow: [0, 0, -0.25],
          rightElbow: [0, 0, 0.25],
          leftHip: [0, 0, -0.35],
          rightHip: [0, 0, 0.35],
        }),
      },
      end: {
        label: 'Return Closed Stance',
        desc: 'Land softly on balls of feet returning arms neatly beside thighs.',
        pose: degPose({
          leftShoulder: [0, 0, -0.05],
          rightShoulder: [0, 0, 0.05],
        }),
      },
    },
  },

  'High Knees': {
    id: 'High Knees',
    category: 'Cardio',
    aliases: ['high knees', 'high knee'],
    props: 'none',
    cameraView: [2.05, 1.25, 2.2],
    highlightMuscles: ['quads', 'core', 'calves'],
    targetMuscles: 'Hip Flexors, Quads, Core, Cardio',
    equipment: 'Bodyweight',
    instructions: 'Sprint in place driving knees sharply up past hip height while pumping opposite elbows rhythmically.',
    mistakes: ['Leaning torso backward', 'Low knee elevation'],
    stages: {
      start: {
        label: 'Athletic Sprint Stance',
        desc: 'Weight balanced forward on balls of feet with elbows bent 90 degrees.',
        pose: degPose({
          leftShoulder: [-0.15, 0, -0.08],
          rightShoulder: [0.15, 0, 0.08],
          leftElbow: [-1.4, 0, 0],
          rightElbow: [-1.4, 0, 0],
        }),
      },
      middle: {
        label: 'Right Knee High Drive',
        desc: 'Drive right knee up to waist height while pumping left arm forward.',
        pose: degPose({
          pelvisPos: [0, 0.97, 0],
          leftShoulder: [-0.75, 0, -0.08],
          rightShoulder: [0.55, 0, 0.08],
          leftElbow: [-1.45, 0, 0],
          rightElbow: [-1.45, 0, 0],
          rightHip: [-1.62, 0, 0],
          rightKnee: [1.75, 0, 0],
        }),
      },
      end: {
        label: 'Left Knee Alternate Drive',
        desc: 'Switch swiftly driving left knee up inline with hip while pumping right arm.',
        pose: degPose({
          pelvisPos: [0, 0.97, 0],
          leftShoulder: [0.55, 0, -0.08],
          rightShoulder: [-0.75, 0, 0.08],
          leftElbow: [-1.45, 0, 0],
          rightElbow: [-1.45, 0, 0],
          leftHip: [-1.62, 0, 0],
          leftKnee: [1.75, 0, 0],
        }),
      },
    },
  },

  'Marching in Place': {
    id: 'Marching in Place',
    category: 'Cardio',
    aliases: ['marching in place', 'marching', 'march'],
    props: 'none',
    cameraView: [2.05, 1.25, 2.2],
    highlightMuscles: ['quads', 'core'],
    targetMuscles: 'Low-Impact Cardio, Hips, Quadriceps',
    equipment: 'Bodyweight',
    instructions: 'Stand tall and march steadily in place lifting each knee toward hip level with smooth opposite-arm swing.',
    mistakes: ['Slouching shoulders forward', 'Shuffling feet low'],
    stages: {
      start: {
        label: 'Balanced Upright Stance',
        desc: 'Standing tall with relaxed shoulders and gentle 90-degree elbow bend.',
        pose: degPose({
          leftElbow: [-1.15, 0, 0],
          rightElbow: [-1.15, 0, 0],
        }),
      },
      middle: {
        label: 'Controlled Knee Lift',
        desc: 'Raise right knee comfortably to hip level with upright torso balance.',
        pose: degPose({
          leftShoulder: [-0.5, 0, -0.08],
          rightShoulder: [0.35, 0, 0.08],
          leftElbow: [-1.25, 0, 0],
          rightElbow: [-1.25, 0, 0],
          rightHip: [-1.25, 0, 0],
          rightKnee: [1.35, 0, 0],
        }),
      },
      end: {
        label: 'Alternate Side Step',
        desc: 'Set right foot softly and raise left knee smoothly in steady rhythm.',
        pose: degPose({
          leftShoulder: [0.35, 0, -0.08],
          rightShoulder: [-0.5, 0, 0.08],
          leftElbow: [-1.25, 0, 0],
          rightElbow: [-1.25, 0, 0],
          leftHip: [-1.25, 0, 0],
          leftKnee: [1.35, 0, 0],
        }),
      },
    },
  },

  'Burpee': {
    id: 'Burpee',
    category: 'Cardio',
    aliases: ['burpee', 'burpees'],
    props: 'mat',
    cameraView: [2.4, 1.2, 2.15],
    highlightMuscles: ['chest', 'quads', 'core', 'shoulders'],
    targetMuscles: 'Full Body, Chest, Quads, Core, Cardio',
    equipment: 'Bodyweight / Mat',
    instructions: 'Squat down planting hands, kick feet back cleanly to plank, snap feet forward under hips, and jump tall overhead.',
    mistakes: ['Collapsing hips in plank phase', 'Skipping full overhead reach'],
    stages: {
      start: {
        label: 'Squat Drop Entry',
        desc: 'Bend hips and knees swiftly placing palms securely on mat in front of feet.',
        pose: degPose({
          pelvisPos: [0, 0.56, -0.08],
          spine: [0.45, 0, 0],
          leftShoulder: [-1.15, 0, -0.06],
          rightShoulder: [-1.15, 0, 0.06],
          leftHip: [-1.52, 0, 0],
          rightHip: [-1.52, 0, 0],
          leftKnee: [1.75, 0, 0],
          rightKnee: [1.75, 0, 0],
        }),
      },
      middle: {
        label: 'Full Plank Extension',
        desc: 'Feet kicked straight backward holding tight plank posture over planted hands.',
        pose: degPose({
          pelvisPos: [0, 0.25, -0.05],
          pelvis: [1.31, 0, 0],
          head: [-0.6, 0, 0],
          leftShoulder: [-1.31, 0, -0.06],
          rightShoulder: [-1.31, 0, 0.06],
        }),
      },
      end: {
        label: 'Explosive Overhead Jump',
        desc: 'Snap feet forward under chest and launch upward extending hands tall overhead.',
        pose: degPose({
          pelvisPos: [0, 1.12, 0],
          leftShoulder: [-0.08, 0, -2.9],
          rightShoulder: [-0.08, 0, 2.9],
          leftElbow: [0, 0, -0.1],
          rightElbow: [0, 0, 0.1],
        }),
      },
    },
  },

  'Arm Circles': {
    id: 'Arm Circles',
    category: 'Upper Body',
    aliases: ['arm circle', 'arm circles'],
    props: 'none',
    cameraView: [0.95, 1.32, 2.5],
    highlightMuscles: ['shoulders'],
    targetMuscles: 'Deltoids, Rotator Cuff, Upper Back',
    equipment: 'Bodyweight',
    instructions: 'Extend both arms straight out horizontally in a T-pose and trace controlled forward and backward circular arcs.',
    mistakes: ['Dropping elbows downward', 'Shrugging neck'],
    stages: {
      start: {
        label: 'Extended T-Pose',
        desc: 'Both arms held straight at shoulder height parallel to floor.',
        pose: degPose({
          leftShoulder: [0, 0, -1.55],
          rightShoulder: [0, 0, 1.55],
          leftElbow: [0, 0, 0],
          rightElbow: [0, 0, 0],
        }),
      },
      middle: {
        label: 'Forward-High Arc Sweep',
        desc: 'Trace smooth upward-forward circles rotating strictly from shoulder sockets.',
        pose: degPose({
          leftShoulder: [-0.55, 0, -1.55],
          rightShoulder: [-0.55, 0, 1.55],
          leftElbow: [0, 0, 0],
          rightElbow: [0, 0, 0],
        }),
      },
      end: {
        label: 'Rear Arc Reset',
        desc: 'Complete circle sweeping gently upward-back before reversing cleanly.',
        pose: degPose({
          leftShoulder: [0.45, 0, -1.55],
          rightShoulder: [0.45, 0, 1.55],
          leftElbow: [0, 0, 0],
          rightElbow: [0, 0, 0],
        }),
      },
    },
  },

  'Shoulder Warm-up': {
    id: 'Shoulder Warm-up',
    category: 'Upper Body',
    aliases: ['shoulder warm-up', 'shoulder warmup', 'warm-up'],
    props: 'none',
    cameraView: [1.1, 1.32, 2.45],
    highlightMuscles: ['shoulders'],
    targetMuscles: 'Rotator Cuff, Deltoids, Scapular Mobility',
    equipment: 'Bodyweight',
    instructions: 'Lift elbows smoothly overhead through full pain-free mobility arcs without shrugging traps.',
    mistakes: ['Arching lower back', 'Rushing stiffness'],
    stages: {
      start: {
        label: 'Relaxed W-Stance Start',
        desc: 'Elbows comfortably at sides with shoulders relaxed down.',
        pose: degPose({
          leftShoulder: [-0.15, 0, -0.55],
          rightShoulder: [-0.15, 0, 0.55],
          leftElbow: [-0.8, 0, 0],
          rightElbow: [-0.8, 0, 0],
        }),
      },
      middle: {
        label: 'Full Overhead Mobility Reach',
        desc: 'Raise arms cleanly overhead opening chest and shoulder capsules.',
        pose: degPose({
          leftShoulder: [-0.1, 0, -2.55],
          rightShoulder: [-0.1, 0, 2.55],
          leftElbow: [-0.2, 0, 0],
          rightElbow: [-0.2, 0, 0],
        }),
      },
      end: {
        label: 'Smooth Return Control',
        desc: 'Draw shoulder blades downward smoothly returning hands to sides.',
        pose: degPose({
          leftShoulder: [-0.15, 0, -0.55],
          rightShoulder: [-0.15, 0, 0.55],
          leftElbow: [-0.8, 0, 0],
          rightElbow: [-0.8, 0, 0],
        }),
      },
    },
  },

  'Bird Dog': {
    id: 'Bird Dog',
    category: 'Core',
    aliases: ['bird dog', 'birddog'],
    props: 'mat',
    cameraView: [2.4, 0.98, 1.9],
    highlightMuscles: ['core', 'back', 'glutes'],
    targetMuscles: 'Core Stabilizers, Erector Spinae, Glutes',
    equipment: 'Mat',
    instructions: 'Start on hands and knees; reach opposite arm forward and leg straight backward holding hips square for 2 seconds.',
    mistakes: ['Twisting pelvis upward', 'Overarching lumbar spine'],
    stages: {
      start: {
        label: 'Tabletop Hands & Knees',
        desc: 'Hands stacked below shoulders and knees below hips with neutral spine.',
        pose: degPose({
          pelvisPos: [0, 0.44, -0.05],
          pelvis: [1.55, 0, 0],
          head: [-0.65, 0, 0],
          leftShoulder: [-1.52, 0, 0],
          rightShoulder: [-1.52, 0, 0],
          leftHip: [-1.52, 0, 0],
          rightHip: [-1.52, 0, 0],
          leftKnee: [1.55, 0, 0],
          rightKnee: [1.55, 0, 0],
        }),
      },
      middle: {
        label: 'Opposite Arm & Leg Reach',
        desc: 'Extend right arm forward and left leg straight backward level with flat torso.',
        pose: degPose({
          pelvisPos: [0, 0.44, -0.05],
          pelvis: [1.55, 0, 0],
          head: [-0.65, 0, 0],
          leftShoulder: [-1.52, 0, 0],
          rightShoulder: [-3.05, 0, 0],
          leftHip: [0.02, 0, 0],
          leftKnee: [0.04, 0, 0],
          rightHip: [-1.52, 0, 0],
          rightKnee: [1.55, 0, 0],
        }),
      },
      end: {
        label: 'Opposite Side Reach',
        desc: 'Return cleanly to tabletop and extend left arm forward with right leg straight back.',
        pose: degPose({
          pelvisPos: [0, 0.44, -0.05],
          pelvis: [1.55, 0, 0],
          head: [-0.65, 0, 0],
          leftShoulder: [-3.05, 0, 0],
          rightShoulder: [-1.52, 0, 0],
          rightHip: [0.02, 0, 0],
          rightKnee: [0.04, 0, 0],
          leftHip: [-1.52, 0, 0],
          leftKnee: [1.55, 0, 0],
        }),
      },
    },
  },

  'Cat-Cow Stretch': {
    id: 'Cat-Cow Stretch',
    category: 'Mobility',
    aliases: ['cat-cow stretch', 'cat cow', 'cat-cow'],
    props: 'mat',
    cameraView: [2.35, 0.95, 1.85],
    highlightMuscles: ['back', 'core'],
    targetMuscles: 'Thoracic & Lumbar Spine Mobility, Core',
    equipment: 'Mat',
    instructions: 'Move smoothly between gently dipping the belly while lifting chest (Cow) and rounding the upper spine upward (Cat).',
    mistakes: ['Bending elbows during flexion', 'Holding breath'],
    stages: {
      start: {
        label: 'Neutral Tabletop Alignment',
        desc: 'Flat back parallel to mat supported cleanly over shoulders and knees.',
        pose: degPose({
          pelvisPos: [0, 0.44, -0.05],
          pelvis: [1.55, 0, 0],
          head: [-0.6, 0, 0],
          leftShoulder: [-1.52, 0, 0],
          rightShoulder: [-1.52, 0, 0],
          leftHip: [-1.52, 0, 0],
          rightHip: [-1.52, 0, 0],
          leftKnee: [1.55, 0, 0],
          rightKnee: [1.55, 0, 0],
        }),
      },
      middle: {
        label: 'Cat Flexion Arch',
        desc: 'Exhale tucking tailbone and rounding upper back smoothly upward.',
        pose: degPose({
          pelvisPos: [0, 0.44, -0.05],
          pelvis: [1.45, 0, 0],
          spine: [0.32, 0, 0],
          chest: [0.35, 0, 0],
          head: [0.35, 0, 0],
          leftShoulder: [-1.85, 0, 0],
          rightShoulder: [-1.85, 0, 0],
          leftHip: [-1.52, 0, 0],
          rightHip: [-1.52, 0, 0],
          leftKnee: [1.55, 0, 0],
          rightKnee: [1.55, 0, 0],
        }),
      },
      end: {
        label: 'Cow Extension Lift',
        desc: 'Inhale softly dropping belly and opening collarbones forward.',
        pose: degPose({
          pelvisPos: [0, 0.44, -0.05],
          pelvis: [1.62, 0, 0],
          spine: [-0.25, 0, 0],
          chest: [-0.25, 0, 0],
          head: [-0.85, 0, 0],
          leftShoulder: [-1.25, 0, 0],
          rightShoulder: [-1.25, 0, 0],
          leftHip: [-1.52, 0, 0],
          rightHip: [-1.52, 0, 0],
          leftKnee: [1.55, 0, 0],
          rightKnee: [1.55, 0, 0],
        }),
      },
    },
  },

  'Hamstring Stretch': {
    id: 'Hamstring Stretch',
    category: 'Mobility',
    aliases: ['hamstring stretch', 'hamstring'],
    props: 'none',
    cameraView: [2.35, 1.05, 1.9],
    highlightMuscles: ['hamstrings', 'calves'],
    targetMuscles: 'Hamstrings, Calves, Posterior Chain',
    equipment: 'Bodyweight',
    instructions: 'Extend one heel forward on floor with straight knee, hinge softly forward at hips with flat spine, and breathe into stretch.',
    mistakes: ['Forcing spine round', 'Locking rear knee hard'],
    stages: {
      start: {
        label: 'Heel-Forward Entry',
        desc: 'Step right heel slightly ahead keeping torso upright and hands on waist/thigh.',
        pose: degPose({
          pelvisPos: [0, 0.93, 0],
          rightHip: [-0.35, 0, 0],
          rightAnkle: [-0.3, 0, 0],
        }),
      },
      middle: {
        label: 'Hinged Hamstring Lengthening',
        desc: 'Softly bend rear knee and hinge hips back with long flat spine stretching front hamstring.',
        pose: degPose({
          pelvisPos: [0, 0.84, -0.05],
          spine: [0.48, 0, 0],
          chest: [0.35, 0, 0],
          leftShoulder: [-0.55, 0, -0.06],
          rightShoulder: [-0.55, 0, 0.06],
          rightHip: [-0.62, 0, 0],
          rightKnee: [0.06, 0, 0],
          rightAnkle: [-0.4, 0, 0],
          leftHip: [-0.25, 0, 0],
          leftKnee: [0.55, 0, 0],
        }),
      },
      end: {
        label: 'Smooth Upright Exit',
        desc: 'Rise back upright smoothly before repeating evenly on the opposite leg.',
        pose: degPose({
          pelvisPos: [0, 0.94, 0],
        }),
      },
    },
  },
};

export const ALL_3D_ANIMATED_EXERCISES = Object.keys(EXERCISE_3D_CATALOG);

/**
 * Resolves any exercise name / ID / alias strictly to its dedicated 3D animation spec.
 * Never silently returns an incorrect Squat/Push-up clip for unknown exercises!
 */
export function resolveExerciseAnimation(exerciseName) {
  const raw = (exerciseName || '').trim();
  const lower = raw.toLowerCase();
  if (!lower) {
    return { supported: false, requestedName: raw, reason: 'No exercise selected.' };
  }

  // 1. Exact ID or exact alias match
  for (const key of ALL_3D_ANIMATED_EXERCISES) {
    const spec = EXERCISE_3D_CATALOG[key];
    if (key.toLowerCase() === lower || spec.aliases.some((a) => a === lower)) {
      return { supported: true, ...spec };
    }
  }

  // 2. Longest alias substring match so "Incline Push-up" beats "Push-up" and "Bicycle Crunch" beats "Crunch"
  let best = null;
  let bestLen = 0;
  for (const key of ALL_3D_ANIMATED_EXERCISES) {
    const spec = EXERCISE_3D_CATALOG[key];
    for (const alias of spec.aliases) {
      if (lower.includes(alias) && alias.length > bestLen) {
        bestLen = alias.length;
        best = spec;
      }
    }
  }

  if (best) {
    return { supported: true, ...best };
  }

  return {
    supported: false,
    requestedName: raw,
    reason: `3D demonstration clip for "${raw}" is not yet configured in the animation catalog.`,
  };
}

/**
 * Generates an authentic Three.js AnimationClip from the exercise's START -> MIDDLE -> END keyframes.
 * Duration = 2.4s: t=0.0s (START), t=1.2s (MIDDLE / Peak ROM), t=2.4s (END).
 */
export function buildExerciseAnimationClip(exerciseName) {
  const spec = resolveExerciseAnimation(exerciseName);
  if (!spec.supported) return null;

  const times = [0.0, 1.2, 2.4];
  const poses = [spec.stages.start.pose, spec.stages.middle.pose, spec.stages.end.pose];
  const tracks = [];

  // Root translation track on pelvis.position
  const posValues = [];
  for (const p of poses) {
    const v = p.pelvisPos || DEFAULT_STAND_POS;
    posValues.push(v[0], v[1], v[2]);
  }
  tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, posValues));

  // Quaternion keyframe tracks for every skeletal joint
  const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
  const tmpQuat = new THREE.Quaternion();

  for (const bone of TRAINER_BONES) {
    const quatValues = [];
    for (const p of poses) {
      const r = p[bone] || ZERO_ROT;
      tmpEuler.set(r[0], r[1], r[2], 'XYZ');
      tmpQuat.setFromEuler(tmpEuler);
      quatValues.push(tmpQuat.x, tmpQuat.y, tmpQuat.z, tmpQuat.w);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, quatValues));
  }

  return new THREE.AnimationClip(`fittrack_${spec.id}`, 2.4, tracks);
}
