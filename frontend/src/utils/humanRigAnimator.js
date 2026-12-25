import * as THREE from 'three';

export const RIG_BONE_NAMES = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
];

const BONE_CHILD_MAP = {
  Hips: 'Spine',
  Spine: 'Spine1',
  Spine1: 'Spine2',
  Spine2: 'Neck',
  Neck: 'Head',
  LeftArm: 'LeftForeArm',
  LeftForeArm: 'LeftHand',
  RightArm: 'RightForeArm',
  RightForeArm: 'RightHand',
  LeftUpLeg: 'LeftLeg',
  LeftLeg: 'LeftFoot',
  RightUpLeg: 'RightLeg',
  RightLeg: 'RightFoot',
};

const BONE_PARENT_MAP = {
  Hips: null,
  Spine: 'Hips',
  Spine1: 'Spine',
  Spine2: 'Spine1',
  Neck: 'Spine2',
  Head: 'Neck',
  LeftShoulder: 'Spine2',
  LeftArm: 'LeftShoulder',
  LeftForeArm: 'LeftArm',
  LeftHand: 'LeftForeArm',
  RightShoulder: 'Spine2',
  RightArm: 'RightShoulder',
  RightForeArm: 'RightArm',
  RightHand: 'RightForeArm',
  LeftUpLeg: 'Hips',
  LeftLeg: 'LeftUpLeg',
  LeftFoot: 'LeftLeg',
  RightUpLeg: 'Hips',
  RightLeg: 'RightUpLeg',
  RightFoot: 'RightLeg',
};

const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _tmpQuatA = new THREE.Quaternion();
const _tmpQuatB = new THREE.Quaternion();
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();

function eulerToQuat(arr) {
  if (!arr) return new THREE.Quaternion();
  return new THREE.Quaternion().setFromEuler(
    new THREE.Euler(arr[0] || 0, arr[1] || 0, arr[2] || 0, 'XYZ')
  );
}

/**
 * Captures the rest/bind pose (local transforms, world quaternions, and rest limb unit directions)
 * of a cloned ReadyPlayerMe / Mixamo GLB humanoid character root.
 */
export function captureHumanoidRig(root) {
  if (!root) return null;

  root.updateMatrixWorld(true);
  const bones = {};
  root.traverse((obj) => {
    if (obj.name && RIG_BONE_NAMES.includes(obj.name) && !bones[obj.name]) {
      bones[obj.name] = obj;
    }
  });

  const restLocalQuat = {};
  const restWorldQuat = {};
  const restWorldPos = {};
  const restWorldDir = {};
  const rootParentWorldQuat = root.parent
    ? root.parent.getWorldQuaternion(new THREE.Quaternion())
    : new THREE.Quaternion();

  const invRootQ = root.getWorldQuaternion(new THREE.Quaternion()).invert();

  for (const name of RIG_BONE_NAMES) {
    const b = bones[name];
    if (!b) continue;
    restLocalQuat[name] = b.quaternion.clone();
    restWorldQuat[name] = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(invRootQ);
    restWorldPos[name] = b.getWorldPosition(new THREE.Vector3());
  }

  for (const [parentName, childName] of Object.entries(BONE_CHILD_MAP)) {
    if (restWorldPos[parentName] && restWorldPos[childName]) {
      const dir = restWorldPos[childName].clone().sub(restWorldPos[parentName]);
      if (dir.lengthSq() > 1e-6) {
        dir.normalize().applyQuaternion(invRootQ);
        restWorldDir[parentName] = dir;
      }
    }
  }

  // Fallback direction vectors if a leaf bone is missing
  if (!restWorldDir.LeftArm) restWorldDir.LeftArm = new THREE.Vector3(1, -0.1, 0).normalize();
  if (!restWorldDir.LeftForeArm) restWorldDir.LeftForeArm = restWorldDir.LeftArm.clone();
  if (!restWorldDir.RightArm) restWorldDir.RightArm = new THREE.Vector3(-1, -0.1, 0).normalize();
  if (!restWorldDir.RightForeArm) restWorldDir.RightForeArm = restWorldDir.RightArm.clone();
  if (!restWorldDir.LeftUpLeg) restWorldDir.LeftUpLeg = new THREE.Vector3(0, -1, 0);
  if (!restWorldDir.LeftLeg) restWorldDir.LeftLeg = new THREE.Vector3(0, -1, 0);
  if (!restWorldDir.RightUpLeg) restWorldDir.RightUpLeg = new THREE.Vector3(0, -1, 0);
  if (!restWorldDir.RightLeg) restWorldDir.RightLeg = new THREE.Vector3(0, -1, 0);

  // Compute standing arm-down calibration quaternions (rotates T-pose horizontal arms down to natural sides)
  const leftDownTarget = new THREE.Vector3(0.14, -0.985, 0.04).normalize();
  const rightDownTarget = new THREE.Vector3(-0.14, -0.985, 0.04).normalize();
  const standingArmDelta = {
    LeftArm: new THREE.Quaternion().setFromUnitVectors(restWorldDir.LeftArm, leftDownTarget),
    LeftForeArm: new THREE.Quaternion().setFromUnitVectors(
      restWorldDir.LeftForeArm,
      new THREE.Vector3(0.1, -0.99, 0.08).normalize()
    ),
    RightArm: new THREE.Quaternion().setFromUnitVectors(restWorldDir.RightArm, rightDownTarget),
    RightForeArm: new THREE.Quaternion().setFromUnitVectors(
      restWorldDir.RightForeArm,
      new THREE.Vector3(-0.1, -0.99, 0.08).normalize()
    ),
  };

  const hipsRestPos = bones.Hips ? bones.Hips.position.clone() : new THREE.Vector3(0, 1.0, 0);

  return {
    root,
    bones,
    restLocalQuat,
    restWorldQuat,
    restWorldDir,
    standingArmDelta,
    hipsRestPos,
    rootParentWorldQuat,
  };
}

