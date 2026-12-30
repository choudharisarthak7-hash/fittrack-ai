import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SUPPORTED_EXERCISES, analyzePose } from '../src/utils/poseAnalyzer.js';
import { EXERCISE_REGISTRY, LM } from '../src/utils/exerciseRegistry.js';
import { createWorkoutEventManager } from '../src/utils/workoutEventManager.js';

function makeBaseLandmarks(overrides = {}, vis = 0.96) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: vis }));
  lm[LM.NOSE] = { x: 0.5, y: 0.14, z: -0.05, visibility: vis };
  lm[LM.LEFT_SHOULDER] = { x: 0.58, y: 0.25, z: 0, visibility: vis };
  lm[LM.RIGHT_SHOULDER] = { x: 0.42, y: 0.25, z: 0, visibility: vis };
  lm[LM.LEFT_ELBOW] = { x: 0.59, y: 0.39, z: 0, visibility: vis };
  lm[LM.RIGHT_ELBOW] = { x: 0.41, y: 0.39, z: 0, visibility: vis };
  lm[LM.LEFT_WRIST] = { x: 0.59, y: 0.52, z: 0, visibility: vis };
  lm[LM.RIGHT_WRIST] = { x: 0.41, y: 0.52, z: 0, visibility: vis };
  lm[LM.LEFT_HIP] = { x: 0.56, y: 0.53, z: 0, visibility: vis };
  lm[LM.RIGHT_HIP] = { x: 0.44, y: 0.53, z: 0, visibility: vis };
  lm[LM.LEFT_KNEE] = { x: 0.56, y: 0.72, z: 0, visibility: vis };
  lm[LM.RIGHT_KNEE] = { x: 0.44, y: 0.72, z: 0, visibility: vis };
  lm[LM.LEFT_ANKLE] = { x: 0.56, y: 0.90, z: 0, visibility: vis };
  lm[LM.RIGHT_ANKLE] = { x: 0.44, y: 0.90, z: 0, visibility: vis };
  lm[LM.LEFT_HEEL] = { x: 0.56, y: 0.92, z: 0.02, visibility: vis };
  lm[LM.RIGHT_HEEL] = { x: 0.44, y: 0.92, z: 0.02, visibility: vis };
  lm[LM.LEFT_FOOT_INDEX] = { x: 0.57, y: 0.93, z: -0.04, visibility: vis };
  lm[LM.RIGHT_FOOT_INDEX] = { x: 0.43, y: 0.93, z: -0.04, visibility: vis };

  for (const [k, v] of Object.entries(overrides)) {
    lm[Number(k)] = { ...lm[Number(k)], ...v };
  }
  return lm;
}

function runTimedFrames(exercise, timedFrames, { cameraView = 'front' } = {}) {
  let state = {};
  let valid = 0;
  let invalid = 0;
  let incomplete = 0;
  const reasons = [];

  for (const { lm, nowMs } of timedFrames) {
    const res = analyzePose(lm, exercise, state, { cameraView, nowMs });
    state = res.newState;
    if (res.repCompleted) {
      if (res.repOutcome === 'CORRECT') valid += 1;
      else if (res.repOutcome === 'INCOMPLETE') incomplete += 1;
      else invalid += 1;
      reasons.push(res.repDecisionReason || res.warning);
    }
  }
  return { valid, invalid, incomplete, totalRejected: invalid + incomplete, reasons };
}

test('Fast second invalid/bad-form rep inside minRepMs window is counted in invalid instead of silently discarded', () => {
  const curlAt = (factor, driftX = 0) => makeBaseLandmarks({
    [LM.LEFT_ELBOW]: { x: 0.59 + driftX, y: 0.39, z: 0 },
    [LM.RIGHT_ELBOW]: { x: 0.41 - driftX, y: 0.39, z: 0 },
    [LM.LEFT_WRIST]: { x: 0.59 + driftX, y: 0.52 - factor * 0.27, z: -0.06 },
    [LM.RIGHT_WRIST]: { x: 0.41 - driftX, y: 0.52 - factor * 0.27, z: -0.06 },
  });

  // Rep 1 completes cleanly at t=1750ms (Bicep Curl minRepMs=850ms)
  // Rep 2 rushes with elbow drift and completes 560ms later at t=2310ms (< 850ms!)
  const sequence = [
    { lm: curlAt(0), nowMs: 1000 },
    { lm: curlAt(0), nowMs: 1150 },
    { lm: curlAt(0.45), nowMs: 1300 },
    { lm: curlAt(1.0), nowMs: 1450 },
    { lm: curlAt(1.0), nowMs: 1600 },
    { lm: curlAt(0), nowMs: 1750 }, // Valid rep 1
    { lm: curlAt(0.45, 0.14), nowMs: 1890 },
    { lm: curlAt(1.0, 0.14), nowMs: 2030 },
    { lm: curlAt(1.0, 0.14), nowMs: 2170 },
    { lm: curlAt(0, 0), nowMs: 2310 }, // Invalid rep 2 at 560ms delta (< 850ms minRepMs)
  ];

  const r = runTimedFrames('Bicep Curl', sequence, { cameraView: 'front' });
  assert.equal(r.valid, 1);
  assert.equal(r.invalid, 1, `Fast second faulty rep must count as invalid; got reasons=${r.reasons.join(' | ')}`);
});

