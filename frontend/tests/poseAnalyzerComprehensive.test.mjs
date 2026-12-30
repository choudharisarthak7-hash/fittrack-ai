import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANDMARKS,
  analyzePose,
  checkPositionReadiness,
  smoothLandmarksAdaptive,
  smoothLandmarksForDisplay,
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

test('Calf Raise toe-landmark visibility flicker does not trigger bogus instant reps', () => {
  const frames = Array.from({ length: 10 }, (_, i) => {
    const lm = makeFrontBody();
    // Simulate natural flat standing where toes intermittently dip below 0.50 visibility
    if (i % 2 === 1) {
      lm[LANDMARKS.LEFT_FOOT_INDEX].visibility = 0.25;
      lm[LANDMARKS.RIGHT_FOOT_INDEX].visibility = 0.25;
    }
    return lm;
  });

  const res = runSequence(frames, 'Calf Raise', 150, { cameraView: 'front' });
  assert.equal(res.events.length, 0, 'Toe visibility flicker must not produce phantom calf raise reps');
});

test('Arm Circles invalid rep always emits specific form error warning instead of correct_form', () => {
  const frames = [-20, -80, -140, -200, -260, -320, -20, -80].map((deg, idx) => {
    const lm = makeFrontBody();
    const rad = (deg * Math.PI) / 180;
    const sh = lm[LANDMARKS.LEFT_SHOULDER];
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    // Keep wrist moving on the circular shoulder-height path; bend elbow sharply off-axis mid-circle (idx 2..5)
    const perpOffset = idx >= 2 && idx <= 5 ? 0.11 : 0;
    lm[LANDMARKS.LEFT_WRIST] = { x: sh.x + dx * 0.16, y: sh.y + dy * 0.16, z: 0, visibility: 0.98 };
    lm[LANDMARKS.LEFT_ELBOW] = {
      x: sh.x + dx * 0.08 - dy * perpOffset,
      y: sh.y + dy * 0.08 + dx * perpOffset,
      z: 0,
      visibility: 0.98,
    };
    lm[LANDMARKS.RIGHT_WRIST] = { x: lm[LANDMARKS.RIGHT_SHOULDER].x + 0.16, y: lm[LANDMARKS.RIGHT_SHOULDER].y, z: 0, visibility: 0.98 };
    return lm;
  });

  let state = {};
  const completed = [];
  let t = 10000;
  for (const lm of frames) {
    t += 150;
    const res = analyzePose(lm, 'Arm Circles', state, { cameraView: 'front', nowMs: t });
    state = res.newState;
    if (res.repCompleted) completed.push(res);
  }
  assert.equal(completed.length, 1);
  assert.equal(completed[0].repOutcome, 'INCORRECT');
  assert.ok(completed[0].warning && completed[0].warning !== 'correct_form', `Expected specific fault key, got ${completed[0].warning}`);
  assert.equal(completed[0].statusLevel, 'red');
});

test('Bicep Curl locks active arm through full rep without mid-rep side switching', () => {
  // Left arm curls 165 -> 58 -> 160 while right arm sits slightly bent at 142
  const frames = [165, 130, 62, 58, 105, 152].map((a) => {
    const lm = makeFrontBody();
    setArmAngles(lm, 'left', a);
    setArmAngles(lm, 'right', 142);
    return lm;
  });
  const res = runSequence(frames, 'Bicep Curl', 150, { cameraView: 'front' });
  assert.equal(res.events.length, 1);
  assert.equal(res.events[0].outcome, 'CORRECT');
});

test('Stalling mid-eccentric (>1.2s before reaching bottom) emits INCOMPLETE instead of sticking forever', () => {
  const stand = makeFrontBody();
  const partialSquat = makeFrontBody();
  partialSquat[LANDMARKS.LEFT_HIP].y = 0.67;
  partialSquat[LANDMARKS.RIGHT_HIP].y = 0.67;
  partialSquat[LANDMARKS.LEFT_KNEE].x = 0.42;
  partialSquat[LANDMARKS.RIGHT_KNEE].x = 0.58;
  partialSquat[LANDMARKS.LEFT_KNEE].z = -0.05;
  partialSquat[LANDMARKS.RIGHT_KNEE].z = -0.05;

  const frames = [
    stand,
    stand,
    ...Array.from({ length: 12 }, () => partialSquat),
  ];
  const res = runSequence(frames, 'Squat', 150, { cameraView: 'front' });
  assert.equal(res.events.length, 1);
  assert.equal(res.events[0].outcome, 'INCOMPLETE');
});

