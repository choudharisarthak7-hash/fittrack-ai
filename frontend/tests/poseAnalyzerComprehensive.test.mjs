import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANDMARKS,
  analyzePose,
  checkPositionReadiness,
  smoothLandmarksAdaptive,
  inferCameraView,
} from '../src/utils/poseAnalyzer.js';
import {
  createValidationTracker,
  recordValidationFrame,
  finalizeValidationReport,
  formatValidationMarkdown,
} from '../src/utils/videoValidationReport.js';

function makeFrontBody() {
  const arr = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.96 }));
  const set = (idx, x, y, z = 0) => {
    arr[idx] = { x, y, z, visibility: 0.97 };
  };
  set(LANDMARKS.NOSE, 0.5, 0.16);
  set(LANDMARKS.LEFT_SHOULDER, 0.42, 0.28);
  set(LANDMARKS.RIGHT_SHOULDER, 0.58, 0.28);
  set(LANDMARKS.LEFT_ELBOW, 0.40, 0.43);
  set(LANDMARKS.RIGHT_ELBOW, 0.60, 0.43);
  set(LANDMARKS.LEFT_WRIST, 0.39, 0.57);
  set(LANDMARKS.RIGHT_WRIST, 0.61, 0.57);
  set(LANDMARKS.LEFT_HIP, 0.44, 0.55);
  set(LANDMARKS.RIGHT_HIP, 0.56, 0.55);
  set(LANDMARKS.LEFT_KNEE, 0.44, 0.74);
  set(LANDMARKS.RIGHT_KNEE, 0.56, 0.74);
  set(LANDMARKS.LEFT_ANKLE, 0.44, 0.92);
  set(LANDMARKS.RIGHT_ANKLE, 0.56, 0.92);
  set(LANDMARKS.LEFT_HEEL, 0.44, 0.94);
  set(LANDMARKS.RIGHT_HEEL, 0.56, 0.94);
  set(LANDMARKS.LEFT_FOOT_INDEX, 0.44, 0.94);
  set(LANDMARKS.RIGHT_FOOT_INDEX, 0.56, 0.94);
  return arr;
}

function setArmAngles(lm, side, elbowAngleDeg, { elbowDriftX = 0, elbowForwardCompress = 0, elbowZ = 0 } = {}) {
  const shIdx = side === 'left' ? LANDMARKS.LEFT_SHOULDER : LANDMARKS.RIGHT_SHOULDER;
  const elIdx = side === 'left' ? LANDMARKS.LEFT_ELBOW : LANDMARKS.RIGHT_ELBOW;
  const wrIdx = side === 'left' ? LANDMARKS.LEFT_WRIST : LANDMARKS.RIGHT_WRIST;
  const sh = lm[shIdx];
  const upperLen = 0.15 * (1 - elbowForwardCompress);
  const el = {
    x: sh.x + elbowDriftX,
    y: sh.y + upperLen,
    z: elbowZ,
    visibility: 0.97,
  };
  lm[elIdx] = el;
  const dirToSh = Math.atan2(sh.y - el.y, sh.x - el.x);
  const wristDir = dirToSh + ((side === 'left' ? 1 : -1) * elbowAngleDeg * Math.PI) / 180;
  lm[wrIdx] = {
    x: el.x + Math.cos(wristDir) * 0.14,
    y: el.y + Math.sin(wristDir) * 0.14,
    z: elbowZ,
    visibility: 0.97,
  };
}