/**
 * Helper: sets local bone quaternions top-down from desired character-space world deltas `charDelta`.
 * `desiredWorldQ[bone] = charDelta[bone] * restWorldQuat[bone]`
 * `localQ[bone] = desiredWorldQ[parent]^(-1) * desiredWorldQ[bone]`
 */
function applyCharacterDeltasToRig(rig, charDelta, smoothAlpha = 1.0) {
  const { bones, restWorldQuat } = rig;
  const targetWorldQ = {};

  for (const name of RIG_BONE_NAMES) {
    const b = bones[name];
    if (!b || !restWorldQuat[name]) continue;

    const parentName = BONE_PARENT_MAP[name];
    const parentTargetW =
      parentName && targetWorldQ[parentName]
        ? targetWorldQ[parentName]
        : parentName && charDelta[parentName] && restWorldQuat[parentName]
        ? charDelta[parentName].clone().multiply(restWorldQuat[parentName])
        : new THREE.Quaternion();

    const delta = charDelta[name] || (parentName && charDelta[parentName]) || new THREE.Quaternion();
    const myTargetW = delta.clone().multiply(restWorldQuat[name]);
    targetWorldQ[name] = myTargetW;

    let desiredLocal;
    if (!parentName) {
      // Hips: relative to root Armature space
      const hipsParent = b.parent;
      if (hipsParent && hipsParent !== rig.root) {
        desiredLocal = myTargetW.clone();
      } else {
        desiredLocal = myTargetW.clone();
      }
    } else {
      desiredLocal = parentTargetW.clone().invert().multiply(myTargetW);
    }

    if (smoothAlpha >= 0.999) {
      b.quaternion.copy(desiredLocal);
    } else {
      b.quaternion.slerp(desiredLocal, smoothAlpha);
    }
  }
}

/**
 * Applies natural relaxed human standing idle with smooth breathing & subtle athletic weight balance.
 */