test('Shallow bad-form excursion returning early (<34% ROM) counts as INCORRECT rather than resetting silently', () => {
  const stand = () => makeBaseLandmarks();
  const shallowValgus = () => makeBaseLandmarks({
    [LM.LEFT_HIP]: { x: 0.56, y: 0.61, z: 0 },
    [LM.RIGHT_HIP]: { x: 0.44, y: 0.61, z: 0 },
    [LM.LEFT_KNEE]: { x: 0.505, y: 0.72, z: -0.04 },
    [LM.RIGHT_KNEE]: { x: 0.495, y: 0.72, z: -0.04 },
  });

  const sequence = [
    { lm: stand(), nowMs: 1000 },
    { lm: stand(), nowMs: 1150 },
    { lm: shallowValgus(), nowMs: 1300 },
    { lm: shallowValgus(), nowMs: 1450 },
    { lm: stand(), nowMs: 1600 },
  ];

  const r = runTimedFrames('Squat', sequence, { cameraView: 'front' });
  assert.equal(r.valid, 0);
  assert.equal(r.invalid, 1, 'Shallow knee valgus abort must be counted as invalid');
});

test('Sustained bad Plank and bad Wall Sit holds count INCORRECT reps after 3s instead of staying at 0', () => {
  const sagPlank = () => makeBaseLandmarks({
    [LM.NOSE]: { x: 0.16, y: 0.40, z: 0 },
    [LM.LEFT_SHOULDER]: { x: 0.25, y: 0.44, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.25, y: 0.44, z: 0.03 },
    [LM.LEFT_ELBOW]: { x: 0.25, y: 0.56, z: 0 },
    [LM.RIGHT_ELBOW]: { x: 0.25, y: 0.56, z: 0.03 },
    [LM.LEFT_WRIST]: { x: 0.25, y: 0.68, z: 0 },
    [LM.RIGHT_WRIST]: { x: 0.25, y: 0.68, z: 0.03 },
    [LM.LEFT_HIP]: { x: 0.48, y: 0.69, z: 0 }, // Deep sag
    [LM.RIGHT_HIP]: { x: 0.48, y: 0.69, z: 0.03 },
    [LM.LEFT_KNEE]: { x: 0.66, y: 0.62, z: 0 },
    [LM.RIGHT_KNEE]: { x: 0.66, y: 0.62, z: 0.03 },
    [LM.LEFT_ANKLE]: { x: 0.84, y: 0.68, z: 0 },
    [LM.RIGHT_ANKLE]: { x: 0.84, y: 0.68, z: 0.03 },
  });

  const plankFrames = Array.from({ length: 18 }, (_, i) => ({
    lm: sagPlank(),
    nowMs: 1000 + i * 250, // 4.25s total sustained sag
  }));
  const rp = runTimedFrames('Plank', plankFrames, { cameraView: 'side' });
  assert.equal(rp.valid, 0);
  assert.ok(rp.invalid >= 1, `Bad Plank held >3s must record invalid hold rep; got ${rp.invalid}`);

  const shallowWallSit = () => makeBaseLandmarks({
    [LM.LEFT_SHOULDER]: { x: 0.56, y: 0.30, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.56, y: 0.30, z: 0.03 },
    [LM.LEFT_HIP]: { x: 0.56, y: 0.55, z: 0 },
    [LM.RIGHT_HIP]: { x: 0.56, y: 0.55, z: 0.03 },
    [LM.LEFT_KNEE]: { x: 0.48, y: 0.72, z: 0 },
    [LM.RIGHT_KNEE]: { x: 0.48, y: 0.72, z: 0.03 },
    [LM.LEFT_ANKLE]: { x: 0.50, y: 0.90, z: 0 },
    [LM.RIGHT_ANKLE]: { x: 0.50, y: 0.90, z: 0.03 },
  });
  const wsFrames = Array.from({ length: 18 }, (_, i) => ({
    lm: shallowWallSit(),
    nowMs: 1000 + i * 250,
  }));
  const rw = runTimedFrames('Wall Sit', wsFrames, { cameraView: 'side' });
  assert.equal(rw.valid, 0);
  assert.ok(rw.invalid >= 1, `Bad Wall Sit held >3s must record invalid hold rep; got ${rw.invalid}`);
});