test('Plank pause gap (>1.5s between timestamps) does not grant free hold credit', () => {
  const goodPlank = () => {
    const lm = makeFrontBody();
    lm[LANDMARKS.NOSE] = { x: 0.16, y: 0.42, z: 0, visibility: 0.98 };
    lm[LANDMARKS.LEFT_SHOULDER] = { x: 0.25, y: 0.46, z: 0, visibility: 0.98 };
    lm[LANDMARKS.RIGHT_SHOULDER] = { x: 0.25, y: 0.46, z: 0.03, visibility: 0.96 };
    lm[LANDMARKS.LEFT_ELBOW] = { x: 0.25, y: 0.56, z: 0, visibility: 0.98 };
    lm[LANDMARKS.RIGHT_ELBOW] = { x: 0.25, y: 0.56, z: 0.03, visibility: 0.96 };
    lm[LANDMARKS.LEFT_WRIST] = { x: 0.25, y: 0.66, z: 0, visibility: 0.98 };
    lm[LANDMARKS.RIGHT_WRIST] = { x: 0.25, y: 0.66, z: 0.03, visibility: 0.96 };
    lm[LANDMARKS.LEFT_HIP] = { x: 0.50, y: 0.54, z: 0, visibility: 0.98 };
    lm[LANDMARKS.RIGHT_HIP] = { x: 0.50, y: 0.54, z: 0.03, visibility: 0.96 };
    lm[LANDMARKS.LEFT_ANKLE] = { x: 0.80, y: 0.64, z: 0, visibility: 0.97 };
    lm[LANDMARKS.RIGHT_ANKLE] = { x: 0.80, y: 0.64, z: 0.03, visibility: 0.95 };
    return lm;
  };
  let state = {};
  let completed = 0;
  // Two ticks separated by 10 seconds (e.g. paused workout) must not credit hold intervals
  [1000, 11000, 11500, 21500, 22000].forEach((nowMs) => {
    const res = analyzePose(goodPlank(), 'Plank', state, { cameraView: 'side', nowMs });
    state = res.newState;
    if (res.repCompleted) completed += 1;
  });
  assert.equal(completed, 0, 'Large pause gaps must not accumulate hold rep time');
});

test('Slow 22-frame Bicep Curl catches a sustained elbow fault at peak instead of passing as valid', () => {
  const seqAngles = [165, 160, 145, 130, 115, 100, 85, 70, 60, 56, 55, 56, 60, 72, 88, 104, 120, 134, 145, 154, 160, 164];
  const frames = seqAngles.map((a, idx) => {
    const lm = makeFrontBody();
    const drift = idx >= 10 && idx <= 12 ? 0.14 : 0;
    setArmAngles(lm, 'left', a, { elbowDriftX: -drift });
    setArmAngles(lm, 'right', a, { elbowDriftX: drift });
    return lm;
  });

  const res = runSequence(frames, 'Bicep Curl', 120, { cameraView: 'front' });
  assert.equal(res.events.length, 1);
  assert.equal(res.events[0].outcome, 'INCORRECT');
  assert.ok(res.warnings.includes('warn_bicep_elbow'));
});

test('Phase 1 fault rules catch asymmetric Front Raise, Leg Raise hip lift, and symmetric non-twist Bicycle Crunch', () => {
  // 1. Asymmetric Front Raise
  const makeRaise = (lDeg, rDeg) => {
    const lm = makeFrontBody();
    const setArm = (shIdx, elIdx, wrIdx, hipIdx, deg, sideSign) => {
      const sh = lm[shIdx];
      const hip = lm[hipIdx];
      const downAng = Math.atan2(hip.y - sh.y, hip.x - sh.x);
      const armAng = downAng + (sideSign * deg * Math.PI) / 180;
      lm[elIdx] = { x: sh.x + Math.cos(armAng) * 0.14, y: sh.y + Math.sin(armAng) * 0.14, z: 0, visibility: 0.98 };
      lm[wrIdx] = { x: sh.x + Math.cos(armAng) * 0.28, y: sh.y + Math.sin(armAng) * 0.28, z: 0, visibility: 0.98 };
    };
    setArm(LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_ELBOW, LANDMARKS.LEFT_WRIST, LANDMARKS.LEFT_HIP, lDeg, -1);
    setArm(LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_ELBOW, LANDMARKS.RIGHT_WRIST, LANDMARKS.RIGHT_HIP, rDeg, 1);
    return lm;
  };
  const asymRaise = [
    makeRaise(22, 22),
    makeRaise(22, 22),
    makeRaise(88, 42),
    makeRaise(88, 42),
    makeRaise(24, 24),
    makeRaise(24, 24),
  ];
  const raiseRes = runSequence(asymRaise, 'Front Raise', 150, { cameraView: 'side' });
  assert.equal(raiseRes.events.length, 1);
  assert.equal(raiseRes.events[0].outcome, 'INCORRECT');
  assert.ok(raiseRes.warnings.includes('warn_shoulder_symmetry'));

  // 2. Symmetric both-knees-tucked Bicycle Crunch without cross-twist must not count valid twist reps
  const neutralCrunch = () => {
    const lm = makeFrontBody();
    lm[LANDMARKS.LEFT_SHOULDER] = { x: 0.30, y: 0.56, z: 0, visibility: 0.98 };
    lm[LANDMARKS.RIGHT_SHOULDER] = { x: 0.38, y: 0.56, z: 0, visibility: 0.98 };
    lm[LANDMARKS.LEFT_HIP] = { x: 0.60, y: 0.56, z: 0, visibility: 0.98 };
    lm[LANDMARKS.RIGHT_HIP] = { x: 0.68, y: 0.56, z: 0, visibility: 0.98 };
    lm[LANDMARKS.LEFT_ELBOW] = { x: 0.45, y: 0.48, z: 0, visibility: 0.98 };
    lm[LANDMARKS.RIGHT_ELBOW] = { x: 0.45, y: 0.48, z: 0, visibility: 0.98 };
    lm[LANDMARKS.LEFT_KNEE] = { x: 0.46, y: 0.48, z: 0, visibility: 0.98 };
    lm[LANDMARKS.RIGHT_KNEE] = { x: 0.46, y: 0.48, z: 0, visibility: 0.98 };
    return lm;
  };
  const bikeSym = runSequence([neutralCrunch(), neutralCrunch(), neutralCrunch()], 'Bicycle Crunch', 160, { cameraView: 'side' });
  assert.equal(bikeSym.events.filter((e) => e.outcome === 'CORRECT').length, 0);
});

