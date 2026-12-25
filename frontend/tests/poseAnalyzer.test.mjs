import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANDMARKS,
  ALL_SUPPORTED_EXERCISES,
  analyzePose,
  smoothLandmarksAdaptive,
  calculateLandmarkConfidence,
  checkPositionReadiness,
  validateExerciseLandmarks,
  getCameraViewCompatibility,
} from '../src/utils/poseAnalyzer.js';

function makeBaseLandmarks(scale = 1.0) {
  const arr = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }));
  const s = (dx, dy) => ({ x: 0.5 + dx * scale, y: 0.5 + dy * scale, z: 0, visibility: 0.98 });
  arr[LANDMARKS.NOSE] = s(0, -0.35);
  arr[LANDMARKS.LEFT_SHOULDER] = s(-0.08, -0.22);
  arr[LANDMARKS.RIGHT_SHOULDER] = s(0.08, -0.22);
  arr[LANDMARKS.LEFT_ELBOW] = s(-0.12, -0.08);
  arr[LANDMARKS.RIGHT_ELBOW] = s(0.12, -0.08);
  arr[LANDMARKS.LEFT_WRIST] = s(-0.12, 0.06);
  arr[LANDMARKS.RIGHT_WRIST] = s(0.12, 0.06);
  arr[LANDMARKS.LEFT_HIP] = s(-0.06, 0.05);
  arr[LANDMARKS.RIGHT_HIP] = s(0.06, 0.05);
  arr[LANDMARKS.LEFT_KNEE] = s(-0.06, 0.24);
  arr[LANDMARKS.RIGHT_KNEE] = s(0.06, 0.24);
  arr[LANDMARKS.LEFT_ANKLE] = s(-0.06, 0.42);
  arr[LANDMARKS.RIGHT_ANKLE] = s(0.06, 0.42);
  arr[LANDMARKS.LEFT_HEEL] = s(-0.06, 0.44);
  arr[LANDMARKS.RIGHT_HEEL] = s(0.06, 0.44);
  arr[LANDMARKS.LEFT_FOOT_INDEX] = s(-0.06, 0.44);
  arr[LANDMARKS.RIGHT_FOOT_INDEX] = s(0.06, 0.44);
  return arr;
}

function setPointsFromAngle(lm, aIdx, bIdx, cIdx, angleDeg, lenAB = 0.16, lenBC = 0.16, baseDir = 0) {
  const b = lm[bIdx];
  lm[aIdx] = { ...lm[aIdx], x: b.x + Math.cos(baseDir) * lenAB, y: b.y + Math.sin(baseDir) * lenAB, visibility: 0.98 };
  const radC = baseDir + (angleDeg * Math.PI) / 180;
  lm[cIdx] = { ...lm[cIdx], x: b.x + Math.cos(radC) * lenBC, y: b.y + Math.sin(radC) * lenBC, visibility: 0.98 };
}

function makePushupFrame(elbowAngleDeg, hipOffsetY = 0, scale = 1.0, side = 'left') {
  const lm = makeBaseLandmarks(scale);
  const shIdx = side === 'left' ? LANDMARKS.LEFT_SHOULDER : LANDMARKS.RIGHT_SHOULDER;
  const elIdx = side === 'left' ? LANDMARKS.LEFT_ELBOW : LANDMARKS.RIGHT_ELBOW;
  const wrIdx = side === 'left' ? LANDMARKS.LEFT_WRIST : LANDMARKS.RIGHT_WRIST;
  const hipIdx = side === 'left' ? LANDMARKS.LEFT_HIP : LANDMARKS.RIGHT_HIP;
  const ankIdx = side === 'left' ? LANDMARKS.LEFT_ANKLE : LANDMARKS.RIGHT_ANKLE;
  const opp = side === 'left'
    ? [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_ELBOW, LANDMARKS.RIGHT_WRIST, LANDMARKS.RIGHT_HIP, LANDMARKS.RIGHT_ANKLE]
    : [LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_ELBOW, LANDMARKS.LEFT_WRIST, LANDMARKS.LEFT_HIP, LANDMARKS.LEFT_ANKLE];
  opp.forEach((i) => (lm[i].visibility = 0.1));
  lm[elIdx] = { x: 0.42, y: 0.61, z: 0, visibility: 0.97 };
  setPointsFromAngle(lm, shIdx, elIdx, wrIdx, elbowAngleDeg, 0.12 * scale, 0.12 * scale, -Math.PI * 0.75);
  const sh = lm[shIdx];
  lm[hipIdx] = { x: sh.x + 0.22 * scale, y: sh.y + hipOffsetY * scale, z: 0, visibility: 0.96 };
  lm[ankIdx] = { x: sh.x + 0.44 * scale, y: sh.y, z: 0, visibility: 0.95 };
  return lm;
}