test('Incomplete extension stall in CONCENTRIC_PHASE completes as rejected incomplete rep instead of hanging forever', () => {
  // Bicep Curl reaches bottom (~45 deg), returns partway (~122 deg, returnThreshold=145), stalls 1.1s
  const curlAngle = (factor) => makeBaseLandmarks({
    [LM.LEFT_WRIST]: { x: 0.59, y: 0.52 - factor * 0.27, z: -0.06 },
    [LM.RIGHT_WRIST]: { x: 0.41, y: 0.52 - factor * 0.27, z: -0.06 },
  });
  const halfLockout = () => makeBaseLandmarks({
    [LM.LEFT_WRIST]: { x: 0.70, y: 0.43, z: -0.04 }, // ~116 deg (stopped short of 145 deg lockout)
    [LM.RIGHT_WRIST]: { x: 0.30, y: 0.43, z: -0.04 },
  });

  const frames = [
    { lm: curlAngle(0), nowMs: 1000 },
    { lm: curlAngle(0), nowMs: 1150 },
    { lm: curlAngle(0.5), nowMs: 1300 },
    { lm: curlAngle(1.0), nowMs: 1450 },
    { lm: curlAngle(1.0), nowMs: 1600 },
    ...Array.from({ length: 10 }, (_, i) => ({
      lm: halfLockout(),
      nowMs: 1750 + i * 120,
    })),
  ];

  const r = runTimedFrames('Bicep Curl', frames, { cameraView: 'front' });
  assert.equal(r.valid, 0);
  assert.ok(r.totalRejected >= 1, 'Incomplete bottom extension stall must emit a rejected/incomplete rep');
});

test('Sustained bad posture during High Knees counts invalid rep even when knees do not reach peak height', () => {
  const hunchedPartialKnee = (liftRatio = 0.08) => makeBaseLandmarks({
    [LM.LEFT_SHOULDER]: { x: 0.72, y: 0.27, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.56, y: 0.27, z: 0 },
    [LM.LEFT_KNEE]: { x: 0.56, y: 0.72 - liftRatio, z: 0 },
    [LM.LEFT_ANKLE]: { x: 0.56, y: 0.90 - liftRatio, z: 0 },
  });

  const frames = Array.from({ length: 12 }, (_, i) => ({
    lm: hunchedPartialKnee(i % 2 === 0 ? 0.12 : 0.115),
    nowMs: 1000 + i * 150,
  }));

  const r = runTimedFrames('High Knees', frames, { cameraView: 'front' });
  assert.equal(r.valid, 0);
  assert.ok(r.invalid >= 1, `Sustained hunched alternating motion must count invalid rep; got ${r.invalid}`);
});

test('Squat stiff-leg waist bow above enterMoveThreshold counts as INCORRECT when warning fires and recovers', () => {
  const bowAt = (drop) => makeBaseLandmarks({
    [LM.LEFT_SHOULDER]: { x: 0.58, y: 0.25 + drop, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.42, y: 0.25 + drop, z: 0 },
  });
  const frames = [0, 0, 0.05, 0.11, 0.12, 0.11, 0.04, 0, 0].map((drop, i) => ({
    lm: bowAt(drop),
    nowMs: 1000 + i * 150,
  }));

  const r = runTimedFrames('Squat', frames, { cameraView: 'front' });
  assert.equal(r.valid, 0);
  assert.equal(r.invalid, 1, `Stiff-leg waist bow must count 1 invalid rep; got ${r.invalid} (${r.reasons.join(' | ')})`);
});

test('Pre-enterMove Bicep Curl torso/elbow swing counts as INCORRECT when arms return to neutral start', () => {
  const swingCurl = (factor, driftX = 0) => makeBaseLandmarks({
    [LM.LEFT_ELBOW]: { x: 0.59 + driftX, y: 0.39, z: 0 },
    [LM.RIGHT_ELBOW]: { x: 0.41 - driftX, y: 0.39, z: 0 },
    [LM.LEFT_WRIST]: { x: 0.59 + driftX, y: 0.52 - factor * 0.08, z: -0.04 }, // stays >135 deg (> enterMove=128)
    [LM.RIGHT_WRIST]: { x: 0.41 - driftX, y: 0.52 - factor * 0.08, z: -0.04 },
  });

  const frames = [
    { lm: swingCurl(0, 0), nowMs: 1000 },
    { lm: swingCurl(0, 0), nowMs: 1150 },
    { lm: swingCurl(0.5, 0.14), nowMs: 1300 },
    { lm: swingCurl(0.8, 0.14), nowMs: 1450 },
    { lm: swingCurl(0.8, 0.14), nowMs: 1600 },
    { lm: swingCurl(0, 0), nowMs: 1750 },
    { lm: swingCurl(0, 0), nowMs: 1900 },
  ];

  const r = runTimedFrames('Bicep Curl', frames, { cameraView: 'front' });
  assert.equal(r.valid, 0);
  assert.equal(r.invalid, 1, `Pre-move elbow swing fault must count invalid rep; got ${r.invalid}`);
});

