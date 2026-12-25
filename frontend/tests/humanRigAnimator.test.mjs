import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  applyExercisePoseToRig,
  applyMediaPipePoseToRig,
  applyNaturalIdlePose,
  captureHumanoidRig,
} from '../src/utils/humanRigAnimator.js';
import { applyBodyPresetToBones } from '../src/utils/humanSkinAndProportions.js';
import { resolveExerciseAnimation } from '../src/utils/exerciseAnimations3D.js';

/**
 * Builds an authentic ReadyPlayerMe-like T-pose skeletal hierarchy matching `human_male.glb` / `human_female.glb`
 * (horizontal T-pose arms and Z-180 inverted leg bones).
 */
function buildMockRpmHumanoidRoot() {
  const root = new THREE.Group();
  root.name = 'Armature';

  const mk = (name, pos, quat = [0, 0, 0, 1]) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(...pos);
    b.quaternion.set(...quat);
    return b;
  };

  const hips = mk('Hips', [0, 1.02, 0]);
  const spine = mk('Spine', [0, 0.1, 0]);
  const spine1 = mk('Spine1', [0, 0.11, 0]);
  const spine2 = mk('Spine2', [0, 0.12, 0]);
  const neck = mk('Neck', [0, 0.14, 0]);
  const head = mk('Head', [0, 0.08, 0]);

  // Anatomical Left (+X arm in T-pose)
  const lSh = mk('LeftShoulder', [0.06, 0.1, 0], [0, 0, -Math.SQRT1_2, Math.SQRT1_2]);
  const lArm = mk('LeftArm', [0, 0.12, 0]);
  const lFore = mk('LeftForeArm', [0, 0.27, 0]);
  const lHand = mk('LeftHand', [0, 0.25, 0]);

  // Anatomical Right (-X arm in T-pose)
  const rSh = mk('RightShoulder', [-0.06, 0.1, 0], [0, 0, Math.SQRT1_2, Math.SQRT1_2]);
  const rArm = mk('RightArm', [0, 0.12, 0]);
  const rFore = mk('RightForeArm', [0, 0.27, 0]);
  const rHand = mk('RightHand', [0, 0.25, 0]);

  // Legs with Z=180 bind rotation (down along -Y)
  const lUpLeg = mk('LeftUpLeg', [0.095, -0.02, 0], [0, 0, 1, 0]);
  const lLeg = mk('LeftLeg', [0, 0.45, 0]);
  const lFoot = mk('LeftFoot', [0, 0.42, 0]);

  const rUpLeg = mk('RightUpLeg', [-0.095, -0.02, 0], [0, 0, 1, 0]);
  const rLeg = mk('RightLeg', [0, 0.45, 0]);
  const rFoot = mk('RightFoot', [0, 0.42, 0]);

  root.add(hips);
  hips.add(spine);
  spine.add(spine1);
  spine1.add(spine2);
  spine2.add(neck);
  neck.add(head);

  spine2.add(lSh);
  lSh.add(lArm);
  lArm.add(lFore);
  lFore.add(lHand);

  spine2.add(rSh);
  rSh.add(rArm);
  rArm.add(rFore);
  rFore.add(rHand);

  hips.add(lUpLeg);
  lUpLeg.add(lLeg);
  lLeg.add(lFoot);

  hips.add(rUpLeg);
  rUpLeg.add(rLeg);
  rLeg.add(rFoot);

  root.updateMatrixWorld(true);
  return root;
}

function getWorldPos(bone) {
  bone.updateMatrixWorld(true);
  return bone.getWorldPosition(new THREE.Vector3());
}