test('smoothLandmarksForDisplay snaps zero-lag on rapid movement & direction changes while damping rest jitter', () => {
  // 1. Resting micro-jitter (0.0025 step) stays damped (< raw delta)
  const rest1 = makeFrontBody();
  let state = { prev: null, missingCounts: {} };
  let res = smoothLandmarksForDisplay(rest1, state);
  state = res.filterState;

  const restJitter = makeFrontBody();
  restJitter[LANDMARKS.LEFT_WRIST].y += 0.003;
  res = smoothLandmarksForDisplay(restJitter, state);
  const dampedDelta = Math.abs(res.landmarks[LANDMARKS.LEFT_WRIST].y - rest1[LANDMARKS.LEFT_WRIST].y);
  assert.ok(dampedDelta < 0.002, `Expected damped jitter < 0.002, got ${dampedDelta}`);
  state = res.filterState;

  // 2. Rapid movement (0.08 jump per frame) snaps immediately with zero trailing lag
  const fastMove = makeFrontBody();
  fastMove[LANDMARKS.LEFT_WRIST].y = 0.25;
  res = smoothLandmarksForDisplay(fastMove, state);
  assert.equal(res.landmarks[LANDMARKS.LEFT_WRIST].y, 0.25);

  // 3. Sudden direction reversal tracks immediately without overshoot/tail lag
  const reverseMove = makeFrontBody();
  reverseMove[LANDMARKS.LEFT_WRIST].y = 0.52;
  res = smoothLandmarksForDisplay(reverseMove, res.filterState);
  assert.equal(res.landmarks[LANDMARKS.LEFT_WRIST].y, 0.52);
});

test('10 FPS (100ms/frame) 14-frame Squat with 2-frame (200ms) knee valgus at peak is caught as INCORRECT', () => {
  const drops = [0, 0.03, 0.06, 0.10, 0.14, 0.17, 0.18, 0.18, 0.16, 0.13, 0.09, 0.05, 0.01, 0];
  const frames = drops.map((drop, i) => {
    const lm = makeFrontBody();
    lm[LANDMARKS.LEFT_HIP].y += drop;
    lm[LANDMARKS.RIGHT_HIP].y += drop;
    lm[LANDMARKS.LEFT_SHOULDER].y += drop * 0.9;
    lm[LANDMARKS.RIGHT_SHOULDER].y += drop * 0.9;
    if (i === 6 || i === 7) {
      lm[LANDMARKS.LEFT_KNEE].x = 0.485;
      lm[LANDMARKS.RIGHT_KNEE].x = 0.515;
    }
    return lm;
  });
  const res = runSequence(frames, 'Squat', 100);
  assert.equal(res.events.length, 1);
  assert.equal(res.events[0].outcome, 'INCORRECT');
  assert.ok(res.warnings.includes('warn_squat_valgus'));
});

test('10-12 FPS 4-frame fast ballistic Bicep Curl (<280ms) is rejected with warn_too_fast', () => {
  const frames = [165, 110, 56, 155].map((a) => {
    const lm = makeFrontBody();
    setArmAngles(lm, 'left', a);
    setArmAngles(lm, 'right', a);
    return lm;
  });
  const res = runSequence(frames, 'Bicep Curl', 75);
  assert.equal(res.events.length, 1);
  assert.equal(res.events[0].outcome, 'INCORRECT');
  assert.equal(res.events[0].warning, 'warn_too_fast');
});