test('Squat stalling at peak depth with knee valgus counts INCORRECT instead of hanging forever', () => {
  const stand = () => makeBaseLandmarks();
  const deepValgus = (dx = 0) => makeBaseLandmarks({
    [LM.LEFT_HIP]: { x: 0.56, y: 0.71, z: 0 },
    [LM.RIGHT_HIP]: { x: 0.44, y: 0.71, z: 0 },
    [LM.LEFT_SHOULDER]: { x: 0.58, y: 0.41, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.42, y: 0.41, z: 0 },
    [LM.LEFT_KNEE]: { x: 0.505 + dx, y: 0.72, z: -0.04 },
    [LM.RIGHT_KNEE]: { x: 0.495 - dx, y: 0.72, z: -0.04 },
  });

  const frames = [
    { lm: stand(), nowMs: 1000 },
    { lm: stand(), nowMs: 1150 },
    ...Array.from({ length: 11 }, (_, i) => ({
      lm: deepValgus(i % 2 === 0 ? 0.002 : -0.002),
      nowMs: 1300 + i * 160,
    })),
  ];

  const r = runTimedFrames('Squat', frames, { cameraView: 'front' });
  assert.equal(r.valid, 0);
  assert.ok(r.invalid >= 1, `Sustained bottom valgus stall must count INCORRECT; got ${r.invalid}`);
});

test('Shaky partial return in CONCENTRIC_PHASE (35% return with ±4° tremor) counts rejected incomplete rep', () => {
  const curlAt = (factor, extraX = 0) => makeBaseLandmarks({
    [LM.LEFT_WRIST]: { x: 0.59 + extraX, y: 0.52 - factor * 0.27, z: -0.06 },
    [LM.RIGHT_WRIST]: { x: 0.41 - extraX, y: 0.52 - factor * 0.27, z: -0.06 },
  });

  // Returns ~35% of the way toward start (~95-100 deg, below returnThreshold=138) and shakes slightly for 1.1s
  const halfUp = (dx = 0, dy = 0) => makeBaseLandmarks({
    [LM.LEFT_WRIST]: { x: 0.68 + dx, y: 0.40 + dy, z: -0.04 },
    [LM.RIGHT_WRIST]: { x: 0.32 - dx, y: 0.40 + dy, z: -0.04 },
  });

  const frames = [
    { lm: curlAt(0), nowMs: 1000 },
    { lm: curlAt(0), nowMs: 1150 },
    { lm: curlAt(0.5), nowMs: 1300 },
    { lm: curlAt(1.0), nowMs: 1450 },
    { lm: curlAt(1.0), nowMs: 1600 },
    ...Array.from({ length: 9 }, (_, i) => ({
      lm: halfUp(i % 2 === 0 ? 0.004 : -0.004, i % 2 === 0 ? -0.004 : 0.004),
      nowMs: 1750 + i * 140,
    })),
  ];

  const r = runTimedFrames('Bicep Curl', frames, { cameraView: 'front' });
  assert.equal(r.valid, 0);
  assert.ok(r.totalRejected >= 1, `Shaky mid-concentric partial return stall must count rejected; got ${r.totalRejected}`);
});

test('Alternating High Knees mid-lift fault straightening on peak frame still counts INCORRECT (not VALID)', () => {
  const neutral = () => makeBaseLandmarks();
  const hunchedMidLift = () => makeBaseLandmarks({
    [LM.LEFT_SHOULDER]: { x: 0.72, y: 0.28, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.56, y: 0.28, z: 0 },
    [LM.LEFT_KNEE]: { x: 0.56, y: 0.63, z: 0 },
  });
  const uprightPeakKnee = () => makeBaseLandmarks({
    [LM.LEFT_KNEE]: { x: 0.56, y: 0.52, z: 0 },
    [LM.LEFT_ANKLE]: { x: 0.56, y: 0.72, z: 0 },
  });

  const frames = [
    { lm: neutral(), nowMs: 1000 },
    { lm: hunchedMidLift(), nowMs: 1150 },
    { lm: hunchedMidLift(), nowMs: 1300 },
    { lm: uprightPeakKnee(), nowMs: 1450 }, // momentarily straightens torso on peak frame!
    { lm: neutral(), nowMs: 1600 },
  ];

  const r = runTimedFrames('High Knees', frames, { cameraView: 'front' });
  assert.equal(r.valid, 0, 'Lift with confirmed hunching during ascent must NOT pass as valid');
  assert.equal(r.invalid, 1, `Expected 1 invalid High Knees rep; got ${r.invalid}`);
});

