/**
 * FitTrack AI - Universal Workout Detection & Form Validation Engine
 *
 * Supports 26 exercise-specific algorithms across Upper Body, Lower Body, Core, and Cardio.
 * Architecture:
 *  - Freshness-strict landmark smoothing & occlusion handling (never counts carried-over points as evidence)
 *  - Camera orientation inference & explicit view-suitability verification (Front vs Side/45°)
 *  - Sliding-window temporal posture filtering with fault severity & priority
 *  - 7-phase repetition state machine:
 *      WAITING -> START_POSITION -> ECCENTRIC_PHASE -> PEAK_ROM -> CONCENTRIC_PHASE -> FORM_VALIDATION -> VALID_REP / INVALID_REP -> RESET
 *  - Configurable per-exercise thresholds from exerciseRegistry.js
 */

import {
  LM,
  EXERCISE_REGISTRY,
  ALL_SUPPORTED_EXERCISES,
  resolveExerciseSpec,
} from './exerciseRegistry.js';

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

export { EXERCISE_REGISTRY, ALL_SUPPORTED_EXERCISES, resolveExerciseSpec };

export const PHASE_STATES = {
  WAITING: 'WAITING',
  START_POSITION: 'START_POSITION',
  ECCENTRIC_PHASE: 'ECCENTRIC_PHASE',
  PEAK_ROM: 'PEAK_ROM',
  CONCENTRIC_PHASE: 'CONCENTRIC_PHASE',
  FORM_VALIDATION: 'FORM_VALIDATION',
  VALID_REP: 'VALID_REP',
  INVALID_REP: 'INVALID_REP',
  RESET: 'RESET',
  HOLD: 'HOLD',
  ADJUST: 'ADJUST',
  NO_PERSON: 'NO_PERSON',
};

export const KEY_TRACKED_LANDMARKS = [
  LANDMARKS.NOSE,
  LANDMARKS.LEFT_SHOULDER,
  LANDMARKS.RIGHT_SHOULDER,
  LANDMARKS.LEFT_ELBOW,
  LANDMARKS.RIGHT_ELBOW,
  LANDMARKS.LEFT_WRIST,
  LANDMARKS.RIGHT_WRIST,
  LANDMARKS.LEFT_HIP,
  LANDMARKS.RIGHT_HIP,
  LANDMARKS.LEFT_KNEE,
  LANDMARKS.RIGHT_KNEE,
  LANDMARKS.LEFT_ANKLE,
  LANDMARKS.RIGHT_ANKLE,
];

export const MIN_LANDMARK_VISIBILITY = 0.50;
export const CARRY_OVER_MAX_FRAMES = 3;

export function getLandmarkVis(lm) {
  if (!lm || lm.carriedOver === true) return 0;
  const v = lm.visibility ?? lm.presence ?? lm.score ?? 0;
  return Math.max(0, Math.min(1, Number(v) || 0));
}

export function isLandmarkReliable(lm, threshold = MIN_LANDMARK_VISIBILITY) {
  return Boolean(lm) && getLandmarkVis(lm) >= threshold;
}

export function isLandmarkInFrame(lm, threshold = MIN_LANDMARK_VISIBILITY) {
  return (
    isLandmarkReliable(lm, threshold) &&
    Number.isFinite(lm.x) &&
    Number.isFinite(lm.y) &&
    lm.x >= -0.04 &&
    lm.x <= 1.04 &&
    lm.y >= -0.04 &&
    lm.y <= 1.04
  );
}

export function smoothLandmarksAdaptive(rawLandmarks, filterState = { prev: null, missingCounts: {} }) {
  if (!rawLandmarks || rawLandmarks.length === 0) {
    return { landmarks: null, filterState: { prev: null, missingCounts: {} } };
  }

  const prev = filterState.prev;
  const missingCounts = { ...(filterState.missingCounts || {}) };
  const smoothed = new Array(rawLandmarks.length);

  for (let i = 0; i < rawLandmarks.length; i++) {
    const raw = rawLandmarks[i];
    const vis = getLandmarkVis(raw);

    if (!raw || vis < 0.35) {
      const missed = (missingCounts[i] || 0) + 1;
      missingCounts[i] = missed;
      if (prev && prev[i] && missed <= CARRY_OVER_MAX_FRAMES) {
        smoothed[i] = {
          ...prev[i],
          visibility: Math.max(0.35, (prev[i].visibility ?? 0.6) * 0.85),
          carriedOver: true,
        };
      } else {
        smoothed[i] = raw ? { ...raw, visibility: vis } : { x: 0, y: 0, z: 0, visibility: 0 };
      }
      continue;
    }

    missingCounts[i] = 0;

    if (!prev || !prev[i] || getLandmarkVis(prev[i]) < 0.35) {
      smoothed[i] = { ...raw, visibility: vis };
      continue;
    }

    const dx = raw.x - prev[i].x;
    const dy = raw.y - prev[i].y;
    const speed = Math.sqrt(dx * dx + dy * dy);
    const alpha = Math.min(0.92, Math.max(0.42, 0.42 + speed * 14.0));

    smoothed[i] = {
      x: alpha * raw.x + (1 - alpha) * prev[i].x,
      y: alpha * raw.y + (1 - alpha) * prev[i].y,
      z: raw.z !== undefined && prev[i].z !== undefined ? alpha * raw.z + (1 - alpha) * prev[i].z : (raw.z ?? 0),
      visibility: vis,
    };
  }

  return {
    landmarks: smoothed,
    filterState: { prev: smoothed, missingCounts },
  };
}

export function getRequiredLandmarks(exerciseName) {
  return resolveExerciseSpec(exerciseName).requiredLandmarks;
}

export function calculateLandmarkConfidence(landmarks, exerciseName) {
  if (!landmarks || landmarks.length < 29) return 0;
  const spec = resolveExerciseSpec(exerciseName);

  const avgVis = (indices) => {
    let sum = 0;
    indices.forEach((idx) => {
      sum += getLandmarkVis(landmarks[idx]);
    });
    return sum / indices.length;
  };

  if (spec.landmarkMode === 'best_side_arm_body' || spec.landmarkMode === 'best_side_arm') {
    const leftChain = avgVis([LM.LEFT_SHOULDER, LM.LEFT_ELBOW, LM.LEFT_WRIST, LM.LEFT_HIP]);
    const rightChain = avgVis([LM.RIGHT_SHOULDER, LM.RIGHT_ELBOW, LM.RIGHT_WRIST, LM.RIGHT_HIP]);
    return Math.round(Math.max(leftChain, rightChain) * 100);
  }
  if (spec.landmarkMode === 'best_side_leg' || spec.landmarkMode === 'best_side_foot') {
    const leftChain = avgVis([LM.LEFT_SHOULDER, LM.LEFT_HIP, LM.LEFT_KNEE, LM.LEFT_ANKLE]);
    const rightChain = avgVis([LM.RIGHT_SHOULDER, LM.RIGHT_HIP, LM.RIGHT_KNEE, LM.RIGHT_ANKLE]);
    return Math.round(Math.max(leftChain, rightChain) * 100);
  }

  return Math.round(avgVis(spec.requiredLandmarks) * 100);
}

/**
 * Validates whether the exercise's required body landmarks are fresh, visible, and inside the frame.
 */
export function validateExerciseLandmarks(landmarks, spec) {
  if (!landmarks || landmarks.length < 29) {
    return { valid: false, missing: ['body'] };
  }
  const t = 0.45;
  if (spec.landmarkMode === 'best_side_arm' || spec.landmarkMode === 'best_side_arm_body') {
    const leftOk =
      isLandmarkInFrame(landmarks[LM.LEFT_SHOULDER], t) &&
      isLandmarkInFrame(landmarks[LM.LEFT_ELBOW], t) &&
      isLandmarkInFrame(landmarks[LM.LEFT_WRIST], t) &&
      isLandmarkInFrame(landmarks[LM.LEFT_HIP], t);
    const rightOk =
      isLandmarkInFrame(landmarks[LM.RIGHT_SHOULDER], t) &&
      isLandmarkInFrame(landmarks[LM.RIGHT_ELBOW], t) &&
      isLandmarkInFrame(landmarks[LM.RIGHT_WRIST], t) &&
      isLandmarkInFrame(landmarks[LM.RIGHT_HIP], t);
    if (!leftOk && !rightOk) return { valid: false, missing: ['arms'] };
    return { valid: true, usableSide: leftOk && rightOk ? 'both' : leftOk ? 'left' : 'right' };
  }

  if (spec.landmarkMode === 'best_side_leg' || spec.landmarkMode === 'best_side_foot') {
    const leftOk =
      isLandmarkInFrame(landmarks[LM.LEFT_HIP], t) &&
      isLandmarkInFrame(landmarks[LM.LEFT_KNEE], t) &&
      isLandmarkInFrame(landmarks[LM.LEFT_ANKLE], t);
    const rightOk =
      isLandmarkInFrame(landmarks[LM.RIGHT_HIP], t) &&
      isLandmarkInFrame(landmarks[LM.RIGHT_KNEE], t) &&
      isLandmarkInFrame(landmarks[LM.RIGHT_ANKLE], t);
    if (!leftOk && !rightOk) return { valid: false, missing: ['legs'] };
    return { valid: true, usableSide: leftOk && rightOk ? 'both' : leftOk ? 'left' : 'right' };
  }

  if (
    spec.landmarkMode === 'bilateral_arms' ||
    spec.landmarkMode === 'bilateral_legs' ||
    spec.landmarkMode === 'bilateral_full'
  ) {
    const required = spec.requiredLandmarks || [];
    const missing = required.filter((idx) => !isLandmarkInFrame(landmarks[idx], t));
    if (missing.length) {
      const missingName =
        spec.landmarkMode === 'bilateral_arms'
          ? 'both_arms'
          : spec.landmarkMode === 'bilateral_legs'
          ? 'both_legs'
          : 'full_body';
      return { valid: false, missing: [missingName], missingLandmarks: missing };
    }
    return { valid: true, usableSide: 'both' };
  }

  return { valid: true };
}

export function calculateAngle(pointA, pointB, pointC) {
  if (!pointA || !pointB || !pointC) return 180;
  const radians =
    Math.atan2(pointC.y - pointB.y, pointC.x - pointB.x) -
    Math.atan2(pointA.y - pointB.y, pointA.x - pointB.x);
  let angle = Math.abs((radians * 180.0) / Math.PI);
  if (angle > 180.0) angle = 360.0 - angle;
  return Math.round(angle);
}

export function calculateVerticalAngle(topPoint, bottomPoint) {
  if (!topPoint || !bottomPoint) return 0;
  const dx = Math.abs(topPoint.x - bottomPoint.x);
  const dy = Math.abs(bottomPoint.y - topPoint.y);
  if (dy < 1e-4) return 90;
  return Math.round((Math.atan2(dx, dy) * 180.0) / Math.PI);
}

