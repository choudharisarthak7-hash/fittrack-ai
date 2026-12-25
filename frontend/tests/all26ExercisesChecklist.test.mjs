import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_SUPPORTED_EXERCISES,
  analyzePose,
  checkPositionReadiness,
  smoothLandmarksAdaptive,
} from '../src/utils/poseAnalyzer.js';
import { EXERCISE_REGISTRY, LM } from '../src/utils/exerciseRegistry.js';

function degToRad(d) {
  return (d * Math.PI) / 180;
}

function makeBaseLandmarks(overrides = {}, defaultVis = 0.96) {
  const lm = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: defaultVis,
  }));

  // Default clean upright front-facing human skeleton
  lm[LM.NOSE] = { x: 0.5, y: 0.14, z: -0.05, visibility: defaultVis };
  lm[LM.LEFT_EYE] = { x: 0.52, y: 0.12, z: -0.05, visibility: defaultVis };
  lm[LM.RIGHT_EYE] = { x: 0.48, y: 0.12, z: -0.05, visibility: defaultVis };
  lm[LM.LEFT_EAR] = { x: 0.55, y: 0.14, z: 0.0, visibility: defaultVis };
  lm[LM.RIGHT_EAR] = { x: 0.45, y: 0.14, z: 0.0, visibility: defaultVis };

  lm[LM.LEFT_SHOULDER] = { x: 0.60, y: 0.25, z: 0.0, visibility: defaultVis };
  lm[LM.RIGHT_SHOULDER] = { x: 0.40, y: 0.25, z: 0.0, visibility: defaultVis };
  lm[LM.LEFT_ELBOW] = { x: 0.62, y: 0.39, z: 0.0, visibility: defaultVis };
  lm[LM.RIGHT_ELBOW] = { x: 0.38, y: 0.39, z: 0.0, visibility: defaultVis };
  lm[LM.LEFT_WRIST] = { x: 0.62, y: 0.52, z: 0.0, visibility: defaultVis };
  lm[LM.RIGHT_WRIST] = { x: 0.38, y: 0.52, z: 0.0, visibility: defaultVis };

  lm[LM.LEFT_HIP] = { x: 0.57, y: 0.53, z: 0.0, visibility: defaultVis };
  lm[LM.RIGHT_HIP] = { x: 0.43, y: 0.53, z: 0.0, visibility: defaultVis };
  lm[LM.LEFT_KNEE] = { x: 0.57, y: 0.72, z: 0.0, visibility: defaultVis };
  lm[LM.RIGHT_KNEE] = { x: 0.43, y: 0.72, z: 0.0, visibility: defaultVis };
  lm[LM.LEFT_ANKLE] = { x: 0.57, y: 0.90, z: 0.0, visibility: defaultVis };
  lm[LM.RIGHT_ANKLE] = { x: 0.43, y: 0.90, z: 0.0, visibility: defaultVis };
  lm[LM.LEFT_HEEL] = { x: 0.57, y: 0.92, z: 0.02, visibility: defaultVis };
  lm[LM.RIGHT_HEEL] = { x: 0.43, y: 0.92, z: 0.02, visibility: defaultVis };
  lm[LM.LEFT_FOOT_INDEX] = { x: 0.58, y: 0.93, z: -0.04, visibility: defaultVis };
  lm[LM.RIGHT_FOOT_INDEX] = { x: 0.42, y: 0.93, z: -0.04, visibility: defaultVis };

  for (const [idxStr, pt] of Object.entries(overrides)) {
    const idx = Number(idxStr);
    lm[idx] = { ...lm[idx], ...pt };
  }
  return lm;
}

// Side-view horizontal floor pose (Plank / Push-up / Mountain Climber / Burpee plank)
function makePlankPose({
  hipOffset = 0.0,
  elbowAngleDeg = 172,
  leftKneeForward = false,
} = {}) {
  // Side profile facing left: floor wrists stay anchored near y=0.68; lowering body brings shoulders closer to floor
  const bendFrac = Math.max(0, Math.min(1, (175 - elbowAngleDeg) / 100));
  const floorY = 0.68;
  const wy = floorY;
  const wx = 0.25;
  const sx = 0.25;
  const sy = 0.44 + bendFrac * 0.14;
  // Place elbow using exact upper/forearm bend behind wx so shoulder->elbow->wrist === elbowAngleDeg
  const halfAngle = degToRad(elbowAngleDeg / 2);
  const armSeg = 0.12;
  const midY = (sy + wy) / 2;
  const ex = sx + Math.cos(halfAngle) * armSeg;
  const ey = midY;

  const ay = floorY;
  const tHip = (0.48 - sx) / (0.84 - sx);
  const tKnee = (0.65 - sx) / (0.84 - sx);
  const hy = sy + tHip * (ay - sy) + hipOffset;
  const ky = sy + tKnee * (ay - sy) + hipOffset * 0.5;

  const lkx = leftKneeForward ? 0.37 : 0.65;
  const lky = leftKneeForward ? ky - 0.05 : ky;

  return makeBaseLandmarks({
    [LM.NOSE]: { x: 0.16, y: sy - 0.05, z: 0 },
    [LM.LEFT_EAR]: { x: 0.19, y: sy - 0.06, z: 0 },
    [LM.RIGHT_EAR]: { x: 0.19, y: sy - 0.06, z: 0.03 },
    [LM.LEFT_SHOULDER]: { x: sx, y: sy, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: sx, y: sy, z: 0.04 },
    [LM.LEFT_ELBOW]: { x: ex, y: ey, z: 0 },
    [LM.RIGHT_ELBOW]: { x: ex, y: ey, z: 0.04 },
    [LM.LEFT_WRIST]: { x: wx, y: wy, z: 0 },
    [LM.RIGHT_WRIST]: { x: wx, y: wy, z: 0.04 },
    [LM.LEFT_HIP]: { x: 0.48, y: hy, z: 0 },
    [LM.RIGHT_HIP]: { x: 0.48, y: hy, z: 0.04 },
    [LM.LEFT_KNEE]: { x: lkx, y: lky, z: 0 },
    [LM.RIGHT_KNEE]: { x: 0.65, y: ky, z: 0.04 },
    [LM.LEFT_ANKLE]: { x: 0.84, y: ay, z: 0 },
    [LM.RIGHT_ANKLE]: { x: 0.84, y: ay, z: 0.04 },
    [LM.LEFT_HEEL]: { x: 0.85, y: ay + 0.02, z: 0 },
    [LM.RIGHT_HEEL]: { x: 0.85, y: ay + 0.02, z: 0.04 },
  });
}