function makeSquatFrame(kneeAngleDeg, { trunkForwardShiftX = 0.03, scale = 1.0, kneeValgus = false, heelLift = 0 } = {}) {
  const lm = makeBaseLandmarks(scale);
  lm[LANDMARKS.LEFT_KNEE] = { x: 0.44, y: 0.70, z: 0, visibility: 0.98 };
  setPointsFromAngle(lm, LANDMARKS.LEFT_HIP, LANDMARKS.LEFT_KNEE, LANDMARKS.LEFT_ANKLE, kneeAngleDeg, 0.18 * scale, 0.18 * scale, -Math.PI / 2 - 0.35);
  const hip = lm[LANDMARKS.LEFT_HIP];
  lm[LANDMARKS.LEFT_SHOULDER] = { x: hip.x + trunkForwardShiftX * scale, y: hip.y - 0.22 * scale, z: 0, visibility: 0.98 };
  lm[LANDMARKS.LEFT_HEEL] = { x: lm[LANDMARKS.LEFT_ANKLE].x, y: lm[LANDMARKS.LEFT_ANKLE].y + 0.02 * scale - heelLift * scale, z: 0, visibility: 0.95 };
  lm[LANDMARKS.LEFT_FOOT_INDEX] = { x: lm[LANDMARKS.LEFT_ANKLE].x - 0.03 * scale, y: lm[LANDMARKS.LEFT_ANKLE].y + 0.02 * scale, z: 0, visibility: 0.95 };
  lm[LANDMARKS.RIGHT_HIP] = { ...lm[LANDMARKS.LEFT_HIP], x: lm[LANDMARKS.LEFT_HIP].x + 0.12 * scale };
  lm[LANDMARKS.RIGHT_KNEE] = { ...lm[LANDMARKS.LEFT_KNEE], x: lm[LANDMARKS.LEFT_KNEE].x + (kneeValgus ? 0.04 : 0.12) * scale };
  lm[LANDMARKS.RIGHT_ANKLE] = { ...lm[LANDMARKS.LEFT_ANKLE], x: lm[LANDMARKS.LEFT_ANKLE].x + 0.12 * scale };
  lm[LANDMARKS.RIGHT_SHOULDER] = { ...lm[LANDMARKS.LEFT_SHOULDER], x: lm[LANDMARKS.LEFT_SHOULDER].x + 0.12 * scale };
  lm[LANDMARKS.RIGHT_HEEL] = { ...lm[LANDMARKS.LEFT_HEEL], x: lm[LANDMARKS.RIGHT_ANKLE].x };
  lm[LANDMARKS.RIGHT_FOOT_INDEX] = { ...lm[LANDMARKS.LEFT_FOOT_INDEX], x: lm[LANDMARKS.RIGHT_ANKLE].x };
  return lm;
}

function makeCurlFrame(elbowAngleDeg, { elbowDriftX = 0, trunkSwingX = 0, scale = 1.0 } = {}) {
  const lm = makeBaseLandmarks(scale);
  lm[LANDMARKS.LEFT_HIP] = { x: 0.42, y: 0.60, z: 0, visibility: 0.98 };
  lm[LANDMARKS.LEFT_SHOULDER] = { x: 0.42 + trunkSwingX * scale, y: 0.60 - 0.28 * scale, z: 0, visibility: 0.98 };
  lm[LANDMARKS.LEFT_ELBOW] = { x: lm[LANDMARKS.LEFT_SHOULDER].x + elbowDriftX * scale, y: lm[LANDMARKS.LEFT_SHOULDER].y + 0.15 * scale, z: 0, visibility: 0.98 };
  const sh = lm[LANDMARKS.LEFT_SHOULDER];
  const el = lm[LANDMARKS.LEFT_ELBOW];
  const dirToSh = Math.atan2(sh.y - el.y, sh.x - el.x);
  const wristDir = dirToSh + (elbowAngleDeg * Math.PI) / 180;
  lm[LANDMARKS.LEFT_WRIST] = { x: el.x + Math.cos(wristDir) * 0.14 * scale, y: el.y + Math.sin(wristDir) * 0.14 * scale, z: 0, visibility: 0.98 };
  return lm;
}