export function calculateDistance(pointA, pointB) {
  if (!pointA || !pointB) return 0;
  const dx = pointA.x - pointB.x;
  const dy = pointA.y - pointB.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function calculateMidpoint(pointA, pointB) {
  if (!pointA && !pointB) return { x: 0.5, y: 0.5, visibility: 0 };
  if (!pointA) return pointB;
  if (!pointB) return pointA;
  return {
    x: (pointA.x + pointB.x) / 2,
    y: (pointA.y + pointB.y) / 2,
    z: ((pointA.z || 0) + (pointB.z || 0)) / 2,
    visibility: Math.min(getLandmarkVis(pointA), getLandmarkVis(pointB)),
  };
}

export function getSignedVerticalOffset(lineA, lineB, pointP) {
  if (!lineA || !lineB || !pointP) return 0;
  const dx = lineB.x - lineA.x;
  const dy = lineB.y - lineA.y;
  const len = calculateDistance(lineA, lineB);
  if (len < 1e-4) return 0;
  const rawT = ((pointP.x - lineA.x) * dx + (pointP.y - lineA.y) * dy) / (len * len);
  const t = Math.max(0, Math.min(1, rawT));
  const expectedY = lineA.y + t * dy;
  return (pointP.y - expectedY) / len;
}

export function getBestArmLandmarks(landmarks) {
  const leftScore =
    (getLandmarkVis(landmarks[LM.LEFT_SHOULDER]) +
      getLandmarkVis(landmarks[LM.LEFT_ELBOW]) +
      getLandmarkVis(landmarks[LM.LEFT_WRIST]) +
      getLandmarkVis(landmarks[LM.LEFT_HIP])) /
    4;

  const rightScore =
    (getLandmarkVis(landmarks[LM.RIGHT_SHOULDER]) +
      getLandmarkVis(landmarks[LM.RIGHT_ELBOW]) +
      getLandmarkVis(landmarks[LM.RIGHT_WRIST]) +
      getLandmarkVis(landmarks[LM.RIGHT_HIP])) /
    4;

  if (leftScore >= rightScore) {
    return {
      shoulder: landmarks[LM.LEFT_SHOULDER],
      elbow: landmarks[LM.LEFT_ELBOW],
      wrist: landmarks[LM.LEFT_WRIST],
      hip: landmarks[LM.LEFT_HIP],
      knee: landmarks[LM.LEFT_KNEE],
      ankle: landmarks[LM.LEFT_ANKLE],
      shoulderIdx: LM.LEFT_SHOULDER,
      elbowIdx: LM.LEFT_ELBOW,
      wristIdx: LM.LEFT_WRIST,
      hipIdx: LM.LEFT_HIP,
      kneeIdx: LM.LEFT_KNEE,
      ankleIdx: LM.LEFT_ANKLE,
      side: 'left',
      score: leftScore,
    };
  }
  return {
    shoulder: landmarks[LM.RIGHT_SHOULDER],
    elbow: landmarks[LM.RIGHT_ELBOW],
    wrist: landmarks[LM.RIGHT_WRIST],
    hip: landmarks[LM.RIGHT_HIP],
    knee: landmarks[LM.RIGHT_KNEE],
    ankle: landmarks[LM.RIGHT_ANKLE],
    shoulderIdx: LM.RIGHT_SHOULDER,
    elbowIdx: LM.RIGHT_ELBOW,
    wristIdx: LM.RIGHT_WRIST,
    hipIdx: LM.RIGHT_HIP,
    kneeIdx: LM.RIGHT_KNEE,
    ankleIdx: LM.RIGHT_ANKLE,
    side: 'right',
    score: rightScore,
  };
}

export function getBestLegLandmarks(landmarks) {
  const leftScore =
    (getLandmarkVis(landmarks[LM.LEFT_HIP]) +
      getLandmarkVis(landmarks[LM.LEFT_KNEE]) +
      getLandmarkVis(landmarks[LM.LEFT_ANKLE]) +
      getLandmarkVis(landmarks[LM.LEFT_SHOULDER])) /
    4;

  const rightScore =
    (getLandmarkVis(landmarks[LM.RIGHT_HIP]) +
      getLandmarkVis(landmarks[LM.RIGHT_KNEE]) +
      getLandmarkVis(landmarks[LM.RIGHT_ANKLE]) +
      getLandmarkVis(landmarks[LM.RIGHT_SHOULDER])) /
    4;

  if (leftScore >= rightScore) {
    return {
      hip: landmarks[LM.LEFT_HIP],
      knee: landmarks[LM.LEFT_KNEE],
      ankle: landmarks[LM.LEFT_ANKLE],
      heel: landmarks[LM.LEFT_HEEL],
      footIndex: landmarks[LM.LEFT_FOOT_INDEX],
      shoulder: landmarks[LM.LEFT_SHOULDER],
      nose: landmarks[LM.NOSE],
      hipIdx: LM.LEFT_HIP,
      kneeIdx: LM.LEFT_KNEE,
      ankleIdx: LM.LEFT_ANKLE,
      heelIdx: LM.LEFT_HEEL,
      shoulderIdx: LM.LEFT_SHOULDER,
      side: 'left',
      score: leftScore,
    };
  }
  return {
    hip: landmarks[LM.RIGHT_HIP],
    knee: landmarks[LM.RIGHT_KNEE],
    ankle: landmarks[LM.RIGHT_ANKLE],
    heel: landmarks[LM.RIGHT_HEEL],
    footIndex: landmarks[LM.RIGHT_FOOT_INDEX],
    shoulder: landmarks[LM.RIGHT_SHOULDER],
    nose: landmarks[LM.NOSE],
    hipIdx: LM.RIGHT_HIP,
    kneeIdx: LM.RIGHT_KNEE,
    ankleIdx: LM.RIGHT_ANKLE,
    heelIdx: LM.RIGHT_HEEL,
    shoulderIdx: LM.RIGHT_SHOULDER,
    side: 'right',
    score: rightScore,
  };
}

/**
 * Infers camera orientation ('front' | 'angled' | 'side') from fresh torso geometry.
 */
export function inferCameraView(landmarks) {
  if (!landmarks || landmarks.length < 29) return 'unknown';
  const ls = landmarks[LM.LEFT_SHOULDER];
  const rs = landmarks[LM.RIGHT_SHOULDER];
  const lh = landmarks[LM.LEFT_HIP];
  const rh = landmarks[LM.RIGHT_HIP];

  const bothShoulders = isLandmarkReliable(ls, 0.45) && isLandmarkReliable(rs, 0.45);
  const bothHips = isLandmarkReliable(lh, 0.45) && isLandmarkReliable(rh, 0.45);
  if (!bothShoulders && !bothHips) return 'side';

  const shoulderMid = calculateMidpoint(ls, rs);
  const hipMid = calculateMidpoint(lh, rh);
  const torsoLen = Math.max(0.08, calculateDistance(shoulderMid, hipMid));
  const shoulderSpan = bothShoulders ? calculateDistance(ls, rs) : 0;
  const hipSpan = bothHips ? calculateDistance(lh, rh) : 0;
  const widthRatio = Math.max(shoulderSpan, hipSpan) / torsoLen;

  if (widthRatio >= 0.38) return 'front';
  if (widthRatio <= 0.24) return 'side';
  return 'angled';
}

/**
 * Checks whether the current camera angle can reliably validate the requested exercise.
 */
export function getCameraViewCompatibility(exerciseName, cameraView = 'auto', landmarks = null, detectView = false) {
  const spec = resolveExerciseSpec(exerciseName);
  const requestedMode = String(cameraView || 'auto').toLowerCase();

  if (requestedMode === 'side' || requestedMode === '45deg') {
    return { supported: true, level: 'supported', effectiveView: requestedMode, reason: '' };
  }

  let effectiveView = requestedMode;
  if (requestedMode === 'auto') {
    if (!detectView) {
      return { supported: true, level: 'supported', effectiveView: 'auto', reason: '' };
    }
    effectiveView = landmarks ? inferCameraView(landmarks) : 'front';
  }

  if (effectiveView === 'side' || effectiveView === 'angled') {
    return { supported: true, level: 'supported', effectiveView, reason: '' };
  }

  const recommended = String(spec.recommendedView || '').toLowerCase();
  if (spec.frontViewSupport === 'full' || (recommended.includes('front') && !recommended.includes('side'))) {
    return { supported: true, level: 'supported', effectiveView: 'front', reason: '' };
  }
  if (spec.frontViewSupport === 'limited' || (recommended.includes('front') && recommended.includes('side'))) {
    return {
      supported: true,
      level: 'limited',
      effectiveView: 'front',
      reason: 'Front view tracks alignment and cadence, while Side or 45° view provides better depth accuracy.',
    };
  }
  return {
    supported: false,
    level: 'unsupported',
    effectiveView: 'front',
    reason: `${spec.id} requires ${spec.recommendedView}. Front view cannot safely validate its form.`,
  };
}

let lastPositionWarningTime = 0;
let lastSpokenInstruction = '';

export function checkPositionReadiness(landmarks, exerciseName, options = {}) {
  const now = Date.now();
  const spec = resolveExerciseSpec(exerciseName);

  if (!landmarks || landmarks.length < 29) {
    return formatPositionResult(false, 'please_stand_in_frame', now, spec);
  }

  const confidence = calculateLandmarkConfidence(landmarks, exerciseName);
  if (confidence < 48) {
    return formatPositionResult(false, 'please_stand_in_frame', now, spec);
  }

  const cameraView = options.cameraView || 'front';
  const viewCheck = getCameraViewCompatibility(spec.id, cameraView, landmarks, Boolean(options.detectView));
  if (!viewCheck.supported) {
    return {
      ...formatPositionResult(false, 'warn_front_view_required_side', now, spec),
      confidence,
      viewCompatibility: viewCheck,
    };
  }

  const lmCheck = validateExerciseLandmarks(landmarks, spec);
  if (!lmCheck.valid) {
    return formatPositionResult(false, 'warn_adjust_camera', now, spec);
  }

  const hipL = landmarks[LM.LEFT_HIP];
  const hipR = landmarks[LM.RIGHT_HIP];
  const hipMid = calculateMidpoint(hipL, hipR);

  if (hipMid.x < 0.08 || hipMid.x > 0.92) {
    return formatPositionResult(false, 'move_to_center', now, spec);
  }

  const shoulder = isLandmarkReliable(landmarks[LM.LEFT_SHOULDER], 0.4)
    ? landmarks[LM.LEFT_SHOULDER]
    : isLandmarkReliable(landmarks[LM.RIGHT_SHOULDER], 0.4)
    ? landmarks[LM.RIGHT_SHOULDER]
    : null;
  const ankle = isLandmarkReliable(landmarks[LM.LEFT_ANKLE], 0.4)
    ? landmarks[LM.LEFT_ANKLE]
    : isLandmarkReliable(landmarks[LM.RIGHT_ANKLE], 0.4)
    ? landmarks[LM.RIGHT_ANKLE]
    : null;

  if (shoulder && ankle) {
    const bodySpan = calculateDistance(shoulder, ankle);
    if (bodySpan < 0.17) {
      return formatPositionResult(false, 'move_closer', now, spec);
    }
    if (bodySpan > 0.97) {
      return formatPositionResult(false, 'move_farther', now, spec);
    }
  }

  lastSpokenInstruction = 'position_ready';
  return {
    isReady: true,
    confidence,
    statusText: 'position_ready',
    shouldSpeak: false,
    instruction: 'position_ready',
    recommendedView: spec.recommendedView,
    viewGuidance: spec.viewGuidance,
    viewCompatibility: viewCheck,
  };
}

function formatPositionResult(isReady, messageKey, now, spec) {
  const shouldSpeak = now - lastPositionWarningTime > 2500 && messageKey !== lastSpokenInstruction;
  if (shouldSpeak) {
    lastPositionWarningTime = now;
    lastSpokenInstruction = messageKey;
  }
  return {
    isReady,
    statusText: messageKey,
    shouldSpeak,
    instruction: messageKey,
    recommendedView: spec.recommendedView,
    viewGuidance: spec.viewGuidance,
  };
}

/**
 * Sliding-window temporal consistency filter for posture violations.
 * Prevents single-frame noise from triggering false errors while preventing
 * 1 clean glitch frame from erasing an ongoing posture mistake.
 */
function updateTemporalPosture(
  state,
  rawIsCorrect,
  rawWarningKey,
  rawErrorJoints = [],
  requiredFrames = 2,
  severity = 'critical'
) {
  const prevWindow = Array.isArray(state.postureWindow) ? state.postureWindow : [];
  const nextWindow = [
    ...prevWindow.slice(-2),
    { correct: Boolean(rawIsCorrect), key: rawWarningKey || '', joints: rawErrorJoints, severity },
  ];

  const badEntries = nextWindow.filter((e) => !e.correct && e.key);
  const keyCounts = {};
  badEntries.forEach((e) => {
    keyCounts[e.key] = (keyCounts[e.key] || 0) + 1;
  });

  let dominantKey = '';
  let dominantCount = 0;
  for (const [k, cnt] of Object.entries(keyCounts)) {
    if (cnt > dominantCount) {
      dominantKey = k;
      dominantCount = cnt;
    }
  }

  const confirmedViolation = !rawIsCorrect && Boolean(rawWarningKey) && badEntries.length >= requiredFrames;
  const chosenEntry = confirmedViolation
    ? badEntries.find((e) => e.key === dominantKey) || badEntries[badEntries.length - 1]
    : null;

  return {
    rawIsCorrect: Boolean(rawIsCorrect),
    rawWarningKey: rawWarningKey || '',
    rawErrorJoints,
    rawSeverity: severity,
    confirmedCorrect: !confirmedViolation,
    confirmedWarningKey: confirmedViolation ? chosenEntry.key : '',
    confirmedErrorJoints: confirmedViolation ? chosenEntry.joints || [] : [],
    pendingWarningKey: !rawIsCorrect && !confirmedViolation ? rawWarningKey : '',
    postureWindow: nextWindow,
    violationStreaks: keyCounts,
    anyErrorStreak: badEntries.length,
  };
}

/**
 * 7-Phase Movement State Machine:
 *   WAITING -> START_POSITION -> ECCENTRIC_PHASE -> PEAK_ROM -> CONCENTRIC_PHASE -> FORM_VALIDATION -> VALID_REP / INVALID_REP -> RESET
 */
function runRepStateMachine({
  angle,
  direction = 'decreasing',
  startThreshold,
  enterMoveThreshold,
  bottomThreshold,
  returnThreshold,
  formCheck,
  state,
  minRepMs = 380,
  extraState = {},
}) {
  const now = typeof state._nowMs === 'number' ? state._nowMs : (performance.now ? performance.now() : Date.now());
  let stage = state.stage || 'WAITING';
  if (
    stage === 'COMPLETED_REP' ||
    stage === 'VALID_REP' ||
    stage === 'INVALID_REP' ||
    stage === 'RESET'
  ) {
    stage = 'START_POSITION';
  }
  // Normalize legacy stage names cleanly
  if (stage === 'DOWNWARD_MOVEMENT') stage = 'ECCENTRIC_PHASE';
  if (stage === 'BOTTOM_POSITION') stage = 'PEAK_ROM';
  if (stage === 'UPWARD_MOVEMENT') stage = 'CONCENTRIC_PHASE';

  let armed = state.armed !== undefined ? Boolean(state.armed) : stage !== 'WAITING';
  let waitingFrames = state.waitingFrames || 0;
  let reachedBottom = Boolean(state.reachedBottom);
  let hadFormErrorInRep = Boolean(state.hadFormErrorInRep);
  let errorFramesInRep = state.errorFramesInRep || 0;
  let rawErrorFramesInRep = state.rawErrorFramesInRep || 0;
  let totalMoveFrames = state.totalMoveFrames || 0;
  let reverseToBottomFrames = state.reverseToBottomFrames || 0;
  let repErrors = Array.isArray(state.repErrors) ? [...state.repErrors] : [];
  let repErrorCounts = { ...(state.repErrorCounts || {}) };
  let repErrorJoints = Array.isArray(state.repErrorJoints) ? [...state.repErrorJoints] : [];
  let minAngleInRep = state.minAngleInRep ?? angle;
  let maxAngleInRep = state.maxAngleInRep ?? angle;
  let lastRepTime = state.lastRepTime || 0;
  let repStartTime = state.repStartTime || 0;
  let peakHoldFrames = state.peakHoldFrames || 0;
  let concentricStallFrames = state.concentricStallFrames || 0;
  let concentricStallStartMs = state.concentricStallStartMs || 0;

  let repCompleted = false;
  let repValid = false;
  let repOutcome = null;
  let phaseOut = stage;
  let overrideWarning = null;
  let overrideErrorJoints = null;

  const invalidDebounceMs = Math.min(260, minRepMs * 0.4);
  const canCountInvalid = lastRepTime <= 0 || now - lastRepTime >= invalidDebounceMs;
  const canCountValid = lastRepTime <= 0 || now - lastRepTime >= minRepMs;

  const isAtStart = direction === 'decreasing' ? angle >= startThreshold : angle <= startThreshold;
  const nearStartBand =
    direction === 'decreasing'
      ? angle >= Math.max(enterMoveThreshold + 4, startThreshold - 10)
      : angle <= Math.min(enterMoveThreshold - 4, startThreshold + 10);
  const hasEnteredMove = direction === 'decreasing' ? angle < enterMoveThreshold : angle > enterMoveThreshold;
  const hasReachedBottom = direction === 'decreasing' ? angle <= bottomThreshold : angle >= bottomThreshold;
  const isReturningFromBottom =
    direction === 'decreasing' ? angle > bottomThreshold + 8 : angle < bottomThreshold - 8;
  const hasCompletedReturn = direction === 'decreasing' ? angle >= returnThreshold : angle <= returnThreshold;

  const romSpan = Math.max(18, Math.abs(startThreshold - bottomThreshold));
  const minIncompleteExcursion = Math.max(14, romSpan * 0.34);

  const recordFormIssue = () => {
    totalMoveFrames += 1;
    const rawBad = formCheck.rawIsCorrect === false && Boolean(formCheck.rawWarningKey);
    const confirmedBad = !formCheck.isCorrect;

    if (rawBad) {
      rawErrorFramesInRep += 1;
      repErrorCounts[formCheck.rawWarningKey] = (repErrorCounts[formCheck.rawWarningKey] || 0) + 1;
      if (!repErrors.includes(formCheck.rawWarningKey)) {
        repErrors.push(formCheck.rawWarningKey);
      }
      if (Array.isArray(formCheck.rawErrorJoints)) {
        formCheck.rawErrorJoints.forEach((j) => {
          if (!repErrorJoints.includes(j)) repErrorJoints.push(j);
        });
      }
    }

    if (confirmedBad) {
      errorFramesInRep += 1;
      hadFormErrorInRep = true;
      if (formCheck.warningKey && !repErrors.includes(formCheck.warningKey)) {
        repErrors.push(formCheck.warningKey);
      }
      if (Array.isArray(formCheck.errorJoints)) {
        formCheck.errorJoints.forEach((j) => {
          if (!repErrorJoints.includes(j)) repErrorJoints.push(j);
        });
      }
    }
  };

  const getPrimaryRepError = () => {
    let bestKey = repErrors[0] || '';
    let bestCnt = 0;
    for (const [k, cnt] of Object.entries(repErrorCounts)) {
      if (cnt > bestCnt) {
        bestKey = k;
        bestCnt = cnt;
      }
    }
    return bestKey;
  };

  const hasSustainedRepError = () => {
    if (totalMoveFrames <= 9) {
      return (hadFormErrorInRep && errorFramesInRep >= 1) || rawErrorFramesInRep >= 2;
    }
    const rawRatio = rawErrorFramesInRep / Math.max(1, totalMoveFrames);
    const confRatio = errorFramesInRep / Math.max(1, totalMoveFrames);
    return errorFramesInRep >= 2 || rawErrorFramesInRep >= 3 || rawRatio >= 0.22 || confRatio >= 0.16;
  };

  const resetCycleCounters = () => {
    reachedBottom = false;
    hadFormErrorInRep = false;
    errorFramesInRep = 0;
    rawErrorFramesInRep = 0;
    totalMoveFrames = 0;
    reverseToBottomFrames = 0;
    repErrors = [];
    repErrorCounts = {};
    repErrorJoints = [];
    minAngleInRep = angle;
    maxAngleInRep = angle;
    peakHoldFrames = 0;
    concentricStallFrames = 0;
    concentricStallStartMs = 0;
  };

  if (stage === 'WAITING') {
    if (isAtStart || (nearStartBand && waitingFrames >= 3)) {
      stage = 'START_POSITION';
      phaseOut = 'START_POSITION';
      armed = true;
      waitingFrames = 0;
      resetCycleCounters();
    } else {
      waitingFrames += 1;
      phaseOut = 'WAITING';
      if (waitingFrames >= 2 && formCheck.isCorrect) {
        overrideWarning = 'warn_hold_start';
      }
    }
  } else if (stage === 'START_POSITION') {
    waitingFrames = 0;
    if (isAtStart) {
      armed = true;
      resetCycleCounters();
    } else if (armed && hasEnteredMove) {
      stage = 'ECCENTRIC_PHASE';
      phaseOut = 'ECCENTRIC_PHASE';
      repStartTime = now;
      resetCycleCounters();
      recordFormIssue();
      if (hasReachedBottom) {
        stage = 'PEAK_ROM';
        phaseOut = 'PEAK_ROM';
        reachedBottom = true;
        peakHoldFrames = 1;
      }
    } else if (!armed) {
      stage = 'WAITING';
      phaseOut = 'WAITING';
    }
  } else if (stage === 'ECCENTRIC_PHASE') {
    minAngleInRep = Math.min(minAngleInRep, angle);
    maxAngleInRep = Math.max(maxAngleInRep, angle);
    recordFormIssue();

    if (hasReachedBottom) {
      stage = 'PEAK_ROM';
      phaseOut = 'PEAK_ROM';
      reachedBottom = true;
      peakHoldFrames = 1;
    } else if (hasCompletedReturn) {
      const elapsedFromStart = now - repStartTime;
      const excursion =
        direction === 'decreasing'
          ? startThreshold - minAngleInRep
          : maxAngleInRep - startThreshold;

      const shallowFault = hasSustainedRepError() && Boolean(getPrimaryRepError());
      if (canCountInvalid && (shallowFault || (elapsedFromStart >= 120 && excursion >= minIncompleteExcursion))) {
        repCompleted = true;
        repValid = false;
        repOutcome = shallowFault ? 'INCORRECT' : 'INCOMPLETE';
        lastRepTime = now;
        phaseOut = repOutcome === 'INCORRECT' ? 'INVALID_REP' : 'CONCENTRIC_PHASE';
        if (repOutcome === 'INCORRECT' && shallowFault) {
          overrideWarning = getPrimaryRepError();
          overrideErrorJoints = repErrorJoints;
        } else {
          overrideWarning = formCheck.partialDownKey || 'warn_full_rom';
        }
      }
      stage = 'START_POSITION';
      armed = true;
      resetCycleCounters();
    }
  } else if (stage === 'PEAK_ROM') {
    minAngleInRep = Math.min(minAngleInRep, angle);
    maxAngleInRep = Math.max(maxAngleInRep, angle);
    reachedBottom = true;
    peakHoldFrames += 1;
    reverseToBottomFrames = 0;
    recordFormIssue();

    if (hasCompletedReturn) {
      const elapsedFromStart = now - repStartTime;
      // Reject uncontrollably fast ballistic bounce reps at high FPS while preserving normal 5-frame tests
      const tooFast = totalMoveFrames >= 6 && elapsedFromStart < Math.min(340, minRepMs * 0.85);
      const hasFault = hasSustainedRepError();
      if (reachedBottom && canCountInvalid && (hasFault || tooFast || canCountValid)) {
        const repFailed = hasFault || tooFast || !canCountValid;
        repCompleted = true;
        repValid = !repFailed;
        repOutcome = repValid ? 'CORRECT' : 'INCORRECT';
        lastRepTime = now;
        phaseOut = repValid ? 'VALID_REP' : 'INVALID_REP';
        if (!repValid) {
          const primaryErr = getPrimaryRepError();
          overrideWarning = (tooFast || !canCountValid) && !primaryErr ? 'warn_too_fast' : primaryErr || formCheck.warningKey;
          overrideErrorJoints = repErrorJoints.length ? repErrorJoints : formCheck.errorJoints;
        }
      }
      stage = 'START_POSITION';
      armed = true;
      resetCycleCounters();
    } else if (isReturningFromBottom) {
      stage = 'CONCENTRIC_PHASE';
      phaseOut = 'CONCENTRIC_PHASE';
      concentricStallFrames = 0;
      concentricStallStartMs = 0;
    }
  } else if (stage === 'CONCENTRIC_PHASE') {
    minAngleInRep = Math.min(minAngleInRep, angle);
    maxAngleInRep = Math.max(maxAngleInRep, angle);
    recordFormIssue();

    const returnProgress =
      direction === 'decreasing'
        ? (maxAngleInRep - bottomThreshold) / Math.max(12, returnThreshold - bottomThreshold)
        : (bottomThreshold - minAngleInRep) / Math.max(12, bottomThreshold - returnThreshold);

    if (hasReachedBottom) {
      reverseToBottomFrames += 1;
      concentricStallFrames = 0;
      concentricStallStartMs = 0;
      const elapsedFromStart = now - repStartTime;
      if (returnProgress >= 0.4 && reverseToBottomFrames >= 2 && elapsedFromStart > 350 && canCountInvalid) {
        repCompleted = true;
        repValid = false;
        repOutcome = 'INCORRECT';
        lastRepTime = now;
        overrideWarning = formCheck.partialUpKey || 'warn_complete_movement';
        phaseOut = 'INVALID_REP';
        stage = 'PEAK_ROM';
        repStartTime = now;
        resetCycleCounters();
        reachedBottom = true;
      } else {
        stage = 'PEAK_ROM';
        phaseOut = 'PEAK_ROM';
        reachedBottom = true;
      }
    } else if (hasCompletedReturn) {
      const elapsedFromStart = now - repStartTime;
      const tooFast = totalMoveFrames >= 6 && elapsedFromStart < Math.min(340, minRepMs * 0.85);
      const hasFault = hasSustainedRepError();
      if (reachedBottom && canCountInvalid && (hasFault || tooFast || canCountValid)) {
        const repFailed = hasFault || tooFast || !canCountValid;
        repCompleted = true;
        repValid = !repFailed;
        repOutcome = repValid ? 'CORRECT' : 'INCORRECT';
        lastRepTime = now;
        phaseOut = repValid ? 'VALID_REP' : 'INVALID_REP';
        if (!repValid) {
          const primaryErr = getPrimaryRepError();
          overrideWarning = (tooFast || !canCountValid) && !primaryErr ? 'warn_too_fast' : primaryErr || formCheck.warningKey;
          overrideErrorJoints = repErrorJoints.length ? repErrorJoints : formCheck.errorJoints;
        }
      }
      stage = 'START_POSITION';
      armed = true;
      resetCycleCounters();
    } else {
      reverseToBottomFrames = 0;
      const deltaAngle = Math.abs(angle - (state.lastAngle ?? angle));
      if (returnProgress >= 0.55 && deltaAngle <= 4) {
        concentricStallFrames += 1;
        if (!concentricStallStartMs) concentricStallStartMs = now;
        if (concentricStallFrames >= 8 && now - concentricStallStartMs >= 850 && canCountInvalid) {
          const hasFault = hasSustainedRepError();
          const primaryErr = getPrimaryRepError();
          repCompleted = true;
          repValid = false;
          repOutcome = hasFault && primaryErr ? 'INCORRECT' : 'INCOMPLETE';
          lastRepTime = now;
          phaseOut = repOutcome === 'INCORRECT' ? 'INVALID_REP' : 'CONCENTRIC_PHASE';
          overrideWarning = repOutcome === 'INCORRECT' && primaryErr ? primaryErr : (formCheck.partialUpKey || 'warn_complete_movement');
          overrideErrorJoints = repOutcome === 'INCORRECT' ? (repErrorJoints.length ? repErrorJoints : formCheck.errorJoints) : [];
          stage = 'WAITING';
          armed = false;
          resetCycleCounters();
        }
      } else {
        concentricStallFrames = 0;
        concentricStallStartMs = 0;
      }
    }
  }

  return {
    stage,
    phaseOut,
    repCompleted,
    repValid,
    repOutcome,
    overrideWarning,
    overrideErrorJoints,
    repErrors,
    repDurationMs: repCompleted && repStartTime ? Math.round(now - repStartTime) : 0,
    newState: {
      ...extraState,
      unreadyFrames: 0,
      stage,
      armed,
      waitingFrames,
      reachedBottom,
      hadFormErrorInRep,
      errorFramesInRep,
      rawErrorFramesInRep,
      totalMoveFrames,
      reverseToBottomFrames,
      repErrors,
      repErrorCounts,
      repErrorJoints,
      minAngleInRep,
      maxAngleInRep,
      lastRepTime,
      repStartTime,
      peakHoldFrames,
      concentricStallFrames,
      concentricStallStartMs,
      lastAngle: angle,
    },
  };
}

function getCalibratedThresholds(spec, options = {}) {
  const base = { ...spec.thresholds, ...(options.thresholdsOverride || {}) };
  const cal = options.calibration;
  if (cal && typeof cal.startAngle === 'number' && typeof base.start === 'number' && typeof base.bottom === 'number') {
    const isDecreasing = base.start > base.bottom;
    if (isDecreasing && cal.startAngle < base.start && cal.startAngle > base.bottom + 25) {
      base.start = Math.max(base.bottom + 25, cal.startAngle - 6);
      base.return = Math.min(base.return, base.start - 2);
      base.enterMove = Math.min(base.enterMove, base.start - 10);
    } else if (!isDecreasing && cal.startAngle > base.start && cal.startAngle < base.bottom - 25) {
      base.start = Math.min(base.bottom - 25, cal.startAngle + 6);
      base.return = Math.max(base.return, base.start + 2);
      base.enterMove = Math.max(base.enterMove, base.start + 10);
    }
  }
  return base;
}

const ANALYZER_MAP = {
  'Push-up': analyzePushup,
  'Bicep Curl': analyzeCurlBase,
  'Hammer Curl': analyzeCurlBase,
  'Tricep Dip': analyzeTricepDip,
  'Tricep Extension': analyzeTricepExtension,
  'Shoulder Press': analyzeShoulderPress,
  'Lateral Raise': analyzeLateralRaise,
  'Front Raise': analyzeFrontRaise,
  'Arm Circles': analyzeArmCircles,
  'Shoulder Warm-up': analyzeShoulderWarmup,
  'Squat': analyzeSquat,
  'Lunge': analyzeLunge,
  'Calf Raise': analyzeCalfRaise,
  'Glute Bridge': analyzeGluteBridge,
  'Leg Raise': analyzeLegRaise,
  'Wall Sit': analyzeWallSit,
  'Plank': analyzePlank,
  'Crunch': analyzeCrunch,
  'Sit-up': analyzeSitup,
  'Bicycle Crunch': analyzeBicycleCrunch,
  'Mountain Climber': analyzeMountainClimber,
  'Russian Twist': analyzeRussianTwist,
  'Jumping Jack': analyzeJumpingJack,
  'High Knees': analyzeHighKnees,
  'Marching in Place': analyzeMarchingInPlace,
  'Burpee': analyzeBurpee,
};

/**
 * Main Universal Pose Analysis Entrypoint
 */
export function analyzePose(landmarks, exerciseName, state = {}, options = {}) {
  const spec = resolveExerciseSpec(exerciseName);
  const confidence = calculateLandmarkConfidence(landmarks, spec.id);

  if (!landmarks || landmarks.length < 29 || confidence < 45) {
    return {
      detected: false,
      movementDetected: false,
      repCompleted: false,
      repValid: false,
      repOutcome: null,
      repIncremented: false,
      exercise: spec.id,
      recommendedView: spec.recommendedView,
      viewGuidance: spec.viewGuidance,
      cameraPositionStatus: 'NO_PERSON',
    repStateCategory: 'TRACKING_UNAVAILABLE',
      confidence,
      form: { correct: false, score: 0, errors: ['PERSON_NOT_DETECTED'] },
      errorJoints: [],
      warning: 'please_stand_in_frame',
      instruction: 'please_stand_in_frame',
      statusLevel: 'yellow',
      alert: false,
      phase: 'NO_PERSON',
      angles: { main: 0, hip: 0, knee: 0, elbow: 0, shoulder: 0 },
      newState: state,
      formScore: 0,
      statusLabel: 'person_not_detected',
      warningKey: 'please_stand_in_frame',
      isFormCorrect: false,
      mainAngle: 0,
      movementState: 'NO_PERSON',
    };
  }

  const viewCheck = getCameraViewCompatibility(spec.id, options.cameraView || 'auto', landmarks, Boolean(options.detectView));
  if (!viewCheck.supported) {
    return {
      detected: true,
      movementDetected: false,
      repCompleted: false,
      repValid: false,
      repOutcome: null,
      repIncremented: false,
      exercise: spec.id,
      recommendedView: spec.recommendedView,
      viewGuidance: spec.viewGuidance,
      cameraPositionStatus: 'ADJUST_CAMERA',
    repStateCategory: 'TRACKING_UNAVAILABLE',
      confidence,
      form: { correct: false, score: 0, errors: ['warn_front_view_required_side'] },
      errorJoints: [],
      warning: 'warn_front_view_required_side',
      instruction: 'warn_front_view_required_side_inst',
      statusLevel: 'yellow',
      alert: false,
      phase: 'ADJUST',
      angles: { main: state.lastAngle || 0, hip: 0 },
      newState: state,
      formScore: 0,
      statusLabel: 'warn_front_view_required_side',
      warningKey: 'warn_front_view_required_side',
      isFormCorrect: false,
      mainAngle: state.lastAngle || 0,
      movementState: 'ADJUST',
      viewCompatibility: viewCheck,
    };
  }

  const lmCheck = validateExerciseLandmarks(landmarks, spec);
  if (!lmCheck.valid) {
    return {
      detected: true,
      movementDetected: false,
      repCompleted: false,
      repValid: false,
      repOutcome: null,
      repIncremented: false,
      exercise: spec.id,
      recommendedView: spec.recommendedView,
      viewGuidance: spec.viewGuidance,
      cameraPositionStatus: 'ADJUST_CAMERA',
    repStateCategory: 'TRACKING_UNAVAILABLE',
      confidence,
      form: { correct: false, score: 50, errors: ['warn_adjust_camera'] },
      errorJoints: [],
      warning: 'warn_adjust_camera',
      instruction: 'warn_adjust_camera_inst',
      statusLevel: 'yellow',
      alert: false,
      phase: 'ADJUST',
      angles: { main: state.lastAngle || 0, hip: 0 },
      newState: state,
      formScore: 50,
      statusLabel: 'warn_adjust_camera',
      warningKey: 'warn_adjust_camera',
      isFormCorrect: false,
      mainAngle: state.lastAngle || 0,
      movementState: 'ADJUST',
      viewCompatibility: viewCheck,
    };
  }

  const thresholds = getCalibratedThresholds(spec, options);
  const analyzer = ANALYZER_MAP[spec.id] || analyzeSquat;
  const currentNowMs =
    typeof options.nowMs === 'number'
      ? options.nowMs
      : (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const analyzerState = { ...state, _nowMs: currentNowMs };
  const result = analyzer(landmarks, analyzerState, thresholds, spec, viewCheck);
  if (result?.newState && '_nowMs' in result.newState) {
    delete result.newState._nowMs;
  }
  const telemetry = computeLandmarkStatusAndAngles(landmarks);

  const repCompleted = Boolean(result.repCompleted);
  const repValid = Boolean(result.repValid);
  const warnKey = result.warningKey && result.warningKey !== 'correct_form' ? result.warningKey : null;
  const statusLevel =
    result.phase === 'WAITING' && warnKey === 'warn_hold_start'
      ? 'yellow'
      : result.statusLevel || (result.isFormCorrect ? 'green' : 'red');

  const repDecisionReason = repCompleted
    ? repValid
      ? `VALID_REP (Full ROM, ${result.formScore}% form, ${result.repDurationMs || 0}ms)`
      : `REJECTED (${result.repOutcome || 'INCORRECT'}): ${warnKey || 'form_or_rom_fault'}`
    : null;

  const repStateCategory = repCompleted
    ? repValid
      ? 'CORRECT_REPETITION'
      : result.repOutcome === 'INCOMPLETE'
      ? 'INCOMPLETE_REPETITION'
      : 'INCORRECT_REPETITION'
    : result.phase === 'WAITING' || result.phase === 'START_POSITION'
    ? 'MOVEMENT_NOT_DETECTED'
    : 'ACTIVE_MOVEMENT';

  return {
    detected: true,
    movementDetected: result.phase !== 'START_POSITION' && result.phase !== 'WAITING',
    repCompleted,
    repValid,
    repStateCategory,
    repOutcome: result.repOutcome || (repCompleted ? (repValid ? 'CORRECT' : 'INCORRECT') : null),
    repIncremented: repCompleted && repValid,
    repDurationMs: result.repDurationMs || 0,
    repErrors: result.repErrors || (warnKey ? [warnKey] : []),
    repDecisionReason,
    exercise: spec.id,
    recommendedView: spec.recommendedView,
    viewGuidance: spec.viewGuidance,
    cameraPositionStatus: 'READY',
    viewCompatibility: viewCheck,
    confidence,
    landmarkStatus: telemetry.landmarkStatus,
    form: {
      correct: result.isFormCorrect,
      score: result.formScore,
      errors: warnKey ? [warnKey] : [],
    },
    errorJoints: result.errorJoints || [],
    warning: warnKey,
    instruction: warnKey ? `${warnKey}_inst` : (result.positiveKey || 'correct_form_msg'),
    statusLevel,
    alert: !result.isFormCorrect || (repCompleted && !repValid),
    phase: result.phase || 'START_POSITION',
    angles: { ...telemetry.angles, ...(result.angles || {}) },
    newState: result.newState,
    formScore: result.formScore,
    statusLabel: result.statusLabel,
    warningKey: result.warningKey || 'correct_form',
    isFormCorrect: result.isFormCorrect,
    mainAngle: result.mainAngle || 0,
    movementState: result.phase || 'START_POSITION',
  };
}

function computeLandmarkStatusAndAngles(lm) {
  if (!lm || lm.length < 29) {
    return {
      landmarkStatus: {},
      angles: { main: 0, elbow: 0, knee: 0, hip: 0, shoulder: 0, trunkLean: 0 },
    };
  }
  const bestVis = (lIdx, rIdx) => {
    const lv = getLandmarkVis(lm[lIdx]);
    const rv = getLandmarkVis(lm[rIdx]);
    const best = Math.max(lv, rv);
    return {
      vis: Math.round(best * 100),
      fresh: best >= MIN_LANDMARK_VISIBILITY,
      inFrame: isLandmarkInFrame(lm[lIdx], 0.45) || isLandmarkInFrame(lm[rIdx], 0.45),
    };
  };
  const arm = getBestArmLandmarks(lm);
  const leg = getBestLegLandmarks(lm);
  const elbow = calculateAngle(arm.shoulder, arm.elbow, arm.wrist);
  const knee = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const hip = calculateAngle(leg.shoulder, leg.hip, leg.knee);
  const shoulder = calculateAngle(arm.hip, arm.shoulder, arm.elbow);
  const trunkLean = calculateVerticalAngle(
    calculateMidpoint(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]),
    calculateMidpoint(lm[LM.LEFT_HIP], lm[LM.RIGHT_HIP])
  );
  return {
    landmarkStatus: {
      shoulder: bestVis(LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER),
      elbow: bestVis(LM.LEFT_ELBOW, LM.RIGHT_ELBOW),
      wrist: bestVis(LM.LEFT_WRIST, LM.RIGHT_WRIST),
      hip: bestVis(LM.LEFT_HIP, LM.RIGHT_HIP),
      knee: bestVis(LM.LEFT_KNEE, LM.RIGHT_KNEE),
      ankle: bestVis(LM.LEFT_ANKLE, LM.RIGHT_ANKLE),
    },
    angles: { elbow, knee, hip, shoulder, trunkLean },
  };
}

// ===========================================================================
// DEDICATED EXERCISE ANALYZERS (ALL 26 EXERCISES)
// ===========================================================================

// 1. PUSH-UP
function analyzePushup(lm, state, th) {
  const arm = getBestArmLandmarks(lm);
  const torsoTiltFromVertical = isLandmarkReliable(arm.hip, 0.45)
    ? calculateVerticalAngle(arm.shoulder, arm.hip)
    : 90;
  const handsBelowOrLevelWithShoulders = arm.wrist.y >= arm.shoulder.y - 0.08;
  if (torsoTiltFromVertical < 40 || !handsBelowOrLevelWithShoulders) {
    return unreadyResult(state, 'warn_adjust_camera');
  }

  const rawElbowAngle = calculateAngle(arm.shoulder, arm.elbow, arm.wrist);
  const upperArmLen = Math.max(0.06, calculateDistance(arm.shoulder, arm.elbow));
  const shoulderWristDrop = (arm.wrist.y - arm.shoulder.y) / upperArmLen;
  const shoulderSpanX = Math.abs(lm[LM.LEFT_SHOULDER].x - lm[LM.RIGHT_SHOULDER].x);
  const elbowAngle =
    shoulderSpanX > 0.14 && shoulderWristDrop < 0.55 && rawElbowAngle <= 104
      ? Math.min(rawElbowAngle, 96)
      : rawElbowAngle;

  const lowerRef = isLandmarkReliable(arm.ankle, 0.40) ? arm.ankle : (isLandmarkReliable(arm.knee, 0.40) ? arm.knee : null);
  const lowerRefIdx = isLandmarkReliable(arm.ankle, 0.40) ? arm.ankleIdx : arm.kneeIdx;
  const hasLowerBody = isLandmarkReliable(arm.hip, 0.45) && Boolean(lowerRef);
  const bodyAngle = hasLowerBody ? calculateAngle(arm.shoulder, arm.hip, lowerRef) : 175;
  const signedHipOffset = hasLowerBody ? getSignedVerticalOffset(arm.shoulder, lowerRef, arm.hip) : 0;

  let rawScore = 98;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (hasLowerBody) {
    if (signedHipOffset > (th.maxHipOffset || 0.048) || (bodyAngle < (th.minBodyAngle || 160) && signedHipOffset >= 0)) {
      rawWarning = 'warn_pushup_spine';
      rawScore -= 28;
      rawCorrect = false;
      rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP, lowerRefIdx];
    } else if (signedHipOffset < -(th.maxHipOffset || 0.048) || (bodyAngle < (th.minBodyAngle || 160) && signedHipOffset < 0)) {
      rawWarning = 'warn_pushup_hips_high';
      rawScore -= 25;
      rawCorrect = false;
      rawErrorJoints = [LM.LEFT_HIP, LM.RIGHT_HIP, arm.shoulderIdx, lowerRefIdx];
    }
  }

  if (
    shoulderSpanX > 0.10 &&
    isLandmarkReliable(lm[LM.LEFT_SHOULDER], 0.65) &&
    isLandmarkReliable(lm[LM.LEFT_ELBOW], 0.65) &&
    isLandmarkReliable(lm[LM.LEFT_WRIST], 0.65) &&
    isLandmarkReliable(lm[LM.RIGHT_SHOULDER], 0.65) &&
    isLandmarkReliable(lm[LM.RIGHT_ELBOW], 0.65) &&
    isLandmarkReliable(lm[LM.RIGHT_WRIST], 0.65)
  ) {
    const leftElb = calculateAngle(lm[LM.LEFT_SHOULDER], lm[LM.LEFT_ELBOW], lm[LM.LEFT_WRIST]);
    const rightElb = calculateAngle(lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_ELBOW], lm[LM.RIGHT_WRIST]);
    const elbowSpanX = Math.abs(lm[LM.LEFT_ELBOW].x - lm[LM.RIGHT_ELBOW].x);
    if (Math.abs(leftElb - rightElb) > (th.maxElbowAsym || 25) || (elbowAngle < 145 && elbowSpanX / Math.max(0.08, shoulderSpanX) > 1.72)) {
      if (rawCorrect) {
        rawWarning = 'warn_pushup_elbow_align';
        rawErrorJoints = [LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER];
      }
      rawScore -= 18;
      rawCorrect = false;
    }
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const statusLevel = temporal.confirmedCorrect ? (temporal.pendingWarningKey || bodyAngle < 167 ? 'yellow' : 'green') : 'red';

  const sm = runRepStateMachine({
    angle: elbowAngle,
    direction: 'decreasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_pushup_depth',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
  });

  return buildResult(sm, temporal, elbowAngle, bodyAngle, rawScore, statusLevel, { main: elbowAngle, elbow: elbowAngle, hip: bodyAngle });
}