// Side-view supine pose (Glute Bridge, Leg Raise, Crunch, Sit-up, Bicycle Crunch)
function makeSupinePose({
  torsoLift = 0.0,
  hipLift = 0.0,
  leftLegDeg = 8,
  rightLegDeg = 8,
  kneeFlexDeg = 174,
} = {}) {
  // Supine facing right: shoulders at x=0.25..0.35, hips at x=0.52, legs extending +x
  const hx = 0.52;
  const hy = 0.72 - hipLift;
  const sx = 0.28 + torsoLift * 0.45;
  const sy = 0.72 - torsoLift;

  const lRad = degToRad(leftLegDeg);
  const rRad = degToRad(rightLegDeg);
  const thigh = 0.17;
  const shin = 0.17;
  const lkx = hx + Math.cos(lRad) * thigh;
  const lky = hy - Math.sin(lRad) * thigh;
  const rkx = hx + Math.cos(rRad) * thigh;
  const rky = hy - Math.sin(rRad) * thigh;

  // Bend shin downward from thigh angle by (180 - kneeFlexDeg)
  const shinBendRad = degToRad(180 - kneeFlexDeg);
  const lax = lkx + Math.cos(lRad - shinBendRad) * shin;
  const lay = lky - Math.sin(lRad - shinBendRad) * shin;
  const rax = rkx + Math.cos(rRad - shinBendRad) * shin;
  const ray = rky - Math.sin(rRad - shinBendRad) * shin;

  return makeBaseLandmarks({
    [LM.NOSE]: { x: sx - 0.08, y: sy - 0.04, z: 0 },
    [LM.LEFT_EAR]: { x: sx - 0.05, y: sy - 0.04, z: 0 },
    [LM.RIGHT_EAR]: { x: sx - 0.05, y: sy - 0.04, z: 0.03 },
    [LM.LEFT_SHOULDER]: { x: sx, y: sy, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: sx, y: sy, z: 0.04 },
    [LM.LEFT_ELBOW]: { x: sx + 0.05, y: sy + 0.03, z: 0 },
    [LM.RIGHT_ELBOW]: { x: sx + 0.05, y: sy + 0.03, z: 0.04 },
    [LM.LEFT_WRIST]: { x: sx + 0.08, y: sy + 0.02, z: 0 },
    [LM.RIGHT_WRIST]: { x: sx + 0.08, y: sy + 0.02, z: 0.04 },
    [LM.LEFT_HIP]: { x: hx, y: hy, z: 0 },
    [LM.RIGHT_HIP]: { x: hx, y: hy, z: 0.04 },
    [LM.LEFT_KNEE]: { x: lkx, y: lky, z: 0 },
    [LM.RIGHT_KNEE]: { x: rkx, y: rky, z: 0.04 },
    [LM.LEFT_ANKLE]: { x: lax, y: lay, z: 0 },
    [LM.RIGHT_ANKLE]: { x: rax, y: ray, z: 0.04 },
    [LM.LEFT_HEEL]: { x: lax, y: lay + 0.02, z: 0 },
    [LM.RIGHT_HEEL]: { x: rax, y: ray + 0.02, z: 0.04 },
  });
}

// Side-view seated Tricep Dip pose
function makeSeatedDipPose({ elbowAngleDeg = 168, torsoLean = 0.01 } = {}) {
  const sy = 0.40 + (170 - elbowAngleDeg) * 0.0011;
  const sx = 0.49;
  const hx = 0.50;
  const hy = 0.56 + (170 - elbowAngleDeg) * 0.0011;
  const half = degToRad(elbowAngleDeg / 2);
  const ex = sx - Math.cos(half) * 0.10;
  const ey = (sy + 0.62) / 2;
  return makeBaseLandmarks({
    [LM.NOSE]: { x: sx - torsoLean - 0.02, y: sy - 0.09, z: 0 },
    [LM.LEFT_SHOULDER]: { x: sx - torsoLean, y: sy, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: sx - torsoLean, y: sy, z: 0.03 },
    [LM.LEFT_ELBOW]: { x: ex, y: ey, z: 0 },
    [LM.RIGHT_ELBOW]: { x: ex, y: ey, z: 0.03 },
    [LM.LEFT_WRIST]: { x: sx + 0.01, y: 0.62, z: 0 },
    [LM.RIGHT_WRIST]: { x: sx + 0.01, y: 0.62, z: 0.03 },
    [LM.LEFT_HIP]: { x: hx, y: hy, z: 0 },
    [LM.RIGHT_HIP]: { x: hx, y: hy, z: 0.03 },
    [LM.LEFT_KNEE]: { x: 0.68, y: 0.58, z: 0 },
    [LM.RIGHT_KNEE]: { x: 0.68, y: 0.58, z: 0.03 },
    [LM.LEFT_ANKLE]: { x: 0.72, y: 0.80, z: 0 },
    [LM.RIGHT_ANKLE]: { x: 0.72, y: 0.80, z: 0.03 },
  });
}

// Side-view Squat / Wall Sit / Lunge / Calf Raise / Tricep Dip / Tricep Extension / Burpee
function makeSideStandingPose({
  kneeAngleDeg = 175,
  torsoLeanForward = 0.02,
  hipDropY = 0.0,
  heelLift = 0.0,
  armExtendAngleDeg = null,
} = {}) {
  const ay = 0.90;
  const ky = 0.72 + hipDropY * 0.25;
  const kx = 0.48 - (180 - kneeAngleDeg) * 0.0011;
  const hy = 0.53 + hipDropY;
  const hx = 0.50 + (180 - kneeAngleDeg) * 0.0008;
  const sy = hy - 0.27 + torsoLeanForward * 0.35;
  const sx = hx - torsoLeanForward;

  const overrides = {
    [LM.NOSE]: { x: sx - 0.03, y: sy - 0.09, z: 0 },
    [LM.LEFT_EAR]: { x: sx, y: sy - 0.09, z: 0 },
    [LM.RIGHT_EAR]: { x: sx, y: sy - 0.09, z: 0.03 },
    [LM.LEFT_SHOULDER]: { x: sx, y: sy, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: sx, y: sy, z: 0.03 },
    [LM.LEFT_ELBOW]: { x: sx + 0.02, y: sy + 0.13, z: 0 },
    [LM.RIGHT_ELBOW]: { x: sx + 0.02, y: sy + 0.13, z: 0.03 },
    [LM.LEFT_WRIST]: { x: sx - 0.02, y: sy + 0.24, z: 0 },
    [LM.RIGHT_WRIST]: { x: sx - 0.02, y: sy + 0.24, z: 0.03 },
    [LM.LEFT_HIP]: { x: hx, y: hy, z: 0 },
    [LM.RIGHT_HIP]: { x: hx, y: hy, z: 0.03 },
    [LM.LEFT_KNEE]: { x: kx, y: ky, z: 0 },
    [LM.RIGHT_KNEE]: { x: kx + 0.02, y: ky, z: 0.03 },
    [LM.LEFT_ANKLE]: { x: 0.50, y: ay - heelLift, z: 0 },
    [LM.RIGHT_ANKLE]: { x: 0.50, y: ay - heelLift, z: 0.03 },
    [LM.LEFT_HEEL]: { x: 0.53, y: ay + 0.02 - heelLift * 1.4, z: 0 },
    [LM.RIGHT_HEEL]: { x: 0.53, y: ay + 0.02 - heelLift * 1.4, z: 0.03 },
    [LM.LEFT_FOOT_INDEX]: { x: 0.44, y: ay + 0.02, z: 0 },
    [LM.RIGHT_FOOT_INDEX]: { x: 0.44, y: ay + 0.02, z: 0.03 },
  };

  if (armExtendAngleDeg != null) {
    // Overhead tricep extension
    const ex = sx;
    const ey = sy - 0.13;
    const rad = degToRad(180 - armExtendAngleDeg);
    const wx = ex + Math.sin(rad) * 0.12;
    const wy = ey - Math.cos(rad) * 0.12;
    overrides[LM.LEFT_ELBOW] = { x: ex, y: ey, z: 0 };
    overrides[LM.RIGHT_ELBOW] = { x: ex, y: ey, z: 0.03 };
    overrides[LM.LEFT_WRIST] = { x: wx, y: wy, z: 0 };
    overrides[LM.RIGHT_WRIST] = { x: wx, y: wy, z: 0.03 };
  }

  return makeBaseLandmarks(overrides);
}