function makeShoulderPressFrame(elbowAngleDeg) {
  const lm = makeBaseLandmarks();
  // Side-profile arm: elbow stays below the shoulder and wrist remains overhead.
  [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_ELBOW, LANDMARKS.RIGHT_WRIST, LANDMARKS.RIGHT_HIP].forEach(
    (i) => (lm[i].visibility = 0.1)
  );
  const shoulder = { x: 0.5, y: 0.45, z: 0, visibility: 0.98 };
  const elbow = { x: 0.5, y: 0.30, z: 0, visibility: 0.98 };
  const wristDirection = (90 - elbowAngleDeg) * Math.PI / 180;
  const wrist = {
    x: elbow.x + Math.cos(wristDirection) * 0.20,
    y: elbow.y + Math.sin(wristDirection) * 0.20,
    z: 0,
    visibility: 0.98,
  };
  lm[LANDMARKS.LEFT_SHOULDER] = shoulder;
  lm[LANDMARKS.LEFT_ELBOW] = elbow;
  lm[LANDMARKS.LEFT_WRIST] = wrist;
  lm[LANDMARKS.LEFT_HIP] = { x: 0.5, y: 0.75, z: 0, visibility: 0.98 };
  return lm;
}

function makeArmAngleFrame(angleDeg, elbowAngleDeg = 170) {
  const lm = makeBaseLandmarks();
  setPointsFromAngle(lm, LANDMARKS.LEFT_HIP, LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_ELBOW, angleDeg, 0.24, 0.14, Math.PI / 2);
  setPointsFromAngle(lm, LANDMARKS.RIGHT_HIP, LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_ELBOW, -angleDeg, 0.24, 0.14, Math.PI / 2);
  const lEl = lm[LANDMARKS.LEFT_ELBOW];
  const rEl = lm[LANDMARKS.RIGHT_ELBOW];
  const lDir = Math.atan2(lm[LANDMARKS.LEFT_SHOULDER].y - lEl.y, lm[LANDMARKS.LEFT_SHOULDER].x - lEl.x);
  const rDir = Math.atan2(lm[LANDMARKS.RIGHT_SHOULDER].y - rEl.y, lm[LANDMARKS.RIGHT_SHOULDER].x - rEl.x);
  lm[LANDMARKS.LEFT_WRIST] = { x: lEl.x + Math.cos(lDir + (elbowAngleDeg * Math.PI) / 180) * 0.14, y: lEl.y + Math.sin(lDir + (elbowAngleDeg * Math.PI) / 180) * 0.14, z: 0, visibility: 0.98 };
  lm[LANDMARKS.RIGHT_WRIST] = { x: rEl.x + Math.cos(rDir - (elbowAngleDeg * Math.PI) / 180) * 0.14, y: rEl.y + Math.sin(rDir - (elbowAngleDeg * Math.PI) / 180) * 0.14, z: 0, visibility: 0.98 };
  return lm;
}

function makeSitupFrame(trunkAngleDeg) {
  const lm = makeBaseLandmarks();
  [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_HIP, LANDMARKS.RIGHT_KNEE, LANDMARKS.RIGHT_ANKLE].forEach(
    (i) => (lm[i].visibility = 0.1)
  );
  lm[LANDMARKS.LEFT_HIP] = { x: 0.45, y: 0.72, z: 0, visibility: 0.98 };
  lm[LANDMARKS.LEFT_KNEE] = { x: 0.62, y: 0.58, z: 0, visibility: 0.98 };
  lm[LANDMARKS.LEFT_ANKLE] = { x: 0.76, y: 0.72, z: 0, visibility: 0.96 };
  const hipToKneeDir = Math.atan2(lm[LANDMARKS.LEFT_KNEE].y - lm[LANDMARKS.LEFT_HIP].y, lm[LANDMARKS.LEFT_KNEE].x - lm[LANDMARKS.LEFT_HIP].x);
  const hipToShDir = hipToKneeDir - (trunkAngleDeg * Math.PI) / 180;
  lm[LANDMARKS.LEFT_SHOULDER] = {
    x: lm[LANDMARKS.LEFT_HIP].x + Math.cos(hipToShDir) * 0.24,
    y: lm[LANDMARKS.LEFT_HIP].y + Math.sin(hipToShDir) * 0.24,
    z: 0,
    visibility: 0.98,
  };
  return lm;
}

function makeTrunkLegFrame(angleDeg, kneeAngle = 90) {
  const lm = makeBaseLandmarks();
  // Side-view floor exercise: right side occluded
  [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_HIP, LANDMARKS.RIGHT_KNEE, LANDMARKS.RIGHT_ANKLE].forEach(
    (i) => (lm[i].visibility = 0.1)
  );
  lm[LANDMARKS.LEFT_HIP] = { x: 0.50, y: 0.72, z: 0, visibility: 0.98 };
  setPointsFromAngle(lm, LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_HIP, LANDMARKS.LEFT_KNEE, angleDeg, 0.22, 0.20, Math.PI);
  lm[LANDMARKS.LEFT_ANKLE] = { x: lm[LANDMARKS.LEFT_KNEE].x + 0.16, y: lm[LANDMARKS.LEFT_KNEE].y + (kneeAngle > 150 ? 0 : 0.12), z: 0, visibility: 0.96 };
  if (kneeAngle !== 90) {
    setPointsFromAngle(lm, LANDMARKS.LEFT_HIP, LANDMARKS.LEFT_KNEE, LANDMARKS.LEFT_ANKLE, kneeAngle, 0.20, 0.18, Math.atan2(lm[LANDMARKS.LEFT_HIP].y - lm[LANDMARKS.LEFT_KNEE].y, lm[LANDMARKS.LEFT_HIP].x - lm[LANDMARKS.LEFT_KNEE].x));
  }
  return lm;
}

