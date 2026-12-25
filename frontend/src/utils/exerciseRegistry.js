/**
 * FitTrack AI - Universal Exercise Specification Registry (26 Supported Exercises)
 * Defines per-exercise required landmarks, recommended camera orientation,
 * adaptive angle/ROM thresholds, and posture/calibration rules.
 */

export const LM = {
  NOSE: 0,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
};

export const EXERCISE_REGISTRY = {
  'Push-up': {
    id: 'Push-up',
    category: 'Upper Body',
    aliases: ['push-up', 'pushup', 'push up'],
    recommendedView: 'Side or 45° View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Position camera to your side so shoulders, elbows, wrists, and hips/ankles are visible.',
    landmarkMode: 'best_side_arm_body',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { start: 148, enterMove: 138, bottom: 105, return: 146, minRepMs: 450, maxHipOffset: 0.048, minBodyAngle: 160, maxElbowAsym: 25 },
    isHold: false,
  },
  'Bicep Curl': {
    id: 'Bicep Curl',
    category: 'Upper Body',
    aliases: ['bicep curl', 'bicep'],
    recommendedView: 'Front or 45° View',
    frontViewSupport: 'full',
    viewGuidance: 'Stand facing or angled to the camera with shoulders, elbows, wrists, and hips visible.',
    landmarkMode: 'best_side_arm',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { start: 140, enterMove: 128, bottom: 70, return: 138, minRepMs: 450, maxUpperArmSwing: 30, maxElbowDriftNorm: 0.38, maxTrunkLean: 16, maxTorsoSwingDelta: 11 },
    isHold: false,
  },
  'Hammer Curl': {
    id: 'Hammer Curl',
    category: 'Upper Body',
    aliases: ['hammer curl', 'hammer'],
    recommendedView: 'Front or 45° View',
    frontViewSupport: 'full',
    viewGuidance: 'Stand facing or angled to the camera with shoulders, elbows, wrists, and hips visible.',
    landmarkMode: 'best_side_arm',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { start: 140, enterMove: 128, bottom: 70, return: 138, minRepMs: 450, maxUpperArmSwing: 28, maxElbowDriftNorm: 0.36, maxTrunkLean: 16, maxTorsoSwingDelta: 11 },
    isHold: false,
  },
  'Tricep Dip': {
    id: 'Tricep Dip',
    category: 'Upper Body',
    aliases: ['tricep dip', 'dip'],
    recommendedView: 'Side or 45° View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Position camera at a side angle showing shoulders, elbows, wrists, and hips.',
    landmarkMode: 'best_side_arm',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { start: 150, enterMove: 138, bottom: 98, return: 148, minRepMs: 450 },
    isHold: false,
  },
  'Tricep Extension': {
    id: 'Tricep Extension',
    category: 'Upper Body',
    aliases: ['tricep extension', 'tricep kickback', 'overhead tricep'],
    recommendedView: 'Side or 45° View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Show your shoulder, elbow, wrist, and hip clearly from the side.',
    landmarkMode: 'best_side_arm',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { start: 75, enterMove: 90, bottom: 150, return: 80, minRepMs: 450 },
    isHold: false,
  },
  'Shoulder Press': {
    id: 'Shoulder Press',
    category: 'Upper Body',
    aliases: ['shoulder press', 'overhead press', 'press'],
    recommendedView: 'Front View',
    frontViewSupport: 'full',
    viewGuidance: 'Face the camera with full upper body and overhead arm space visible.',
    landmarkMode: 'best_side_arm',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { start: 105, enterMove: 118, bottom: 152, return: 108, minRepMs: 450, maxTrunkLean: 16, maxWristAsymNorm: 0.30, maxElbowAsym: 24 },
    isHold: false,
  },
  'Lateral Raise': {
    id: 'Lateral Raise',
    category: 'Upper Body',
    aliases: ['lateral raise', 'lateral'],
    recommendedView: 'Front View',
    frontViewSupport: 'full',
    viewGuidance: 'Face the camera so both arms and torso are fully visible.',
    landmarkMode: 'bilateral_arms',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { start: 32, enterMove: 44, bottom: 74, return: 35, minRepMs: 450, maxElevation: 112, minElbowAngle: 118, maxAsymmetry: 24 },
    isHold: false,
  },
  'Front Raise': {
    id: 'Front Raise',
    category: 'Upper Body',
    aliases: ['front raise'],
    recommendedView: 'Side or 45° View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Angle slightly to the side so arm elevation in front of torso is clearly visible.',
    landmarkMode: 'best_side_arm',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { start: 30, enterMove: 42, bottom: 76, return: 34, minRepMs: 450 },
    isHold: false,
  },
  'Arm Circles': {
    id: 'Arm Circles',
    category: 'Upper Body',
    aliases: ['arm circle', 'arm circles'],
    recommendedView: 'Front View',
    frontViewSupport: 'full',
    viewGuidance: 'Face the camera with both arms extended out to the sides.',
    landmarkMode: 'bilateral_arms',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { minElevation: 45, minElbowAngle: 120, minRepMs: 450 },
    isHold: false,
  },
  'Shoulder Warm-up': {
    id: 'Shoulder Warm-up',
    category: 'Upper Body',
    aliases: ['shoulder warm', 'warm-up', 'warmup'],
    recommendedView: 'Front View',
    frontViewSupport: 'full',
    viewGuidance: 'Face the camera so both shoulders, elbows, and hips are visible.',
    landmarkMode: 'bilateral_arms',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { start: 36, enterMove: 48, bottom: 88, return: 38, minRepMs: 450 },
    isHold: false,
  },
  'Squat': {
    id: 'Squat',
    category: 'Lower Body',
    aliases: ['squat', 'squats'],
    recommendedView: 'Side or Front View',
    frontViewSupport: 'limited',
    viewGuidance: 'Keep full body from shoulders to ankles visible; side view best tracks depth, front view checks knees.',
    landmarkMode: 'best_side_leg',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE, LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
    thresholds: { start: 152, enterMove: 142, bottom: 112, return: 150, minRepMs: 450, maxTrunkLean: 38, minHipAngle: 56, valgusAnkleRatio: 0.78, valgusHipRatio: 0.80 },
    isHold: false,
  },
  'Lunge': {
    id: 'Lunge',
    category: 'Lower Body',
    aliases: ['lunge', 'lunges'],
    recommendedView: 'Side or 45° View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Stand sideways/45° so front & back knees and upright torso are visible.',
    landmarkMode: 'best_side_leg',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE, LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
    thresholds: { start: 152, enterMove: 140, bottom: 112, return: 148, minRepMs: 450 },
    isHold: false,
  },
  'Calf Raise': {
    id: 'Calf Raise',
    category: 'Lower Body',
    aliases: ['calf raise', 'calf raises'],
    recommendedView: 'Side or Front View',
    frontViewSupport: 'limited',
    viewGuidance: 'Ensure lower legs, ankles, heels, and toes are clearly visible in the bottom of the frame.',
    landmarkMode: 'best_side_foot',
    requiredLandmarks: [LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE, LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
    thresholds: { liftRatio: 0.085, returnRatio: 0.03, minRepMs: 400 },
    isHold: false,
  },
  'Glute Bridge': {
    id: 'Glute Bridge',
    category: 'Lower Body',
    aliases: ['glute bridge', 'bridge'],
    recommendedView: 'Side View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Lie on your mat sideways to the camera with shoulders, hips, knees, and ankles visible.',
    landmarkMode: 'best_side_leg',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE],
    thresholds: { start: 138, enterMove: 148, bottom: 165, return: 142, minRepMs: 450 },
    isHold: false,
  },
  'Leg Raise': {
    id: 'Leg Raise',
    category: 'Core',
    aliases: ['leg raise', 'leg raises'],
    recommendedView: 'Side View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Lie sideways on the mat showing shoulders, hips, knees, and ankles.',
    landmarkMode: 'best_side_leg',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE, LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
    thresholds: { start: 155, enterMove: 142, bottom: 105, return: 150, minRepMs: 450 },
    isHold: false,
  },
  'Wall Sit': {
    id: 'Wall Sit',
    category: 'Lower Body',
    aliases: ['wall sit', 'wall sits'],
    recommendedView: 'Side View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Position camera to your side showing back against wall and 90-degree knee bend.',
    landmarkMode: 'best_side_leg',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE, LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
    thresholds: { minKnee: 72, maxKnee: 115, holdIntervalMs: 5000 },
    isHold: true,
  },
  'Plank': {
    id: 'Plank',
    category: 'Core',
    aliases: ['plank'],
    recommendedView: 'Side View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Position camera to your side so shoulders, hips, knees, and ankles form a full visible line.',
    landmarkMode: 'best_side_arm_body',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { minBodyAngle: 162, maxHipOffset: 0.048, holdIntervalMs: 5000 },
    isHold: true,
  },
  'Crunch': {
    id: 'Crunch',
    category: 'Core',
    aliases: ['crunch', 'crunches'],
    recommendedView: 'Side View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Lie sideways on your mat with shoulders, hips, and bent knees visible.',
    landmarkMode: 'best_side_leg',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE],
    thresholds: { start: 136, enterMove: 126, bottom: 102, return: 133, minRepMs: 420 },
    isHold: false,
  },
  'Sit-up': {
    id: 'Sit-up',
    category: 'Core',
    aliases: ['sit-up', 'sit up', 'situp'],
    recommendedView: 'Side View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Lie sideways on your mat showing torso, hips, knees, and ankles.',
    landmarkMode: 'best_side_leg',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE],
    thresholds: { start: 135, enterMove: 122, bottom: 80, return: 130, minRepMs: 450 },
    isHold: false,
  },
  'Bicycle Crunch': {
    id: 'Bicycle Crunch',
    category: 'Core',
    aliases: ['bicycle crunch', 'bicycle crunches', 'bicycle'],
    recommendedView: 'Side or 45° View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Lie angled/sideways so both knees and elbows are visible during alternating twists.',
    landmarkMode: 'bilateral_full',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE],
    thresholds: { touchRatio: 0.65, neutralRatio: 0.82, minRepMs: 320 },
    isHold: false,
  },
  'Mountain Climber': {
    id: 'Mountain Climber',
    category: 'Core',
    aliases: ['mountain climber', 'mountain climbers', 'climber'],
    recommendedView: 'Side View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Position camera sideways to view plank line and alternating knee drives.',
    landmarkMode: 'best_side_leg',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE],
    thresholds: { driveRatio: 0.45, returnRatio: 0.25, minRepMs: 280 },
    isHold: false,
  },
  'Russian Twist': {
    id: 'Russian Twist',
    category: 'Core',
    aliases: ['russian twist', 'russian twists'],
    recommendedView: 'Front or 45° View',
    frontViewSupport: 'full',
    viewGuidance: 'Sit facing the camera leaned back slightly with shoulders, wrists, and hips visible.',
    landmarkMode: 'bilateral_arms',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP],
    thresholds: { twistOffsetRatio: 0.28, neutralOffsetRatio: 0.14, minRepMs: 300 },
    isHold: false,
  },
  'Jumping Jack': {
    id: 'Jumping Jack',
    category: 'Cardio',
    aliases: ['jumping jack', 'jumping jacks', 'jack'],
    recommendedView: 'Front View',
    frontViewSupport: 'full',
    viewGuidance: 'Stand facing the camera with full body and overhead arm room visible.',
    landmarkMode: 'bilateral_full',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
    thresholds: { start: 42, enterMove: 58, bottom: 130, return: 48, minLegSpreadRatio: 1.35, maxStartLegSpreadRatio: 1.25, minRepMs: 360 },
    isHold: false,
  },
  'High Knees': {
    id: 'High Knees',
    category: 'Cardio',
    aliases: ['high knees', 'high knee'],
    recommendedView: 'Front or 45° View',
    frontViewSupport: 'full',
    viewGuidance: 'Keep full body from shoulders to ankles visible in frame.',
    landmarkMode: 'bilateral_legs',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE],
    thresholds: { kneeLiftThreshold: 0.18, neutralKneeDrop: 0.36, minRepMs: 220 },
    isHold: false,
  },
  'Marching in Place': {
    id: 'Marching in Place',
    category: 'Cardio',
    aliases: ['marching in place', 'marching', 'march'],
    recommendedView: 'Front or 45° View',
    frontViewSupport: 'full',
    viewGuidance: 'Stand in frame showing shoulders, hips, and knees clearly.',
    landmarkMode: 'bilateral_legs',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE],
    thresholds: { kneeLiftThreshold: 0.30, neutralKneeDrop: 0.44, minRepMs: 280 },
    isHold: false,
  },
  'Burpee': {
    id: 'Burpee',
    category: 'Cardio',
    aliases: ['burpee', 'burpees'],
    recommendedView: 'Side or 45° View',
    frontViewSupport: 'unsupported',
    viewGuidance: 'Ensure full floor-to-standing space is visible in frame.',
    landmarkMode: 'best_side_leg',
    requiredLandmarks: [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE, LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
    thresholds: { start: 25, enterMove: 38, bottom: 65, return: 28, minRepMs: 700 },
    isHold: false,
  },
};