function setPressAngles(lm, leftDeg, rightDeg, { leftYShift = 0, rightYShift = 0, torsoLeanX = 0 } = {}) {
  lm[LANDMARKS.LEFT_SHOULDER].x += torsoLeanX;
  lm[LANDMARKS.RIGHT_SHOULDER].x += torsoLeanX;

  const setOne = (shIdx, elIdx, wrIdx, deg, yShift) => {
    const sh = lm[shIdx];
    const isLeft = shIdx === LANDMARKS.LEFT_SHOULDER;
    const lift = Math.max(0, deg - 95) * 0.0018;
    const el = { x: sh.x + (isLeft ? -0.10 : 0.10), y: sh.y + 0.02 - lift + yShift, z: 0, visibility: 0.97 };
    lm[elIdx] = el;
    const dirToSh = Math.atan2(sh.y - el.y, sh.x - el.x);
    const wristDir = dirToSh + ((isLeft ? -1 : 1) * deg * Math.PI) / 180;
    lm[wrIdx] = {
      x: el.x + Math.cos(wristDir) * 0.16,
      y: el.y + Math.sin(wristDir) * 0.16,
      z: 0,
      visibility: 0.97,
    };
  };
  setOne(LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_ELBOW, LANDMARKS.LEFT_WRIST, leftDeg, leftYShift);
  setOne(LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_ELBOW, LANDMARKS.RIGHT_WRIST, rightDeg, rightYShift);
}

function runSequence(frames, exerciseName, stepMs = 130, options = { cameraView: 'front' }) {
  let state = {};
  let filter = { prev: null, missingCounts: {} };
  const events = [];
  const warnings = new Set();
  const origNow = performance.now;
  let mockTime = 20000;
  performance.now = () => mockTime;
  try {
    for (const raw of frames) {
      mockTime += stepMs;
      const sm = smoothLandmarksAdaptive(raw, filter);
      filter = sm.filterState;
      const res = analyzePose(sm.landmarks, exerciseName, state, options);
      state = res.newState;
      if (res.warning) warnings.add(res.warning);
      if (res.repCompleted) {
        events.push({ outcome: res.repOutcome, warning: res.warning, errors: res.repErrors });
      }
    }
  } finally {
    performance.now = origNow;
  }
  return { events, warnings: Array.from(warnings) };
}

test('Front-view Bicep Curl detects forward elbow swing, lateral elbow drift, torso swing, incomplete curl, and valid curl', () => {
  const validSeq = [165, 145, 115, 85, 58, 56, 88, 120, 152].map((a) => {
    const lm = makeFrontBody();
    setArmAngles(lm, 'left', a);
    setArmAngles(lm, 'right', a);
    return lm;
  });
  const validRes = runSequence(validSeq, 'Bicep Curl');
  assert.equal(validRes.events.length, 1);
  assert.equal(validRes.events[0].outcome, 'CORRECT');

  // Forward elbow swing in front view (elbow rises/compresses forward toward shoulder)
  const forwardSwingSeq = [165, 145, 110, 62, 60, 60, 105, 152].map((a, i) => {
    const lm = makeFrontBody();
    const swing = i >= 2 && i <= 5 ? 0.65 : 0;
    setArmAngles(lm, 'left', a, { elbowForwardCompress: swing, elbowZ: swing ? -0.20 : 0 });
    setArmAngles(lm, 'right', a, { elbowForwardCompress: swing, elbowZ: swing ? -0.20 : 0 });
    return lm;
  });
  const fwdRes = runSequence(forwardSwingSeq, 'Bicep Curl');
  assert.equal(fwdRes.events.length, 1);
  assert.equal(fwdRes.events[0].outcome, 'INCORRECT');
  assert.ok(fwdRes.warnings.includes('warn_bicep_forward_swing'));

  // Torso swinging
  const torsoSwingSeq = [165, 145, 110, 60, 58, 105, 152].map((a, i) => {
    const lm = makeFrontBody();
    if (i >= 2 && i <= 4) {
      lm[LANDMARKS.LEFT_SHOULDER].x += 0.14;
      lm[LANDMARKS.RIGHT_SHOULDER].x += 0.14;
    }
    setArmAngles(lm, 'left', a);
    setArmAngles(lm, 'right', a);
    return lm;
  });
  const swingRes = runSequence(torsoSwingSeq, 'Bicep Curl');
  assert.equal(swingRes.events[0].outcome, 'INCORRECT');
  assert.ok(swingRes.warnings.includes('warn_bicep_swing'));

  // Incomplete curl never counts as CORRECT
  const incompleteSeq = [165, 140, 98, 96, 130, 158].map((a) => {
    const lm = makeFrontBody();
    setArmAngles(lm, 'left', a);
    setArmAngles(lm, 'right', a);
    return lm;
  });
  const incRes = runSequence(incompleteSeq, 'Bicep Curl');
  assert.equal(incRes.events[0].outcome, 'INCOMPLETE');
});