// Front-view Curl / Raise / Press / Squat / Jack / Knee march builders
function makeFrontArmsPose({
  armDownFactor = 0, // 0 = hanging straight, 1 = curled up (bicep/hammer)
  elbowDriftX = 0,
  elbowForwardZ = 0,
  torsoTiltX = 0,
  asymmetricRightFactor = null,
} = {}) {
  const sy = 0.25;
  const lsx = 0.60 + torsoTiltX;
  const rsx = 0.40 + torsoTiltX;
  const lex = 0.62 + elbowDriftX + torsoTiltX * 0.4;
  const rex = 0.38 - elbowDriftX + torsoTiltX * 0.4;
  const ley = 0.39 - elbowForwardZ * 0.05;
  const rey = 0.39 - elbowForwardZ * 0.05;

  const rf = asymmetricRightFactor ?? armDownFactor;
  // Curl moves wrist from y=0.52 (elbow+0.13) up to y=0.25 (elbow-0.14)
  const lwy = ley + 0.13 - armDownFactor * 0.27;
  const rwy = rey + 0.13 - rf * 0.27;
  const lwx = lex + armDownFactor * 0.01;
  const rwx = rex - rf * 0.01;

  return makeBaseLandmarks({
    [LM.NOSE]: { x: 0.50 + torsoTiltX, y: 0.14, z: -0.05 },
    [LM.LEFT_SHOULDER]: { x: lsx, y: sy, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: rsx, y: sy, z: 0 },
    [LM.LEFT_ELBOW]: { x: lex, y: ley, z: -elbowForwardZ },
    [LM.RIGHT_ELBOW]: { x: rex, y: rey, z: -elbowForwardZ },
    [LM.LEFT_WRIST]: { x: lwx, y: lwy, z: -0.05 - armDownFactor * 0.08 },
    [LM.RIGHT_WRIST]: { x: rwx, y: rwy, z: -0.05 - rf * 0.08 },
  });
}

function makeFrontPressOrRaisePose({
  angleUp = 0, // 0 = sides/rack, 1 = full overhead/goal
  mode = 'press', // 'press' | 'lateral' | 'front' | 'circles' | 'warmup' | 'jack'
  rightFraction = 1,
  shoulderShrug = 0,
  backArchZ = 0,
} = {}) {
  const sy = 0.25 - shoulderShrug;
  const lsx = 0.60;
  const rsx = 0.40;

  if (mode === 'press') {
    const tL = angleUp;
    const tR = angleUp * rightFraction;
    const lex = 0.68 - tL * 0.07;
    const rex = 0.32 + tR * 0.07;
    const ley = 0.26 - tL * 0.10;
    const rey = 0.26 - tR * 0.10;
    const lwx = 0.67 - tL * 0.07;
    const rwx = 0.33 + tR * 0.07;
    const lwy = 0.21 - tL * 0.17;
    const rwy = 0.21 - tR * 0.17;
    return makeBaseLandmarks({
      [LM.LEFT_SHOULDER]: { x: lsx, y: sy, z: 0 },
      [LM.RIGHT_SHOULDER]: { x: rsx, y: sy, z: 0 },
      [LM.LEFT_ELBOW]: { x: lex, y: ley, z: 0 },
      [LM.RIGHT_ELBOW]: { x: rex, y: rey, z: 0 },
      [LM.LEFT_WRIST]: { x: lwx, y: lwy, z: 0 },
      [LM.RIGHT_WRIST]: { x: rwx, y: rwy, z: 0 },
      [LM.LEFT_HIP]: { x: 0.57, y: 0.53, z: backArchZ },
      [LM.RIGHT_HIP]: { x: 0.43, y: 0.53, z: backArchZ },
    });
  }

  if (mode === 'lateral' || mode === 'circles' || mode === 'warmup') {
    const sweepDeg = mode === 'warmup' ? 105 : 72;
    const thetaL = degToRad(4 + angleUp * sweepDeg);
    const thetaR = degToRad(4 + sweepDeg * angleUp * rightFraction);
    const span = 0.26;
    const sxLat = mode === 'lateral' ? 0.57 : lsx;
    const rxLat = mode === 'lateral' ? 0.43 : rsx;
    return makeBaseLandmarks({
      [LM.LEFT_SHOULDER]: { x: sxLat, y: sy, z: 0 },
      [LM.RIGHT_SHOULDER]: { x: rxLat, y: sy, z: 0 },
      [LM.LEFT_ELBOW]: { x: sxLat + Math.sin(thetaL) * 0.13, y: sy + Math.cos(thetaL) * 0.13, z: 0 },
      [LM.RIGHT_ELBOW]: { x: rxLat - Math.sin(thetaR) * 0.13, y: sy + Math.cos(thetaR) * 0.13, z: 0 },
      [LM.LEFT_WRIST]: { x: sxLat + Math.sin(thetaL) * span, y: sy + Math.cos(thetaL) * span, z: 0 },
      [LM.RIGHT_WRIST]: { x: rxLat - Math.sin(thetaR) * span, y: sy + Math.cos(thetaR) * span, z: 0 },
    });
  }

  if (mode === 'front') {
    // Side view facing right: wrists swing forward (+x) and upward
    const theta = degToRad(10 + angleUp * 82);
    const armElbowAngle = 0.02;
    return makeBaseLandmarks({
      [LM.NOSE]: { x: 0.48, y: 0.14, z: 0 },
      [LM.LEFT_SHOULDER]: { x: 0.45, y: sy, z: 0 },
      [LM.RIGHT_SHOULDER]: { x: 0.45, y: sy, z: 0.03 },
      [LM.LEFT_ELBOW]: { x: 0.45 + Math.sin(theta) * 0.13, y: sy + Math.cos(theta) * 0.13, z: 0 },
      [LM.RIGHT_ELBOW]: { x: 0.45 + Math.sin(theta) * 0.13, y: sy + Math.cos(theta) * 0.13, z: 0.03 },
      [LM.LEFT_WRIST]: { x: 0.45 + Math.sin(theta) * 0.25 + armElbowAngle, y: sy + Math.cos(theta) * 0.25, z: 0 },
      [LM.RIGHT_WRIST]: { x: 0.45 + Math.sin(theta) * 0.25 + armElbowAngle, y: sy + Math.cos(theta) * 0.25, z: 0.03 },
      [LM.LEFT_HIP]: { x: 0.45, y: 0.53, z: 0 },
      [LM.RIGHT_HIP]: { x: 0.45, y: 0.53, z: 0.03 },
    });
  }

  // jumping jack
  const armTheta = degToRad(12 + angleUp * 155);
  const footSpread = angleUp * 0.11 * rightFraction;
  return makeBaseLandmarks({
    [LM.LEFT_ELBOW]: { x: lsx + Math.sin(armTheta) * 0.13, y: sy + Math.cos(armTheta) * 0.13, z: 0 },
    [LM.RIGHT_ELBOW]: { x: rsx - Math.sin(armTheta) * 0.13, y: sy + Math.cos(armTheta) * 0.13, z: 0 },
    [LM.LEFT_WRIST]: { x: lsx + Math.sin(armTheta) * 0.25, y: sy + Math.cos(armTheta) * 0.25, z: 0 },
    [LM.RIGHT_WRIST]: { x: rsx - Math.sin(armTheta) * 0.25, y: sy + Math.cos(armTheta) * 0.25, z: 0 },
    [LM.LEFT_ANKLE]: { x: 0.57 + footSpread, y: 0.90, z: 0 },
    [LM.RIGHT_ANKLE]: { x: 0.43 - footSpread, y: 0.90, z: 0 },
  });
}

