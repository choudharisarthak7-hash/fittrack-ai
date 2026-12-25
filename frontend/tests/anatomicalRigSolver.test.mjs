import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  AnatomicalRigSolver,
  buildGripFingerAngles,
  resolveHandGripAnchor,
  sampleAngleKeyframes,
} from '../src/utils/anatomy/anatomicalRigSolver.js';
import {
  ALL_ANATOMY_EXERCISES,
  resolveAnatomyExercise,
} from '../src/utils/anatomy/exerciseMotionCatalog.js';

const maleMeta = JSON.parse(
  fs.readFileSync(new URL('../public/models/anatomy/human-muscle-rig.json', import.meta.url), 'utf8'),
);
const femaleMeta = JSON.parse(
  fs.readFileSync(new URL('../public/models/anatomy/human-muscle-rig.female.json', import.meta.url), 'utf8'),
);

function getJointPos(solver, angles, jointName) {
  const quats = solver.solve(angles);
  const floor = solver.estimateFloorTranslation(quats);
  const { position } = solver.world(quats, floor);
  return position[solver.index.get(jointName)];
}

test('AnatomicalRigSolver initializes 76 joints on both male and female metadata with drivers and ease joints', () => {
  for (const [label, meta] of [['male', maleMeta], ['female', femaleMeta]]) {
    const solver = new AnatomicalRigSolver(meta);
    assert.equal(solver.joints.length, 76, `${label} should have 76 joints`);
    assert.ok(solver.arms.length === 2, `${label} should bind shoulder rhythm for both arms`);
    assert.ok(solver.follows.length === 2, `${label} should bind clavicle follow for both sides`);

    // Raise right arm 120 degrees and verify scapula upward rotation + clavicle follow + ease joints activate
    const raised = solver.solve({ upper_arm_r: { abduction: 120 } });
    const scapIdx = solver.index.get('scapula_r');
    const clavIdx = solver.index.get('clavicle_r');
    const ease1Idx = solver.index.get('upper_arm_ease1_r');
    assert.ok(Math.abs(raised[scapIdx].w) < 0.9999, `${label} scapula should rotate via shoulder rhythm`);
    assert.ok(Math.abs(raised[clavIdx].w) < 0.9999, `${label} clavicle should follow scapula`);
    assert.ok(Math.abs(raised[ease1Idx].w) < 0.9999, `${label} ease joint should share deformation`);

    // Clamping restricts excessive flexion within anatomical limits
    const clamped = solver.normalizeAngles({ forearm_r: { flexion: 260 } }, { clamp: true });
    assert.ok(clamped.forearm_r.flexion <= 150);

    // Palm grip anchors exist for both hands
    for (const side of ['r', 'l']) {
      const anchor = resolveHandGripAnchor(meta, side);
      assert.equal(anchor.jointName, `hand_${side}`);
      assert.ok(Math.abs(anchor.along.length() - 1) < 1e-4);
    }
  }
});

test('Biceps Curl raises one arm toward shoulder at peak while keeping opposite arm extended down', () => {
  const solver = new AnatomicalRigSolver(maleMeta);
  const curl = resolveAnatomyExercise('Bicep Curl');

  const startAngles = sampleAngleKeyframes(curl.keyframes, 0.0);
  const rightPeakAngles = sampleAngleKeyframes(curl.keyframes, 0.28);
  const leftPeakAngles = sampleAngleKeyframes(curl.keyframes, 0.78);

  const startR = getJointPos(solver, startAngles, 'hand_r');
  const peakR = getJointPos(solver, rightPeakAngles, 'hand_r');
  const peakLDuringRight = getJointPos(solver, rightPeakAngles, 'hand_l');
  const shoulderR = getJointPos(solver, rightPeakAngles, 'upper_arm_r');

  assert.ok(peakR.y > startR.y + 0.32, `Right hand must rise markedly during curl (${peakR.y} vs ${startR.y})`);
  assert.ok(peakR.distanceTo(shoulderR) < startR.distanceTo(shoulderR) - 0.15, 'Curled right hand approaches shoulder');
  assert.ok(peakLDuringRight.y < peakR.y - 0.28, 'Opposite arm stays lowered while right arm curls');

  const leftPeakL = getJointPos(solver, leftPeakAngles, 'hand_l');
  assert.ok(leftPeakL.y > startR.y + 0.32, 'Left arm curls cleanly in alternating second half');

  // Fingers curl realistically around dumbbell handle
  const grip = buildGripFingerAngles('both', 1.0);
  assert.ok(grip.index_01_r.flexion > 60 && grip.middle_02_l.flexion > 80);
});

test('Barbell Squat lowers pelvis with coordinated hip/knee flexion and grounded feet', () => {
  const solver = new AnatomicalRigSolver(maleMeta);
  const squat = resolveAnatomyExercise('Barbell Squat');

  const startAngles = sampleAngleKeyframes(squat.keyframes, 0.0);
  const bottomAngles = sampleAngleKeyframes(squat.keyframes, 0.5);

  const startPelvis = getJointPos(solver, startAngles, 'pelvis');
  const bottomPelvis = getJointPos(solver, bottomAngles, 'pelvis');
  const bottomKnee = getJointPos(solver, bottomAngles, 'shin_r');
  const bottomFoot = getJointPos(solver, bottomAngles, 'foot_r');

  assert.ok(bottomPelvis.y < startPelvis.y - 0.25, `Squat bottom must drop pelvis significantly (${bottomPelvis.y} vs ${startPelvis.y})`);
  assert.ok(Math.abs(bottomPelvis.y - bottomKnee.y) < 0.22, 'Hips descend near knee height at squat depth');
  assert.ok(bottomFoot.y >= 0.02 && bottomFoot.y <= 0.16, `Feet stay grounded near floor (got y=${bottomFoot.y})`);
});

test('All 37 exercises evaluate cleanly to finite unit quaternions and distinct movement signatures', () => {
  const solver = new AnatomicalRigSolver(maleMeta);
  const peakSignatures = new Map();

  for (const id of ALL_ANATOMY_EXERCISES) {
    const spec = resolveAnatomyExercise(id);
    assert.equal(spec.supported, true);

    for (const t of [0.0, 0.25, 0.5, 0.75, 1.0]) {
      const angles = sampleAngleKeyframes(spec.keyframes, t);
      const quats = solver.solve(angles);
      assert.equal(quats.length, 76);
      for (const q of quats) {
        assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y) && Number.isFinite(q.z) && Number.isFinite(q.w), `Non-finite quat in ${id} at t=${t}`);
        const mag = Math.hypot(q.x, q.y, q.z, q.w);
        assert.ok(Math.abs(mag - 1.0) < 1e-3, `Unnormalized quat in ${id} at t=${t}: ${mag}`);
      }
      const floor = solver.estimateFloorTranslation(quats);
      assert.ok(floor.every(Number.isFinite), `Non-finite floor offset in ${id}`);
    }

    const midAngles = sampleAngleKeyframes(spec.keyframes, spec.stages?.middle?.progress ?? 0.5);
    const sig = ['hand_r', 'hand_l', 'shin_r', 'pelvis']
      .map((jn) => {
        const p = getJointPos(solver, midAngles, jn);
        return `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`;
      })
      .join('|');
    peakSignatures.set(id, sig);
  }

  // Ensure exercises aren't all mapped to one identical pose
  const uniqueSigs = new Set(peakSignatures.values());
  assert.ok(uniqueSigs.size >= 30, `Expected diverse exercise poses across catalog, got ${uniqueSigs.size}`);
});