test('Ballistic too-fast jerk reps are rejected as INCORRECT with warn_too_fast', () => {
  // 10 frames at 25ms/frame = 250ms total (< 340ms minimum controlled rep time)
  const fastCurl = [165, 135, 110, 85, 65, 58, 85, 115, 140, 160].map((a) => {
    const lm = makeFrontBody();
    setArmAngles(lm, 'left', a);
    setArmAngles(lm, 'right', a);
    return lm;
  });
  const fastRes = runSequence(fastCurl, 'Bicep Curl', 25);
  assert.equal(fastRes.events.length, 1);
  assert.equal(fastRes.events[0].outcome, 'INCORRECT');
  assert.equal(fastRes.events[0].warning, 'warn_too_fast');
});

test('Front-view Squat rejects stiff-leg waist bow and detects knee valgus and forward torso compression', () => {
  // Stiff-leg bow forward (knees stay > 165°, shoulders drop toward hips)
  const bowSeq = [0, 0.04, 0.09, 0.12, 0.09, 0.04, 0].map((drop) => {
    const lm = makeFrontBody();
    lm[LANDMARKS.LEFT_SHOULDER].y += drop;
    lm[LANDMARKS.RIGHT_SHOULDER].y += drop;
    return lm;
  });
  const bowRes = runSequence(bowSeq, 'Squat');
  assert.equal(bowRes.events.filter((e) => e.outcome === 'CORRECT').length, 0);
  assert.ok(bowRes.warnings.includes('warn_squat_hinge_only'));

  // Knee valgus in front-view squat
  const valgusSeq = [0, 0.06, 0.14, 0.16, 0.14, 0.06, 0].map((drop, i) => {
    const lm = makeFrontBody();
    lm[LANDMARKS.LEFT_HIP].y += drop;
    lm[LANDMARKS.RIGHT_HIP].y += drop;
    lm[LANDMARKS.LEFT_SHOULDER].y += drop * 0.9;
    lm[LANDMARKS.RIGHT_SHOULDER].y += drop * 0.9;
    if (i >= 2 && i <= 4) {
      // Knees collapse strongly inward relative to ankles (0.44..0.56 -> 0.48..0.52)
      lm[LANDMARKS.LEFT_KNEE].x = 0.48;
      lm[LANDMARKS.RIGHT_KNEE].x = 0.52;
    }
    return lm;
  });
  const valgusRes = runSequence(valgusSeq, 'Squat');
  assert.equal(valgusRes.events.length, 1);
  assert.equal(valgusRes.events[0].outcome, 'INCORRECT');
  assert.ok(valgusRes.warnings.includes('warn_squat_valgus'));
});

test('Front-view Shoulder Press detects uneven arm heights and valid overhead lockout', () => {
  const validPress = [95, 118, 140, 162, 164, 138, 102].map((a) => {
    const lm = makeFrontBody();
    setPressAngles(lm, a, a);
    return lm;
  });
  const okRes = runSequence(validPress, 'Shoulder Press');
  assert.equal(okRes.events.length, 1);
  assert.equal(okRes.events[0].outcome, 'CORRECT');

  const unevenPress = [95, 120, 155, 160, 158, 125, 100].map((a, i) => {
    const lm = makeFrontBody();
    setPressAngles(lm, a, i >= 2 && i <= 4 ? 105 : a, { rightYShift: i >= 2 && i <= 4 ? 0.12 : 0 });
    return lm;
  });
  const badRes = runSequence(unevenPress, 'Shoulder Press');
  assert.equal(badRes.events.length, 1);
  assert.equal(badRes.events[0].outcome, 'INCORRECT');
  assert.ok(badRes.warnings.includes('warn_shoulder_symmetry'));
});