function makeFrontSquatPose({ depth = 0, kneeValgus = 0, forwardCompression = 0, hipDrop = 0 } = {}) {
  // depth 0..1 shifts hip down toward knee height
  const hyL = 0.53 + depth * 0.18 + hipDrop;
  const hyR = 0.53 + depth * 0.18;
  const sy = 0.25 + depth * 0.16 + forwardCompression * 0.16;
  const lkx = 0.59 - kneeValgus;
  const rkx = 0.41 + kneeValgus;
  return makeBaseLandmarks({
    [LM.NOSE]: { x: 0.5, y: 0.14 + depth * 0.16 + forwardCompression * 0.16, z: -0.05 },
    [LM.LEFT_SHOULDER]: { x: 0.60, y: sy, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.40, y: sy, z: 0 },
    [LM.LEFT_ELBOW]: { x: 0.62, y: sy + 0.14, z: 0 },
    [LM.RIGHT_ELBOW]: { x: 0.38, y: sy + 0.14, z: 0 },
    [LM.LEFT_WRIST]: { x: 0.61, y: sy + 0.25, z: -0.04 },
    [LM.RIGHT_WRIST]: { x: 0.39, y: sy + 0.25, z: -0.04 },
    [LM.LEFT_HIP]: { x: 0.57, y: hyL, z: 0 },
    [LM.RIGHT_HIP]: { x: 0.43, y: hyR, z: 0 },
    [LM.LEFT_KNEE]: { x: lkx, y: 0.72, z: -0.04 },
    [LM.RIGHT_KNEE]: { x: rkx, y: 0.72, z: -0.04 },
    [LM.LEFT_ANKLE]: { x: 0.58, y: 0.90, z: 0 },
    [LM.RIGHT_ANKLE]: { x: 0.42, y: 0.90, z: 0 },
  });
}

function makeFrontKneeLiftPose({ side = 'neutral', lift = 0, torsoLean = 0 } = {}) {
  // lift 0..1 raises target knee y from 0.72 up toward 0.46
  const lky = side === 'left' ? 0.72 - lift * 0.26 : 0.72;
  const lay = side === 'left' ? 0.90 - lift * 0.22 : 0.90;
  const rky = side === 'right' ? 0.72 - lift * 0.26 : 0.72;
  const ray = side === 'right' ? 0.90 - lift * 0.22 : 0.90;

  return makeBaseLandmarks({
    [LM.LEFT_SHOULDER]: { x: 0.60 + torsoLean, y: 0.25, z: 0 },
    [LM.RIGHT_SHOULDER]: { x: 0.40 + torsoLean, y: 0.25, z: 0 },
    [LM.LEFT_KNEE]: { x: 0.57, y: lky, z: side === 'left' ? -0.10 : 0 },
    [LM.LEFT_ANKLE]: { x: 0.57, y: lay, z: 0 },
    [LM.RIGHT_KNEE]: { x: 0.43, y: rky, z: side === 'right' ? -0.10 : 0 },
    [LM.RIGHT_ANKLE]: { x: 0.43, y: ray, z: 0 },
  });
}