function runLabeledTrial(frames, exerciseName, stepMs = 150, options = {}) {
  let state = {};
  const outcomes = [];
  const origNow = performance.now;
  let mockTime = 10000;
  performance.now = () => mockTime;
  try {
    for (const f of frames) {
      mockTime += stepMs;
      const res = analyzePose(f, exerciseName, state, options);
      state = res.newState;
      if (res.repCompleted) outcomes.push(res.repOutcome);
    }
  } finally {
    performance.now = origNow;
  }
  return outcomes[0] || null;
}

const trials = [
  // 1. Push-up
  { ex: 'Push-up', exp: 'CORRECT', step: 140, frames: [170, 140, 92, 125, 162].map((a) => makePushupFrame(a, 0)) },
  { ex: 'Push-up', exp: 'INCORRECT', step: 140, frames: [170, 138, 92, 92, 125, 162].map((a, i) => makePushupFrame(a, i === 2 || i === 3 ? 0.12 : 0)) },
  { ex: 'Push-up', exp: 'INCOMPLETE', step: 150, frames: [170, 138, 118, 138, 164].map((a) => makePushupFrame(a, 0)) },

  // 2. Bicep Curl
  { ex: 'Bicep Curl', exp: 'CORRECT', step: 140, frames: [160, 125, 55, 105, 152].map((a) => makeCurlFrame(a)) },
  { ex: 'Bicep Curl', exp: 'INCORRECT', step: 150, frames: [160, 125, 55, 52, 105, 152].map((a, i) => makeCurlFrame(a, { elbowDriftX: i === 2 || i === 3 ? 0.16 : 0 })) },
  { ex: 'Bicep Curl', exp: 'INCOMPLETE', step: 150, frames: [160, 125, 85, 120, 152].map((a) => makeCurlFrame(a)) },

  // 3. Hammer Curl
  { ex: 'Hammer Curl', exp: 'CORRECT', step: 140, frames: [160, 125, 55, 105, 152].map((a) => makeCurlFrame(a)) },
  { ex: 'Hammer Curl', exp: 'INCORRECT', step: 150, frames: [160, 125, 55, 52, 105, 152].map((a, i) => makeCurlFrame(a, { trunkSwingX: i === 2 || i === 3 ? 0.14 : 0 })) },

  // 4. Tricep Dip
  { ex: 'Tricep Dip', exp: 'CORRECT', step: 160, frames: [165, 135, 92, 135, 160].map((a) => makeCurlFrame(a)) },
  { ex: 'Tricep Dip', exp: 'INCOMPLETE', step: 160, frames: [165, 132, 118, 135, 160].map((a) => makeCurlFrame(a)) },

  // 5. Tricep Extension
  { ex: 'Tricep Extension', exp: 'CORRECT', step: 160, frames: [65, 95, 158, 100, 68].map((a) => makeCurlFrame(a)) },
  { ex: 'Tricep Extension', exp: 'INCOMPLETE', step: 160, frames: [65, 100, 125, 100, 68].map((a) => makeCurlFrame(a)) },

  // 6. Shoulder Press
  { ex: 'Shoulder Press', exp: 'CORRECT', step: 160, frames: [95, 125, 162, 125, 98].map(makeShoulderPressFrame) },
  { ex: 'Shoulder Press', exp: 'INCOMPLETE', step: 160, frames: [95, 125, 138, 120, 98].map(makeShoulderPressFrame) },

  // 7. Lateral Raise
  { ex: 'Lateral Raise', exp: 'CORRECT', step: 160, frames: [25, 52, 85, 52, 28].map((a) => makeArmAngleFrame(a, 170)) },
  { ex: 'Lateral Raise', exp: 'INCORRECT', step: 160, frames: [25, 55, 125, 125, 55, 28].map((a) => makeArmAngleFrame(a, 170)) },

  // 8. Front Raise
  { ex: 'Front Raise', exp: 'CORRECT', step: 160, frames: [22, 50, 85, 50, 26].map((a) => makeArmAngleFrame(a, 170)) },
  { ex: 'Front Raise', exp: 'INCORRECT', step: 160, frames: [22, 55, 85, 85, 50, 26].map((a, i) => makeArmAngleFrame(a, i === 2 || i === 3 ? 95 : 170)) },

  // 9. Arm Circles
  {
    ex: 'Arm Circles',
    exp: 'CORRECT',
    step: 150,
    frames: [60, 120, 180, 240, 300, 355, 60, 120].map((deg) => {
      const lm = makeBaseLandmarks();
      const rad = (deg * Math.PI) / 180;
      const sh = lm[LANDMARKS.LEFT_SHOULDER];
      const dx = Math.cos(rad);
      const dy = Math.sin(rad);
      // Keep the elbow extended and aligned with the wrist throughout the circle.
      lm[LANDMARKS.LEFT_ELBOW] = { x: sh.x + dx * 0.10, y: sh.y + dy * 0.10, z: 0, visibility: 0.98 };
      lm[LANDMARKS.LEFT_WRIST] = { x: sh.x + dx * 0.16, y: sh.y + dy * 0.16, z: 0, visibility: 0.98 };
      lm[LANDMARKS.RIGHT_WRIST] = { x: lm[LANDMARKS.RIGHT_SHOULDER].x + 0.16, y: lm[LANDMARKS.RIGHT_SHOULDER].y, z: 0, visibility: 0.98 };
      return lm;
    }),
  },

  // 10. Shoulder Warm-up
  { ex: 'Shoulder Warm-up', exp: 'CORRECT', step: 160, frames: [25, 55, 95, 55, 28].map((a) => makeArmAngleFrame(a, 170)) },

  // 11. Squat
  { ex: 'Squat', exp: 'CORRECT', step: 150, frames: [172, 142, 96, 130, 162].map((a) => makeSquatFrame(a)) },
  { ex: 'Squat', exp: 'INCORRECT', step: 150, frames: [172, 138, 96, 94, 130, 162].map((a, i) => makeSquatFrame(a, { trunkForwardShiftX: i === 2 || i === 3 ? 0.25 : 0.03 })) },
  { ex: 'Squat', exp: 'INCOMPLETE', step: 150, frames: [172, 140, 122, 140, 165].map((a) => makeSquatFrame(a)) },

  // 12. Lunge
  { ex: 'Lunge', exp: 'CORRECT', step: 170, frames: [170, 138, 98, 135, 164].map((a) => makeSquatFrame(a)) },
  { ex: 'Lunge', exp: 'INCOMPLETE', step: 170, frames: [170, 138, 122, 138, 164].map((a) => makeSquatFrame(a)) },

  // 13. Calf Raise
  {
    ex: 'Calf Raise',
    exp: 'CORRECT',
    step: 150,
    frames: [0, 0.01, 0.025, 0.01, 0].map((lift) => {
      const lm = makeBaseLandmarks();
      lm[LANDMARKS.LEFT_HEEL].y -= lift;
      lm[LANDMARKS.RIGHT_HEEL].y -= lift;
      return lm;
    }),
  },

  // 14. Glute Bridge
  { ex: 'Glute Bridge', exp: 'CORRECT', step: 160, frames: [125, 152, 172, 152, 130].map((a) => makeTrunkLegFrame(a, 90)) },

  // 15. Leg Raise
  { ex: 'Leg Raise', exp: 'CORRECT', step: 160, frames: [168, 138, 95, 138, 162].map((a) => makeTrunkLegFrame(a, 175)) },
  { ex: 'Leg Raise', exp: 'INCORRECT', step: 160, frames: [168, 138, 95, 95, 138, 162].map((a, i) => makeTrunkLegFrame(a, i === 2 || i === 3 ? 100 : 175)) },

  // 16. Wall Sit (5s isometric hold)
  { ex: 'Wall Sit', exp: 'CORRECT', step: 500, frames: Array.from({ length: 12 }, () => makeSquatFrame(92)) },

  // 17. Plank (5s isometric hold)
  { ex: 'Plank', exp: 'CORRECT', step: 500, frames: Array.from({ length: 12 }, () => makePushupFrame(175, 0)) },

  // 18. Crunch
  { ex: 'Crunch', exp: 'CORRECT', step: 150, frames: [148, 124, 96, 124, 145].map((a) => makeSitupFrame(a)) },

  // 19. Sit-up
  { ex: 'Sit-up', exp: 'CORRECT', step: 160, frames: [145, 118, 72, 115, 142].map((a) => makeSitupFrame(a)) },

  // 20. Bicycle Crunch
  {
    ex: 'Bicycle Crunch',
    exp: 'CORRECT',
    step: 200,
    frames: [
      (() => {
        const lm = makeBaseLandmarks();
        // Supine torso: shoulder/hip line is horizontal, with a true cross-body touch.
        lm[LANDMARKS.LEFT_SHOULDER] = { x: 0.30, y: 0.58, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_SHOULDER] = { x: 0.38, y: 0.58, z: 0, visibility: 0.98 };
        lm[LANDMARKS.LEFT_HIP] = { x: 0.62, y: 0.58, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_HIP] = { x: 0.70, y: 0.58, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_KNEE] = { x: 0.48, y: 0.48, z: 0, visibility: 0.98 };
        lm[LANDMARKS.LEFT_KNEE] = { x: 0.52, y: 0.48, z: 0, visibility: 0.98 };
        lm[LANDMARKS.LEFT_ELBOW] = { ...lm[LANDMARKS.RIGHT_KNEE], visibility: 0.98 };
        return lm;
      })(),
      (() => {
        const lm = makeBaseLandmarks();
        lm[LANDMARKS.LEFT_SHOULDER] = { x: 0.30, y: 0.58, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_SHOULDER] = { x: 0.38, y: 0.58, z: 0, visibility: 0.98 };
        lm[LANDMARKS.LEFT_HIP] = { x: 0.62, y: 0.58, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_HIP] = { x: 0.70, y: 0.58, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_KNEE] = { x: 0.48, y: 0.48, z: 0, visibility: 0.98 };
        lm[LANDMARKS.LEFT_KNEE] = { x: 0.52, y: 0.48, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_ELBOW] = { ...lm[LANDMARKS.LEFT_KNEE], visibility: 0.98 };
        return lm;
      })(),
    ],
  },

  // 21. Mountain Climber
  {
    ex: 'Mountain Climber',
    exp: 'CORRECT',
    step: 200,
    frames: [
      (() => { const lm = makePushupFrame(175, 0); lm[LANDMARKS.LEFT_KNEE] = { x: lm[LANDMARKS.LEFT_SHOULDER].x + 0.12, y: lm[LANDMARKS.LEFT_SHOULDER].y, z: 0, visibility: 0.96 }; return lm; })(),
      (() => { const lm = makePushupFrame(175, 0); lm[LANDMARKS.RIGHT_KNEE] = { x: lm[LANDMARKS.LEFT_SHOULDER].x + 0.12, y: lm[LANDMARKS.LEFT_SHOULDER].y, z: 0, visibility: 0.96 }; return lm; })(),
    ],
  },

  // 22. Russian Twist
  {
    ex: 'Russian Twist',
    exp: 'CORRECT',
    step: 200,
    frames: [
      (() => {
        const lm = makeBaseLandmarks();
        lm[LANDMARKS.LEFT_SHOULDER] = { x: 0.34, y: 0.50, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_SHOULDER] = { x: 0.50, y: 0.50, z: 0, visibility: 0.98 };
        lm[LANDMARKS.LEFT_HIP] = { x: 0.44, y: 0.65, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_HIP] = { x: 0.56, y: 0.65, z: 0, visibility: 0.98 };
        lm[LANDMARKS.LEFT_WRIST].x = 0.35;
        lm[LANDMARKS.RIGHT_WRIST].x = 0.37;
        return lm;
      })(),
      (() => {
        const lm = makeBaseLandmarks();
        lm[LANDMARKS.LEFT_SHOULDER] = { x: 0.34, y: 0.50, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_SHOULDER] = { x: 0.50, y: 0.50, z: 0, visibility: 0.98 };
        lm[LANDMARKS.LEFT_HIP] = { x: 0.44, y: 0.65, z: 0, visibility: 0.98 };
        lm[LANDMARKS.RIGHT_HIP] = { x: 0.56, y: 0.65, z: 0, visibility: 0.98 };
        lm[LANDMARKS.LEFT_WRIST].x = 0.63;
        lm[LANDMARKS.RIGHT_WRIST].x = 0.65;
        return lm;
      })(),
    ],
  },

  // 23. Jumping Jack
  {
    ex: 'Jumping Jack',
    exp: 'CORRECT',
    step: 150,
    frames: [
      makeArmAngleFrame(25, 170),
      makeArmAngleFrame(75, 170),
      (() => { const lm = makeArmAngleFrame(155, 170); lm[LANDMARKS.LEFT_ANKLE].x = 0.30; lm[LANDMARKS.RIGHT_ANKLE].x = 0.70; return lm; })(),
      makeArmAngleFrame(75, 170),
      makeArmAngleFrame(28, 170),
    ],
  },
  {
    ex: 'Jumping Jack',
    exp: 'INCORRECT',
    step: 150,
    frames: [
      makeArmAngleFrame(25, 170),
      makeArmAngleFrame(155, 170), // Arms up without jumping legs apart!
      makeArmAngleFrame(155, 170),
      makeArmAngleFrame(28, 170),
    ],
  },

  // 24. High Knees
  {
    ex: 'High Knees',
    exp: 'CORRECT',
    step: 200,
    frames: [
      (() => { const lm = makeBaseLandmarks(); lm[LANDMARKS.LEFT_KNEE].y = lm[LANDMARKS.LEFT_HIP].y + 0.01; return lm; })(),
      (() => { const lm = makeBaseLandmarks(); lm[LANDMARKS.RIGHT_KNEE].y = lm[LANDMARKS.RIGHT_HIP].y + 0.01; return lm; })(),
    ],
  },

  // 25. Marching in Place
  {
    ex: 'Marching in Place',
    exp: 'CORRECT',
    step: 200,
    frames: [
      (() => { const lm = makeBaseLandmarks(); lm[LANDMARKS.LEFT_KNEE].y = lm[LANDMARKS.LEFT_HIP].y + 0.05; return lm; })(),
      (() => { const lm = makeBaseLandmarks(); lm[LANDMARKS.RIGHT_KNEE].y = lm[LANDMARKS.RIGHT_HIP].y + 0.05; return lm; })(),
    ],
  },

  // 26. Burpee
  {
    ex: 'Burpee',
    exp: 'CORRECT',
    step: 250,
    frames: [
      (() => { const lm = makeBaseLandmarks(); lm[LANDMARKS.LEFT_SHOULDER].y = lm[LANDMARKS.LEFT_HIP].y - 0.25; return lm; })(),
      (() => { const lm = makeBaseLandmarks(); lm[LANDMARKS.LEFT_SHOULDER] = { x: 0.28, y: 0.50, z: 0, visibility: 0.98 }; lm[LANDMARKS.LEFT_HIP] = { x: 0.50, y: 0.52, z: 0, visibility: 0.98 }; lm[LANDMARKS.LEFT_ANKLE] = { x: 0.72, y: 0.54, z: 0, visibility: 0.98 }; return lm; })(),
      (() => { const lm = makeBaseLandmarks(); lm[LANDMARKS.LEFT_SHOULDER].y = lm[LANDMARKS.LEFT_HIP].y - 0.25; return lm; })(),
    ],
  },
];