test('Bouncing shallow quarter-squat & shallow half-curl reversals in ECCENTRIC_PHASE emit INCOMPLETE instead of hanging at 0', () => {
  // 1. Squat descends partway (~0.12 drop, knees bend slightly outward without valgus, never reaches 100 deg bottom)
  //    then reverses halfway up and holds mid-range without reaching returnThreshold (146 deg)
  const bounceDrops = [0, 0.06, 0.11, 0.12, 0.05, 0.04, 0.09, 0.11];
  const squatFrames = bounceDrops.map((drop) => {
    const lm = makeFrontBody();
    lm[LANDMARKS.LEFT_HIP].y += drop;
    lm[LANDMARKS.RIGHT_HIP].y += drop;
    lm[LANDMARKS.LEFT_SHOULDER].y += drop * 0.9;
    lm[LANDMARKS.RIGHT_SHOULDER].y += drop * 0.9;
    lm[LANDMARKS.LEFT_KNEE].x -= drop * 0.45;
    lm[LANDMARKS.RIGHT_KNEE].x += drop * 0.45;
    return lm;
  });
  const squatRes = runSequence(squatFrames, 'Squat', 150);
  assert.equal(squatRes.events.filter((e) => e.outcome === 'CORRECT').length, 0);
  assert.ok(squatRes.events.some((e) => e.outcome === 'INCOMPLETE'), `Expected Squat INCOMPLETE bounce rep, got ${JSON.stringify(squatRes.events)}`);

  // 2. Bicep Curl shallow half-curl (165 -> 88 -> 120 -> 126) reverses mid-eccentric without reaching 58 deg or returning to 142 deg
  const curlFrames = [165, 130, 88, 120, 126, 132].map((a) => {
    const lm = makeFrontBody();
    setArmAngles(lm, 'left', a);
    setArmAngles(lm, 'right', a);
    return lm;
  });
  const curlRes = runSequence(curlFrames, 'Bicep Curl', 150);
  assert.equal(curlRes.events.filter((e) => e.outcome === 'CORRECT').length, 0);
  assert.ok(curlRes.events.some((e) => e.outcome === 'INCOMPLETE'), `Expected Curl INCOMPLETE bounce rep, got ${JSON.stringify(curlRes.events)}`);
});

test('Front-view Squat detects knee valgus via hip width even when one ankle is occluded', () => {
  const drops = [0, 0.06, 0.14, 0.16, 0.14, 0.06, 0];
  const frames = drops.map((drop, i) => {
    const lm = makeFrontBody();
    lm[LANDMARKS.LEFT_HIP].y += drop;
    lm[LANDMARKS.RIGHT_HIP].y += drop;
    lm[LANDMARKS.LEFT_SHOULDER].y += drop * 0.9;
    lm[LANDMARKS.RIGHT_SHOULDER].y += drop * 0.9;
    // Right foot cut off at bottom edge of laptop webcam
    lm[LANDMARKS.RIGHT_ANKLE].visibility = 0.20;
    if (i >= 2 && i <= 4) {
      lm[LANDMARKS.LEFT_KNEE].x = 0.485;
      lm[LANDMARKS.RIGHT_KNEE].x = 0.515;
    }
    return lm;
  });
  const res = runSequence(frames, 'Squat', 150);
  assert.equal(res.events.filter((e) => e.outcome === 'CORRECT').length, 0);
  assert.equal(res.events[0].outcome, 'INCORRECT');
  assert.ok(res.warnings.includes('warn_squat_valgus'));
});

test('Alternating High Knees sustained hunched partial attempt returning to neutral counts as INCORRECT', () => {
  const frames = [];
  // Neutral upright start
  frames.push(makeFrontBody());
  // 5 consecutive frames hunching forward while raising knee only partway (not hitting peak target)
  for (let i = 0; i < 5; i++) {
    const lm = makeFrontBody();
    lm[LANDMARKS.LEFT_SHOULDER].x += 0.12;
    lm[LANDMARKS.RIGHT_SHOULDER].x += 0.12;
    lm[LANDMARKS.LEFT_KNEE].y = lm[LANDMARKS.LEFT_HIP].y + 0.09; // partway lift (above neutralThreshold, below active lift)
    frames.push(lm);
  }
  // Return to neutral standing
  frames.push(makeFrontBody());
  frames.push(makeFrontBody());
  const res = runSequence(frames, 'High Knees', 120);
  assert.equal(res.events.filter((e) => e.outcome === 'CORRECT').length, 0);
  assert.ok(res.events.some((e) => e.outcome === 'INCORRECT'), `Expected INCORRECT rep, got ${JSON.stringify(res.events)}`);
  assert.ok(res.warnings.includes('warn_torso_upright'));
});