// Per-exercise builder producing clean Start, Peak, Incomplete, BadPosture, WrongStart, and Ready frames
function buildExerciseFrames(exerciseName) {
  switch (exerciseName) {
    case 'Bicep Curl':
    case 'Hammer Curl':
      return {
        view: 'front',
        start: () => makeFrontArmsPose({ armDownFactor: 0.0 }),
        ecc: () => [
          makeFrontArmsPose({ armDownFactor: 0.35 }),
          makeFrontArmsPose({ armDownFactor: 0.7 }),
        ],
        peak: () => makeFrontArmsPose({ armDownFactor: 1.0 }),
        halfPeak: () => makeFrontArmsPose({ armDownFactor: 0.48 }),
        badPosture: () => makeFrontArmsPose({ armDownFactor: 1.0, elbowDriftX: 0.13, torsoTiltX: 0.14 }),
      };
    case 'Shoulder Press':
      return {
        view: 'front',
        start: () => makeFrontPressOrRaisePose({ angleUp: 0.0, mode: 'press' }),
        ecc: () => [
          makeFrontPressOrRaisePose({ angleUp: 0.4, mode: 'press' }),
          makeFrontPressOrRaisePose({ angleUp: 0.7, mode: 'press' }),
        ],
        peak: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'press' }),
        halfPeak: () => makeFrontPressOrRaisePose({ angleUp: 0.45, mode: 'press' }),
        badPosture: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'press', rightFraction: 0.45 }),
      };
    case 'Lateral Raise':
      return {
        view: 'front',
        start: () => makeFrontPressOrRaisePose({ angleUp: 0.0, mode: 'lateral' }),
        ecc: () => [
          makeFrontPressOrRaisePose({ angleUp: 0.45, mode: 'lateral' }),
          makeFrontPressOrRaisePose({ angleUp: 0.75, mode: 'lateral' }),
        ],
        peak: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'lateral' }),
        halfPeak: () => makeFrontPressOrRaisePose({ angleUp: 0.4, mode: 'lateral' }),
        badPosture: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'lateral', shoulderShrug: 0.09, rightFraction: 0.55 }),
      };
    case 'Arm Circles':
      return {
        view: 'front',
        start: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'circles' }),
        ecc: () => [0, 45, 90, 135, 180, 225, 270, 315, 360].map((deg) => {
          const r = degToRad(deg);
          const lsx = 0.60;
          const sy = 0.25;
          const rsx = 0.40;
          return makeBaseLandmarks({
            [LM.LEFT_ELBOW]: { x: lsx + Math.cos(r) * 0.13, y: sy + Math.sin(r) * 0.13, z: 0 },
            [LM.RIGHT_ELBOW]: { x: rsx - Math.cos(r) * 0.13, y: sy + Math.sin(r) * 0.13, z: 0 },
            [LM.LEFT_WRIST]: { x: lsx + Math.cos(r) * 0.26, y: sy + Math.sin(r) * 0.26, z: 0 },
            [LM.RIGHT_WRIST]: { x: rsx - Math.cos(r) * 0.26, y: sy + Math.sin(r) * 0.26, z: 0 },
          });
        }),
        peak: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'circles' }),
        halfPeak: () => makeFrontPressOrRaisePose({ angleUp: 0.4, mode: 'circles' }),
        badPosture: () => makeFrontArmsPose({ armDownFactor: 0.9, torsoTiltX: 0.18 }),
      };
    case 'Shoulder Warm-up': {
      return {
        view: 'front',
        start: () => makeFrontPressOrRaisePose({ angleUp: 0.0, mode: 'warmup' }),
        ecc: () => [
          makeFrontPressOrRaisePose({ angleUp: 0.4, mode: 'warmup' }),
          makeFrontPressOrRaisePose({ angleUp: 0.7, mode: 'warmup' }),
        ],
        peak: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'warmup' }),
        halfPeak: () => makeFrontPressOrRaisePose({ angleUp: 0.35, mode: 'warmup' }),
        badPosture: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'warmup', shoulderShrug: 0.09, rightFraction: 0.55 }),
      };
    }
    case 'Front Raise':
      return {
        view: 'side',
        start: () => makeFrontPressOrRaisePose({ angleUp: 0.0, mode: 'front' }),
        ecc: () => [
          makeFrontPressOrRaisePose({ angleUp: 0.4, mode: 'front' }),
          makeFrontPressOrRaisePose({ angleUp: 0.7, mode: 'front' }),
        ],
        peak: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'front' }),
        halfPeak: () => makeFrontPressOrRaisePose({ angleUp: 0.35, mode: 'front' }),
        badPosture: () => makeFrontPressOrRaisePose({ angleUp: 1.45, mode: 'front' }),
      };
    case 'Jumping Jack':
      return {
        view: 'front',
        start: () => makeFrontPressOrRaisePose({ angleUp: 0.0, mode: 'jack' }),
        ecc: () => [
          makeFrontPressOrRaisePose({ angleUp: 0.45, mode: 'jack' }),
          makeFrontPressOrRaisePose({ angleUp: 0.75, mode: 'jack' }),
        ],
        peak: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'jack' }),
        halfPeak: () => makeFrontPressOrRaisePose({ angleUp: 0.4, mode: 'jack' }),
        badPosture: () => makeFrontPressOrRaisePose({ angleUp: 1.0, mode: 'jack', rightFraction: 0.05 }),
      };
    case 'Squat':
      return {
        view: 'front',
        start: () => makeFrontSquatPose({ depth: 0 }),
        ecc: () => [
          makeFrontSquatPose({ depth: 0.4 }),
          makeFrontSquatPose({ depth: 0.75 }),
        ],
        peak: () => makeFrontSquatPose({ depth: 1.0 }),
        halfPeak: () => makeFrontSquatPose({ depth: 0.3 }),
        badPosture: () => makeFrontSquatPose({ depth: 1.0, kneeValgus: 0.10, forwardCompression: 0.9 }),
      };
    case 'High Knees':
    case 'Marching in Place':
      return {
        view: 'front',
        start: () => makeFrontKneeLiftPose({ side: 'neutral', lift: 0 }),
        ecc: () => [makeFrontKneeLiftPose({ side: 'left', lift: 0.5 })],
        peak: () => makeFrontKneeLiftPose({ side: 'left', lift: 1.0 }),
        halfPeak: () => makeFrontKneeLiftPose({ side: 'left', lift: 0.25 }),
        badPosture: () => makeFrontKneeLiftPose({ side: 'left', lift: 1.0, torsoLean: 0.16 }),
      };
    case 'Lunge':
      return {
        view: 'side',
        start: () => makeSideStandingPose({ kneeAngleDeg: 174 }),
        ecc: () => [
          makeSideStandingPose({ kneeAngleDeg: 125, hipDropY: 0.08 }),
          makeSideStandingPose({ kneeAngleDeg: 100, hipDropY: 0.14 }),
        ],
        peak: () => makeSideStandingPose({ kneeAngleDeg: 84, hipDropY: 0.19 }),
        halfPeak: () => makeSideStandingPose({ kneeAngleDeg: 132, hipDropY: 0.07 }),
        badPosture: () => makeSideStandingPose({ kneeAngleDeg: 90, hipDropY: 0.17, torsoLeanForward: 0.18 }),
      };
    case 'Calf Raise':
      return {
        view: 'front',
        start: () => makeSideStandingPose({ heelLift: 0.0 }),
        ecc: () => [makeSideStandingPose({ heelLift: 0.025 })],
        peak: () => makeSideStandingPose({ heelLift: 0.055 }),
        halfPeak: () => makeSideStandingPose({ heelLift: 0.01 }),
        badPosture: () => makeSideStandingPose({ heelLift: 0.055, torsoLeanForward: 0.16 }),
      };
    // Side-view required exercises
    case 'Push-up':
      return {
        view: 'side',
        start: () => makePlankPose({ elbowAngleDeg: 172 }),
        ecc: () => [
          makePlankPose({ elbowAngleDeg: 125 }),
          makePlankPose({ elbowAngleDeg: 95 }),
        ],
        peak: () => makePlankPose({ elbowAngleDeg: 75 }),
        halfPeak: () => makePlankPose({ elbowAngleDeg: 130 }),
        badPosture: () => makePlankPose({ elbowAngleDeg: 80, hipOffset: 0.14 }),
      };
    case 'Plank':
      return {
        view: 'side',
        isStaticHold: true,
        start: () => makePlankPose({ hipOffset: 0.0 }),
        ecc: () => [makePlankPose({ hipOffset: 0.0 })],
        peak: () => makePlankPose({ hipOffset: 0.0 }),
        halfPeak: () => makePlankPose({ hipOffset: 0.0 }),
        badPosture: () => makePlankPose({ hipOffset: 0.15 }),
      };
    case 'Wall Sit': {
      const chairSit = () => makeBaseLandmarks({
        [LM.NOSE]: { x: 0.54, y: 0.36, z: 0 },
        [LM.LEFT_SHOULDER]: { x: 0.56, y: 0.45, z: 0 },
        [LM.RIGHT_SHOULDER]: { x: 0.56, y: 0.45, z: 0.03 },
        [LM.LEFT_HIP]: { x: 0.56, y: 0.72, z: 0 },
        [LM.RIGHT_HIP]: { x: 0.56, y: 0.72, z: 0.03 },
        [LM.LEFT_KNEE]: { x: 0.38, y: 0.72, z: 0 },
        [LM.RIGHT_KNEE]: { x: 0.38, y: 0.72, z: 0.03 },
        [LM.LEFT_ANKLE]: { x: 0.38, y: 0.90, z: 0 },
        [LM.RIGHT_ANKLE]: { x: 0.38, y: 0.90, z: 0.03 },
      });
      return {
        view: 'side',
        isStaticHold: true,
        start: chairSit,
        ecc: () => [chairSit()],
        peak: chairSit,
        halfPeak: () => makeSideStandingPose({ kneeAngleDeg: 145, hipDropY: 0.06 }),
        badPosture: () => makeSideStandingPose({ kneeAngleDeg: 145, hipDropY: 0.05, torsoLeanForward: 0.18 }),
      };
    }
    case 'Mountain Climber':
      return {
        view: 'side',
        start: () => makePlankPose({ leftKneeForward: false }),
        ecc: () => [makePlankPose({ leftKneeForward: true })],
        peak: () => makePlankPose({ leftKneeForward: true }),
        halfPeak: () => makePlankPose({ leftKneeForward: false }),
        badPosture: () => makePlankPose({ leftKneeForward: true, hipOffset: 0.15 }),
      };
    case 'Tricep Dip':
      return {
        view: 'side',
        start: () => makeSeatedDipPose({ elbowAngleDeg: 168 }),
        ecc: () => [makeSeatedDipPose({ elbowAngleDeg: 120 }), makeSeatedDipPose({ elbowAngleDeg: 95 })],
        peak: () => makeSeatedDipPose({ elbowAngleDeg: 80 }),
        halfPeak: () => makeSeatedDipPose({ elbowAngleDeg: 130 }),
        badPosture: () => makeSeatedDipPose({ elbowAngleDeg: 85, torsoLean: 0.18 }),
      };
    case 'Tricep Extension':
      return {
        view: 'side',
        start: () => makeSideStandingPose({ armExtendAngleDeg: 55 }),
        ecc: () => [makeSideStandingPose({ armExtendAngleDeg: 105 })],
        peak: () => makeSideStandingPose({ armExtendAngleDeg: 168 }),
        halfPeak: () => makeSideStandingPose({ armExtendAngleDeg: 95 }),
        badPosture: () => makeSideStandingPose({ armExtendAngleDeg: 165, torsoLeanForward: 0.18 }),
      };
    case 'Glute Bridge':
      return {
        view: 'side',
        start: () => makeSupinePose({ hipLift: 0.0, kneeFlexDeg: 82, leftLegDeg: 52, rightLegDeg: 52 }),
        ecc: () => [makeSupinePose({ hipLift: 0.09, kneeFlexDeg: 82, leftLegDeg: 40, rightLegDeg: 40 })],
        peak: () => makeSupinePose({ hipLift: 0.17, kneeFlexDeg: 82, leftLegDeg: 28, rightLegDeg: 28 }),
        halfPeak: () => makeSupinePose({ hipLift: 0.05, kneeFlexDeg: 82, leftLegDeg: 46, rightLegDeg: 46 }),
        badPosture: () => makeSupinePose({ hipLift: 0.25, kneeFlexDeg: 82, leftLegDeg: 15, rightLegDeg: 15 }),
      };
    case 'Leg Raise':
      return {
        view: 'side',
        start: () => makeSupinePose({ leftLegDeg: 8, rightLegDeg: 8, kneeFlexDeg: 175 }),
        ecc: () => [makeSupinePose({ leftLegDeg: 45, rightLegDeg: 45, kneeFlexDeg: 175 })],
        peak: () => makeSupinePose({ leftLegDeg: 85, rightLegDeg: 85, kneeFlexDeg: 175 }),
        halfPeak: () => makeSupinePose({ leftLegDeg: 35, rightLegDeg: 35, kneeFlexDeg: 175 }),
        badPosture: () => makeSupinePose({ leftLegDeg: 80, rightLegDeg: 80, kneeFlexDeg: 105 }),
      };
    case 'Crunch':
      return {
        view: 'side',
        start: () => makeSupinePose({ torsoLift: 0.0, kneeFlexDeg: 86, leftLegDeg: 32, rightLegDeg: 32 }),
        ecc: () => [makeSupinePose({ torsoLift: 0.12, kneeFlexDeg: 86, leftLegDeg: 32, rightLegDeg: 32 })],
        peak: () => makeSupinePose({ torsoLift: 0.18, kneeFlexDeg: 86, leftLegDeg: 32, rightLegDeg: 32 }),
        halfPeak: () => makeSupinePose({ torsoLift: 0.04, kneeFlexDeg: 86, leftLegDeg: 32, rightLegDeg: 32 }),
        badPosture: () => makeSupinePose({ torsoLift: 0.14, hipLift: 0.14, kneeFlexDeg: 86, leftLegDeg: 32, rightLegDeg: 32 }),
      };
    case 'Sit-up':
      return {
        view: 'side',
        start: () => makeSupinePose({ torsoLift: 0.0, kneeFlexDeg: 86, leftLegDeg: 32, rightLegDeg: 32 }),
        ecc: () => [makeSupinePose({ torsoLift: 0.15, kneeFlexDeg: 86, leftLegDeg: 32, rightLegDeg: 32 })],
        peak: () => makeSupinePose({ torsoLift: 0.34, kneeFlexDeg: 86, leftLegDeg: 32, rightLegDeg: 32 }),
        halfPeak: () => makeSupinePose({ torsoLift: 0.04, kneeFlexDeg: 86, leftLegDeg: 32, rightLegDeg: 32 }),
        badPosture: () => makeSupinePose({ torsoLift: 0.04, kneeFlexDeg: 158, leftLegDeg: 10, rightLegDeg: 10 }),
      };
    case 'Bicycle Crunch': {
      const neutral = () => makeBaseLandmarks({
        [LM.LEFT_SHOULDER]: { x: 0.42, y: 0.34, z: 0 },
        [LM.RIGHT_SHOULDER]: { x: 0.32, y: 0.34, z: 0 },
        [LM.LEFT_ELBOW]: { x: 0.46, y: 0.28, z: 0 },
        [LM.RIGHT_ELBOW]: { x: 0.28, y: 0.28, z: 0 },
        [LM.LEFT_HIP]: { x: 0.56, y: 0.54, z: 0.12 },
        [LM.RIGHT_HIP]: { x: 0.44, y: 0.54, z: 0.12 },
        [LM.LEFT_KNEE]: { x: 0.56, y: 0.72, z: 0 },
        [LM.RIGHT_KNEE]: { x: 0.44, y: 0.72, z: 0 },
      });
      const crossLeft = () => makeBaseLandmarks({
        [LM.LEFT_SHOULDER]: { x: 0.42, y: 0.34, z: 0 },
        [LM.RIGHT_SHOULDER]: { x: 0.32, y: 0.34, z: 0 },
        [LM.LEFT_ELBOW]: { x: 0.52, y: 0.45, z: 0 },
        [LM.RIGHT_ELBOW]: { x: 0.28, y: 0.28, z: 0 },
        [LM.LEFT_HIP]: { x: 0.56, y: 0.54, z: 0.12 },
        [LM.RIGHT_HIP]: { x: 0.44, y: 0.54, z: 0.12 },
        [LM.RIGHT_KNEE]: { x: 0.51, y: 0.48, z: 0 },
        [LM.LEFT_KNEE]: { x: 0.56, y: 0.76, z: 0 },
      });
      return {
        view: 'side',
        isAlternating: true,
        start: neutral,
        ecc: () => [crossLeft()],
        peak: crossLeft,
        halfPeak: neutral,
        badPosture: () => makeBaseLandmarks({
          [LM.LEFT_SHOULDER]: { x: 0.58, y: 0.25, z: 0 },
          [LM.RIGHT_SHOULDER]: { x: 0.42, y: 0.25, z: 0 },
          [LM.LEFT_ELBOW]: { x: 0.52, y: 0.45, z: 0 },
          [LM.RIGHT_KNEE]: { x: 0.51, y: 0.48, z: 0 },
        }),
      };
    }
    case 'Russian Twist': {
      const neutral = () => makeBaseLandmarks({
        [LM.LEFT_SHOULDER]: { x: 0.47, y: 0.34, z: 0 },
        [LM.RIGHT_SHOULDER]: { x: 0.31, y: 0.34, z: 0 },
        [LM.LEFT_WRIST]: { x: 0.52, y: 0.45, z: -0.05 },
        [LM.RIGHT_WRIST]: { x: 0.48, y: 0.45, z: -0.05 },
        [LM.LEFT_HIP]: { x: 0.56, y: 0.53, z: 0.14 },
        [LM.RIGHT_HIP]: { x: 0.44, y: 0.53, z: 0.14 },
      });
      const twistLeft = () => makeBaseLandmarks({
        [LM.LEFT_SHOULDER]: { x: 0.47, y: 0.34, z: 0 },
        [LM.RIGHT_SHOULDER]: { x: 0.31, y: 0.34, z: 0 },
        [LM.LEFT_WRIST]: { x: 0.38, y: 0.48, z: -0.05 },
        [LM.RIGHT_WRIST]: { x: 0.35, y: 0.48, z: -0.05 },
        [LM.LEFT_HIP]: { x: 0.56, y: 0.53, z: 0.14 },
        [LM.RIGHT_HIP]: { x: 0.44, y: 0.53, z: 0.14 },
      });
      return {
        view: 'front',
        isAlternating: true,
        start: neutral,
        ecc: () => [twistLeft()],
        peak: twistLeft,
        halfPeak: neutral,
        badPosture: () => makeBaseLandmarks({
          [LM.LEFT_SHOULDER]: { x: 0.59, y: 0.25, z: 0 },
          [LM.RIGHT_SHOULDER]: { x: 0.41, y: 0.25, z: 0 },
          [LM.LEFT_WRIST]: { x: 0.38, y: 0.48, z: -0.05 },
          [LM.RIGHT_WRIST]: { x: 0.35, y: 0.48, z: -0.05 },
        }),
      };
    }
    case 'Burpee':
      return {
        view: 'side',
        start: () => makeSideStandingPose({ kneeAngleDeg: 172 }),
        ecc: () => [
          makeSideStandingPose({ kneeAngleDeg: 105, hipDropY: 0.16 }),
          makePlankPose({ elbowAngleDeg: 170 }),
        ],
        peak: () => makePlankPose({ elbowAngleDeg: 85 }),
        halfPeak: () => makeSideStandingPose({ kneeAngleDeg: 135, hipDropY: 0.08 }),
        badPosture: () => makePlankPose({ elbowAngleDeg: 165, hipOffset: 0.16 }),
      };
    default:
      throw new Error(`No frame builder for ${exerciseName}`);
  }
}