function makeMediaPipePose(mode = 'standing') {
  const lms = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.98 }));
  const set = (idx, x, y, z = 0, v = 0.98) => {
    lms[idx] = { x, y, z, visibility: v };
  };

  set(0, 0.5, 0.14, -0.02); // nose
  set(11, 0.58, 0.25, 0); // left shoulder
  set(12, 0.42, 0.25, 0); // right shoulder
  set(23, 0.55, 0.52, 0); // left hip
  set(24, 0.45, 0.52, 0); // right hip
  set(25, 0.55, 0.72, 0); // left knee
  set(26, 0.45, 0.72, 0); // right knee
  set(27, 0.55, 0.92, 0); // left ankle
  set(28, 0.45, 0.92, 0); // right ankle

  if (mode === 'arms_overhead') {
    set(13, 0.62, 0.15, 0);
    set(14, 0.38, 0.15, 0);
    set(15, 0.6, 0.05, 0);
    set(16, 0.4, 0.05, 0);
  } else if (mode === 'squat') {
    set(0, 0.5, 0.32, -0.05);
    set(11, 0.58, 0.42, -0.04);
    set(12, 0.42, 0.42, -0.04);
    set(23, 0.56, 0.68, 0.05);
    set(24, 0.44, 0.68, 0.05);
    set(25, 0.58, 0.7, -0.18);
    set(26, 0.42, 0.7, -0.18);
    set(13, 0.62, 0.48, -0.05);
    set(14, 0.38, 0.48, -0.05);
    set(15, 0.56, 0.44, -0.1);
    set(16, 0.44, 0.44, -0.1);
  } else {
    // standing arms down
    set(13, 0.6, 0.39, 0);
    set(14, 0.4, 0.39, 0);
    set(15, 0.6, 0.52, -0.02);
    set(16, 0.4, 0.52, -0.02);
  }
  return lms;
}

test('Human rig idle calibration drops T-pose arms smoothly to natural human sides', () => {
  const root = buildMockRpmHumanoidRoot();
  const rig = captureHumanoidRig(root);

  for (let i = 0; i < 30; i++) {
    applyNaturalIdlePose(rig, i * 0.05);
  }
  root.updateMatrixWorld(true);

  const lShoulderY = getWorldPos(rig.bones.LeftArm).y;
  const lHandY = getWorldPos(rig.bones.LeftHand).y;
  const rShoulderY = getWorldPos(rig.bones.RightArm).y;
  const rHandY = getWorldPos(rig.bones.RightHand).y;

  assert.ok(lHandY < lShoulderY - 0.35, `Expected LeftHand (${lHandY}) well below shoulder (${lShoulderY})`);
  assert.ok(rHandY < rShoulderY - 0.35, `Expected RightHand (${rHandY}) well below shoulder (${rShoulderY})`);
});

test('Exercise animation retargeting reproduces Squat depth, Bicep Curl flexion, and Push-up plank on RPM bones', () => {
  const root = buildMockRpmHumanoidRoot();
  const rig = captureHumanoidRig(root);

  // Squat start vs peak
  const squatSpec = resolveExerciseAnimation('Squat');
  applyExercisePoseToRig(rig, squatSpec.stages.start.pose, 1.0);
  const squatStartHipsY = getWorldPos(rig.bones.Hips).y;
  applyExercisePoseToRig(rig, squatSpec.stages.middle.pose, 1.0);
  const squatMidHipsY = getWorldPos(rig.bones.Hips).y;
  assert.ok(squatMidHipsY < squatStartHipsY - 0.25, 'Squat peak lowers Hips significantly');

  // Bicep Curl elevates hands vs standing start
  const curlSpec = resolveExerciseAnimation('Bicep Curl');
  applyExercisePoseToRig(rig, curlSpec.stages.start.pose, 1.0);
  const curlStartHandY = getWorldPos(rig.bones.LeftHand).y;
  applyExercisePoseToRig(rig, curlSpec.stages.middle.pose, 1.0);
  const curlPeakHandY = getWorldPos(rig.bones.LeftHand).y;
  assert.ok(curlPeakHandY > curlStartHandY + 0.25, 'Bicep Curl peak raises hands cleanly toward shoulders');

  // Push-up pitches torso forward horizontally with low hips
  const pushSpec = resolveExerciseAnimation('Push-up');
  applyExercisePoseToRig(rig, pushSpec.stages.middle.pose, 1.0);
  const pushHipsY = getWorldPos(rig.bones.Hips).y;
  const pushHeadZ = getWorldPos(rig.bones.Head).z;
  const pushHipsZ = getWorldPos(rig.bones.Hips).z;
  assert.ok(pushHipsY < 0.35, `Push-up hips should lower near mat height (got ${pushHipsY})`);
  assert.ok(pushHeadZ > pushHipsZ + 0.3, 'Push-up torso extends horizontally forward along +Z');
});