test('WorkoutEventManager commits all detected INCORRECT & INCOMPLETE outcomes into incorrectReps 1-for-1', () => {
  const mgr = createWorkoutEventManager();
  mgr.resetSession('Squat', 'en');

  const bowAt = (drop) => makeBaseLandmarks({
    [LM.LEFT_SHOULDER]: { x: 0.58, y: 0.25 + drop, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.42, y: 0.25 + drop, z: 0 },
  });

  const twoBowSequence = [
    0, 0, 0.05, 0.11, 0.12, 0.04, 0, 0,
    0.05, 0.11, 0.12, 0.04, 0, 0,
  ];
  let state = {};
  twoBowSequence.forEach((drop, idx) => {
    const nowMs = 1000 + idx * 150;
    const res = analyzePose(bowAt(drop), 'Squat', state, { cameraView: 'front', nowMs });
    state = res.newState;
    if (res.repCompleted) {
      mgr.commitRepetition(res, { language: 'en', frameTimestampMs: nowMs });
    }
  });

  const snap = mgr.getSnapshot();
  assert.equal(snap.correctReps, 0);
  assert.equal(snap.incorrectReps, 2, `Expected 2 invalid bow reps committed; got ${snap.incorrectReps}`);
});

function makePlankPoseLocal({ hipOffset = 0.0, elbowAngleDeg = 172, kneesTogether = false, kneeForward = false } = {}) {
  const bendFrac = Math.max(0, Math.min(1, (175 - elbowAngleDeg) / 100));
  const floorY = 0.68;
  const sx = 0.25;
  const sy = 0.44 + bendFrac * 0.14;
  const halfAngle = ((elbowAngleDeg / 2) * Math.PI) / 180;
  const ex = sx + Math.cos(halfAngle) * 0.12;
  const ey = (sy + floorY) / 2;
  const tHip = (0.48 - sx) / (0.84 - sx);
  const tKnee = (0.65 - sx) / (0.84 - sx);
  const hy = sy + tHip * (floorY - sy) + hipOffset;
  const ky = sy + tKnee * (floorY - sy) + hipOffset * 0.5;
  return makeBaseLandmarks({
    [LM.NOSE]: { x: 0.16, y: sy - 0.05, z: 0 },
    [LM.LEFT_SHOULDER]: { x: sx, y: sy, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: sx, y: sy, z: 0.04 },
    [LM.LEFT_ELBOW]: { x: ex, y: ey, z: 0 },
    [LM.RIGHT_ELBOW]: { x: ex, y: ey, z: 0.04 },
    [LM.LEFT_WRIST]: { x: 0.25, y: floorY, z: 0 },
    [LM.RIGHT_WRIST]: { x: 0.25, y: floorY, z: 0.04 },
    [LM.LEFT_HIP]: { x: 0.48, y: hy, z: 0 },
    [LM.RIGHT_HIP]: { x: 0.48, y: hy, z: 0.04 },
    [LM.LEFT_KNEE]: { x: kneesTogether || kneeForward ? 0.37 : 0.65, y: kneesTogether || kneeForward ? ky - 0.05 : ky, z: 0 },
    [LM.RIGHT_KNEE]: { x: kneesTogether ? 0.37 : 0.65, y: kneesTogether ? ky - 0.05 : ky, z: 0.04 },
    [LM.LEFT_ANKLE]: { x: 0.84, y: floorY, z: 0 },
    [LM.RIGHT_ANKLE]: { x: 0.84, y: floorY, z: 0.04 },
  });
}