// 2. SQUAT (Front-view depth protection + valgus + front/side torso lean + hip symmetry + heel lift)
function analyzeSquat(lm, state, th) {
  const leg = getBestLegLandmarks(lm);
  const rawKneeAngle = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const shinLen = Math.max(0.08, calculateDistance(leg.knee, leg.ankle));
  const hipAboveKneeRatio = (leg.knee.y - leg.hip.y) / shinLen;

  const bothHipsOk = isLandmarkReliable(lm[LM.LEFT_HIP], 0.5) && isLandmarkReliable(lm[LM.RIGHT_HIP], 0.5);
  const bothShouldersOk = isLandmarkReliable(lm[LM.LEFT_SHOULDER], 0.5) && isLandmarkReliable(lm[LM.RIGHT_SHOULDER], 0.5);
  const bothKneesOk = isLandmarkReliable(lm[LM.LEFT_KNEE], 0.55) && isLandmarkReliable(lm[LM.RIGHT_KNEE], 0.55);
  const bothAnklesOk = isLandmarkReliable(lm[LM.LEFT_ANKLE], 0.55) && isLandmarkReliable(lm[LM.RIGHT_ANKLE], 0.55);

  const hipSpanX = bothHipsOk ? Math.abs(lm[LM.LEFT_HIP].x - lm[LM.RIGHT_HIP].x) : 0;
  const isFrontProfile = hipSpanX > shinLen * 0.45;

  const shoulderMid = bothShouldersOk ? calculateMidpoint(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]) : leg.shoulder;
  const hipMid = bothHipsOk ? calculateMidpoint(lm[LM.LEFT_HIP], lm[LM.RIGHT_HIP]) : leg.hip;
  const torsoLen = isLandmarkReliable(shoulderMid, 0.45) ? Math.max(0.12, calculateDistance(shoulderMid, hipMid)) : 0.25;
  const torsoVertHeight = isLandmarkReliable(shoulderMid, 0.45) ? Math.max(0.04, hipMid.y - shoulderMid.y) : 0.25;

  let baselineTorsoVertHeight = state.baselineTorsoVertHeight ?? torsoVertHeight;
  if ((state.stage || 'START_POSITION') === 'START_POSITION' && rawKneeAngle >= 158) {
    baselineTorsoVertHeight = Math.max(baselineTorsoVertHeight * 0.995, torsoVertHeight);
  }
  const torsoCompressionRatio = torsoVertHeight / Math.max(0.10, baselineTorsoVertHeight);

  // Only allow 2D front-view knee-angle foreshortening compensation when knees visibly bend/drop
  // and the user is not just bowing forward with straight legs.
  let kneeAngle = rawKneeAngle;
  if (isFrontProfile && rawKneeAngle < 164) {
    const hipDropEquivalentAngle = Math.max(84, Math.min(175, Math.round(86 + Math.max(0, hipAboveKneeRatio) * 108)));
    if (bothKneesOk) {
      const lKnee = calculateAngle(lm[LM.LEFT_HIP], lm[LM.LEFT_KNEE], lm[LM.LEFT_ANKLE]);
      const rKnee = calculateAngle(lm[LM.RIGHT_HIP], lm[LM.RIGHT_KNEE], lm[LM.RIGHT_ANKLE]);
      const minBothKnee = Math.min(lKnee, rKnee);
      kneeAngle = Math.min(minBothKnee, Math.max(minBothKnee - 24, hipDropEquivalentAngle));
    } else {
      kneeAngle = Math.min(rawKneeAngle, Math.max(rawKneeAngle - 24, hipDropEquivalentAngle));
    }
  }

  const hipAngle = isLandmarkReliable(leg.shoulder, 0.45) ? calculateAngle(leg.shoulder, leg.hip, leg.knee) : 170;
  const trunkLean = isLandmarkReliable(shoulderMid, 0.45) ? calculateVerticalAngle(shoulderMid, hipMid) : 0;

  let rawScore = 98;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  const setFault = (key, penalty, joints) => {
    if (rawCorrect) {
      rawWarning = key;
      rawErrorJoints = joints;
    }
    rawScore -= penalty;
    rawCorrect = false;
  };

  // 1. Stiff-legged waist bow (hinging forward instead of squatting)
  if (rawKneeAngle >= 148 && (torsoCompressionRatio < 0.74 || trunkLean > 30)) {
    setFault('warn_squat_hinge_only', 26, [leg.shoulderIdx, leg.hipIdx, leg.kneeIdx]);
  }
  // 2. Bottom collapse / excessive squat depth
  if (rawKneeAngle < 52 && leg.hip.y > leg.knee.y + shinLen * 0.14) {
    setFault('warn_squat_deep', 18, [leg.kneeIdx, leg.hipIdx]);
  }
  // 3. Excessive forward torso lean (side angle OR front-view torso compression)
  if (
    hipAngle < (th.minHipAngle || 56) ||
    trunkLean > (th.maxTrunkLean || 38) ||
    (isFrontProfile && torsoCompressionRatio < 0.62 && rawKneeAngle > 115)
  ) {
    setFault('warn_squat_back', 24, [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP]);
  }
  // 4. Knees collapsing inward (valgus) & uneven knee/hip/shoulder alignment in front view
  if (kneeAngle < 145 && bothKneesOk && bothAnklesOk) {
    const kneeWidth = Math.abs(lm[LM.LEFT_KNEE].x - lm[LM.RIGHT_KNEE].x);
    const ankleWidth = Math.abs(lm[LM.LEFT_ANKLE].x - lm[LM.RIGHT_ANKLE].x);
    const hipWidth = bothHipsOk ? Math.abs(lm[LM.LEFT_HIP].x - lm[LM.RIGHT_HIP].x) : 0;
    const lKneeAng = calculateAngle(lm[LM.LEFT_HIP], lm[LM.LEFT_KNEE], lm[LM.LEFT_ANKLE]);
    const rKneeAng = calculateAngle(lm[LM.RIGHT_HIP], lm[LM.RIGHT_KNEE], lm[LM.RIGHT_ANKLE]);

    if (
      (ankleWidth > 0.08 && kneeWidth < ankleWidth * (th.valgusAnkleRatio || 0.78)) ||
      (hipWidth > 0.08 && kneeWidth < hipWidth * (th.valgusHipRatio || 0.80))
    ) {
      setFault('warn_squat_valgus', 24, [LM.LEFT_KNEE, LM.RIGHT_KNEE]);
    } else if (
      (bothHipsOk && (Math.abs(lm[LM.LEFT_HIP].y - lm[LM.RIGHT_HIP].y) > torsoLen * 0.18 || Math.abs(lKneeAng - rKneeAng) > 26)) ||
      (bothShouldersOk && Math.abs(lm[LM.LEFT_SHOULDER].y - lm[LM.RIGHT_SHOULDER].y) > torsoLen * 0.16)
    ) {
      setFault('warn_squat_uneven', 18, [LM.LEFT_HIP, LM.RIGHT_HIP, LM.LEFT_KNEE, LM.RIGHT_KNEE]);
    }
  }
  // 5. Heels lifting off the ground
  if (
    kneeAngle < 142 &&
    isLandmarkReliable(leg.heel, 0.65) &&
    isLandmarkReliable(leg.footIndex, 0.65) &&
    leg.footIndex.y - leg.heel.y > torsoLen * 0.14
  ) {
    setFault('warn_squat_heels', 20, [leg.ankleIdx, leg.heelIdx]);
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const statusLevel = temporal.confirmedCorrect ? (temporal.pendingWarningKey || (trunkLean > 28 && kneeAngle < 135) ? 'yellow' : 'green') : 'red';

  const sm = runRepStateMachine({
    angle: kneeAngle,
    direction: 'decreasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_squat_go_deeper',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
      baselineTorsoVertHeight,
    },
  });

  return buildResult(sm, temporal, kneeAngle, hipAngle, rawScore, statusLevel, { main: kneeAngle, knee: kneeAngle, hip: hipAngle });
}