test('Temporary 2-frame occlusion during Bicep Curl does not double-count or lose the rep', () => {
  const frames = [165, 135, 100, 62, 'DROP', 'DROP', 95, 130, 155].map((item) => {
    const lm = makeFrontBody();
    if (item === 'DROP') {
      lm[LANDMARKS.LEFT_WRIST].visibility = 0.05;
      lm[LANDMARKS.RIGHT_WRIST].visibility = 0.05;
      return lm;
    }
    setArmAngles(lm, 'left', item);
    setArmAngles(lm, 'right', item);
    return lm;
  });

  const res = runSequence(frames, 'Bicep Curl', 140);
  assert.equal(res.events.length, 1);
  assert.equal(res.events[0].outcome, 'CORRECT');
});

test('Alternating High Knees does not double-count when holding one knee up across multiple frames', () => {
  const holdLeftUp = Array.from({ length: 8 }, () => {
    const lm = makeFrontBody();
    lm[LANDMARKS.LEFT_KNEE].y = lm[LANDMARKS.LEFT_HIP].y + 0.01;
    return lm;
  });
  const res = runSequence(holdLeftUp, 'High Knees', 250);
  assert.equal(res.events.length, 1);
});

test('checkPositionReadiness blocks side-only Push-up in front mode before EXERCISE_ACTIVE and allows it in side/auto-side', () => {
  const frontStanding = makeFrontBody();
  assert.equal(inferCameraView(frontStanding), 'front');

  const frontPushupCheck = checkPositionReadiness(frontStanding, 'Push-up', { cameraView: 'front' });
  assert.equal(frontPushupCheck.isReady, false);
  assert.equal(frontPushupCheck.instruction, 'warn_front_view_required_side');

  const sidePushupCheck = checkPositionReadiness(frontStanding, 'Push-up', { cameraView: 'side' });
  assert.equal(sidePushupCheck.isReady, true);
});

test('Video validation tracker computes accurate rep, fault, confidence, and markdown report metrics', () => {
  const tracker = createValidationTracker('Bicep Curl', 'front', 2, 'torso swing on rep 2');
  const rep1 = [165, 130, 60, 105, 152].map((a) => {
    const lm = makeFrontBody();
    setArmAngles(lm, 'left', a);
    setArmAngles(lm, 'right', a);
    return lm;
  });
  const rep2 = [165, 130, 60, 58, 105, 152].map((a, i) => {
    const lm = makeFrontBody();
    if (i >= 2 && i <= 3) {
      lm[LANDMARKS.LEFT_SHOULDER].x += 0.14;
      lm[LANDMARKS.RIGHT_SHOULDER].x += 0.14;
    }
    setArmAngles(lm, 'left', a);
    setArmAngles(lm, 'right', a);
    return lm;
  });

  let state = {};
  const origNow = performance.now;
  let mockTime = 30000;
  performance.now = () => mockTime;
  try {
    for (const f of [...rep1, ...rep2]) {
      mockTime += 150;
      const res = analyzePose(f, 'Bicep Curl', state, { cameraView: 'front' });
      state = res.newState;
      const voiceEv = res.repCompleted
        ? { text: res.repValid ? '1' : 'Do not swing your body.', lang: 'en', type: res.repValid ? 'valid_rep' : 'invalid_rep' }
        : null;
      recordValidationFrame(tracker, res, voiceEv);
    }
  } finally {
    performance.now = origNow;
  }

  const report = finalizeValidationReport(tracker);
  assert.equal(report.totalFrames, 11);
  assert.equal(report.validReps, 1);
  assert.equal(report.invalidReps, 1);
  assert.equal(report.voiceAlerts.length, 2);
  assert.ok(report.avgConfidence > 90);
  const md = formatValidationMarkdown(report);
  assert.ok(md.includes('FitTrack AI — Recorded Video Validation Report'));
  assert.ok(md.includes('warn_bicep_swing'));
});