test('Single-frame (150ms) peak fault counts INCORRECT across core exercises instead of passing as VALID', () => {
  // Squat: 1-frame bottom valgus
  const squat1f = [
    makeBaseLandmarks(),
    makeBaseLandmarks(),
    makeBaseLandmarks({ [LM.LEFT_HIP]: { x: 0.56, y: 0.63 }, [LM.RIGHT_HIP]: { x: 0.44, y: 0.63 }, [LM.LEFT_KNEE]: { x: 0.59, y: 0.72, z: -0.05 }, [LM.RIGHT_KNEE]: { x: 0.41, y: 0.72, z: -0.05 } }),
    makeBaseLandmarks({ [LM.LEFT_HIP]: { x: 0.56, y: 0.71 }, [LM.RIGHT_HIP]: { x: 0.44, y: 0.71 }, [LM.LEFT_KNEE]: { x: 0.505, y: 0.72, z: -0.05 }, [LM.RIGHT_KNEE]: { x: 0.495, y: 0.72, z: -0.05 } }),
    makeBaseLandmarks({ [LM.LEFT_HIP]: { x: 0.56, y: 0.63 }, [LM.RIGHT_HIP]: { x: 0.44, y: 0.63 }, [LM.LEFT_KNEE]: { x: 0.59, y: 0.72, z: -0.05 }, [LM.RIGHT_KNEE]: { x: 0.41, y: 0.72, z: -0.05 } }),
    makeBaseLandmarks(),
  ];
  const rSq = runTimedFrames('Squat', squat1f.map((lm, i) => ({ lm, nowMs: 1000 + i * 150 })), { cameraView: 'front' });
  assert.equal(rSq.valid, 0);
  assert.equal(rSq.invalid, 1, `1-frame bottom squat valgus must count 1 invalid; got ${rSq.invalid}`);

  // Push-up: 1-frame bottom hip sag
  const push1f = [
    makePlankPoseLocal({ elbowAngleDeg: 172 }),
    makePlankPoseLocal({ elbowAngleDeg: 172 }),
    makePlankPoseLocal({ elbowAngleDeg: 125 }),
    makePlankPoseLocal({ elbowAngleDeg: 80, hipOffset: 0.14 }),
    makePlankPoseLocal({ elbowAngleDeg: 125 }),
    makePlankPoseLocal({ elbowAngleDeg: 172 }),
  ];
  const rPu = runTimedFrames('Push-up', push1f.map((lm, i) => ({ lm, nowMs: 1000 + i * 150 })), { cameraView: 'side' });
  assert.equal(rPu.valid, 0);
  assert.equal(rPu.invalid, 1, `1-frame bottom pushup hip sag must count 1 invalid; got ${rPu.invalid}`);
});

test('Front-view foreshortened half Bicep Curl & straight-knee shallow Squat are rejected as incomplete (never valid)', () => {
  // Foreshortened camera-facing ~95deg half-curl (wrist bare millimeter above elbow, z toward camera)
  const halfFrontCurl = (factor) => makeBaseLandmarks({
    [LM.LEFT_WRIST]: { x: 0.59, y: 0.52 - factor * 0.27, z: -0.05 - factor * 0.08 },
    [LM.RIGHT_WRIST]: { x: 0.41, y: 0.52 - factor * 0.27, z: -0.05 - factor * 0.08 },
  });
  const curlSeq = [0, 0, 0.45, 0.55, 0.45, 0, 0].map((f, i) => ({ lm: halfFrontCurl(f), nowMs: 1000 + i * 150 }));
  const rCurl = runTimedFrames('Bicep Curl', curlSeq, { cameraView: 'front' });
  assert.equal(rCurl.valid, 0, 'Foreshortened half bicep curl pointing at camera must NEVER pass as valid');
  assert.equal(rCurl.incomplete, 1, `Half front-view curl must count INCOMPLETE; got inc=${rCurl.incomplete}`);

  // Shallow front half-squat (~128 deg without lateral knee bowing)
  const halfSquat = (d) => makeBaseLandmarks({
    [LM.LEFT_HIP]: { x: 0.56, y: 0.53 + d * 0.18 },
    [LM.RIGHT_HIP]: { x: 0.44, y: 0.53 + d * 0.18 },
    [LM.LEFT_SHOULDER]: { x: 0.58, y: 0.25 + d * 0.16 },
    [LM.RIGHT_SHOULDER]: { x: 0.42, y: 0.25 + d * 0.16 },
  });
  const sqSeq = [0, 0, 0.5, 0.6, 0.5, 0, 0].map((d, i) => ({ lm: halfSquat(d), nowMs: 1000 + i * 150 }));
  const rSq = runTimedFrames('Squat', sqSeq, { cameraView: 'front' });
  assert.equal(rSq.valid, 0);
  assert.equal(rSq.incomplete, 1, `Shallow front-view half squat must count INCOMPLETE; got inc=${rSq.incomplete}`);

  // True shallow Calf Raise (~6% heel lift < 8.5%)
  const calfAt = (lift) => makeBaseLandmarks({
    [LM.LEFT_HEEL]: { x: 0.56, y: 0.92 - lift },
    [LM.RIGHT_HEEL]: { x: 0.44, y: 0.92 - lift },
  });
  const crSeq = [0, 0, 0.011, 0.011, 0, 0].map((l, i) => ({ lm: calfAt(l), nowMs: 1000 + i * 150 }));
  const rCr = runTimedFrames('Calf Raise', crSeq, { cameraView: 'front' });
  assert.equal(rCr.valid, 0);
  assert.equal(rCr.incomplete, 1, `Shallow calf raise (<8.5%) must count INCOMPLETE; got inc=${rCr.incomplete}`);
});