// Verify every single exercise in ALL_SUPPORTED_EXERCISES has at least 1 test trial
const testedSet = new Set(trials.map((t) => t.ex));
for (const exName of ALL_SUPPORTED_EXERCISES) {
  assert.ok(testedSet.has(exName), `Missing test coverage for exercise: ${exName}`);
}

let tp = 0, fp = 0, fn = 0, tn = 0;
let exactMatches = 0;

for (const t of trials) {
  const obs = runLabeledTrial(t.frames, t.ex, t.step);
  assert.equal(obs, t.exp, `${t.ex} (${t.exp}): got ${obs}`);
  if (obs === t.exp) exactMatches++;

  const expPos = t.exp === 'CORRECT';
  const predPos = obs === 'CORRECT';
  if (expPos && predPos) tp++;
  else if (!expPos && predPos) fp++;
  else if (expPos && !predPos) fn++;
  else tn++;
}

// Camera validation check when required arm landmarks are hidden
{
  const missingArms = makeBaseLandmarks();
  [LANDMARKS.LEFT_WRIST, LANDMARKS.RIGHT_WRIST, LANDMARKS.LEFT_ELBOW, LANDMARKS.RIGHT_ELBOW].forEach(
    (i) => (missingArms[i].visibility = 0.05)
  );
  const res = analyzePose(missingArms, 'Bicep Curl', {});
  assert.equal(res.cameraPositionStatus, 'ADJUST_CAMERA');
  assert.equal(res.warning, 'warn_adjust_camera');
  assert.equal(checkPositionReadiness(missingArms, 'Bicep Curl').instruction, 'warn_adjust_camera');
}