// 3 & 4. BICEP CURL & HAMMER CURL
function analyzeCurlBase(lm, state, th, spec) {
  const leftOk =
    isLandmarkReliable(lm[LM.LEFT_SHOULDER], 0.45) &&
    isLandmarkReliable(lm[LM.LEFT_ELBOW], 0.45) &&
    isLandmarkReliable(lm[LM.LEFT_WRIST], 0.45) &&
    isLandmarkReliable(lm[LM.LEFT_HIP], 0.45);
  const rightOk =
    isLandmarkReliable(lm[LM.RIGHT_SHOULDER], 0.45) &&
    isLandmarkReliable(lm[LM.RIGHT_ELBOW], 0.45) &&
    isLandmarkReliable(lm[LM.RIGHT_WRIST], 0.45) &&
    isLandmarkReliable(lm[LM.RIGHT_HIP], 0.45);

  const arm = getBestArmLandmarks(lm);
  const leftAngleRaw = leftOk ? calculateAngle(lm[LM.LEFT_SHOULDER], lm[LM.LEFT_ELBOW], lm[LM.LEFT_WRIST]) : null;
  const rightAngleRaw = rightOk ? calculateAngle(lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_ELBOW], lm[LM.RIGHT_WRIST]) : null;

  // Choose the actively curling arm if both are visible, while keeping best arm fallback
  let activeArm = arm;
  if (leftOk && rightOk && leftAngleRaw !== null && rightAngleRaw !== null) {
    if (rightAngleRaw < leftAngleRaw - 8) {
      activeArm = {
        shoulder: lm[LM.RIGHT_SHOULDER],
        elbow: lm[LM.RIGHT_ELBOW],
        wrist: lm[LM.RIGHT_WRIST],
        hip: lm[LM.RIGHT_HIP],
        shoulderIdx: LM.RIGHT_SHOULDER,
        elbowIdx: LM.RIGHT_ELBOW,
        wristIdx: LM.RIGHT_WRIST,
        hipIdx: LM.RIGHT_HIP,
        side: 'right',
      };
    } else {
      activeArm = {
        shoulder: lm[LM.LEFT_SHOULDER],
        elbow: lm[LM.LEFT_ELBOW],
        wrist: lm[LM.LEFT_WRIST],
        hip: lm[LM.LEFT_HIP],
        shoulderIdx: LM.LEFT_SHOULDER,
        elbowIdx: LM.LEFT_ELBOW,
        wristIdx: LM.LEFT_WRIST,
        hipIdx: LM.LEFT_HIP,
        side: 'left',
      };
    }
  }

  const rawElbowAngle = calculateAngle(activeArm.shoulder, activeArm.elbow, activeArm.wrist);
  const hasHip = isLandmarkReliable(activeArm.hip, 0.45);
  const torsoLen = hasHip ? Math.max(0.12, calculateDistance(activeArm.shoulder, activeArm.hip)) : 0.25;
  const upperArmLen2D = calculateDistance(activeArm.shoulder, activeArm.elbow);
  const elbowDropNorm = (activeArm.elbow.y - activeArm.shoulder.y) / torsoLen;

  // Front-view curled-high compensation ONLY when upper arm stays reasonably pinned below shoulder
  const isFrontCurledHigh =
    activeArm.wrist.y < activeArm.elbow.y - 0.15 * torsoLen &&
    rawElbowAngle <= 78 &&
    elbowDropNorm >= 0.28;
  const elbowAngle = isFrontCurledHigh ? Math.min(rawElbowAngle, 58) : rawElbowAngle;

  const upperArmSwing = hasHip ? calculateAngle(activeArm.hip, activeArm.shoulder, activeArm.elbow) : 0;
  const trunkLean = hasHip ? calculateVerticalAngle(activeArm.shoulder, activeArm.hip) : 0;
  const elbowDriftNorm = Math.abs(activeArm.elbow.x - activeArm.shoulder.x) / torsoLen;

  let baselineTrunkLean = state.baselineTrunkLean ?? trunkLean;
  let baselineElbowDropNorm = state.baselineElbowDropNorm ?? elbowDropNorm;
  if ((state.stage || 'START_POSITION') === 'START_POSITION' && elbowAngle >= 142) {
    baselineTrunkLean = Math.round(0.7 * baselineTrunkLean + 0.3 * trunkLean);
    baselineElbowDropNorm = 0.7 * baselineElbowDropNorm + 0.3 * elbowDropNorm;
  }
  const torsoSwingDelta = Math.abs(trunkLean - baselineTrunkLean);

  // Detect forward elbow lift/swing in front view (elbow rises toward shoulder height or projects toward camera)
  const elbowZDelta =
    activeArm.elbow.z !== undefined && activeArm.shoulder.z !== undefined
      ? activeArm.elbow.z - activeArm.shoulder.z
      : 0;
  const forwardElbowSwing =
    baselineElbowDropNorm > 0.30 &&
    (elbowDropNorm < baselineElbowDropNorm * 0.50 || (elbowZDelta < -0.15 && elbowDropNorm < 0.34) || upperArmLen2D / torsoLen < 0.26);

  let rawScore = 97;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (upperArmSwing > (th.maxUpperArmSwing || 30) || elbowDriftNorm > (th.maxElbowDriftNorm || 0.38)) {
    rawWarning = 'warn_bicep_elbow';
    rawScore -= 24;
    rawCorrect = false;
    rawErrorJoints = [activeArm.elbowIdx, activeArm.shoulderIdx];
  } else if (forwardElbowSwing) {
    rawWarning = 'warn_bicep_forward_swing';
    rawScore -= 24;
    rawCorrect = false;
    rawErrorJoints = [activeArm.elbowIdx, activeArm.shoulderIdx];
  } else if (trunkLean > (th.maxTrunkLean || 16) || torsoSwingDelta > (th.maxTorsoSwingDelta || 11)) {
    rawWarning = 'warn_bicep_swing';
    rawScore -= 22;
    rawCorrect = false;
    rawErrorJoints = [activeArm.shoulderIdx, activeArm.hipIdx];
  } else if (
    leftOk &&
    rightOk &&
    elbowAngle < 130 &&
    Math.abs(lm[LM.LEFT_SHOULDER].y - lm[LM.RIGHT_SHOULDER].y) / torsoLen > 0.16
  ) {
    rawWarning = 'warn_shoulder_elevation';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER];
  } else if (
    leftOk &&
    rightOk &&
    leftAngleRaw < 130 &&
    rightAngleRaw < 130 &&
    Math.abs(leftAngleRaw - rightAngleRaw) > 28
  ) {
    // Only flag asymmetry when BOTH arms are curling unevenly (single-arm curling keeps opposite arm > 140°)
    rawWarning = 'warn_shoulder_symmetry';
    rawScore -= 16;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_ELBOW, LM.RIGHT_ELBOW];
  } else if (
    spec?.id === 'Hammer Curl' &&
    elbowAngle < 95 &&
    Math.abs(activeArm.wrist.x - activeArm.shoulder.x) / torsoLen > 0.48
  ) {
    rawWarning = 'warn_bicep_elbow';
    rawScore -= 16;
    rawCorrect = false;
    rawErrorJoints = [activeArm.wristIdx, activeArm.elbowIdx];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const statusLevel = temporal.confirmedCorrect ? (temporal.pendingWarningKey || upperArmSwing > 18 ? 'yellow' : 'green') : 'red';

  const sm = runRepStateMachine({
    angle: elbowAngle,
    direction: 'decreasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_bicep_complete_curl',
      partialUpKey: 'warn_bicep_extend',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
      baselineTrunkLean,
      baselineElbowDropNorm,
    },
  });

  return buildResult(sm, temporal, elbowAngle, 180 - trunkLean, rawScore, statusLevel, { main: elbowAngle, elbow: elbowAngle, hip: 180 - trunkLean });
}