test('Arm Circles catches one-arm circling & pendulum swing; Jumping Jack catches legs-only; Burpee catches squat-only', () => {
  // 1. One-arm Arm Circles
  const oneArmCircle = (deg) => {
    const r = (deg * Math.PI) / 180;
    return makeBaseLandmarks({
      [LM.LEFT_ELBOW]: { x: 0.58 + Math.cos(r) * 0.13, y: 0.25 + Math.sin(r) * 0.13 },
      [LM.LEFT_WRIST]: { x: 0.58 + Math.cos(r) * 0.26, y: 0.25 + Math.sin(r) * 0.26 },
    });
  };
  const rOneArm = runTimedFrames('Arm Circles', [0, 45, 90, 135, 180, 225, 270, 315, 360].map((d, i) => ({ lm: oneArmCircle(d), nowMs: 1000 + i * 150 })));
  assert.equal(rOneArm.valid, 0);
  assert.ok(rOneArm.invalid >= 1, 'One-arm Arm Circles must count INVALID instead of VALID');

  // 2. Pendulum waving back-and-forth
  const pendulumArm = [-10, 20, -10, 20, -10, 20, -10, 20, -10, 20].map((deg, i) => {
    const r = (deg * Math.PI) / 180;
    return {
      lm: makeBaseLandmarks({
        [LM.LEFT_ELBOW]: { x: 0.58 + Math.cos(r) * 0.13, y: 0.25 + Math.sin(r) * 0.13 },
        [LM.LEFT_WRIST]: { x: 0.58 + Math.cos(r) * 0.26, y: 0.25 + Math.sin(r) * 0.26 },
        [LM.RIGHT_ELBOW]: { x: 0.42 - Math.cos(r) * 0.13, y: 0.25 + Math.sin(r) * 0.13 },
        [LM.RIGHT_WRIST]: { x: 0.42 - Math.cos(r) * 0.26, y: 0.25 + Math.sin(r) * 0.26 },
      }),
      nowMs: 1000 + i * 150,
    };
  });
  const rPend = runTimedFrames('Arm Circles', pendulumArm);
  assert.equal(rPend.valid, 0);
  assert.ok(rPend.invalid >= 1, 'Pendulum waving must count INVALID instead of VALID');

  // 3. Jumping Jack legs-only (arms kept down at sides)
  const legsOnly = (spread) => makeBaseLandmarks({
    [LM.LEFT_ANKLE]: { x: 0.56 + spread, y: 0.90 },
    [LM.RIGHT_ANKLE]: { x: 0.44 - spread, y: 0.90 },
  });
  const rJack = runTimedFrames('Jumping Jack', [0, 0, 0.14, 0.14, 0, 0].map((s, i) => ({ lm: legsOnly(s), nowMs: 1000 + i * 150 })));
  assert.equal(rJack.valid, 0);
  assert.equal(rJack.invalid, 1, 'Jumping Jack without arm raise must count 1 invalid rep');

  // 4. Burpee squat-only without plank
  const crouchPose = (isDown) => makeBaseLandmarks({
    [LM.LEFT_HIP]: { x: 0.52, y: isDown ? 0.69 : 0.53 },
    [LM.RIGHT_HIP]: { x: 0.48, y: isDown ? 0.69 : 0.53 },
    [LM.LEFT_KNEE]: { x: isDown ? 0.44 : 0.52, y: 0.74 },
    [LM.RIGHT_KNEE]: { x: isDown ? 0.44 : 0.48, y: 0.74 },
    [LM.LEFT_SHOULDER]: { x: 0.48, y: isDown ? 0.43 : 0.25 },
    [LM.RIGHT_SHOULDER]: { x: 0.48, y: isDown ? 0.43 : 0.25 },
    [LM.LEFT_WRIST]: { x: 0.48, y: isDown ? 0.68 : 0.52 },
    [LM.RIGHT_WRIST]: { x: 0.48, y: isDown ? 0.68 : 0.52 },
  });
  const rBurp = runTimedFrames('Burpee', [false, false, true, true, false, false].map((d, i) => ({ lm: crouchPose(d), nowMs: 1000 + i * 150 })), { cameraView: 'side' });
  assert.equal(rBurp.valid, 0);
  assert.equal(rBurp.invalid, 1, 'Burpee crouch-only without plank must count 1 invalid rep');
});

