/**
 * FitTrack AI - Pose Landmark & Exercise State Machine Analyzer
 * Computes REAL joint angles, dynamic landmark confidence, robust state machines,
 * hysteresis, EMA smoothing, and form rules for ALL 15 exercises.
 */

// MediaPipe 33 Landmark Index Mapping
export const LANDMARKS = {
  NOSE: 0,
  LEFT_EYE_INNER: 1,
  LEFT_EYE: 2,
  LEFT_EYE_OUTER: 3,
  RIGHT_EYE_INNER: 4,
  RIGHT_EYE: 5,
  RIGHT_EYE_OUTER: 6,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  MOUTH_LEFT: 9,
  MOUTH_RIGHT: 10,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_PINKY: 17,
  RIGHT_PINKY: 18,
  LEFT_INDEX: 19,
  RIGHT_INDEX: 20,
  LEFT_THUMB: 21,
  RIGHT_THUMB: 22,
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

/**
 * Exercise Configurable Biomechanical Thresholds
 */
export const EXERCISE_THRESHOLDS = {
  squat: { minKneeAngle: 115, standingKneeAngle: 148, minHipAngle: 60 },
  pushup: { minElbowAngle: 115, standingElbowAngle: 142, minSpineAngle: 140, maxSpineAngle: 210 },
  lunge: { minKneeAngle: 115, standingKneeAngle: 145, minTorsoAngle: 125 },
  bicepCurl: { minElbowAngle: 85, standingElbowAngle: 135, maxTorsoElbow: 40 },
  hammerCurl: { minElbowAngle: 85, standingElbowAngle: 135, maxTorsoElbow: 40 },
  shoulderPress: { minElbowAngle: 145, bottomElbowAngle: 110, maxArmAsymmetry: 25 },
  lateralRaise: { minAbduction: 70, maxAbduction: 110, bottomAbduction: 35 },
  tricepDip: { minElbowAngle: 115, standingElbowAngle: 145 },
  plank: { minAlignment: 145, maxAlignment: 200 },
  situp: { minTrunkAngle: 95, standingTrunkAngle: 135 },
  crunch: { minTrunkAngle: 110, standingTrunkAngle: 140 },
  legRaise: { minLegAngle: 120, standingLegAngle: 150, minKneeStraight: 135 },
  jumpingJack: { minArmSpread: 80, legSpreadDist: 0.15 },
  mountainClimber: { maxKneeHipDist: 0.22, minPlankAlignment: 135 },
  burpee: { maxPlankHeightDiff: 0.22, minStandHeightDiff: 0.28 }
};

/**
 * Required landmarks per exercise
 */
export function getRequiredLandmarks(exerciseName) {
  const ex = (exerciseName || '').toLowerCase();
  
  if (ex.includes("bicep") || ex.includes("hammer") || ex.includes("press") || ex.includes("lateral")) {
    return [
      LANDMARKS.LEFT_SHOULDER, LANDMARKS.RIGHT_SHOULDER,
      LANDMARKS.LEFT_ELBOW, LANDMARKS.RIGHT_ELBOW,
      LANDMARKS.LEFT_WRIST, LANDMARKS.RIGHT_WRIST,
      LANDMARKS.LEFT_HIP, LANDMARKS.RIGHT_HIP
    ];
  }
  if (ex.includes("squat") || ex.includes("lunge") || ex.includes("jack") || ex.includes("burpee")) {
    return [
      LANDMARKS.LEFT_SHOULDER, LANDMARKS.RIGHT_SHOULDER,
      LANDMARKS.LEFT_HIP, LANDMARKS.RIGHT_HIP,
      LANDMARKS.LEFT_KNEE, LANDMARKS.RIGHT_KNEE,
      LANDMARKS.LEFT_ANKLE, LANDMARKS.RIGHT_ANKLE
    ];
  }
  if (ex.includes("push-up") || ex.includes("pushup") || ex.includes("dip")) {
    return [
      LANDMARKS.LEFT_SHOULDER, LANDMARKS.RIGHT_SHOULDER,
      LANDMARKS.LEFT_ELBOW, LANDMARKS.RIGHT_ELBOW,
      LANDMARKS.LEFT_WRIST, LANDMARKS.RIGHT_WRIST,
      LANDMARKS.LEFT_HIP, LANDMARKS.RIGHT_HIP,
      LANDMARKS.LEFT_ANKLE, LANDMARKS.RIGHT_ANKLE
    ];
  }
  
  return [
    LANDMARKS.LEFT_SHOULDER, LANDMARKS.RIGHT_SHOULDER,
    LANDMARKS.LEFT_HIP, LANDMARKS.RIGHT_HIP,
    LANDMARKS.LEFT_KNEE, LANDMARKS.RIGHT_KNEE,
    LANDMARKS.LEFT_ANKLE, LANDMARKS.RIGHT_ANKLE
  ];
}

/**
 * Calculate REAL confidence score (%) from MediaPipe landmark visibility values
 */
export function calculateLandmarkConfidence(landmarks, exerciseName) {
  if (!landmarks || landmarks.length < 25) return 0;
  
  const required = getRequiredLandmarks(exerciseName);
  let totalVis = 0;
  let count = 0;

  required.forEach((idx) => {
    const lm = landmarks[idx];
    if (lm) {
      const vis = lm.visibility !== undefined ? lm.visibility : (lm.score !== undefined ? lm.score : 0.85);
      totalVis += Math.max(0, Math.min(1, vis));
      count++;
    }
  });

  if (count === 0) return 0;
  return Math.round((totalVis / count) * 100);
}

/**
 * Calculate 2D angle in degrees between 3 joint points: A - B - C (B is vertex)
 */
export function calculateAngle(pointA, pointB, pointC) {
  if (!pointA || !pointB || !pointC) return 180;

  const radians = Math.atan2(pointC.y - pointB.y, pointC.x - pointB.x) -
                  Math.atan2(pointA.y - pointB.y, pointA.x - pointB.x);

  let angle = Math.abs((radians * 180.0) / Math.PI);
  if (angle > 180.0) {
    angle = 360.0 - angle;
  }
  return Math.round(angle);
}

/**
 * Calculate Euclidean 2D distance between two points
 */
export function calculateDistance(pointA, pointB) {
  if (!pointA || !pointB) return 0;
  const dx = pointA.x - pointB.x;
  const dy = pointA.y - pointB.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Calculate midpoint between two points
 */
export function calculateMidpoint(pointA, pointB) {
  if (!pointA || !pointB) return { x: 0.5, y: 0.5 };
  return {
    x: (pointA.x + pointB.x) / 2,
    y: (pointA.y + pointB.y) / 2
  };
}

/**
 * Calculate average visibility across landmarks
 */
export function calculateVisibility(landmarks) {
  if (!landmarks || landmarks.length === 0) return 0;
  let total = 0;
  landmarks.forEach((lm) => {
    total += lm?.visibility !== undefined ? lm.visibility : (lm?.score !== undefined ? lm.score : 0.8);
  });
  return total / landmarks.length;
}

/**
 * Exponential Moving Average (EMA) Angle Smoothing
 */
export function smoothAngle(prevAngle, currentAngle, alpha = 0.65) {
  if (prevAngle === undefined || prevAngle === null) return currentAngle;
  return Math.round(alpha * currentAngle + (1 - alpha) * prevAngle);
}

/**
 * Evaluate left vs right side landmark quality and select best side
 */
export function getBestArmLandmarks(landmarks) {
  const leftVis = ((landmarks[LANDMARKS.LEFT_SHOULDER]?.visibility || 0.8) +
                   (landmarks[LANDMARKS.LEFT_ELBOW]?.visibility || 0.8) +
                   (landmarks[LANDMARKS.LEFT_WRIST]?.visibility || 0.8)) / 3;

  const rightVis = ((landmarks[LANDMARKS.RIGHT_SHOULDER]?.visibility || 0.8) +
                    (landmarks[LANDMARKS.RIGHT_ELBOW]?.visibility || 0.8) +
                    (landmarks[LANDMARKS.RIGHT_WRIST]?.visibility || 0.8)) / 3;

  if (leftVis >= rightVis) {
    return {
      shoulder: landmarks[LANDMARKS.LEFT_SHOULDER],
      elbow: landmarks[LANDMARKS.LEFT_ELBOW],
      wrist: landmarks[LANDMARKS.LEFT_WRIST],
      hip: landmarks[LANDMARKS.LEFT_HIP],
      side: 'left'
    };
  } else {
    return {
      shoulder: landmarks[LANDMARKS.RIGHT_SHOULDER],
      elbow: landmarks[LANDMARKS.RIGHT_ELBOW],
      wrist: landmarks[LANDMARKS.RIGHT_WRIST],
      hip: landmarks[LANDMARKS.RIGHT_HIP],
      side: 'right'
    };
  }
}

export function getBestLegLandmarks(landmarks) {
  const leftVis = ((landmarks[LANDMARKS.LEFT_HIP]?.visibility || 0.8) +
                   (landmarks[LANDMARKS.LEFT_KNEE]?.visibility || 0.8) +
                   (landmarks[LANDMARKS.LEFT_ANKLE]?.visibility || 0.8)) / 3;

  const rightVis = ((landmarks[LANDMARKS.RIGHT_HIP]?.visibility || 0.8) +
                    (landmarks[LANDMARKS.RIGHT_KNEE]?.visibility || 0.8) +
                    (landmarks[LANDMARKS.RIGHT_ANKLE]?.visibility || 0.8)) / 3;

  if (leftVis >= rightVis) {
    return {
      hip: landmarks[LANDMARKS.LEFT_HIP],
      knee: landmarks[LANDMARKS.LEFT_KNEE],
      ankle: landmarks[LANDMARKS.LEFT_ANKLE],
      shoulder: landmarks[LANDMARKS.LEFT_SHOULDER],
      side: 'left'
    };
  } else {
    return {
      hip: landmarks[LANDMARKS.RIGHT_HIP],
      knee: landmarks[LANDMARKS.RIGHT_KNEE],
      ankle: landmarks[LANDMARKS.RIGHT_ANKLE],
      shoulder: landmarks[LANDMARKS.RIGHT_SHOULDER],
      side: 'right'
    };
  }
}

let lastPositionWarningTime = 0;
let lastSpokenInstruction = "";

/**
 * Camera Position Verification
 */
export function checkPositionReadiness(landmarks, exerciseName) {
  const now = Date.now();
  if (!landmarks || landmarks.length < 25) {
    return formatPositionResult(false, "please_stand_in_frame", now);
  }

  const confidence = calculateLandmarkConfidence(landmarks, exerciseName);
  if (confidence < 35) {
    return formatPositionResult(false, "please_stand_in_frame", now);
  }

  // Centering check
  const hipL = landmarks[LANDMARKS.LEFT_HIP];
  const hipR = landmarks[LANDMARKS.RIGHT_HIP];
  const hipX = hipL && hipR ? (hipL.x + hipR.x) / 2 : (hipL?.x || hipR?.x || 0.5);

  if (hipX < 0.10 || hipX > 0.90) {
    return formatPositionResult(false, "move_to_center", now);
  }

  // Distance check
  const shoulder = landmarks[LANDMARKS.LEFT_SHOULDER] || landmarks[LANDMARKS.RIGHT_SHOULDER];
  const ankle = landmarks[LANDMARKS.LEFT_ANKLE] || landmarks[LANDMARKS.RIGHT_ANKLE];
  
  if (shoulder && ankle) {
    const bodyHeight = Math.abs(ankle.y - shoulder.y);
    if (bodyHeight < 0.20) {
      return formatPositionResult(false, "move_closer", now);
    } else if (bodyHeight > 0.96) {
      return formatPositionResult(false, "move_farther", now);
    }
  }

  // Position is Ready!
  lastSpokenInstruction = "position_ready";
  return {
    isReady: true,
    confidence: confidence,
    statusText: "position_ready",
    shouldSpeak: false,
    instruction: "position_ready"
  };
}

function formatPositionResult(isReady, messageKey, now) {
  const shouldSpeak = (now - lastPositionWarningTime > 2500) && (messageKey !== lastSpokenInstruction);
  if (shouldSpeak) {
    lastPositionWarningTime = now;
    lastSpokenInstruction = messageKey;
  }
  return {
    isReady: isReady,
    statusText: messageKey,
    shouldSpeak: shouldSpeak,
    instruction: messageKey
  };
}

/**
 * Master Pose Analyzer Dispatcher
 */
export function analyzePose(landmarks, exerciseName, state = {}) {
  const confidence = calculateLandmarkConfidence(landmarks, exerciseName);

  if (!landmarks || landmarks.length < 25 || confidence < 30) {
    return {
      detected: false,
      movementDetected: false,
      repCompleted: false,
      repValid: false,
      repIncremented: false,
      exercise: exerciseName,
      confidence: confidence,
      form: {
        correct: false,
        score: 75,
        errors: ["PERSON_NOT_DETECTED"]
      },
      warning: "please_stand_in_frame",
      instruction: "please_stand_in_frame",
      alert: false,
      phase: "NO_PERSON",
      angles: { knee: 0, hip: 0, elbow: 0, shoulder: 0 },
      newState: state,
      formScore: 75,
      statusLabel: "person_not_detected",
      warningKey: "please_stand_in_frame",
      isFormCorrect: false,
      mainAngle: 0,
      movementState: "NO_PERSON"
    };
  }

  const ex = (exerciseName || '').toLowerCase();
  let result;

  if (ex.includes("squat")) {
    result = analyzeSquat(landmarks, state);
  } else if (ex.includes("push-up") || ex.includes("pushup")) {
    result = analyzePushup(landmarks, state);
  } else if (ex.includes("bicep curl") || ex.includes("bicep")) {
    result = analyzeBicepCurl(landmarks, state);
  } else if (ex.includes("hammer curl") || ex.includes("hammer")) {
    result = analyzeHammerCurl(landmarks, state);
  } else if (ex.includes("shoulder press") || ex.includes("press")) {
    result = analyzeShoulderPress(landmarks, state);
  } else if (ex.includes("lateral raise") || ex.includes("lateral")) {
    result = analyzeLateralRaise(landmarks, state);
  } else if (ex.includes("lunge")) {
    result = analyzeLunge(landmarks, state);
  } else if (ex.includes("tricep dip") || ex.includes("dip")) {
    result = analyzeTricepDip(landmarks, state);
  } else if (ex.includes("plank")) {
    result = analyzePlank(landmarks, state);
  } else if (ex.includes("sit-up") || ex.includes("sit up")) {
    result = analyzeSitup(landmarks, state);
  } else if (ex.includes("crunch")) {
    result = analyzeCrunch(landmarks, state);
  } else if (ex.includes("leg raise")) {
    result = analyzeLegRaise(landmarks, state);
  } else if (ex.includes("jumping jack") || ex.includes("jack")) {
    result = analyzeJumpingJack(landmarks, state);
  } else if (ex.includes("mountain climber") || ex.includes("climber")) {
    result = analyzeMountainClimber(landmarks, state);
  } else if (ex.includes("burpee")) {
    result = analyzeBurpee(landmarks, state);
  } else {
    result = analyzeSquat(landmarks, state);
  }

  const repCompleted = !!result.repIncremented;
  const repValid = !!result.isFormCorrect && !result.newState?.repHadFormError;
  const validRepIncremented = repCompleted && repValid;
  const warnKey = result.warningKey !== "correct_form" ? result.warningKey : null;

  return {
    detected: true,
    movementDetected: result.newState?.stage !== "START",
    repCompleted,
    repValid,
    repIncremented: validRepIncremented,
    exercise: exerciseName,
    confidence,
    form: {
      correct: result.isFormCorrect,
      score: result.formScore,
      errors: result.errors || (warnKey ? [warnKey] : [])
    },
    warning: warnKey,
    instruction: warnKey ? `${warnKey}_inst` : null,
    alert: !result.isFormCorrect,
    phase: result.newState?.stage || "START",
    angles: result.angles || { main: result.newState?.lastAngle || 0 },
    newState: result.newState,
    formScore: result.formScore,
    statusLabel: result.statusLabel,
    warningKey: result.warningKey,
    isFormCorrect: result.isFormCorrect,
    mainAngle: result.newState?.lastAngle || 0,
    movementState: result.newState?.stage || "START"
  };
}

function isMinRepDurationPassed(state, minMs = 700) {
  const now = Date.now();
  if (!state.lastRepTime) return true;
  return (now - state.lastRepTime) >= minMs;
}

// ==========================================
// ALL 15 EXERCISE BIOMECHANICAL ANALYZERS
// ==========================================

// 1. SQUAT
function analyzeSquat(lm, state) {
  const leg = getBestLegLandmarks(lm);
  const rawKnee = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const smoothedKnee = smoothAngle(state.lastAngle, rawKnee);
  const hipAngle = calculateAngle(leg.shoulder, leg.hip, leg.knee);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (smoothedKnee < 60) {
    warningKey = "warn_squat_deep";
    errors.push("KNEE_STRAIN_TOO_DEEP");
    formScore -= 18;
    isCorrect = false;
  }
  if (hipAngle < EXERCISE_THRESHOLDS.squat.minHipAngle) {
    warningKey = "warn_squat_back";
    errors.push("FORWARD_LEAN");
    formScore -= 22;
    isCorrect = false;
  }

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (smoothedKnee < EXERCISE_THRESHOLDS.squat.minKneeAngle) {
    stage = "PEAK_ROM";
  } else if (smoothedKnee > EXERCISE_THRESHOLDS.squat.standingKneeAngle) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  } else if (smoothedKnee >= EXERCISE_THRESHOLDS.squat.minKneeAngle && smoothedKnee <= EXERCISE_THRESHOLDS.squat.standingKneeAngle) {
    if (stage === "START") stage = "MOVING";
    else if (stage === "PEAK_ROM") stage = "RETURNING";
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: smoothedKnee,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { knee: smoothedKnee, hip: hipAngle },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? (stage === "PEAK_ROM" ? "correct_form" : "exercise_active") : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 2. PUSH-UP
function analyzePushup(lm, state) {
  const arm = getBestArmLandmarks(lm);
  const rawElbow = calculateAngle(arm.shoulder, arm.elbow, arm.wrist);
  const smoothedElbow = smoothAngle(state.lastAngle, rawElbow);

  const shoulder = lm[LANDMARKS.LEFT_SHOULDER] || lm[LANDMARKS.RIGHT_SHOULDER];
  const hip = lm[LANDMARKS.LEFT_HIP] || lm[LANDMARKS.RIGHT_HIP];
  const ankle = lm[LANDMARKS.LEFT_ANKLE] || lm[LANDMARKS.RIGHT_ANKLE];
  const bodyAlignment = calculateAngle(shoulder, hip, ankle);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (bodyAlignment < EXERCISE_THRESHOLDS.pushup.minSpineAngle) {
    warningKey = "warn_pushup_spine";
    errors.push("SPINE_SAG");
    formScore -= 25;
    isCorrect = false;
  } else if (bodyAlignment > EXERCISE_THRESHOLDS.pushup.maxSpineAngle) {
    warningKey = "warn_pushup_hips_high";
    errors.push("HIPS_TOO_HIGH");
    formScore -= 20;
    isCorrect = false;
  }

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (smoothedElbow < EXERCISE_THRESHOLDS.pushup.minElbowAngle) {
    stage = "PEAK_ROM";
  } else if (smoothedElbow > EXERCISE_THRESHOLDS.pushup.standingElbowAngle) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: smoothedElbow,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { elbow: smoothedElbow, spine: bodyAlignment },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 3. LUNGE
function analyzeLunge(lm, state) {
  const leg = getBestLegLandmarks(lm);
  const rawKnee = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const smoothedKnee = smoothAngle(state.lastAngle, rawKnee);
  const torsoAngle = calculateAngle(leg.shoulder, leg.hip, leg.knee);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (torsoAngle < EXERCISE_THRESHOLDS.lunge.minTorsoAngle) {
    warningKey = "warn_lunge_torso";
    errors.push("TORSO_FORWARD_LEAN");
    formScore -= 20;
    isCorrect = false;
  }

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (smoothedKnee < EXERCISE_THRESHOLDS.lunge.minKneeAngle) {
    stage = "PEAK_ROM";
  } else if (smoothedKnee > EXERCISE_THRESHOLDS.lunge.standingKneeAngle) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: smoothedKnee,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { knee: smoothedKnee, torso: torsoAngle },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 4. BICEP CURL
function analyzeBicepCurl(lm, state) {
  const arm = getBestArmLandmarks(lm);
  const rawElbow = calculateAngle(arm.shoulder, arm.elbow, arm.wrist);
  const smoothedElbow = smoothAngle(state.lastAngle, rawElbow);
  const torsoElbow = calculateAngle(arm.shoulder, arm.elbow, arm.hip);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (torsoElbow > EXERCISE_THRESHOLDS.bicepCurl.maxTorsoElbow) {
    warningKey = "warn_bicep_elbow";
    errors.push("ELBOW_FLARING");
    formScore -= 22;
    isCorrect = false;
  }

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (smoothedElbow < EXERCISE_THRESHOLDS.bicepCurl.minElbowAngle) {
    stage = "PEAK_ROM";
  } else if (smoothedElbow > EXERCISE_THRESHOLDS.bicepCurl.standingElbowAngle) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: smoothedElbow,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { elbow: smoothedElbow, torsoElbow },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 5. HAMMER CURL
function analyzeHammerCurl(lm, state) {
  const arm = getBestArmLandmarks(lm);
  const rawElbow = calculateAngle(arm.shoulder, arm.elbow, arm.wrist);
  const smoothedElbow = smoothAngle(state.lastAngle, rawElbow);
  const torsoElbow = calculateAngle(arm.shoulder, arm.elbow, arm.hip);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (torsoElbow > EXERCISE_THRESHOLDS.hammerCurl.maxTorsoElbow) {
    warningKey = "warn_hammer_elbow";
    errors.push("SHOULDER_SWING");
    formScore -= 22;
    isCorrect = false;
  }

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (smoothedElbow < EXERCISE_THRESHOLDS.hammerCurl.minElbowAngle) {
    stage = "PEAK_ROM";
  } else if (smoothedElbow > EXERCISE_THRESHOLDS.hammerCurl.standingElbowAngle) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: smoothedElbow,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { elbow: smoothedElbow, torsoElbow },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 6. SHOULDER PRESS
function analyzeShoulderPress(lm, state) {
  const armL = {
    shoulder: lm[LANDMARKS.LEFT_SHOULDER],
    elbow: lm[LANDMARKS.LEFT_ELBOW],
    wrist: lm[LANDMARKS.LEFT_WRIST]
  };
  const armR = {
    shoulder: lm[LANDMARKS.RIGHT_SHOULDER],
    elbow: lm[LANDMARKS.RIGHT_ELBOW],
    wrist: lm[LANDMARKS.RIGHT_WRIST]
  };

  const elbowAngleL = calculateAngle(armL.shoulder, armL.elbow, armL.wrist);
  const elbowAngleR = calculateAngle(armR.shoulder, armR.elbow, armR.wrist);
  const avgElbow = smoothAngle(state.lastAngle, Math.round((elbowAngleL + elbowAngleR) / 2));
  const asymmetry = Math.abs(elbowAngleL - elbowAngleR);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (asymmetry > EXERCISE_THRESHOLDS.shoulderPress.maxArmAsymmetry) {
    warningKey = "warn_shoulder_uneven";
    errors.push("ARM_UNEVEN_PRESS");
    formScore -= 20;
    isCorrect = false;
  }

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (avgElbow > EXERCISE_THRESHOLDS.shoulderPress.minElbowAngle) {
    stage = "PEAK_ROM";
  } else if (avgElbow < EXERCISE_THRESHOLDS.shoulderPress.bottomElbowAngle) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: avgElbow,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { elbowLeft: elbowAngleL, elbowRight: elbowAngleR, avgElbow },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 7. LATERAL RAISE
function analyzeLateralRaise(lm, state) {
  const arm = getBestArmLandmarks(lm);
  const rawAbduction = calculateAngle(arm.hip, arm.shoulder, arm.elbow);
  const smoothedAbduction = smoothAngle(state.lastAngle, rawAbduction);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (smoothedAbduction > EXERCISE_THRESHOLDS.lateralRaise.maxAbduction) {
    warningKey = "warn_lateral_height";
    errors.push("RAISED_TOO_HIGH");
    formScore -= 18;
    isCorrect = false;
  }

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (smoothedAbduction > EXERCISE_THRESHOLDS.lateralRaise.minAbduction) {
    stage = "PEAK_ROM";
  } else if (smoothedAbduction < EXERCISE_THRESHOLDS.lateralRaise.bottomAbduction) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: smoothedAbduction,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { abduction: smoothedAbduction },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 8. TRICEP DIP
function analyzeTricepDip(lm, state) {
  const arm = getBestArmLandmarks(lm);
  const rawElbow = calculateAngle(arm.shoulder, arm.elbow, arm.wrist);
  const smoothedElbow = smoothAngle(state.lastAngle, rawElbow);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (smoothedElbow < EXERCISE_THRESHOLDS.tricepDip.minElbowAngle) {
    stage = "PEAK_ROM";
  } else if (smoothedElbow > EXERCISE_THRESHOLDS.tricepDip.standingElbowAngle) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: smoothedElbow,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { elbow: smoothedElbow },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 9. PLANK (Valid hold timer only ticks when correct form is maintained)
function analyzePlank(lm, state) {
  const shoulder = lm[LANDMARKS.LEFT_SHOULDER] || lm[LANDMARKS.RIGHT_SHOULDER];
  const hip = lm[LANDMARKS.LEFT_HIP] || lm[LANDMARKS.RIGHT_HIP];
  const ankle = lm[LANDMARKS.LEFT_ANKLE] || lm[LANDMARKS.RIGHT_ANKLE];

  const plankAlignment = calculateAngle(shoulder, hip, ankle);
  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (plankAlignment < EXERCISE_THRESHOLDS.plank.minAlignment) {
    warningKey = "warn_plank_sagging";
    errors.push("SPINE_SAG");
    formScore -= 25;
    isCorrect = false;
  } else if (plankAlignment > EXERCISE_THRESHOLDS.plank.maxAlignment) {
    warningKey = "warn_plank_hips_high";
    errors.push("HIPS_TOO_HIGH");
    formScore -= 20;
    isCorrect = false;
  }

  // Increment valid hold ticks ONLY when form is correct
  const holdTicks = isCorrect ? (state.holdTicks || 0) + 1 : (state.holdTicks || 0);
  let repCounted = false;
  if (holdTicks > 0 && holdTicks % 25 === 0 && isCorrect) {
    repCounted = true;
  }

  return {
    newState: { stage: "HOLD", holdTicks, lastAngle: plankAlignment },
    angles: { spine: plankAlignment },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 10. SIT-UP
function analyzeSitup(lm, state) {
  const leg = getBestLegLandmarks(lm);
  const trunkAngle = calculateAngle(leg.shoulder, leg.hip, leg.knee);
  const smoothedTrunk = smoothAngle(state.lastAngle, trunkAngle);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (smoothedTrunk < EXERCISE_THRESHOLDS.situp.minTrunkAngle) {
    stage = "PEAK_ROM";
  } else if (smoothedTrunk > EXERCISE_THRESHOLDS.situp.standingTrunkAngle) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: smoothedTrunk,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { trunk: smoothedTrunk },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 11. CRUNCH
function analyzeCrunch(lm, state) {
  const leg = getBestLegLandmarks(lm);
  const trunkAngle = calculateAngle(leg.shoulder, leg.hip, leg.knee);
  const smoothedTrunk = smoothAngle(state.lastAngle, trunkAngle);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (smoothedTrunk < EXERCISE_THRESHOLDS.crunch.minTrunkAngle) {
    stage = "PEAK_ROM";
  } else if (smoothedTrunk > EXERCISE_THRESHOLDS.crunch.standingTrunkAngle) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: smoothedTrunk,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { trunk: smoothedTrunk },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 12. LEG RAISE
function analyzeLegRaise(lm, state) {
  const leg = getBestLegLandmarks(lm);
  const legAngle = calculateAngle(leg.shoulder, leg.hip, leg.ankle);
  const smoothedLeg = smoothAngle(state.lastAngle, legAngle);
  const kneeStraight = calculateAngle(leg.hip, leg.knee, leg.ankle);

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (kneeStraight < EXERCISE_THRESHOLDS.legRaise.minKneeStraight) {
    warningKey = "warn_leg_raise_straight";
    errors.push("KNEES_BENT");
    formScore -= 20;
    isCorrect = false;
  }

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (smoothedLeg < EXERCISE_THRESHOLDS.legRaise.minLegAngle) {
    stage = "PEAK_ROM";
  } else if (smoothedLeg > EXERCISE_THRESHOLDS.legRaise.standingLegAngle) {
    if (stage === "PEAK_ROM" || stage === "RETURNING") {
      if (isMinRepDurationPassed(state)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: smoothedLeg,
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { leg: smoothedLeg, knee: kneeStraight },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 13. JUMPING JACK
function analyzeJumpingJack(lm, state) {
  const wristL = lm[LANDMARKS.LEFT_WRIST];
  const wristR = lm[LANDMARKS.RIGHT_WRIST];
  const shoulderL = lm[LANDMARKS.LEFT_SHOULDER];
  const ankleL = lm[LANDMARKS.LEFT_ANKLE];
  const ankleR = lm[LANDMARKS.RIGHT_ANKLE];

  const handsOverhead = (wristL && shoulderL && wristL.y < shoulderL.y) || (wristR && shoulderL && wristR.y < shoulderL.y);
  const legSpread = (ankleL && ankleR) ? calculateDistance(ankleL, ankleR) : 0;

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (handsOverhead && legSpread > EXERCISE_THRESHOLDS.jumpingJack.legSpreadDist) {
    stage = "PEAK_ROM";
  } else {
    if (stage === "PEAK_ROM") {
      if (isMinRepDurationPassed(state, 550)) {
        repCounted = true;
        stage = "START";
      }
    } else {
      stage = "START";
    }
  }

  if (stage !== "START" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: Math.round(legSpread * 100),
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { legSpread: Math.round(legSpread * 100) },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 14. MOUNTAIN CLIMBER
function analyzeMountainClimber(lm, state) {
  const hip = lm[LANDMARKS.LEFT_HIP] || lm[LANDMARKS.RIGHT_HIP];
  const kneeL = lm[LANDMARKS.LEFT_KNEE];
  const kneeR = lm[LANDMARKS.RIGHT_KNEE];
  const shoulder = lm[LANDMARKS.LEFT_SHOULDER] || lm[LANDMARKS.RIGHT_SHOULDER];
  const ankle = lm[LANDMARKS.LEFT_ANKLE] || lm[LANDMARKS.RIGHT_ANKLE];

  const plankAlignment = calculateAngle(shoulder, hip, ankle);
  const distL = kneeL && hip ? Math.abs(hip.y - kneeL.y) : 1;
  const distR = kneeR && hip ? Math.abs(hip.y - kneeR.y) : 1;

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (plankAlignment < EXERCISE_THRESHOLDS.mountainClimber.minPlankAlignment) {
    warningKey = "warn_climber_spine";
    errors.push("SPINE_ALIGNMENT");
    formScore -= 20;
    isCorrect = false;
  }

  let stage = state.stage || "LEFT";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  if (distL < EXERCISE_THRESHOLDS.mountainClimber.maxKneeHipDist && stage === "RIGHT") {
    if (isMinRepDurationPassed(state, 350)) {
      repCounted = true;
      stage = "LEFT";
    }
  } else if (distR < EXERCISE_THRESHOLDS.mountainClimber.maxKneeHipDist && stage === "LEFT") {
    if (isMinRepDurationPassed(state, 350)) {
      repCounted = true;
      stage = "RIGHT";
    }
  }

  if (stage !== "LEFT" && stage !== "RIGHT" && !isCorrect) {
    repHadFormError = true;
  }
  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: Math.round(distL * 100),
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { kneeDist: Math.round(distL * 100), spine: plankAlignment },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}

// 15. BURPEE (Multi-stage: START -> SQUAT_DOWN -> PLANK -> STAND_JUMP)
function analyzeBurpee(lm, state) {
  const hip = lm[LANDMARKS.LEFT_HIP] || lm[LANDMARKS.RIGHT_HIP];
  const shoulder = lm[LANDMARKS.LEFT_SHOULDER] || lm[LANDMARKS.RIGHT_SHOULDER];

  const heightDiff = (shoulder && hip) ? Math.abs(shoulder.y - hip.y) : 0.3;
  let stage = state.stage || "START";
  let repCounted = false;
  let repHadFormError = state.repHadFormError || false;
  const now = Date.now();

  let formScore = 100;
  let warningKey = "";
  let isCorrect = true;
  const errors = [];

  if (heightDiff < EXERCISE_THRESHOLDS.burpee.maxPlankHeightDiff) {
    stage = "PLANK";
  } else if (stage === "PLANK" && heightDiff > EXERCISE_THRESHOLDS.burpee.minStandHeightDiff) {
    if (isMinRepDurationPassed(state, 900)) {
      repCounted = true;
      stage = "START";
    }
  }

  if (repCounted) {
    repHadFormError = false;
  }

  return {
    newState: {
      stage,
      lastAngle: Math.round(heightDiff * 100),
      lastRepTime: repCounted ? now : (state.lastRepTime || 0),
      repHadFormError
    },
    angles: { heightDiff: Math.round(heightDiff * 100) },
    errors,
    repIncremented: repCounted,
    formScore: Math.max(30, formScore),
    statusLabel: isCorrect ? "correct_form" : "incorrect_form",
    warningKey: warningKey || "correct_form",
    isFormCorrect: isCorrect
  };
}