// Adaptive calibration test
{
  const calSquat = runLabeledTrial(
    [160, 140, 102, 138, 158].map((a) => makeSquatFrame(a)),
    'Squat',
    160,
    { calibration: { startAngle: 160 } }
  );
  assert.equal(calSquat, 'CORRECT');
}

// Occlusion & smoothing sanity
{
  const f1 = makeBaseLandmarks();
  const s1 = smoothLandmarksAdaptive(f1);
  const f2 = makeBaseLandmarks();
  f2[LANDMARKS.LEFT_WRIST] = { x: 0.1, y: 0.1, z: 0, visibility: 0.1 };
  const s2 = smoothLandmarksAdaptive(f2, s1.filterState);
  assert.equal(s2.landmarks[LANDMARKS.LEFT_WRIST].carriedOver, true);
  assert.equal(calculateLandmarkConfidence(makeBaseLandmarks().map((p) => ({ ...p, visibility: 0 })), 'Squat'), 0);
}

// Regression 1: Minor standing wobble (<14 deg) never fires false INCOMPLETE/INCORRECT rep
{
  const wobble = [172, 141, 141, 158].map((a) => makeSquatFrame(a));
  assert.equal(runLabeledTrial(wobble, 'Squat', 80), null);
}

// Regression 2: Brief 2-frame transition noise inside a 25-frame rep never misclassifies CORRECT rep as INCORRECT
{
  const angles = [
    172, 160, 148, 136, 124, 114, 104, 96, 94, 96, 102, 108, 118, 130, 142, 154, 165,
  ];
  const frames = angles.map((a, i) =>
    makeSquatFrame(a, { trunkForwardShiftX: i === 6 || i === 7 ? 0.25 : 0.05 })
  );
  assert.equal(runLabeledTrial(frames, 'Squat', 60), 'CORRECT');
}