export function applyNaturalIdlePose(rig, timeSec = 0) {
  if (!rig) return;
  const breath = Math.sin(timeSec * 1.9);
  const sway = Math.sin(timeSec * 0.85);

  const qPelvis = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(0.01, sway * 0.025, sway * 0.01, 'XYZ')
  );
  const qSpine = qPelvis.clone().multiply(
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.015 + breath * 0.012, 0, 0, 'XYZ'))
  );
  const qChest = qSpine.clone().multiply(
    new THREE.Quaternion().setFromEuler(new THREE.Euler(breath * 0.018, 0, 0, 'XYZ'))
  );
  const qHead = qChest.clone().multiply(
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(-breath * 0.015, -sway * 0.02, 0, 'XYZ')
    )
  );

  const lArmSwing = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-0.05 + breath * 0.02, 0, -0.02, 'XYZ')
  );
  const rArmSwing = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-0.05 + breath * 0.02, 0, 0.02, 'XYZ')
  );
  const lForeBend = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.16, 0, 0, 'XYZ'));
  const rForeBend = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.16, 0, 0, 'XYZ'));

  const charDelta = {
    Hips: qPelvis,
    Spine: qSpine,
    Spine1: qSpine.clone(),
    Spine2: qChest,
    Neck: qChest.clone(),
    Head: qHead,
    LeftShoulder: qChest.clone(),
    RightShoulder: qChest.clone(),
    LeftArm: qChest.clone().multiply(lArmSwing).multiply(rig.standingArmDelta.LeftArm),
    LeftForeArm: qChest
      .clone()
      .multiply(lArmSwing)
      .multiply(lForeBend)
      .multiply(rig.standingArmDelta.LeftForeArm),
    LeftHand: qChest
      .clone()
      .multiply(lArmSwing)
      .multiply(lForeBend)
      .multiply(rig.standingArmDelta.LeftForeArm),
    RightArm: qChest.clone().multiply(rArmSwing).multiply(rig.standingArmDelta.RightArm),
    RightForeArm: qChest
      .clone()
      .multiply(rArmSwing)
      .multiply(rForeBend)
      .multiply(rig.standingArmDelta.RightForeArm),
    RightHand: qChest
      .clone()
      .multiply(rArmSwing)
      .multiply(rForeBend)
      .multiply(rig.standingArmDelta.RightForeArm),
    LeftUpLeg: qPelvis.clone(),
    LeftLeg: qPelvis.clone(),
    LeftFoot: qPelvis.clone(),
    RightUpLeg: qPelvis.clone(),
    RightLeg: qPelvis.clone(),
    RightFoot: qPelvis.clone(),
  };

  applyCharacterDeltasToRig(rig, charDelta, 0.2);

  if (rig.bones.Hips) {
    rig.bones.Hips.position.lerp(rig.hipsRestPos, 0.2);
  }
}

/**
 * Interpolates smoothly between two pose objects (used by exerciseAnimations3D stages).
 */
export function interpolateStagePose(poseA, poseB, t) {
  const alpha = Math.max(0, Math.min(1, t));
  const out = {};
  const lerpVec = (a = [0, 0, 0], b = [0, 0, 0]) => [
    a[0] + (b[0] - a[0]) * alpha,
    a[1] + (b[1] - a[1]) * alpha,
    a[2] + (b[2] - a[2]) * alpha,
  ];
  const slerpRot = (a = [0, 0, 0], b = [0, 0, 0]) => {
    _tmpQuatA.setFromEuler(_tmpEuler.set(a[0], a[1], a[2], 'XYZ'));
    _tmpQuatB.setFromEuler(new THREE.Euler(b[0], b[1], b[2], 'XYZ'));
    _tmpQuatA.slerp(_tmpQuatB, alpha);
    const e = new THREE.Euler().setFromQuaternion(_tmpQuatA, 'XYZ');
    return [e.x, e.y, e.z];
  };

  out.pelvisPos = lerpVec(poseA.pelvisPos, poseB.pelvisPos);
  for (const k of [
    'pelvis',
    'spine',
    'chest',
    'head',
    'leftShoulder',
    'leftElbow',
    'rightShoulder',
    'rightElbow',
    'leftHip',
    'leftKnee',
    'leftAnkle',
    'rightHip',
    'rightKnee',
    'rightAnkle',
  ]) {
    out[k] = slerpRot(poseA[k], poseB[k]);
  }
  return out;
}

/**
 * Retargets any pose from `EXERCISE_3D_CATALOG` onto the real GLB human rig.
 * Note: In exerciseAnimations3D, "left" / "right" follow viewer-left (-X) / viewer-right (+X).
 * On the GLB human facing +Z, anatomical RightShoulder/RightArm is viewer-left (-X)
 * and LeftShoulder/LeftArm is viewer-right (+X). Mapping respects real anatomy cleanly.
 */
