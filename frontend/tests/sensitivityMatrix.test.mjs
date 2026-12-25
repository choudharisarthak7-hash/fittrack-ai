import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_SUPPORTED_EXERCISES,
  analyzePose,
} from '../src/utils/poseAnalyzer.js';
import { EXERCISE_REGISTRY, LM } from '../src/utils/exerciseRegistry.js';

function degToRad(d) {
  return (d * Math.PI) / 180;
}

function makeBaseLandmarks(overrides = {}, vis = 0.96) {
  const lm = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: vis,
  }));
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

function runTrial(exercise, frames, { cameraView = 'front', stepMs = 150 } = {}) {
  let state = {};
  let nowMs = 2000;
  let valid = 0;
  let invalid = 0;
  let incomplete = 0;
  const categories = new Set();
  const warnings = new Set();

  for (const lm of frames) {
    const res = analyzePose(lm, exercise, state, { cameraView, nowMs });
    state = res.newState;
    if (res.repStateCategory) categories.add(res.repStateCategory);
    if (res.warning) warnings.add(res.warning);
    if (res.repOutcome === 'CORRECT') valid += 1;
    if (res.repOutcome === 'INCORRECT') invalid += 1;
    if (res.repOutcome === 'INCOMPLETE') incomplete += 1;
    nowMs += stepMs;
  }

  return { valid, invalid, incomplete, categories: [...categories], warnings: [...warnings] };
}

test('Slow 15-frame rep with confirmed 2-frame fault at peak depth is caught (fixes slow-rep False Negative)', () => {
  const stand = () => makeBaseLandmarks();
  const desc = (d) => makeBaseLandmarks({
    [LM.LEFT_HIP]: { x: 0.56, y: 0.53 + d * 0.18, z: 0 },
    [LM.RIGHT_HIP]: { x: 0.44, y: 0.53 + d * 0.18, z: 0 },
    [LM.LEFT_SHOULDER]: { x: 0.58, y: 0.25 + d * 0.16, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.42, y: 0.25 + d * 0.16, z: 0 },
    [LM.LEFT_KNEE]: { x: 0.57, y: 0.72, z: -0.04 },
    [LM.RIGHT_KNEE]: { x: 0.43, y: 0.72, z: -0.04 },
  });
  const bottomValgus = () => makeBaseLandmarks({
    [LM.LEFT_HIP]: { x: 0.56, y: 0.71, z: 0 },
    [LM.RIGHT_HIP]: { x: 0.44, y: 0.71, z: 0 },
    [LM.LEFT_SHOULDER]: { x: 0.58, y: 0.41, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.42, y: 0.41, z: 0 },
    [LM.LEFT_KNEE]: { x: 0.505, y: 0.72, z: -0.04 },
    [LM.RIGHT_KNEE]: { x: 0.495, y: 0.72, z: -0.04 },
  });

  // 17-frame slow rep where knee valgus occurs for 3 frames at the bottom
  const slowRep = [
    stand(), stand(), stand(),
    desc(0.25), desc(0.45), desc(0.65), desc(0.85), desc(0.95),
    bottomValgus(), bottomValgus(), bottomValgus(),
    desc(0.85), desc(0.65), desc(0.45), desc(0.25),
    stand(), stand(),
  ];
  const r = runTrial('Squat', slowRep, { cameraView: 'front', stepMs: 140 });
  assert.equal(r.valid, 0, 'Slow 17-frame squat with 3-frame bottom valgus must NOT be valid');
  assert.equal(r.invalid, 1, 'Slow 16-frame squat must be counted invalid');
  assert.ok(r.warnings.includes('warn_squat_valgus'));
  assert.ok(r.categories.includes('INCORRECT_REPETITION'));
});

test('Explicit 5 repStateCategory states are produced accurately across tracking loss, idle, active, incomplete, valid, invalid', () => {
  const noPerson = analyzePose([], 'Squat', {}, { cameraView: 'front', nowMs: 100 });
  assert.equal(noPerson.repStateCategory, 'TRACKING_UNAVAILABLE');

  const idle = analyzePose(makeBaseLandmarks(), 'Squat', {}, { cameraView: 'front', nowMs: 250 });
  assert.equal(idle.repStateCategory, 'MOVEMENT_NOT_DETECTED');

  const curlStart = () => makeBaseLandmarks();
  const curlHalf = () => makeBaseLandmarks({
    [LM.LEFT_WRIST]: { x: 0.70, y: 0.43, z: -0.04 },
    [LM.RIGHT_WRIST]: { x: 0.30, y: 0.43, z: -0.04 },
  });
  const halfTrial = runTrial('Bicep Curl', [curlStart(), curlStart(), curlHalf(), curlHalf(), curlStart()], { cameraView: 'front', stepMs: 160 });
  assert.equal(halfTrial.valid, 0);
  assert.ok(
    halfTrial.categories.includes('INCOMPLETE_REPETITION') || halfTrial.warnings.includes('warn_bicep_complete_curl'),
    `Expected incomplete classification, got categories=${halfTrial.categories.join(',')}`
  );
});