export const ALL_SUPPORTED_EXERCISES = Object.keys(EXERCISE_REGISTRY);

/**
 * Resolves any exercise or workout name to its dedicated specification in EXERCISE_REGISTRY.
 */
export function resolveExerciseSpec(exerciseName) {
  const raw = (exerciseName || '').trim();
  const lower = raw.toLowerCase();

  // 1. Exact key or exact alias match first
  for (const key of ALL_SUPPORTED_EXERCISES) {
    const spec = EXERCISE_REGISTRY[key];
    if (key.toLowerCase() === lower || spec.aliases.some((alias) => alias === lower)) {
      return spec;
    }
  }

  // 2. Longest substring alias match so specific names (e.g. "Bicycle Crunch") beat generic ones ("Crunch")
  let bestSpec = null;
  let bestLen = 0;
  for (const key of ALL_SUPPORTED_EXERCISES) {
    const spec = EXERCISE_REGISTRY[key];
    for (const alias of spec.aliases) {
      if (lower.includes(alias) && alias.length > bestLen) {
        bestLen = alias.length;
        bestSpec = spec;
      }
    }
  }
  if (bestSpec) return bestSpec;

  // Fallback mapping for routine titles if opened without an explicit exercise param
  if (lower.includes('shoulder')) return EXERCISE_REGISTRY['Shoulder Press'];
  if (lower.includes('bicep') || lower.includes('pull')) return EXERCISE_REGISTRY['Bicep Curl'];
  if (lower.includes('chest') || lower.includes('upper')) return EXERCISE_REGISTRY['Push-up'];
  if (lower.includes('core') || lower.includes('abs')) return EXERCISE_REGISTRY['Crunch'];
  if (lower.includes('cardio') || lower.includes('hiit')) return EXERCISE_REGISTRY['Jumping Jack'];
  if (lower.includes('yoga') || lower.includes('stretch')) return EXERCISE_REGISTRY['Plank'];
  return EXERCISE_REGISTRY['Squat'];
}