// 5. TRICEP DIP
function analyzeTricepDip(lm, state, th) {
  const arm = getBestArmLandmarks(lm);
  const elbowAngle = calculateAngle(arm.shoulder, arm.elbow, arm.wrist);
  const trunkLean = isLandmarkReliable(arm.hip, 0.45) ? calculateVerticalAngle(arm.shoulder, arm.hip) : 0;

  if (arm.wrist.y <= arm.shoulder.y) {
    return unreadyResult(state, 'warn_adjust_camera');
  }

  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (trunkLean > 28) {
    rawWarning = 'warn_torso_upright';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [arm.shoulderIdx, arm.hipIdx];
  } else if (
    isLandmarkReliable(lm[LM.LEFT_ELBOW], 0.65) &&
    isLandmarkReliable(lm[LM.RIGHT_ELBOW], 0.65) &&
    isLandmarkReliable(lm[LM.LEFT_WRIST], 0.65) &&
    isLandmarkReliable(lm[LM.RIGHT_WRIST], 0.65)
  ) {
    const leftElb = calculateAngle(lm[LM.LEFT_SHOULDER], lm[LM.LEFT_ELBOW], lm[LM.LEFT_WRIST]);
    const rightElb = calculateAngle(lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_ELBOW], lm[LM.RIGHT_WRIST]);
    if (Math.abs(leftElb - rightElb) > 32) {
      rawWarning = 'warn_pushup_elbow_align';
      rawScore -= 16;
      rawCorrect = false;
      rawErrorJoints = [LM.LEFT_ELBOW, LM.RIGHT_ELBOW];
    }
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: elbowAngle,
    direction: 'decreasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_full_rom',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
  });

  return buildResult(sm, temporal, elbowAngle, 180 - trunkLean, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: elbowAngle, elbow: elbowAngle });
}

// 6. TRICEP EXTENSION
function analyzeTricepExtension(lm, state, th) {
  const arm = getBestArmLandmarks(lm);
  const elbowAngle = calculateAngle(arm.shoulder, arm.elbow, arm.wrist);
  const hasHip = isLandmarkReliable(arm.hip, 0.45);
  const trunkLean = hasHip ? calculateVerticalAngle(arm.shoulder, arm.hip) : 0;
  const upperArmAngle = hasHip ? calculateAngle(arm.hip, arm.shoulder, arm.elbow) : 0;
  const elbowMovingExcessively = upperArmAngle > 42 && upperArmAngle < 135;

  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (elbowMovingExcessively) {
    rawWarning = 'warn_bicep_elbow';
    rawScore -= 22;
    rawCorrect = false;
    rawErrorJoints = [arm.elbowIdx, arm.shoulderIdx];
  } else if (trunkLean > 18) {
    rawWarning = 'warn_torso_upright';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [arm.shoulderIdx, arm.hipIdx];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: elbowAngle,
    direction: 'increasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_bicep_extend',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
  });

  return buildResult(sm, temporal, elbowAngle, 180 - trunkLean, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: elbowAngle, elbow: elbowAngle });
}

// 7. SHOULDER PRESS (Bilateral symmetry + overhead completion + arch/lean check)
function analyzeShoulderPress(lm, state, th) {
  const arm = getBestArmLandmarks(lm);
  const leftOk =
    isLandmarkReliable(lm[LM.LEFT_SHOULDER], 0.5) &&
    isLandmarkReliable(lm[LM.LEFT_ELBOW], 0.5) &&
    isLandmarkReliable(lm[LM.LEFT_WRIST], 0.5);
  const rightOk =
    isLandmarkReliable(lm[LM.RIGHT_SHOULDER], 0.5) &&
    isLandmarkReliable(lm[LM.RIGHT_ELBOW], 0.5) &&
    isLandmarkReliable(lm[LM.RIGHT_WRIST], 0.5);

  const leftElb = leftOk ? calculateAngle(lm[LM.LEFT_SHOULDER], lm[LM.LEFT_ELBOW], lm[LM.LEFT_WRIST]) : null;
  const rightElb = rightOk ? calculateAngle(lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_ELBOW], lm[LM.RIGHT_WRIST]) : null;
  const rawElbowAngle =
    leftElb !== null && rightElb !== null ? Math.max(leftElb, rightElb) : (leftElb ?? rightElb ?? calculateAngle(arm.shoulder, arm.elbow, arm.wrist));

  const hasHip = isLandmarkReliable(arm.hip, 0.45);
  const shoulderMid = leftOk && rightOk ? calculateMidpoint(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]) : arm.shoulder;
  const hipMid =
    isLandmarkReliable(lm[LM.LEFT_HIP], 0.45) && isLandmarkReliable(lm[LM.RIGHT_HIP], 0.45)
      ? calculateMidpoint(lm[LM.LEFT_HIP], lm[LM.RIGHT_HIP])
      : arm.hip;
  const torsoLen = hasHip ? Math.max(0.12, calculateDistance(shoulderMid, hipMid)) : 0.25;
  const trunkLean = hasHip ? calculateVerticalAngle(shoulderMid, hipMid) : 0;

  let baselineTorsoVert = state.baselineTorsoVert ?? Math.abs(hipMid.y - shoulderMid.y);
  if ((state.stage || 'START_POSITION') === 'START_POSITION') {
    baselineTorsoVert = 0.7 * baselineTorsoVert + 0.3 * Math.abs(hipMid.y - shoulderMid.y);
  }
  const archCompression = Math.abs(hipMid.y - shoulderMid.y) / Math.max(0.10, baselineTorsoVert);

  const leftWristAbove = leftOk ? (lm[LM.LEFT_SHOULDER].y - lm[LM.LEFT_WRIST].y) / torsoLen : null;
  const rightWristAbove = rightOk ? (lm[LM.RIGHT_SHOULDER].y - lm[LM.RIGHT_WRIST].y) / torsoLen : null;
  const wristAboveShoulder =
    leftWristAbove !== null && rightWristAbove !== null
      ? Math.max(leftWristAbove, rightWristAbove)
      : (leftWristAbove ?? rightWristAbove ?? (arm.shoulder.y - arm.wrist.y) / torsoLen);

  // Relaxed arms hanging down must never count as overhead lockout
  const effectiveElbowAngle =
    wristAboveShoulder <= 0.02
      ? Math.min(rawElbowAngle, th.start)
      : wristAboveShoulder < 0.22
      ? Math.min(rawElbowAngle, Math.max(th.start, th.bottom - 10))
      : rawElbowAngle;

  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (trunkLean > (th.maxTrunkLean || 16) || archCompression < 0.76) {
    rawWarning = 'warn_shoulder_arch';
    rawScore -= 24;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP];
  } else if (
    leftOk &&
    rightOk &&
    (Math.abs(lm[LM.LEFT_WRIST].y - lm[LM.RIGHT_WRIST].y) / torsoLen > (th.maxWristAsymNorm || 0.30) ||
      Math.abs(leftElb - rightElb) > (th.maxElbowAsym || 24) ||
      (leftWristAbove > 0.30 && rightWristAbove < 0.08) ||
      (rightWristAbove > 0.30 && leftWristAbove < 0.08))
  ) {
    rawWarning = 'warn_shoulder_symmetry';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_WRIST, LM.RIGHT_WRIST, LM.LEFT_ELBOW, LM.RIGHT_ELBOW];
  } else if (leftOk && rightOk && Math.abs(lm[LM.LEFT_SHOULDER].y - lm[LM.RIGHT_SHOULDER].y) / torsoLen > 0.16) {
    rawWarning = 'warn_shoulder_elevation';
    rawScore -= 16;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: effectiveElbowAngle,
    direction: 'increasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_shoulder_overhead',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
      baselineTorsoVert,
    },
  });

  return buildResult(sm, temporal, effectiveElbowAngle, 180 - trunkLean, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: effectiveElbowAngle, elbow: effectiveElbowAngle });
}