test('Plank/Wall Sit count 2s bad holds without preserving prior hold credit after broken form; Alternating avoids double-counting & catches deadbands', () => {
  const goodPlank = makePlankPoseLocal({ hipOffset: 0 });
  const sagPlank = makePlankPoseLocal({ hipOffset: 0.14 });
  // 4.0s clean hold + 2.25s sag + 1.0s clean hold -> must emit 1 invalid (and 0 valid since break decayed credit)
  const plankSeq = [
    ...Array.from({ length: 17 }, (_, i) => ({ lm: goodPlank, nowMs: 1000 + i * 250 })), // 4.0s
    ...Array.from({ length: 10 }, (_, i) => ({ lm: sagPlank, nowMs: 5250 + i * 250 })),  // 2.25s bad
    ...Array.from({ length: 4 }, (_, i) => ({ lm: goodPlank, nowMs: 7750 + i * 250 })),  // 1.0s clean
  ];
  const rPlank = runTimedFrames('Plank', plankSeq, { cameraView: 'side' });
  assert.equal(rPlank.valid, 0, 'Broken plank mid-hold must decay accumulated hold credit instead of passing');
  assert.equal(rPlank.invalid, 1, `2.25s sag hold must count 1 invalid plank interval; got ${rPlank.invalid}`);

  // Alternating: 1 bad L->R direct transition (2 reps) + 1 bad hold + return must count exact reps without phantom return duplicate
  const badL = makeBaseLandmarks({
    [LM.LEFT_SHOULDER]: { x: 0.72, y: 0.27 },
    [LM.RIGHT_SHOULDER]: { x: 0.56, y: 0.27 },
    [LM.LEFT_KNEE]: { x: 0.56, y: 0.52 },
  });
  const badR = makeBaseLandmarks({
    [LM.LEFT_SHOULDER]: { x: 0.72, y: 0.27 },
    [LM.RIGHT_SHOULDER]: { x: 0.56, y: 0.27 },
    [LM.RIGHT_KNEE]: { x: 0.44, y: 0.52 },
  });
  const hkSeq = [
    makeBaseLandmarks(),
    badL, badL,
    badR, badR,
    makeBaseLandmarks(),
  ].map((lm, i) => ({ lm, nowMs: 1000 + i * 150 }));
  const rHK = runTimedFrames('High Knees', hkSeq, { cameraView: 'front' });
  assert.equal(rHK.valid, 0);
  assert.equal(rHK.invalid, 2, `2 bad alternating High Knees lifts must count exact 2 invalid reps (no phantom 3rd); got ${rHK.invalid}`);

  // Deadband partial knee lift cleanly returning -> INCOMPLETE
  const partialHK = makeBaseLandmarks({ [LM.LEFT_KNEE]: { x: 0.56, y: 0.60 } }); // dropRatio ~ 0.25 (between 0.18 and 0.36)
  const rHKPartial = runTimedFrames(
    'High Knees',
    [makeBaseLandmarks(), partialHK, partialHK, makeBaseLandmarks(), makeBaseLandmarks()].map((lm, i) => ({ lm, nowMs: 1000 + i * 150 })),
    { cameraView: 'front' }
  );
  assert.equal(rHKPartial.valid, 0);
  assert.equal(rHKPartial.incomplete, 1, 'High Knees deadband partial lift returning to neutral must count INCOMPLETE');

  // Mountain Climber flat-hip double-leg hop -> INCORRECT
  const rHop = runTimedFrames(
    'Mountain Climber',
    [goodPlank, goodPlank, makePlankPoseLocal({ kneesTogether: true }), makePlankPoseLocal({ kneesTogether: true }), goodPlank].map((lm, i) => ({ lm, nowMs: 1000 + i * 150 })),
    { cameraView: 'side' }
  );
  assert.equal(rHop.valid, 0);
  assert.ok(rHop.invalid >= 1, 'Mountain Climber double-leg hop must count invalid');

  // Verify WorkoutEventManager commits mixed INCORRECT + INCOMPLETE events into incorrectReps cleanly
  const halfSquatFrame = (d) => makeBaseLandmarks({
    [LM.LEFT_HIP]: { x: 0.56, y: 0.53 + d * 0.18 },
    [LM.RIGHT_HIP]: { x: 0.44, y: 0.53 + d * 0.18 },
    [LM.LEFT_SHOULDER]: { x: 0.58, y: 0.25 + d * 0.16 },
    [LM.RIGHT_SHOULDER]: { x: 0.42, y: 0.25 + d * 0.16 },
  });
  const mgr = createWorkoutEventManager();
  mgr.resetSession('Squat', 'en');
  let st = {};
  let now = 1000;
  for (const d of [0, 0, 0.5, 0.6, 0.5, 0, 0]) {
    const res = analyzePose(halfSquatFrame(d), 'Squat', st, { cameraView: 'front', nowMs: now });
    st = res.newState;
    if (res.repCompleted) mgr.commitRepetition(res, { language: 'en', frameTimestampMs: now });
    now += 150;
  }
  const snap2 = mgr.getSnapshot();
  assert.equal(snap2.correctReps, 0);
  assert.equal(snap2.incompleteReps, 1);
  assert.equal(snap2.incorrectReps, 1, 'UI incorrectReps counter must include incomplete reps too');
});