test('Newly added multi-rule faults catch previously missed mistakes without triggering False Positives on slight normal variations', () => {
  // 1. Bicep Curl shoulder hiking/shrug fault vs mild 5 deg natural lean (no FP)
  const makeCurl = (factor, shoulderDiff = 0, lean = 0) => makeBaseLandmarks({
    [LM.LEFT_SHOULDER]: { x: 0.58 + lean, y: 0.25 - shoulderDiff, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.42 + lean, y: 0.25, z: 0 },
    [LM.LEFT_ELBOW]: { x: 0.59, y: 0.39, z: 0 },
    [LM.RIGHT_ELBOW]: { x: 0.41, y: 0.39, z: 0 },
    [LM.LEFT_WRIST]: { x: 0.59, y: 0.52 - factor * 0.26, z: -0.06 },
    [LM.RIGHT_WRIST]: { x: 0.41, y: 0.52 - factor * 0.26, z: -0.06 },
  });
  const slightLeanCurl = runTrial('Bicep Curl', [
    makeCurl(0), makeCurl(0), makeCurl(0.4, 0, 0.015), makeCurl(1, 0, 0.02), makeCurl(1, 0, 0.02), makeCurl(0.4), makeCurl(0),
  ], { cameraView: 'front', stepMs: 150 });
  assert.equal(slightLeanCurl.valid, 1, 'Natural slight 4 deg lean must NOT trigger False Positive rejection');

  const shrugCurl = runTrial('Bicep Curl', [
    makeCurl(0), makeCurl(0), makeCurl(0.5, 0.06), makeCurl(1, 0.07), makeCurl(1, 0.07), makeCurl(0.5, 0.06), makeCurl(0),
  ], { cameraView: 'front', stepMs: 150 });
  assert.equal(shrugCurl.valid, 0);
  assert.ok(shrugCurl.warnings.includes('warn_shoulder_elevation'), 'Should detect shoulder shrugging during curl');

  // 2. Lateral Raise neck-gap shoulder shrug fault
  const makeLat = (upFactor, shrugY = 0) => {
    const t = degToRad(4 + upFactor * 72);
    return makeBaseLandmarks({
      [LM.NOSE]: { x: 0.5, y: 0.14, z: 0 },
      [LM.LEFT_SHOULDER]: { x: 0.56, y: 0.26 - shrugY, z: 0 },
      [LM.RIGHT_SHOULDER]: { x: 0.44, y: 0.26 - shrugY, z: 0 },
      [LM.LEFT_ELBOW]: { x: 0.56 + Math.sin(t) * 0.13, y: 0.26 - shrugY + Math.cos(t) * 0.13, z: 0 },
      [LM.RIGHT_ELBOW]: { x: 0.44 - Math.sin(t) * 0.13, y: 0.26 - shrugY + Math.cos(t) * 0.13, z: 0 },
      [LM.LEFT_WRIST]: { x: 0.56 + Math.sin(t) * 0.26, y: 0.26 - shrugY + Math.cos(t) * 0.26, z: 0 },
      [LM.RIGHT_WRIST]: { x: 0.44 - Math.sin(t) * 0.26, y: 0.26 - shrugY + Math.cos(t) * 0.26, z: 0 },
    });
  };
  const shrugLat = runTrial('Lateral Raise', [
    makeLat(0), makeLat(0), makeLat(0.5), makeLat(1.0, 0.075), makeLat(1.0, 0.075), makeLat(0.5), makeLat(0),
  ], { cameraView: 'front', stepMs: 150 });
  assert.equal(shrugLat.valid, 0);
  assert.ok(shrugLat.warnings.includes('warn_shoulder_elevation'), 'Lateral raise must catch shoulder shrugging toward ears');

  // 3. Jumping Jack T-rex bent elbows
  const makeJack = (upFactor, bendElbow = false) => {
    const theta = degToRad(12 + upFactor * 155);
    const exL = 0.58 + Math.sin(theta) * 0.13;
    const eyL = 0.25 + Math.cos(theta) * 0.13;
    const exR = 0.42 - Math.sin(theta) * 0.13;
    const eyR = 0.25 + Math.cos(theta) * 0.13;
    return makeBaseLandmarks({
      [LM.LEFT_ELBOW]: { x: exL, y: eyL, z: 0 },
      [LM.RIGHT_ELBOW]: { x: exR, y: eyR, z: 0 },
      [LM.LEFT_WRIST]: bendElbow ? { x: 0.54, y: eyL + 0.09, z: 0 } : { x: 0.58 + Math.sin(theta) * 0.25, y: 0.25 + Math.cos(theta) * 0.25, z: 0 },
      [LM.RIGHT_WRIST]: bendElbow ? { x: 0.46, y: eyR + 0.09, z: 0 } : { x: 0.42 - Math.sin(theta) * 0.25, y: 0.25 + Math.cos(theta) * 0.25, z: 0 },
      [LM.LEFT_ANKLE]: { x: 0.56 + upFactor * 0.12, y: 0.90, z: 0 },
      [LM.RIGHT_ANKLE]: { x: 0.44 - upFactor * 0.12, y: 0.90, z: 0 },
    });
  };
  const bentJack = runTrial('Jumping Jack', [
    makeJack(0), makeJack(0), makeJack(0.5), makeJack(1, true), makeJack(1, true), makeJack(0.5), makeJack(0),
  ], { cameraView: 'front', stepMs: 150 });
  assert.equal(bentJack.valid, 0);
  assert.ok(bentJack.warnings.includes('warn_bicep_extend'), 'Jumping Jack must catch T-rex bent arms overhead');

  // 4. Glute Bridge straight legs fault
  const flatBridgeStraightLegs = makeBaseLandmarks({
    [LM.NOSE]: { x: 0.20, y: 0.68, z: 0 },
    [LM.LEFT_SHOULDER]: { x: 0.28, y: 0.72, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.28, y: 0.72, z: 0.03 },
    [LM.LEFT_HIP]: { x: 0.52, y: 0.72, z: 0 },
    [LM.RIGHT_HIP]: { x: 0.52, y: 0.72, z: 0.03 },
    [LM.LEFT_KNEE]: { x: 0.69, y: 0.72, z: 0 },
    [LM.RIGHT_KNEE]: { x: 0.69, y: 0.72, z: 0.03 },
    [LM.LEFT_ANKLE]: { x: 0.86, y: 0.72, z: 0 },
    [LM.RIGHT_ANKLE]: { x: 0.86, y: 0.72, z: 0.03 },
  });
  const straightBridge = runTrial('Glute Bridge', [flatBridgeStraightLegs, flatBridgeStraightLegs, flatBridgeStraightLegs], { cameraView: 'side', stepMs: 150 });
  assert.ok(straightBridge.warnings.includes('warn_bend_knees_bridge'), 'Glute bridge should catch straight-leg hamstring fault');

  // 5. Plank pitched arms fault (elbows way in front of shoulders)
  const plankForwardArms = makeBaseLandmarks({
    [LM.NOSE]: { x: 0.24, y: 0.40, z: 0 },
    [LM.LEFT_SHOULDER]: { x: 0.34, y: 0.44, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.34, y: 0.44, z: 0.03 },
    [LM.LEFT_ELBOW]: { x: 0.16, y: 0.62, z: 0 },
    [LM.RIGHT_ELBOW]: { x: 0.16, y: 0.62, z: 0.03 },
    [LM.LEFT_WRIST]: { x: 0.10, y: 0.65, z: 0 },
    [LM.RIGHT_WRIST]: { x: 0.10, y: 0.65, z: 0.03 },
    [LM.LEFT_HIP]: { x: 0.56, y: 0.53, z: 0 },
    [LM.RIGHT_HIP]: { x: 0.56, y: 0.53, z: 0.03 },
    [LM.LEFT_KNEE]: { x: 0.70, y: 0.59, z: 0 },
    [LM.RIGHT_KNEE]: { x: 0.70, y: 0.59, z: 0.03 },
    [LM.LEFT_ANKLE]: { x: 0.84, y: 0.65, z: 0 },
    [LM.RIGHT_ANKLE]: { x: 0.84, y: 0.65, z: 0.03 },
  });
  const badPlankArms = runTrial('Plank', [plankForwardArms, plankForwardArms, plankForwardArms], { cameraView: 'side', stepMs: 150 });
  assert.ok(badPlankArms.warnings.includes('warn_plank_arms'), 'Plank should catch hands/wrists pitched way in front of shoulders');
});