// 8. LATERAL RAISE
function analyzeLateralRaise(lm, state, th) {
  const leftAb = calculateAngle(lm[LM.LEFT_HIP], lm[LM.LEFT_SHOULDER], lm[LM.LEFT_ELBOW]);
  const rightAb = calculateAngle(lm[LM.RIGHT_HIP], lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_ELBOW]);
  const abduction = Math.round((leftAb + rightAb) / 2);

  const leftElbowAngle = isLandmarkReliable(lm[LM.LEFT_WRIST], 0.5)
    ? calculateAngle(lm[LM.LEFT_SHOULDER], lm[LM.LEFT_ELBOW], lm[LM.LEFT_WRIST])
    : 170;
  const rightElbowAngle = isLandmarkReliable(lm[LM.RIGHT_WRIST], 0.5)
    ? calculateAngle(lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_ELBOW], lm[LM.RIGHT_WRIST])
    : 170;
  const elbowAngle = Math.min(leftElbowAngle, rightElbowAngle);

  const shoulderMid = calculateMidpoint(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]);
  const hipMid = calculateMidpoint(lm[LM.LEFT_HIP], lm[LM.RIGHT_HIP]);
  const torsoLen = Math.max(0.12, calculateDistance(shoulderMid, hipMid));
  const trunkLean = calculateVerticalAngle(shoulderMid, hipMid);
  const noseReliable = isLandmarkReliable(lm[LM.NOSE], 0.5);
  const neckGapNorm = noseReliable ? (shoulderMid.y - lm[LM.NOSE].y) / torsoLen : null;
  let baselineNeckGap = state.baselineNeckGap ?? neckGapNorm;
  if (neckGapNorm !== null && (state.stage || 'START_POSITION') === 'START_POSITION' && abduction <= (th.start || 32)) {
    baselineNeckGap = baselineNeckGap !== null ? 0.7 * baselineNeckGap + 0.3 * neckGapNorm : neckGapNorm;
  }

  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (Math.max(leftAb, rightAb) > (th.maxElevation || 112)) {
    rawWarning = 'warn_lateral_height';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_ELBOW, LM.RIGHT_ELBOW];
  } else if (abduction > 45 && elbowAngle < (th.minElbowAngle || 118)) {
    rawWarning = 'warn_bicep_extend';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_ELBOW, LM.RIGHT_ELBOW];
  } else if (trunkLean > 16) {
    rawWarning = 'warn_torso_upright';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP];
  } else if (Math.abs(leftAb - rightAb) > (th.maxAsymmetry || 24)) {
    rawWarning = 'warn_shoulder_symmetry';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_ELBOW, LM.RIGHT_ELBOW];
  } else if (abduction > 45 && neckGapNorm !== null && baselineNeckGap > 0.14 && neckGapNorm < baselineNeckGap * 0.52) {
    rawWarning = 'warn_shoulder_elevation';
    rawScore -= 16;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: abduction,
    direction: 'increasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_raise_arms_higher',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
      baselineNeckGap,
    },
  });

  return buildResult(sm, temporal, abduction, 180 - trunkLean, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: abduction, shoulder: abduction });
}

// 9. FRONT RAISE
function analyzeFrontRaise(lm, state, th) {
  const arm = getBestArmLandmarks(lm);
  const elevation = calculateAngle(arm.hip, arm.shoulder, arm.wrist);
  const elbowAngle = calculateAngle(arm.shoulder, arm.elbow, arm.wrist);
  const trunkLean = calculateVerticalAngle(arm.shoulder, arm.hip);

  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (elevation > 115) {
    rawWarning = 'warn_lateral_height';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [arm.shoulderIdx, arm.wristIdx];
  } else if (elbowAngle < 125) {
    rawWarning = 'warn_bicep_extend';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [arm.elbowIdx];
  } else if (trunkLean > 16) {
    rawWarning = 'warn_torso_upright';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [arm.shoulderIdx, arm.hipIdx];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: elevation,
    direction: 'increasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_raise_arms_higher',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
  });

  return buildResult(sm, temporal, elevation, 180 - trunkLean, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: elevation, shoulder: elevation });
}

// 10. ARM CIRCLES
function analyzeArmCircles(lm, state, th) {
  const arm = getBestArmLandmarks(lm);
  const elevation = calculateAngle(arm.hip, arm.shoulder, arm.wrist);
  const leftAb = calculateAngle(lm[LM.LEFT_HIP], lm[LM.LEFT_SHOULDER], lm[LM.LEFT_ELBOW]);
  const rightAb = calculateAngle(lm[LM.RIGHT_HIP], lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_ELBOW]);
  const leftElb = leftAb > 35 ? calculateAngle(lm[LM.LEFT_SHOULDER], lm[LM.LEFT_ELBOW], lm[LM.LEFT_WRIST]) : 180;
  const rightElb = rightAb > 35 ? calculateAngle(lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_ELBOW], lm[LM.RIGHT_WRIST]) : 180;
  const elbowAngle = Math.min(calculateAngle(arm.shoulder, arm.elbow, arm.wrist), leftElb, rightElb);
  const thetaDeg = Math.round((Math.atan2(arm.wrist.y - arm.shoulder.y, arm.wrist.x - arm.shoulder.x) * 180) / Math.PI);
  const shoulderMid = calculateMidpoint(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]);
  const hipMid = calculateMidpoint(lm[LM.LEFT_HIP], lm[LM.RIGHT_HIP]);
  const trunkLean = calculateVerticalAngle(shoulderMid, hipMid);

  const now = typeof state._nowMs === 'number' ? state._nowMs : (performance.now ? performance.now() : Date.now());
  let sweepDeg = state.sweepDeg || 0;
  let lastTheta = state.lastTheta;
  let lastRepTime = state.lastRepTime || 0;
  let peakElevationInCircle = Math.max(state.peakElevationInCircle || 0, elevation);
  let lowArmFrames = elevation < 28 ? (state.lowArmFrames || 0) + 1 : 0;
  let badFramesInCircle = state.badFramesInCircle || 0;
  let repCompleted = false;
  let repValid = false;

  if (lowArmFrames >= 6) {
    sweepDeg = 0;
    peakElevationInCircle = elevation;
    badFramesInCircle = 0;
  }

  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (trunkLean > 16) {
    rawWarning = 'warn_torso_upright';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP];
  } else if (sweepDeg > 40 && elbowAngle < (th.minElbowAngle || 120)) {
    rawWarning = 'warn_bicep_extend';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_ELBOW, LM.RIGHT_ELBOW];
  } else if (sweepDeg > 40 && leftAb > 32 && rightAb > 32 && Math.abs(leftAb - rightAb) > 40) {
    rawWarning = 'warn_shoulder_symmetry';
    rawScore -= 16;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_ELBOW, LM.RIGHT_ELBOW];
  } else if (sweepDeg > 140 && peakElevationInCircle < th.minElevation) {
    rawWarning = 'warn_raise_arms_higher';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [arm.shoulderIdx, arm.wristIdx];
  }

  if (!rawCorrect && sweepDeg > 20) badFramesInCircle += 1;
  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);

  if (lastTheta !== undefined) {
    let delta = thetaDeg - lastTheta;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    if (Math.abs(delta) >= 5 && elevation >= 32) {
      sweepDeg += Math.abs(delta);
    }
    const circleFormOk = temporal.confirmedCorrect && rawCorrect && badFramesInCircle < 2 && peakElevationInCircle >= th.minElevation;
    const validCdOk = lastRepTime <= 0 || now - lastRepTime >= th.minRepMs;
    const invalidCdOk = lastRepTime <= 0 || now - lastRepTime >= Math.min(280, th.minRepMs * 0.45);
    if (sweepDeg >= 300 && (circleFormOk ? validCdOk : invalidCdOk)) {
      repCompleted = true;
      repValid = circleFormOk && validCdOk;
      sweepDeg = 0;
      peakElevationInCircle = elevation;
      badFramesInCircle = 0;
      lastRepTime = now;
    }
  }

  return {
    newState: {
      stage: sweepDeg > 10 ? 'ECCENTRIC_PHASE' : 'START_POSITION',
      sweepDeg,
      peakElevationInCircle,
      lowArmFrames,
      badFramesInCircle,
      lastTheta: thetaDeg,
      lastRepTime,
      lastAngle: elevation,
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
    phase: repCompleted ? (repValid ? 'VALID_REP' : 'INVALID_REP') : (sweepDeg > 10 ? 'ECCENTRIC_PHASE' : 'START_POSITION'),
    repCompleted,
    repValid,
    repOutcome: repCompleted ? (repValid ? 'CORRECT' : 'INCORRECT') : null,
    errorJoints: temporal.confirmedErrorJoints,
    mainAngle: elevation,
    hipAngle: 180 - trunkLean,
    angles: { main: elevation, shoulder: elevation },
    formScore: Math.max(45, temporal.confirmedCorrect ? rawScore : Math.min(rawScore, 68)),
    statusLabel: temporal.confirmedCorrect ? 'correct_form' : 'incorrect_form',
    warningKey: temporal.confirmedWarningKey || 'correct_form',
    statusLevel: temporal.confirmedCorrect ? 'green' : 'red',
    isFormCorrect: temporal.confirmedCorrect,
  };
}

// 11. SHOULDER WARM-UP
function analyzeShoulderWarmup(lm, state, th) {
  const leftAbduct = calculateAngle(lm[LM.LEFT_HIP], lm[LM.LEFT_SHOULDER], lm[LM.LEFT_ELBOW]);
  const rightAbduct = calculateAngle(lm[LM.RIGHT_HIP], lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_ELBOW]);
  const abduction = Math.round((leftAbduct + rightAbduct) / 2);

  const shoulderMid = calculateMidpoint(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]);
  const hipMid = calculateMidpoint(lm[LM.LEFT_HIP], lm[LM.RIGHT_HIP]);
  const trunkLean = calculateVerticalAngle(shoulderMid, hipMid);

  let rawScore = 97;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (trunkLean > 18) {
    rawWarning = 'warn_torso_upright';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP];
  } else if (Math.abs(leftAbduct - rightAbduct) > 26) {
    rawWarning = 'warn_shoulder_symmetry';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_ELBOW, LM.RIGHT_ELBOW, LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: abduction,
    direction: 'increasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_raise_arms_higher',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
  });

  return buildResult(sm, temporal, abduction, 180 - trunkLean, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: abduction, shoulder: abduction });
}

// 12. LUNGE
function analyzeLunge(lm, state, th) {
  const leg = getBestLegLandmarks(lm);
  let kneeAngle = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const bothLegs =
    isLandmarkReliable(lm[LM.LEFT_HIP], 0.5) &&
    isLandmarkReliable(lm[LM.LEFT_KNEE], 0.5) &&
    isLandmarkReliable(lm[LM.LEFT_ANKLE], 0.5) &&
    isLandmarkReliable(lm[LM.RIGHT_HIP], 0.5) &&
    isLandmarkReliable(lm[LM.RIGHT_KNEE], 0.5) &&
    isLandmarkReliable(lm[LM.RIGHT_ANKLE], 0.5);

  if (bothLegs) {
    kneeAngle = Math.min(
      calculateAngle(lm[LM.LEFT_HIP], lm[LM.LEFT_KNEE], lm[LM.LEFT_ANKLE]),
      calculateAngle(lm[LM.RIGHT_HIP], lm[LM.RIGHT_KNEE], lm[LM.RIGHT_ANKLE])
    );
  }

  const trunkLean = isLandmarkReliable(leg.shoulder, 0.45) ? calculateVerticalAngle(leg.shoulder, leg.hip) : 0;
  const hipAngle = isLandmarkReliable(leg.shoulder, 0.45) ? calculateAngle(leg.shoulder, leg.hip, leg.knee) : 170;
  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (trunkLean > 26 || hipAngle < 58) {
    rawWarning = 'warn_torso_upright';
    rawScore -= 22;
    rawCorrect = false;
    rawErrorJoints = [leg.shoulderIdx, leg.hipIdx];
  } else if (bothLegs && kneeAngle < 135) {
    const torsoLen = isLandmarkReliable(leg.shoulder, 0.45) ? Math.max(0.12, calculateDistance(leg.shoulder, leg.hip)) : 0.25;
    const kneeWidth = Math.abs(lm[LM.LEFT_KNEE].x - lm[LM.RIGHT_KNEE].x);
    const ankleWidth = Math.abs(lm[LM.LEFT_ANKLE].x - lm[LM.RIGHT_ANKLE].x);
    if (ankleWidth > 0.08 && kneeWidth < ankleWidth * 0.65) {
      rawWarning = 'warn_lunge_knee_in';
      rawScore -= 20;
      rawCorrect = false;
      rawErrorJoints = [LM.LEFT_KNEE, LM.RIGHT_KNEE];
    } else if (Math.abs(lm[LM.LEFT_HIP].y - lm[LM.RIGHT_HIP].y) > torsoLen * 0.22) {
      rawWarning = 'warn_squat_uneven';
      rawScore -= 16;
      rawCorrect = false;
      rawErrorJoints = [LM.LEFT_HIP, LM.RIGHT_HIP];
    }
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: kneeAngle,
    direction: 'decreasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_lunge_depth',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
  });

  return buildResult(sm, temporal, kneeAngle, 180 - trunkLean, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: kneeAngle, knee: kneeAngle });
}

// 13. CALF RAISE
function analyzeCalfRaise(lm, state, th) {
  const leg = getBestLegLandmarks(lm);
  const kneeAngle = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const shinLen = Math.max(0.08, calculateDistance(leg.knee, leg.ankle));
  const ankleRef = isLandmarkReliable(leg.heel, 0.5) ? leg.heel : leg.ankle;
  const hasToe = isLandmarkReliable(leg.footIndex, 0.5);
  const currentLiftMetric = hasToe ? (leg.footIndex.y - ankleRef.y) / shinLen : -ankleRef.y / shinLen;

  let baseMetric = state.baseLiftMetric ?? currentLiftMetric;
  if ((state.stage || 'START_POSITION') === 'START_POSITION' && currentLiftMetric <= baseMetric + 0.025) {
    baseMetric = 0.8 * baseMetric + 0.2 * currentLiftMetric;
  }

  const liftPct = Math.max(0, Math.round((currentLiftMetric - baseMetric) * 100));

  const shoulderMidCalf = isLandmarkReliable(leg.shoulder, 0.45) ? leg.shoulder : null;
  const trunkLeanCalf = shoulderMidCalf ? calculateVerticalAngle(shoulderMidCalf, leg.hip) : 0;

  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (kneeAngle < 150) {
    rawWarning = 'warn_keep_knees_straight';
    rawScore -= 22;
    rawCorrect = false;
    rawErrorJoints = [leg.kneeIdx, leg.ankleIdx];
  } else if (trunkLeanCalf > 16) {
    rawWarning = 'warn_torso_upright';
    rawScore -= 16;
    rawCorrect = false;
    rawErrorJoints = [leg.shoulderIdx, leg.hipIdx];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: liftPct,
    direction: 'increasing',
    startThreshold: 3,
    enterMoveThreshold: 5,
    bottomThreshold: Math.round((th.liftRatio || 0.085) * 100),
    returnThreshold: 3,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_full_rom',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
      baseLiftMetric: baseMetric,
    },
  });

  return buildResult(sm, temporal, liftPct, kneeAngle, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: liftPct, knee: kneeAngle });
}