function runSequence(exerciseName, frames, { cameraView = 'front', stepMs = 150 } = {}) {
  let state = {};
  let now = 1000;
  let validReps = 0;
  let invalidReps = 0;
  let incompleteReps = 0;
  const faults = new Set();
  let lastResult = null;

  for (const lm of frames) {
    const res = analyzePose(lm, exerciseName, state, { cameraView, nowMs: now });
    state = res.newState;
    lastResult = res;
    if (res.repOutcome === 'CORRECT') validReps += 1;
    if (res.repOutcome === 'INCORRECT') invalidReps += 1;
    if (res.repOutcome === 'INCOMPLETE') incompleteReps += 1;
    if (res.warning) faults.add(res.warning);
    for (const err of res.repErrors || []) faults.add(err);
    now += stepMs;
  }

  return { validReps, invalidReps, incompleteReps, faults: [...faults], lastResult, state };
}

test('ALL_SUPPORTED_EXERCISES has exact 26 exercises matching EXERCISE_REGISTRY', () => {
  assert.equal(ALL_SUPPORTED_EXERCISES.length, 26);
  for (const ex of ALL_SUPPORTED_EXERCISES) {
    assert.ok(EXERCISE_REGISTRY[ex], `Missing registry spec for ${ex}`);
  }
});