test('Real-time MediaPipe pose sync moves avatar arms overhead, drops hips on squat, and rejects low visibility safely', () => {
  const root = buildMockRpmHumanoidRoot();
  const rig = captureHumanoidRig(root);

  // Standing arms down
  const standing = makeMediaPipePose('standing');
  for (let i = 0; i < 20; i++) {
    assert.equal(applyMediaPipePoseToRig(rig, standing, { smoothAlpha: 0.5 }), true);
  }
  const downHandY = getWorldPos(rig.bones.LeftHand).y;
  const standHipsY = getWorldPos(rig.bones.Hips).y;

  // Arms raised overhead
  const overhead = makeMediaPipePose('arms_overhead');
  for (let i = 0; i < 25; i++) {
    assert.equal(applyMediaPipePoseToRig(rig, overhead, { smoothAlpha: 0.5 }), true);
  }
  const overheadHandY = getWorldPos(rig.bones.LeftHand).y;
  assert.ok(overheadHandY > downHandY + 0.45, `Overhead sync raised hand (${overheadHandY}) > standing (${downHandY})`);

  // Squat
  const squat = makeMediaPipePose('squat');
  for (let i = 0; i < 25; i++) {
    assert.equal(applyMediaPipePoseToRig(rig, squat, { smoothAlpha: 0.5 }), true);
  }
  const squatHipsY = getWorldPos(rig.bones.Hips).y;
  assert.ok(squatHipsY < standHipsY - 0.15, `Squat sync lowered hips (${squatHipsY}) < standing (${standHipsY})`);

  // Low visibility should fail gracefully without NaN
  const occluded = makeMediaPipePose('standing');
  occluded[11].visibility = 0.05;
  occluded[12].visibility = 0.05;
  assert.equal(applyMediaPipePoseToRig(rig, occluded), false);
  for (const b of Object.values(rig.bones)) {
    assert.ok(Number.isFinite(b.quaternion.x) && Number.isFinite(b.quaternion.w));
  }
});

test('Body preset scaler distinguishes Lean vs Muscular proportions without stretching head or hands', () => {
  const root = buildMockRpmHumanoidRoot();
  const rig = captureHumanoidRig(root);

  applyBodyPresetToBones(rig.bones, 'lean');
  rig.bones.Spine2.updateMatrixWorld(true);
  const leanChestWorld = new THREE.Vector3();
  rig.bones.Spine2.getWorldScale(leanChestWorld);

  applyBodyPresetToBones(rig.bones, 'muscular');
  rig.bones.Spine2.updateMatrixWorld(true);
  const muscChestWorld = new THREE.Vector3();
  rig.bones.Spine2.getWorldScale(muscChestWorld);

  const muscHeadWorldScale = new THREE.Vector3();
  rig.bones.Head.updateMatrixWorld(true);
  rig.bones.Head.getWorldScale(muscHeadWorldScale);

  assert.ok(muscChestWorld.x > leanChestWorld.x + 0.15, 'Muscular chest world width must exceed Lean chest width');
  assert.equal(rig.bones.Spine2.scale.y, 1.0, 'Spine bone length Y stays strictly 1.0');
  assert.ok(Math.abs(muscHeadWorldScale.x - 1.0) < 0.02, 'Head scale stays 1.0 via Neck inverse compensation');
});