export function applyExercisePoseToRig(rig, pose, smoothAlpha = 0.35) {
  if (!rig || !pose) return;

  const qPelvis = eulerToQuat(pose.pelvis);
  const qSpine = qPelvis.clone().multiply(eulerToQuat(pose.spine));
  const qChest = qSpine.clone().multiply(eulerToQuat(pose.chest));
  const qHead = qChest.clone().multiply(eulerToQuat(pose.head));

  // Anatomical Right arm sits on -X (exerciseAnimations3D.leftShoulder / leftElbow)
  // Anatomical Left arm sits on +X (exerciseAnimations3D.rightShoulder / rightElbow)
  const qRightSh = eulerToQuat(pose.leftShoulder);
  const qRightEl = eulerToQuat(pose.leftElbow);
  const qLeftSh = eulerToQuat(pose.rightShoulder);
  const qLeftEl = eulerToQuat(pose.rightElbow);

  const qLeftArmDelta = qChest
    .clone()
    .multiply(qLeftSh)
    .multiply(rig.standingArmDelta.LeftArm);
  const qLeftForeDelta = qChest
    .clone()
    .multiply(qLeftSh)
    .multiply(qLeftEl)
    .multiply(rig.standingArmDelta.LeftForeArm);

  const qRightArmDelta = qChest
    .clone()
    .multiply(qRightSh)
    .multiply(rig.standingArmDelta.RightArm);
  const qRightForeDelta = qChest
    .clone()
    .multiply(qRightSh)
    .multiply(qRightEl)
    .multiply(rig.standingArmDelta.RightForeArm);

  // Anatomical Right leg (-X) -> pose.leftHip/Knee/Ankle; Anatomical Left leg (+X) -> pose.rightHip/Knee/Ankle
  const qRightHip = qPelvis.clone().multiply(eulerToQuat(pose.leftHip));
  const qRightKnee = qRightHip.clone().multiply(eulerToQuat(pose.leftKnee));
  const qRightAnkle = qRightKnee.clone().multiply(eulerToQuat(pose.leftAnkle));

  const qLeftHip = qPelvis.clone().multiply(eulerToQuat(pose.rightHip));
  const qLeftKnee = qLeftHip.clone().multiply(eulerToQuat(pose.rightKnee));
  const qLeftAnkle = qLeftKnee.clone().multiply(eulerToQuat(pose.rightAnkle));

  const charDelta = {
    Hips: qPelvis,
    Spine: qSpine,
    Spine1: qSpine.clone(),
    Spine2: qChest,
    Neck: qChest.clone(),
    Head: qHead,
    LeftShoulder: qChest.clone(),
    RightShoulder: qChest.clone(),
    LeftArm: qLeftArmDelta,
    LeftForeArm: qLeftForeDelta,
    LeftHand: qLeftForeDelta.clone(),
    RightArm: qRightArmDelta,
    RightForeArm: qRightForeDelta,
    RightHand: qRightForeDelta.clone(),
    LeftUpLeg: qLeftHip,
    LeftLeg: qLeftKnee,
    LeftFoot: qLeftAnkle,
    RightUpLeg: qRightHip,
    RightLeg: qRightKnee,
    RightFoot: qRightAnkle,
  };

  applyCharacterDeltasToRig(rig, charDelta, smoothAlpha);

  if (rig.bones.Hips && pose.pelvisPos) {
    // Scale pelvisPos vertical drop cleanly to the GLB avatar's actual leg height
    const scaleY = rig.hipsRestPos.y / 0.94;
    const targetPos = new THREE.Vector3(
      rig.hipsRestPos.x + (pose.pelvisPos[0] || 0),
      Math.max(0.12, (pose.pelvisPos[1] ?? 0.94) * scaleY),
      rig.hipsRestPos.z + (pose.pelvisPos[2] || 0)
    );
    rig.bones.Hips.position.lerp(targetPos, smoothAlpha);
  }
}

/**
 * Converts a MediaPipe normalized landmark into character-centered Three.js coordinates (+Y up, +Z toward camera).
 */
function lmToVec(lm, mirrored = true) {
  const x = mirrored ? -(lm.x - 0.5) : lm.x - 0.5;
  const y = -(lm.y - 0.5);
  const z = -(lm.z || 0) * 0.65;
  return new THREE.Vector3(x, y, z);
}

function isVis(lm, minVis = 0.42) {
  return Boolean(lm && (lm.visibility === undefined || lm.visibility >= minVis));
}

