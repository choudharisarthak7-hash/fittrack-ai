import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePose } from '../src/utils/poseAnalyzer.js';
import { LM } from '../src/utils/exerciseRegistry.js';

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