// Regression 3: Minor bottom wobble during ascent finishes cleanly as 1 CORRECT rep (no false INCOMPLETE penalty)
{
  const wobbleUp = [172, 140, 100, 122, 108, 132, 160].map((a) => makeSquatFrame(a));
  assert.equal(runLabeledTrial(wobbleUp, 'Squat', 120), 'CORRECT');
}

// Regression 4: Upright standing posture never counts fake Push-up reps
{
  const uprightFake = [170, 135, 92, 135, 168].map((a) => {
    const lm = makeBaseLandmarks();
    lm[LANDMARKS.LEFT_ELBOW] = { x: 0.35, y: 0.40, z: 0, visibility: 0.98 };
    setPointsFromAngle(lm, LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_ELBOW, LANDMARKS.LEFT_WRIST, a, 0.14, 0.14, -Math.PI / 2);
    return lm;
  });
  assert.equal(runLabeledTrial(uprightFake, 'Push-up', 140), null);
}

const precision = tp / (tp + fp);
const recall = tp / (tp + fn);
const fpr = fp / (fp + tn);
const fnr = fn / (tp + fn);
const overallAcc = exactMatches / trials.length;

console.log(
  `UNIVERSAL VALIDATION PASSED: ${ALL_SUPPORTED_EXERCISES.length} exercises, ${trials.length} labeled trials | ` +
    `Form Classification Acc=${(overallAcc * 100).toFixed(1)}%, Precision=${(precision * 100).toFixed(1)}%, ` +
    `Recall=${(recall * 100).toFixed(1)}%, FPR=${(fpr * 100).toFixed(1)}%, FNR=${(fnr * 100).toFixed(1)}%`
);