// 14. GLUTE BRIDGE
function analyzeGluteBridge(lm, state, th) {
  const leg = getBestLegLandmarks(lm);
  const torsoTilt = isLandmarkReliable(leg.shoulder, 0.45) ? calculateVerticalAngle(leg.shoulder, leg.hip) : 90;
  if (torsoTilt < 38) {
    return unreadyResult(state, 'warn_adjust_camera');
  }
  const hipAngle = calculateAngle(leg.shoulder, leg.hip, leg.knee);
  const kneeAngle = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const signedHipOffset = getSignedVerticalOffset(leg.shoulder, leg.knee, leg.hip);
  const torsoLen = isLandmarkReliable(leg.shoulder, 0.45) ? Math.max(0.12, calculateDistance(leg.shoulder, leg.hip)) : 0.25;

  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (signedHipOffset < -0.10) {
    rawWarning = 'warn_pushup_hips_high';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [leg.hipIdx, leg.shoulderIdx];
  } else if (kneeAngle > 135) {
    rawWarning = 'warn_bend_knees_bridge';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [leg.kneeIdx, leg.ankleIdx];
  } else if (
    isLandmarkReliable(lm[LM.LEFT_HIP], 0.6) &&
    isLandmarkReliable(lm[LM.RIGHT_HIP], 0.6) &&
    Math.abs(lm[LM.LEFT_HIP].y - lm[LM.RIGHT_HIP].y) > torsoLen * 0.16
  ) {
    rawWarning = 'warn_squat_uneven';
    rawScore -= 16;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_HIP, LM.RIGHT_HIP];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: hipAngle,
    direction: 'increasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_full_rom',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
  });

  return buildResult(sm, temporal, hipAngle, hipAngle, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: hipAngle, hip: hipAngle });
}

// 15. LEG RAISE
function analyzeLegRaise(lm, state, th) {
  const leg = getBestLegLandmarks(lm);
  const torsoTilt = isLandmarkReliable(leg.shoulder, 0.45) ? calculateVerticalAngle(leg.shoulder, leg.hip) : 90;
  if (torsoTilt < 40) {
    return unreadyResult(state, 'warn_adjust_camera');
  }
  const fullLegAngle = calculateAngle(leg.shoulder, leg.hip, leg.ankle);
  const thighAngle = calculateAngle(leg.shoulder, leg.hip, leg.knee);
  const legAngle = Math.min(fullLegAngle, thighAngle);
  const kneeAngle = calculateAngle(leg.hip, leg.knee, leg.ankle);

  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (kneeAngle < 138) {
    rawWarning = 'warn_keep_knees_straight';
    rawScore -= 22;
    rawCorrect = false;
    rawErrorJoints = [leg.kneeIdx, leg.ankleIdx];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: legAngle,
    direction: 'decreasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_full_rom',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
  });

  return buildResult(sm, temporal, legAngle, legAngle, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: legAngle, hip: legAngle, knee: kneeAngle });
}

// 16. WALL SIT
function analyzeWallSit(lm, state, th) {
  const leg = getBestLegLandmarks(lm);
  const kneeAngle = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const trunkLean = isLandmarkReliable(leg.shoulder, 0.45) ? calculateVerticalAngle(leg.shoulder, leg.hip) : 0;

  let rawScore = 98;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (kneeAngle > th.maxKnee) {
    rawWarning = 'warn_squat_go_deeper';
    rawScore -= 24;
    rawCorrect = false;
    rawErrorJoints = [leg.kneeIdx, leg.hipIdx];
  } else if (kneeAngle < th.minKnee) {
    rawWarning = 'warn_squat_deep';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [leg.kneeIdx];
  } else if (trunkLean > 20) {
    rawWarning = 'warn_torso_upright';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [leg.shoulderIdx, leg.hipIdx];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const now = typeof state._nowMs === 'number' ? state._nowMs : (performance.now ? performance.now() : Date.now());
  const dt = state.lastTickMs ? Math.min(1000, Math.max(0, now - state.lastTickMs)) : 0;
  const holdInterval = th.holdIntervalMs || 5000;
  const invalidHoldInterval = Math.min(3000, holdInterval);
  let validHoldMs = (state.validHoldMs || 0) + (temporal.confirmedCorrect ? dt : 0);
  let invalidHoldMs = (state.invalidHoldMs || 0) + (!temporal.confirmedCorrect ? dt : 0);
  let repCompleted = false;
  let repValid = false;
  let repOutcome = null;
  if (validHoldMs >= holdInterval && temporal.confirmedCorrect) {
    repCompleted = true;
    repValid = true;
    repOutcome = 'CORRECT';
    validHoldMs -= holdInterval;
  } else if (invalidHoldMs >= invalidHoldInterval && !temporal.confirmedCorrect) {
    repCompleted = true;
    repValid = false;
    repOutcome = 'INCORRECT';
    invalidHoldMs -= invalidHoldInterval;
  }

  return {
    newState: {
      stage: temporal.confirmedCorrect ? 'HOLD' : 'ADJUST',
      lastTickMs: now,
      validHoldMs,
      invalidHoldMs,
      lastAngle: kneeAngle,
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
    phase: temporal.confirmedCorrect ? 'HOLD' : 'ADJUST',
    repCompleted,
    repValid,
    repOutcome,
    errorJoints: temporal.confirmedErrorJoints,
    mainAngle: kneeAngle,
    hipAngle: 180 - trunkLean,
    angles: { main: kneeAngle, knee: kneeAngle, hip: 180 - trunkLean },
    formScore: Math.max(35, temporal.confirmedCorrect ? rawScore : Math.min(rawScore, 68)),
    statusLabel: temporal.confirmedCorrect ? 'correct_form' : 'incorrect_form',
    warningKey: temporal.confirmedWarningKey || 'correct_form',
    statusLevel: temporal.confirmedCorrect ? 'green' : 'red',
    isFormCorrect: temporal.confirmedCorrect,
  };
}

// 17. PLANK
function analyzePlank(lm, state, th) {
  const arm = getBestArmLandmarks(lm);
  const lowerRef = isLandmarkReliable(arm.ankle, 0.40) ? arm.ankle : (isLandmarkReliable(arm.knee, 0.40) ? arm.knee : null);
  const lowerRefIdx = isLandmarkReliable(arm.ankle, 0.40) ? arm.ankleIdx : arm.kneeIdx;

  if (!isLandmarkReliable(arm.hip, 0.45) || !lowerRef) {
    return unreadyResult(state, 'warn_adjust_camera');
  }

  const torsoTilt = calculateVerticalAngle(arm.shoulder, arm.hip);
  if (torsoTilt < 42) {
    return unreadyResult(state, 'warn_adjust_camera');
  }

  const bodyAngle = calculateAngle(arm.shoulder, arm.hip, lowerRef);
  const signedHipOffset = getSignedVerticalOffset(arm.shoulder, lowerRef, arm.hip);
  const torsoLenPlank = Math.max(0.14, calculateDistance(arm.shoulder, arm.hip));

  let rawScore = 98;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (signedHipOffset > (th.maxHipOffset || 0.048) || (bodyAngle < (th.minBodyAngle || 162) && signedHipOffset >= 0)) {
    rawWarning = 'warn_plank_sagging';
    rawScore -= 28;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_HIP, LM.RIGHT_HIP, arm.shoulderIdx, lowerRefIdx];
  } else if (signedHipOffset < -(th.maxHipOffset || 0.048) || (bodyAngle < (th.minBodyAngle || 162) && signedHipOffset < 0)) {
    rawWarning = 'warn_pushup_hips_high';
    rawScore -= 24;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_HIP, LM.RIGHT_HIP, arm.shoulderIdx, lowerRefIdx];
  } else if (isLandmarkReliable(arm.elbow, 0.5) && Math.abs(arm.shoulder.x - arm.elbow.x) > torsoLenPlank * 0.58) {
    rawWarning = 'warn_plank_arms';
    rawScore -= 16;
    rawCorrect = false;
    rawErrorJoints = [arm.shoulderIdx, arm.elbowIdx];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const statusLevel = temporal.confirmedCorrect ? (temporal.pendingWarningKey || bodyAngle < 167 ? 'yellow' : 'green') : 'red';

  const now = typeof state._nowMs === 'number' ? state._nowMs : (performance.now ? performance.now() : Date.now());
  const dt = state.lastTickMs ? Math.min(1000, Math.max(0, now - state.lastTickMs)) : 0;
  const holdInterval = th.holdIntervalMs || 5000;
  const invalidHoldInterval = Math.min(3000, holdInterval);
  let validHoldMs = (state.validHoldMs || 0) + (temporal.confirmedCorrect ? dt : 0);
  let invalidHoldMs = (state.invalidHoldMs || 0) + (!temporal.confirmedCorrect ? dt : 0);
  let repCompleted = false;
  let repValid = false;
  let repOutcome = null;
  if (validHoldMs >= holdInterval && temporal.confirmedCorrect) {
    repCompleted = true;
    repValid = true;
    repOutcome = 'CORRECT';
    validHoldMs -= holdInterval;
  } else if (invalidHoldMs >= invalidHoldInterval && !temporal.confirmedCorrect) {
    repCompleted = true;
    repValid = false;
    repOutcome = 'INCORRECT';
    invalidHoldMs -= invalidHoldInterval;
  }

  return {
    newState: {
      stage: temporal.confirmedCorrect ? 'HOLD' : 'ADJUST',
      lastTickMs: now,
      validHoldMs,
      invalidHoldMs,
      lastAngle: bodyAngle,
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
    phase: temporal.confirmedCorrect ? 'HOLD' : 'ADJUST',
    repCompleted,
    repValid,
    repOutcome,
    errorJoints: temporal.confirmedErrorJoints,
    mainAngle: bodyAngle,
    hipAngle: bodyAngle,
    angles: { main: bodyAngle, hip: bodyAngle },
    formScore: Math.max(35, temporal.confirmedCorrect ? rawScore : Math.min(rawScore, 68)),
    statusLabel: temporal.confirmedCorrect ? (statusLevel === 'yellow' ? 'adjust_position' : 'correct_form') : 'incorrect_form',
    warningKey: temporal.confirmedWarningKey || 'correct_form',
    statusLevel,
    isFormCorrect: temporal.confirmedCorrect,
  };
}

// 18. CRUNCH
function analyzeCrunch(lm, state, th) {
  const leg = getBestLegLandmarks(lm);
  const kneeAngle = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const trunkAngle = calculateAngle(leg.shoulder, leg.hip, leg.knee);
  const thighTilt = calculateVerticalAngle(leg.knee, leg.hip);
  if (kneeAngle > 152 && thighTilt < 25) {
    return unreadyResult(state, 'warn_adjust_camera');
  }

  let baseHipY = state.baseHipY ?? leg.hip.y;
  if ((state.stage || 'START_POSITION') === 'START_POSITION' && trunkAngle >= th.start) {
    baseHipY = 0.8 * baseHipY + 0.2 * leg.hip.y;
  }
  const torsoLen = Math.max(0.12, calculateDistance(leg.shoulder, leg.hip));

  let rawScore = 95;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (baseHipY - leg.hip.y > torsoLen * 0.25) {
    rawWarning = 'warn_keep_hips_on_mat';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [leg.hipIdx];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: trunkAngle,
    direction: 'decreasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_full_rom',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
      baseHipY,
    },
  });

  return buildResult(sm, temporal, trunkAngle, trunkAngle, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: trunkAngle, hip: trunkAngle });
}

// 19. SIT-UP
function analyzeSitup(lm, state, th) {
  const leg = getBestLegLandmarks(lm);
  const trunkAngle = calculateAngle(leg.shoulder, leg.hip, leg.knee);
  const kneeAngle = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const thighTilt = calculateVerticalAngle(leg.knee, leg.hip);
  if (kneeAngle > 152 && thighTilt < 25) {
    return unreadyResult(state, 'warn_adjust_camera');
  }

  let baseAnkleY = state.baseAnkleY ?? leg.ankle.y;
  if ((state.stage || 'START_POSITION') === 'START_POSITION' && trunkAngle >= th.start) {
    baseAnkleY = 0.8 * baseAnkleY + 0.2 * leg.ankle.y;
  }
  const shinLen = Math.max(0.08, calculateDistance(leg.knee, leg.ankle));

  let rawScore = 95;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (baseAnkleY - leg.ankle.y > shinLen * 0.28) {
    rawWarning = 'warn_squat_heels';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [leg.ankleIdx];
  } else if (kneeAngle > 145) {
    rawWarning = 'warn_adjust_camera';
    rawScore -= 14;
    rawCorrect = false;
    rawErrorJoints = [leg.kneeIdx];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: trunkAngle,
    direction: 'decreasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_full_rom',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
      baseAnkleY,
    },
  });

  return buildResult(sm, temporal, trunkAngle, trunkAngle, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: trunkAngle, hip: trunkAngle });
}