function limbDeltaOrFallback(restDir, startLm, endLm, mirrored, fallbackDelta) {
  if (!isVis(startLm) || !isVis(endLm)) return fallbackDelta;
  const a = lmToVec(startLm, mirrored);
  const b = lmToVec(endLm, mirrored);
  const dir = b.sub(a);
  if (dir.lengthSq() < 1e-5) return fallbackDelta;
  dir.normalize();
  return new THREE.Quaternion().setFromUnitVectors(restDir, dir);
}

/**
 * Synchronizes the realistic GLB human rig joints in real time with MediaPipe Pose landmarks (33 pts).
 * Supports mirrored front-facing webcam as well as unmirrored recorded video playback.
 */
export function applyMediaPipePoseToRig(rig, landmarks, options = {}) {
  if (!rig || !Array.isArray(landmarks) || landmarks.length < 29) return false;
  const mirrored = options.mirrored !== false;
  const smoothAlpha = options.smoothAlpha ?? 0.34;

  const lShoulder = landmarks[11];
  const rShoulder = landmarks[12];
  const lElbow = landmarks[13];
  const rElbow = landmarks[14];
  const lWrist = landmarks[15];
  const rWrist = landmarks[16];
  const lHip = landmarks[23];
  const rHip = landmarks[24];
  const lKnee = landmarks[25];
  const rKnee = landmarks[26];
  const lAnkle = landmarks[27];
  const rAnkle = landmarks[28];
  const nose = landmarks[0];

  if (!isVis(lShoulder) || !isVis(rShoulder) || !isVis(lHip) || !isVis(rHip)) {
    return false;
  }

  // Note on mirroring:
  // When user moves their right side in front of a mirrored webcam, MediaPipe landmark 12 (rShoulder)
  // appears on screen-right if mirrored, matching avatar's anatomical Left (+X) for an on-screen mirror twin!
  // Let's align anatomical +X avatar side (LeftArm/LeftUpLeg) with whichever MediaPipe side sits at +X in lmToVec().
  const lsV = lmToVec(lShoulder, mirrored);
  const rsV = lmToVec(rShoulder, mirrored);
  const lhV = lmToVec(lHip, mirrored);
  const rhV = lmToVec(rHip, mirrored);

  const swapLeftRight = rsV.x > lsV.x;
  const plusArmSh = swapLeftRight ? rShoulder : lShoulder;
  const plusArmEl = swapLeftRight ? rElbow : lElbow;
  const plusArmWr = swapLeftRight ? rWrist : lWrist;
  const minusArmSh = swapLeftRight ? lShoulder : rShoulder;
  const minusArmEl = swapLeftRight ? lElbow : rElbow;
  const minusArmWr = swapLeftRight ? lWrist : rWrist;

  const plusLegHip = swapLeftRight ? rHip : lHip;
  const plusLegKnee = swapLeftRight ? rKnee : lKnee;
  const plusLegAnk = swapLeftRight ? rAnkle : lAnkle;
  const minusLegHip = swapLeftRight ? lHip : rHip;
  const minusLegKnee = swapLeftRight ? lKnee : rKnee;
  const minusLegAnk = swapLeftRight ? lAnkle : rAnkle;

  // Orthonormal torso basis
  const midShoulder = lsV.clone().add(rsV).multiplyScalar(0.5);
  const midHip = lhV.clone().add(rhV).multiplyScalar(0.5);
  const torsoUp = midShoulder.clone().sub(midHip);
  if (torsoUp.lengthSq() < 1e-5) return false;
  torsoUp.normalize();

  const plusSidePt = swapLeftRight ? rsV : lsV;
  const minusSidePt = swapLeftRight ? lsV : rsV;
  const torsoRight = plusSidePt.clone().sub(minusSidePt);
  if (torsoRight.lengthSq() < 1e-5) return false;
  torsoRight.normalize();

  // Character forward (+Z) is cross(right=+X, up=+Y) => wait: X cross Y = +Z!
  const torsoForward = new THREE.Vector3().crossVectors(torsoRight, torsoUp).normalize();
  const orthoRight = new THREE.Vector3().crossVectors(torsoUp, torsoForward).normalize();
  const torsoMat = new THREE.Matrix4().makeBasis(orthoRight, torsoUp, torsoForward);
  const qTorso = new THREE.Quaternion().setFromRotationMatrix(torsoMat);

  // Head tilt from midShoulder -> nose
  let qHead = qTorso.clone();
  if (isVis(nose, 0.35)) {
    const noseV = lmToVec(nose, mirrored);
    const headDir = noseV.sub(midShoulder);
    if (headDir.lengthSq() > 1e-5) {
      headDir.normalize();
      const yaw = Math.max(-0.55, Math.min(0.55, headDir.x * 0.9));
      const pitch = Math.max(-0.45, Math.min(0.45, (0.65 - headDir.y) * 0.6));
      qHead = qTorso
        .clone()
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'XYZ')));
    }
  }

  // Arms & Forearms directly from unit vectors in world space
  const qLeftArm = limbDeltaOrFallback(
    rig.restWorldDir.LeftArm,
    plusArmSh,
    plusArmEl,
    mirrored,
    qTorso.clone().multiply(rig.standingArmDelta.LeftArm)
  );
  const qLeftFore = limbDeltaOrFallback(
    rig.restWorldDir.LeftForeArm,
    plusArmEl,
    plusArmWr,
    mirrored,
    qLeftArm.clone()
  );

  const qRightArm = limbDeltaOrFallback(
    rig.restWorldDir.RightArm,
    minusArmSh,
    minusArmEl,
    mirrored,
    qTorso.clone().multiply(rig.standingArmDelta.RightArm)
  );
  const qRightFore = limbDeltaOrFallback(
    rig.restWorldDir.RightForeArm,
    minusArmEl,
    minusArmWr,
    mirrored,
    qRightArm.clone()
  );

  // Thighs & Shins
  const qLeftUpLeg = limbDeltaOrFallback(
    rig.restWorldDir.LeftUpLeg,
    plusLegHip,
    plusLegKnee,
    mirrored,
    qTorso.clone()
  );
  const qLeftLeg = limbDeltaOrFallback(
    rig.restWorldDir.LeftLeg,
    plusLegKnee,
    plusLegAnk,
    mirrored,
    qLeftUpLeg.clone()
  );

  const qRightUpLeg = limbDeltaOrFallback(
    rig.restWorldDir.RightUpLeg,
    minusLegHip,
    minusLegKnee,
    mirrored,
    qTorso.clone()
  );
  const qRightLeg = limbDeltaOrFallback(
    rig.restWorldDir.RightLeg,
    minusLegKnee,
    minusLegAnk,
    mirrored,
    qRightUpLeg.clone()
  );

  const charDelta = {
    Hips: qTorso,
    Spine: qTorso.clone(),
    Spine1: qTorso.clone(),
    Spine2: qTorso.clone(),
    Neck: qTorso.clone(),
    Head: qHead,
    LeftShoulder: qTorso.clone(),
    RightShoulder: qTorso.clone(),
    LeftArm: qLeftArm,
    LeftForeArm: qLeftFore,
    LeftHand: qLeftFore.clone(),
    RightArm: qRightArm,
    RightForeArm: qRightFore,
    RightHand: qRightFore.clone(),
    LeftUpLeg: qLeftUpLeg,
    LeftLeg: qLeftLeg,
    LeftFoot: qLeftLeg.clone(),
    RightUpLeg: qRightUpLeg,
    RightLeg: qRightLeg,
    RightFoot: qRightLeg.clone(),
  };

  applyCharacterDeltasToRig(rig, charDelta, smoothAlpha);

  // Estimate pelvis elevation smoothly (handles squats, lunges, plank/push-ups naturally)
  if (rig.bones.Hips) {
    let targetPelvisY = rig.hipsRestPos.y;
    if (isVis(lAnkle, 0.35) && isVis(rAnkle, 0.35)) {
      const ankleY = (lmToVec(lAnkle, mirrored).y + lmToVec(rAnkle, mirrored).y) * 0.5;
      const torsoLen = midShoulder.distanceTo(midHip);
      const legSpan = Math.max(0.05, midHip.y - ankleY);
      const standingRatio = torsoLen > 0.08 ? Math.min(1.15, Math.max(0.18, legSpan / (torsoLen * 1.45))) : 1.0;
      targetPelvisY = Math.max(0.22, rig.hipsRestPos.y * standingRatio);
    }
    _tmpVecA.set(rig.hipsRestPos.x, targetPelvisY, rig.hipsRestPos.z);
    rig.bones.Hips.position.lerp(_tmpVecA, smoothAlpha);
  }

  return true;
}