test('stale carried-over landmarks are never considered reliable for form validation', () => {
  const stale = { x: 0.5, y: 0.5, z: 0, visibility: 0.99, carriedOver: true };
  assert.equal(calculateLandmarkConfidence(Array(33).fill(stale), 'Bicep Curl'), 0);
});

test('bilateral exercises require fresh landmarks on both sides', () => {
  const lm = makeBaseLandmarks();
  lm[LANDMARKS.RIGHT_WRIST] = { ...lm[LANDMARKS.RIGHT_WRIST], visibility: 0.1 };
  // Use a known bilateral movement; a missing right wrist must fail readiness.
  assert.equal(validateExerciseLandmarks(lm, { landmarkMode: 'bilateral_arms', requiredLandmarks: [
    LANDMARKS.LEFT_SHOULDER, LANDMARKS.RIGHT_SHOULDER,
    LANDMARKS.LEFT_WRIST, LANDMARKS.RIGHT_WRIST,
    LANDMARKS.LEFT_HIP, LANDMARKS.RIGHT_HIP,
  ] }).valid, false);
});

test('front camera mode refuses exercises that require a side or 45-degree view', () => {
  assert.equal(getCameraViewCompatibility('Bicep Curl', 'front').supported, true);
  assert.equal(getCameraViewCompatibility('Push-up', 'front').supported, false);
  assert.equal(getCameraViewCompatibility('Plank', 'front').supported, false);
});

test('front-view guard prevents rep validation for side-only exercises and preserves rep state', () => {
  const previousState = { stage: 'BOTTOM_POSITION', reachedBottom: true, lastRepTime: 1234 };
  const result = analyzePose(makeBaseLandmarks(), 'Push-up', previousState, { cameraView: 'front' });
  assert.equal(result.cameraPositionStatus, 'ADJUST_CAMERA');
  assert.equal(result.repCompleted, false);
  assert.equal(result.repValid, false);
  assert.deepEqual(result.newState, previousState);
});