for (const exerciseName of ALL_SUPPORTED_EXERCISES) {
  test(`Checklist [7 scenarios]: ${exerciseName}`, () => {
    const spec = EXERCISE_REGISTRY[exerciseName];
    const b = buildExerciseFrames(exerciseName);

    // 1. Correct complete rep
    const startHold = Array.from({ length: 4 }, () => b.start());
    if (b.isStaticHold) {
      const holdFrames = [...startHold, ...Array.from({ length: 35 }, () => b.peak())];
      const r1 = runSequence(exerciseName, holdFrames, { cameraView: b.view, stepMs: 200 });
      assert.ok(r1.lastResult.detected, `${exerciseName} hold should be detected`);
      assert.ok(r1.validReps >= 1, `${exerciseName} hold should count at least 1 timed interval after 5s`);
      assert.equal(r1.invalidReps, 0, `${exerciseName} hold should not record invalid rep`);
    } else {
      const repFrames = [
        ...startHold,
        ...b.ecc(),
        b.peak(),
        b.peak(),
        ...[...b.ecc()].reverse(),
        b.start(),
        b.start(),
      ];
      const r1 = runSequence(exerciseName, repFrames, { cameraView: b.view, stepMs: 150 });
      assert.ok(
        r1.validReps >= 1,
        `${exerciseName} Scenario 1 (correct complete rep) failed: valid=${r1.validReps}, invalid=${r1.invalidReps}, faults=${r1.faults.join(',')}, stage=${r1.state?.stage}`
      );
    }

    // 2. Incorrect posture
    if (b.isStaticHold) {
      const badHold = [...startHold, ...Array.from({ length: 8 }, () => b.badPosture())];
      const r2 = runSequence(exerciseName, badHold, { cameraView: b.view, stepMs: 150 });
      assert.ok(
        r2.faults.length > 0 || r2.lastResult.isFormCorrect === false || r2.invalidReps > 0,
        `${exerciseName} Scenario 2 (incorrect posture hold) expected fault or isFormCorrect=false`
      );
    } else {
      const badFrames = [
        ...startHold,
        ...b.ecc(),
        b.badPosture(),
        b.badPosture(),
        ...[...b.ecc()].reverse(),
        b.start(),
      ];
      const r2 = runSequence(exerciseName, badFrames, { cameraView: b.view, stepMs: 150 });
      assert.ok(
        r2.validReps === 0 || r2.invalidReps > 0 || r2.faults.length > 0,
        `${exerciseName} Scenario 2 (incorrect posture) failed: accepted valid=${r2.validReps} with 0 faults`
      );
      assert.ok(
        r2.faults.length > 0 || r2.invalidReps > 0,
        `${exerciseName} Scenario 2 (incorrect posture) expected at least one fault/invalid rep`
      );
    }

    // 3. Incomplete repetition (must never increment validReps)
    if (!b.isStaticHold) {
      const incFrames = [
        ...startHold,
        b.halfPeak(),
        b.halfPeak(),
        b.start(),
        b.start(),
      ];
      const r3 = runSequence(exerciseName, incFrames, { cameraView: b.view, stepMs: 150 });
      assert.equal(
        r3.validReps,
        0,
        `${exerciseName} Scenario 3 (incomplete rep) must never count valid`
      );
    }

    // 4. Incorrect starting position (enter directly at peak / wrong start)
    if (!b.isStaticHold) {
      const altExercises = ['High Knees', 'Marching in Place', 'Mountain Climber', 'Bicycle Crunch', 'Russian Twist'];
      const badStartFrames = altExercises.includes(exerciseName)
        ? [b.badPosture(), b.badPosture(), b.badPosture()]
        : [b.peak(), b.peak(), b.start(), b.start()];
      const r4 = runSequence(exerciseName, badStartFrames, { cameraView: b.view, stepMs: 150 });
      assert.equal(
        r4.validReps,
        0,
        `${exerciseName} Scenario 4 (wrong start position) must not count valid rep`
      );
    }

    // 5. Missing or low-confidence landmarks
    const lowVis = makeBaseLandmarks({}, 0.1);
    const r5 = analyzePose(lowVis, exerciseName, {}, { cameraView: b.view, nowMs: 2000 });
    assert.ok(
      r5.cameraPositionStatus !== 'READY' || r5.detected === false,
      `${exerciseName} Scenario 5 (low visibility) must block READY analysis`
    );

    // 6. Temporary 2-frame landmark drop with smoothLandmarksAdaptive
    let filterState = { prev: null, missingCounts: {} };
    const clean1 = b.start();
    const s1 = smoothLandmarksAdaptive(clean1, filterState);
    filterState = s1.filterState;
    const dropped = clean1.map((pt) => ({ ...pt, visibility: 0.02 }));
    const s2 = smoothLandmarksAdaptive(dropped, filterState);
    filterState = s2.filterState;
    const s3 = smoothLandmarksAdaptive(dropped, filterState);
    filterState = s3.filterState;
    assert.ok(s2.landmarks[LM.LEFT_SHOULDER], '2-frame drop preserves landmark slot safely');
    const recovered = smoothLandmarksAdaptive(b.start(), filterState);
    assert.equal(recovered.landmarks.length, 33, `${exerciseName} Scenario 6 recovers full 33 landmarks`);

    // 7. Wrong camera angle check
    if (spec.frontViewSupport === 'unsupported') {
      const frontCheck = checkPositionReadiness(b.start(), exerciseName, { cameraView: 'front' });
      assert.equal(frontCheck.isReady, false, `${exerciseName} must block front view`);
      assert.equal(frontCheck.viewCompatibility.supported, false);
      const sideCheck = checkPositionReadiness(b.start(), exerciseName, { cameraView: 'side' });
      assert.equal(sideCheck.isReady, true, `${exerciseName} should allow side view`);
    } else {
      const frontCheck = checkPositionReadiness(makeFrontArmsPose({}), exerciseName, { cameraView: 'front' });
      assert.equal(frontCheck.viewCompatibility.supported, true, `${exerciseName} supports front view`);
    }
  });
}