// Helper for alternating left/right cycle exercises with neutral reset & form validation
function runAlternatingCycle({
  leftActive,
  rightActive,
  isNeutral,
  temporal,
  state,
  minRepMs,
  metric,
  hipAngle,
  rawScore,
  angles,
}) {
  const now = typeof state._nowMs === 'number' ? state._nowMs : (performance.now ? performance.now() : Date.now());
  let lastSide = state.lastSide || null;
  let sameSideCleared = state.sameSideCleared !== undefined ? Boolean(state.sameSideCleared) : true;
  let lastRepTime = state.lastRepTime || 0;
  let badMoveFrames = !temporal.confirmedCorrect && !isNeutral ? (state.badMoveFrames || 0) + 1 : 0;
  let repCompleted = false;
  let repValid = false;
  let phase = 'START_POSITION';

  if (isNeutral) {
    sameSideCleared = true;
    phase = 'START_POSITION';
    badMoveFrames = 0;
  }

  const cooldownCleared = lastRepTime <= 0 || now - lastRepTime >= minRepMs;
  const invalidDebounceCleared = lastRepTime <= 0 || now - lastRepTime >= Math.min(280, minRepMs * 0.45);
  const altFormOk = temporal.confirmedCorrect && temporal.rawIsCorrect;
  const sideReadyL = leftActive && (lastSide !== 'LEFT' || sameSideCleared);
  const sideReadyR = rightActive && (lastSide !== 'RIGHT' || sameSideCleared);
  const canCountLeft = sideReadyL && (altFormOk ? cooldownCleared : invalidDebounceCleared);
  const canCountRight = sideReadyR && (altFormOk ? cooldownCleared : invalidDebounceCleared);

  if (canCountLeft) {
    repCompleted = true;
    repValid = altFormOk;
    lastSide = 'LEFT';
    sameSideCleared = false;
    lastRepTime = now;
    badMoveFrames = 0;
    phase = repValid ? 'VALID_REP' : 'INVALID_REP';
  } else if (canCountRight) {
    repCompleted = true;
    repValid = altFormOk;
    lastSide = 'RIGHT';
    sameSideCleared = false;
    lastRepTime = now;
    badMoveFrames = 0;
    phase = repValid ? 'VALID_REP' : 'INVALID_REP';
  } else if (!temporal.confirmedCorrect && badMoveFrames >= 8 && cooldownCleared) {
    repCompleted = true;
    repValid = false;
    lastRepTime = now;
    badMoveFrames = 0;
    phase = 'INVALID_REP';
  } else if (leftActive || rightActive) {
    phase = 'PEAK_ROM';
  }

  const effectiveWarning =
    repCompleted && !repValid
      ? temporal.confirmedWarningKey || temporal.rawWarningKey || 'incorrect_form'
      : temporal.confirmedWarningKey || 'correct_form';
  const effectiveCorrect = repCompleted ? repValid : temporal.confirmedCorrect;
  const effectiveJoints = effectiveCorrect
    ? []
    : temporal.confirmedErrorJoints.length
    ? temporal.confirmedErrorJoints
    : temporal.rawErrorJoints || [];

  return {
    newState: {
      stage: lastSide || 'START_POSITION',
      lastSide,
      sameSideCleared,
      lastRepTime,
      badMoveFrames,
      lastAngle: metric,
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
    phase,
    repCompleted,
    repValid,
    repOutcome: repCompleted ? (repValid ? 'CORRECT' : 'INCORRECT') : null,
    errorJoints: effectiveJoints,
    mainAngle: metric,
    hipAngle,
    angles,
    formScore: Math.max(45, effectiveCorrect ? rawScore : Math.min(rawScore, 68)),
    statusLabel: effectiveCorrect ? 'correct_form' : 'incorrect_form',
    warningKey: effectiveWarning,
    statusLevel: effectiveCorrect ? 'green' : 'red',
    isFormCorrect: effectiveCorrect,
  };
}

// 20. BICYCLE CRUNCH
function analyzeBicycleCrunch(lm, state, th) {
  const shoulderMid = calculateMidpoint(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]);
  const hipMid = calculateMidpoint(lm[LM.LEFT_HIP], lm[LM.RIGHT_HIP]);
  const torsoLen = Math.max(0.12, calculateDistance(shoulderMid, hipMid));
  const trunkLean = calculateVerticalAngle(shoulderMid, hipMid);

  const leftElbowRightKnee = calculateDistance(lm[LM.LEFT_ELBOW], lm[LM.RIGHT_KNEE]) / torsoLen;
  const rightElbowLeftKnee = calculateDistance(lm[LM.RIGHT_ELBOW], lm[LM.LEFT_KNEE]) / torsoLen;
  const minCrossDist = Math.min(leftElbowRightKnee, rightElbowLeftKnee);
  const crossMetric = Math.round(minCrossDist * 100);

  let rawScore = 95;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (trunkLean < 22) {
    rawWarning = 'warn_lean_back_twist';
    rawScore -= 24;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const isLeftCross = leftElbowRightKnee <= th.touchRatio && leftElbowRightKnee < rightElbowLeftKnee;
  const isRightCross = rightElbowLeftKnee <= th.touchRatio && rightElbowLeftKnee < leftElbowRightKnee;
  const isNeutral = minCrossDist > (th.neutralRatio || 0.82);

  return runAlternatingCycle({
    leftActive: isLeftCross,
    rightActive: isRightCross,
    isNeutral,
    temporal,
    state,
    minRepMs: th.minRepMs,
    metric: crossMetric,
    hipAngle: 180 - trunkLean,
    rawScore,
    angles: { main: crossMetric, hip: 180 - trunkLean },
  });
}

// 21. MOUNTAIN CLIMBER
function analyzeMountainClimber(lm, state, th) {
  const arm = getBestArmLandmarks(lm);
  const hip = isLandmarkReliable(lm[LM.LEFT_HIP], 0.45) ? lm[LM.LEFT_HIP] : lm[LM.RIGHT_HIP];
  const shoulder = isLandmarkReliable(lm[LM.LEFT_SHOULDER], 0.45) ? lm[LM.LEFT_SHOULDER] : lm[LM.RIGHT_SHOULDER];
  const ankle = isLandmarkReliable(lm[LM.LEFT_ANKLE], 0.4) ? lm[LM.LEFT_ANKLE] : lm[LM.RIGHT_ANKLE];
  const torsoTilt = calculateVerticalAngle(shoulder, hip);
  if (torsoTilt < 42) {
    return unreadyResult(state, 'warn_adjust_camera');
  }
  const torsoLen = Math.max(0.12, calculateDistance(shoulder, hip));

  const distL = isLandmarkReliable(lm[LM.LEFT_KNEE], 0.4) ? calculateDistance(shoulder, lm[LM.LEFT_KNEE]) / torsoLen : 2.0;
  const distR = isLandmarkReliable(lm[LM.RIGHT_KNEE], 0.4) ? calculateDistance(shoulder, lm[LM.RIGHT_KNEE]) / torsoLen : 2.0;

  let rawScore = 95;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (isLandmarkReliable(ankle, 0.4)) {
    const signedHipOffset = getSignedVerticalOffset(arm.shoulder, ankle, hip);
    if (signedHipOffset < -0.075) {
      rawWarning = 'warn_pushup_hips_high';
      rawScore -= 22;
      rawCorrect = false;
      rawErrorJoints = [LM.LEFT_HIP, LM.RIGHT_HIP];
    } else if (signedHipOffset > 0.075) {
      rawWarning = 'warn_plank_sagging';
      rawScore -= 24;
      rawCorrect = false;
      rawErrorJoints = [LM.LEFT_HIP, LM.RIGHT_HIP];
    }
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const driveThresh = 1.15 - (th.driveRatio || 0.45);
  const leftActive = distL < driveThresh && distR > driveThresh + 0.12;
  const rightActive = distR < driveThresh && distL > driveThresh + 0.12;
  const isNeutral = distL > driveThresh + 0.15 && distR > driveThresh + 0.15;
  const metric = Math.round(Math.min(distL, distR) * 100);

  return runAlternatingCycle({
    leftActive,
    rightActive,
    isNeutral,
    temporal,
    state,
    minRepMs: th.minRepMs,
    metric,
    hipAngle: 170,
    rawScore,
    angles: { main: metric },
  });
}

// 22. RUSSIAN TWIST
function analyzeRussianTwist(lm, state, th) {
  const shoulderMid = calculateMidpoint(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]);
  const hipMid = calculateMidpoint(lm[LM.LEFT_HIP], lm[LM.RIGHT_HIP]);
  const wristMid = calculateMidpoint(lm[LM.LEFT_WRIST], lm[LM.RIGHT_WRIST]);
  const shoulderWidth = Math.max(0.08, calculateDistance(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]));
  const trunkLean = calculateVerticalAngle(shoulderMid, hipMid);

  let rawScore = 95;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (trunkLean < 16) {
    rawWarning = 'warn_lean_back_twist';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP];
  } else if (calculateDistance(lm[LM.LEFT_WRIST], lm[LM.RIGHT_WRIST]) > shoulderWidth * 1.55) {
    rawWarning = 'warn_complete_movement';
    rawScore -= 15;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_WRIST, LM.RIGHT_WRIST];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const twistOffset = (wristMid.x - hipMid.x) / shoulderWidth;
  const metric = Math.round(twistOffset * 100);

  return runAlternatingCycle({
    leftActive: twistOffset <= -th.twistOffsetRatio,
    rightActive: twistOffset >= th.twistOffsetRatio,
    isNeutral: Math.abs(twistOffset) <= (th.neutralOffsetRatio || 0.14),
    temporal,
    state,
    minRepMs: th.minRepMs,
    metric: Math.abs(metric),
    hipAngle: 180 - trunkLean,
    rawScore,
    angles: { main: Math.abs(metric), hip: 180 - trunkLean },
  });
}

// 23. JUMPING JACK
function analyzeJumpingJack(lm, state, th) {
  const leftElev = calculateAngle(lm[LM.LEFT_HIP], lm[LM.LEFT_SHOULDER], lm[LM.LEFT_WRIST]);
  const rightElev = calculateAngle(lm[LM.RIGHT_HIP], lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_WRIST]);
  const avgElev = Math.round((leftElev + rightElev) / 2);

  const shoulderWidth = Math.max(0.08, calculateDistance(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]));
  const ankleWidth = calculateDistance(lm[LM.LEFT_ANKLE], lm[LM.RIGHT_ANKLE]);
  const legSpreadRatio = ankleWidth / shoulderWidth;

  const leftElbJack = isLandmarkReliable(lm[LM.LEFT_ELBOW], 0.5)
    ? calculateAngle(lm[LM.LEFT_SHOULDER], lm[LM.LEFT_ELBOW], lm[LM.LEFT_WRIST])
    : 170;
  const rightElbJack = isLandmarkReliable(lm[LM.RIGHT_ELBOW], 0.5)
    ? calculateAngle(lm[LM.RIGHT_SHOULDER], lm[LM.RIGHT_ELBOW], lm[LM.RIGHT_WRIST])
    : 170;

  let rawScore = 97;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (avgElev > 105 && legSpreadRatio < (th.minLegSpreadRatio || 1.35)) {
    rawWarning = 'warn_jack_legs';
    rawScore -= 24;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_ANKLE, LM.RIGHT_ANKLE, LM.LEFT_KNEE, LM.RIGHT_KNEE];
  } else if (avgElev <= (th.return || 48) && legSpreadRatio > (th.maxStartLegSpreadRatio || 1.25) && (state.stage === 'CONCENTRIC_PHASE' || state.stage === 'PEAK_ROM')) {
    rawWarning = 'warn_complete_movement';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_ANKLE, LM.RIGHT_ANKLE];
  } else if (avgElev > 95 && Math.min(leftElbJack, rightElbJack) < 95) {
    rawWarning = 'warn_bicep_extend';
    rawScore -= 16;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_ELBOW, LM.RIGHT_ELBOW];
  } else if (Math.abs(leftElev - rightElev) > 32) {
    rawWarning = 'warn_shoulder_symmetry';
    rawScore -= 18;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_WRIST, LM.RIGHT_WRIST];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: avgElev,
    direction: 'increasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_raise_arms_higher',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
  });

  return buildResult(sm, temporal, avgElev, Math.round(legSpreadRatio * 100), rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: avgElev, shoulder: avgElev });
}

// 24 & 25. HIGH KNEES & MARCHING IN PLACE
function analyzeKneeLiftCardio(lm, state, th) {
  const shoulderMid = calculateMidpoint(lm[LM.LEFT_SHOULDER], lm[LM.RIGHT_SHOULDER]);
  const hipMid = calculateMidpoint(lm[LM.LEFT_HIP], lm[LM.RIGHT_HIP]);
  const torsoLen = Math.max(0.12, calculateDistance(shoulderMid, hipMid));
  const trunkLean = calculateVerticalAngle(shoulderMid, hipMid);

  const leftDropRatio = (lm[LM.LEFT_KNEE].y - lm[LM.LEFT_HIP].y) / torsoLen;
  const rightDropRatio = (lm[LM.RIGHT_KNEE].y - lm[LM.RIGHT_HIP].y) / torsoLen;

  let rawScore = 96;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (trunkLean > 18) {
    rawWarning = 'warn_torso_upright';
    rawScore -= 20;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP];
  } else if (Math.abs(lm[LM.LEFT_HIP].y - lm[LM.RIGHT_HIP].y) / torsoLen > 0.22) {
    rawWarning = 'warn_squat_uneven';
    rawScore -= 16;
    rawCorrect = false;
    rawErrorJoints = [LM.LEFT_HIP, LM.RIGHT_HIP];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const leftActive = leftDropRatio <= th.kneeLiftThreshold && rightDropRatio > leftDropRatio + 0.16;
  const rightActive = rightDropRatio <= th.kneeLiftThreshold && leftDropRatio > rightDropRatio + 0.16;
  const neutralThresh = th.neutralKneeDrop || th.kneeLiftThreshold + 0.18;
  const isNeutral = leftDropRatio >= neutralThresh && rightDropRatio >= neutralThresh;
  const metric = Math.round(Math.min(leftDropRatio, rightDropRatio) * 100);

  return runAlternatingCycle({
    leftActive,
    rightActive,
    isNeutral,
    temporal,
    state,
    minRepMs: th.minRepMs,
    metric,
    hipAngle: 180 - trunkLean,
    rawScore,
    angles: { main: metric, hip: 180 - trunkLean },
  });
}

function analyzeHighKnees(lm, state, th) {
  return analyzeKneeLiftCardio(lm, state, th);
}

function analyzeMarchingInPlace(lm, state, th) {
  return analyzeKneeLiftCardio(lm, state, th);
}

// 26. BURPEE
function analyzeBurpee(lm, state, th) {
  const leg = getBestLegLandmarks(lm);
  const arm = getBestArmLandmarks(lm);
  const trunkVert = calculateVerticalAngle(leg.shoulder, leg.hip);
  const bodyAngle = calculateAngle(leg.shoulder, leg.hip, leg.ankle);
  const kneeAngle = calculateAngle(leg.hip, leg.knee, leg.ankle);
  const handsNearOrBelowHips = arm.wrist.y >= leg.hip.y - 0.04;

  let rawScore = 94;
  let rawWarning = '';
  let rawCorrect = true;
  let rawErrorJoints = [];

  if (trunkVert > 42 && bodyAngle < 145) {
    rawWarning = 'warn_plank_sagging';
    rawScore -= 22;
    rawCorrect = false;
    rawErrorJoints = [leg.hipIdx, leg.shoulderIdx, leg.ankleIdx];
  } else if (trunkVert > 55 && !handsNearOrBelowHips && kneeAngle > 142) {
    rawWarning = 'warn_full_rom';
    rawScore -= 22;
    rawCorrect = false;
    rawErrorJoints = [leg.hipIdx, leg.kneeIdx, leg.shoulderIdx];
  }

  const temporal = updateTemporalPosture(state, rawCorrect, rawWarning, rawErrorJoints, 2);
  const sm = runRepStateMachine({
    angle: trunkVert,
    direction: 'increasing',
    startThreshold: th.start,
    enterMoveThreshold: th.enterMove,
    bottomThreshold: th.bottom,
    returnThreshold: th.return,
    formCheck: {
      isCorrect: temporal.confirmedCorrect,
      warningKey: temporal.confirmedWarningKey,
      errorJoints: temporal.confirmedErrorJoints,
      rawIsCorrect: temporal.rawIsCorrect,
      rawWarningKey: temporal.rawWarningKey,
      rawErrorJoints: temporal.rawErrorJoints,
      partialDownKey: 'warn_full_rom',
      partialUpKey: 'warn_complete_movement',
    },
    state,
    minRepMs: th.minRepMs,
    extraState: {
      postureWindow: temporal.postureWindow,
      violationStreaks: temporal.violationStreaks,
      anyErrorStreak: temporal.anyErrorStreak,
    },
  });

  return buildResult(sm, temporal, trunkVert, 180 - trunkVert, rawScore, temporal.confirmedCorrect ? 'green' : 'red', { main: trunkVert, hip: 180 - trunkVert });
}

function buildResult(sm, temporal, mainAngle, hipAngle, rawScore, statusLevel, angles) {
  const finalWarning = sm.overrideWarning || temporal.confirmedWarningKey || 'correct_form';
  const finalCorrect = sm.repCompleted ? sm.repValid : temporal.confirmedCorrect;
  const finalErrorJoints = sm.overrideErrorJoints || temporal.confirmedErrorJoints;
  const finalLevel = sm.repCompleted && !sm.repValid ? 'red' : statusLevel;

  return {
    newState: sm.newState,
    phase: sm.phaseOut,
    repCompleted: sm.repCompleted,
    repValid: sm.repValid,
    repOutcome: sm.repOutcome,
    repDurationMs: sm.repDurationMs || 0,
    repErrors: sm.repErrors || [],
    errorJoints: finalErrorJoints,
    mainAngle,
    hipAngle,
    angles,
    formScore: Math.max(35, temporal.confirmedCorrect ? rawScore : Math.min(rawScore, 68)),
    statusLabel: finalCorrect ? (finalLevel === 'yellow' ? 'adjust_position' : 'correct_form') : 'incorrect_form',
    warningKey: finalWarning,
    statusLevel: finalLevel,
    isFormCorrect: finalCorrect,
  };
}

function unreadyResult(state, key) {
  const unreadyFrames = (state.unreadyFrames || 0) + 1;
  // Preserve in-progress rep state across temporary occlusion/unready frames; reset after prolonged loss (8+ frames)
  const resetState =
    unreadyFrames >= 8
      ? {
          stage: 'START_POSITION',
          armed: true,
          reachedBottom: false,
          hadFormErrorInRep: false,
          errorFramesInRep: 0,
          rawErrorFramesInRep: 0,
          totalMoveFrames: 0,
          reverseToBottomFrames: 0,
          repErrors: [],
          repErrorCounts: {},
          repErrorJoints: [],
          lastRepTime: state.lastRepTime || 0,
          lastAngle: state.lastAngle || 0,
          unreadyFrames,
        }
      : { ...state, unreadyFrames };

  return {
    newState: resetState,
    phase: 'ADJUST',
    repCompleted: false,
    repValid: false,
    repOutcome: null,
    errorJoints: [],
    mainAngle: state.lastAngle || 0,
    hipAngle: 0,
    angles: { main: state.lastAngle || 0, hip: 0 },
    formScore: 65,
    statusLabel: key,
    warningKey: key,
    statusLevel: 'yellow',
    isFormCorrect: false,
  };
}
