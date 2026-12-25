import * as THREE from 'three';
import {
  AnatomicalRigSolver,
  applySolvedPoseToBones,
  sampleAngleKeyframes,
} from './anatomicalRigSolver.js';

/**
 * ExerciseAnimationController
 *
 * Drives the 76-joint human-muscle-rig skeleton cleanly from:
 *  - Verified built-in GLB AnimationClips (squat, push_up, crunch, jumping_jack)
 *  - Optional per-joint overrides (e.g., upper-body barbell-rack hold on Barbell Squat)
 *  - Anatomically solved keyframe sequences via AnatomicalRigSolver
 *  - Static stage poses (start / middle / end)
 *  - Cycle progress [0..1], repetition counting, and left/right activation intensity
 */
export class ExerciseAnimationController {
  constructor(meta, gltfScene, gltfClips = []) {
    this.meta = meta;
    this.scene = gltfScene;
    this.solver = new AnatomicalRigSolver(meta);
    this.mixer = new THREE.AnimationMixer(gltfScene);
    this.clips = new Map((gltfClips || []).map((c) => [c.name, c]));

    this.bones = [];
    this.boneByName = new Map();
    this.restPositions = new Map();
    this.restQuaternions = new Map();
    this.restScales = new Map();

    gltfScene.traverse((obj) => {
      if (obj.isBone) {
        this.bones.push(obj);
        this.boneByName.set(obj.name, obj);
        this.restPositions.set(obj.name, obj.position.clone());
        this.restQuaternions.set(obj.name, obj.quaternion.clone());
        this.restScales.set(obj.name, obj.scale.clone());
      }
    });

    this.rootJointName = meta.joints.find((j) => j.parent === null)?.name || 'root';
    this.rootBone = this.boneByName.get(this.rootJointName) || null;
    this.activeClipName = null;
    this.activeAction = null;

    this.progress = 0; // normalized [0..1]
    this.repCount = 0;
  }

  resetToRest() {
    this.mixer.stopAllAction();
    this.activeClipName = null;
    this.activeAction = null;
    for (const b of this.bones) {
      const rp = this.restPositions.get(b.name);
      const rq = this.restQuaternions.get(b.name);
      const rs = this.restScales.get(b.name);
      if (rp) b.position.copy(rp);
      if (rq) b.quaternion.copy(rq);
      if (rs) b.scale.copy(rs);
    }
  }

  resetPlayback() {
    this.progress = 0;
    this.repCount = 0;
  }

  /**
   * Advances normalized cycle progress & increments rep counter on wrap-around.
   */
  advance(deltaSec, durationSec = 3.0, speed = 1.0, playing = true) {
    if (!playing) return { progress: this.progress, repCount: this.repCount };
    const safeDelta = Math.min(0.05, Math.max(0, deltaSec));
    const step = (safeDelta * speed) / Math.max(0.4, durationSec);
    let next = this.progress + step;
    if (next >= 1) {
      const completed = Math.floor(next);
      this.repCount += completed;
      next = next % 1;
    }
    this.progress = next;
    return { progress: this.progress, repCount: this.repCount };
  }

  setProgress(progress) {
    this.progress = THREE.MathUtils.clamp(progress, 0, 1);
  }

  /**
   * Applies an exercise frame at normalized progress p in [0..1].
   * Returns activation intensities { primary, secondary } synchronized with movement phase.
   */
  applyExerciseFrame(spec, progress = this.progress) {
    if (!spec?.supported) {
      const standPose = this.meta.poses?.stand;
      if (standPose) {
        this.resetToRest();
        for (const [name, q] of Object.entries(standPose.rotations || {})) {
          const bone = this.boneByName.get(name);
          if (bone) bone.quaternion.fromArray(q);
        }
        if (this.rootBone && standPose.rootTranslation) {
          const rp = this.restPositions.get(this.rootJointName);
          this.rootBone.position.set(
            rp.x + standPose.rootTranslation[0],
            rp.y + standPose.rootTranslation[1],
            rp.z + standPose.rootTranslation[2],
          );
        }
      }
      return { primary: 0, secondary: 0 };
    }

    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const useClip = spec.mode === 'clip' && spec.clipName && this.clips.has(spec.clipName);

    if (useClip) {
      const clip = this.clips.get(spec.clipName);
      if (this.activeClipName !== spec.clipName) {
        this.resetToRest();
        this.activeAction = this.mixer.clipAction(clip);
        this.activeAction.setLoop(THREE.LoopOnce, 1);
        this.activeAction.clampWhenFinished = true;
        this.activeAction.play();
        this.activeClipName = spec.clipName;
      }
      // Sample clip cleanly at p * duration
      const timeSec = THREE.MathUtils.clamp(p * clip.duration, 0, Math.max(0, clip.duration - 1e-4));
      this.mixer.setTime(timeSec);

      // Apply optional upper-body pose override (e.g., Barbell Squat arm rack & finger grip!)
      if (spec.poseOverride) {
        const solvedOverride = this.solver.solve(spec.poseOverride);
        const overrideKeys = new Set(Object.keys(this.solver.normalizeAngles(spec.poseOverride)));
        for (let i = 0; i < this.solver.joints.length; i++) {
          const j = this.solver.joints[i];
          const shouldOverride =
            overrideKeys.has(j.name) ||
            (j.ease && overrideKeys.has(this.solver.joints[j.ease.of]?.name)) ||
            (j.name.startsWith('clavicle_') && (overrideKeys.has('scapula_r') || overrideKeys.has('scapula_l') || overrideKeys.has('upper_arm_r') || overrideKeys.has('upper_arm_l')));
          if (shouldOverride) {
            const bone = this.boneByName.get(j.name);
            if (bone) bone.quaternion.copy(solvedOverride[i]);
          }
        }
      }
    } else {
      // Pure keyframe pose solved via AnatomicalRigSolver (with shoulder rhythm, clavicle follow, ease joints, floor contact)
      this.mixer.stopAllAction();
      this.activeClipName = null;
      this.activeAction = null;

      const angles = sampleAngleKeyframes(spec.keyframes || [], p);
      const quats = this.solver.solve(angles);
      const floorOffset = this.solver.estimateFloorTranslation(quats);
      const liftY = typeof spec.floorLift === 'number' ? spec.floorLift : 0;
      const rootTranslation = [floorOffset[0], floorOffset[1] + liftY, floorOffset[2]];
      applySolvedPoseToBones(this.solver, this.boneByName, this.restPositions, quats, rootTranslation);
    }

    this.scene.updateMatrixWorld(true);

    // Optional two-bone hand-to-barbell IK adjustment for crisp zero-gap grip during Barbell Squat
    if (spec.barbellIk) {
      this.#solveBarbellGripHands();
      this.scene.updateMatrixWorld(true);
    }

    if (typeof spec.activationCurve === 'function') {
      return spec.activationCurve(p);
    }

    const wave = Math.sin(Math.PI * p);
    return {
      primary: 0.48 + 0.52 * wave,
      secondary: 0.4 + 0.55 * wave,
    };
  }

  /**
   * Computes exact world-space upper-back barbell anchor resting behind spine_05 on the upper traps.
   * Shared directly with EquipmentController so barbell & hands remain locked together every frame.
   */
  getBarbellWorldTransform() {
    const spine5 = this.boneByName.get('spine_05');
    const neck1 = this.boneByName.get('neck_01');
    const rArm = this.boneByName.get('upper_arm_r');
    const lArm = this.boneByName.get('upper_arm_l');
    if (!spine5 || !rArm || !lArm) return null;

    const pSpine = spine5.getWorldPosition(new THREE.Vector3());
    const pNeck = neck1 ? neck1.getWorldPosition(new THREE.Vector3()) : pSpine.clone().add(new THREE.Vector3(0, 0.13, 0));
    const pR = rArm.getWorldPosition(new THREE.Vector3());
    const pL = lArm.getWorldPosition(new THREE.Vector3());

    // Lateral bar axis (right -> left across upper shoulders)
    const barAxis = pL.clone().sub(pR).normalize();

    // Spine upward axis
    const spineUp = pNeck.clone().sub(pSpine).normalize();

    // Posterior vector pointing directly OUT THE BACK of the upper trapezius
    // Right-handed basis: barAxis = +X (left), spineUp = +Y (up) => spineUp x barAxis = -Z (posterior / back!)
    const backDir = new THREE.Vector3().crossVectors(spineUp, barAxis).normalize();
    const trueUp = new THREE.Vector3().crossVectors(barAxis, backDir).normalize();

    // Exact posterior upper-trapezius bar shelf (resting cleanly behind neck/C7 on upper traps)
    const center = pSpine
      .clone()
      .lerp(pNeck, 0.72)
      .addScaledVector(backDir, 0.088)
      .addScaledVector(trueUp, 0.018);

    const basis = new THREE.Matrix4().makeBasis(barAxis, trueUp, backDir);
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(basis);

    return { center, quaternion, barAxis, backDir, trueUp };
  }

  /**
   * Two-bone analytic arm IK aligning both hands cleanly onto the barbell shaft grip points (±0.38m).
   * Prevents floating hands or bar penetration on both male & female skeletons.
   */
  #solveBarbellGripHands() {
    const bar = this.getBarbellWorldTransform();
    if (!bar) return;

    const gripHalfSpan = 0.36;
    const targets = [
      { side: 'r', target: bar.center.clone().addScaledVector(bar.barAxis, -gripHalfSpan) },
      { side: 'l', target: bar.center.clone().addScaledVector(bar.barAxis, gripHalfSpan) },
    ];

    for (const { side, target } of targets) {
      const upper = this.boneByName.get(`upper_arm_${side}`);
      const fore = this.boneByName.get(`forearm_${side}`);
      const hand = this.boneByName.get(`hand_${side}`);
      if (!upper || !fore || !hand) continue;

      const sPos = upper.getWorldPosition(new THREE.Vector3());
      const ePos = fore.getWorldPosition(new THREE.Vector3());
      const hPos = hand.getWorldPosition(new THREE.Vector3());

      const l1 = sPos.distanceTo(ePos);
      const l2 = ePos.distanceTo(hPos);
      const toTarget = target.clone().sub(sPos);
      const dist = THREE.MathUtils.clamp(toTarget.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.01);
      const dir = toTarget.clone().normalize();

      // Elbow pole vector points downward and slightly outward/backward (natural back-squat rack elbow position)
      const pole = bar.trueUp
        .clone()
        .multiplyScalar(-1.0)
        .addScaledVector(bar.barAxis, side === 'r' ? -0.42 : 0.42)
        .addScaledVector(bar.backDir, 0.28)
        .normalize();

      const cosA = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
      const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
      const poleOrtho = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
      const desiredElbow = sPos
        .clone()
        .addScaledVector(dir, l1 * cosA)
        .addScaledVector(poleOrtho, l1 * sinA);

      // Aim upper arm toward desiredElbow (shortest arc world rotation delta)
      const curUpperDir = ePos.clone().sub(sPos).normalize();
      const newUpperDir = desiredElbow.clone().sub(sPos).normalize();
      const qUpperWorldDelta = new THREE.Quaternion().setFromUnitVectors(curUpperDir, newUpperDir);
      const parentQ = upper.parent ? upper.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
      const curUpperWorldQ = upper.getWorldQuaternion(new THREE.Quaternion());
      const nextUpperWorldQ = qUpperWorldDelta.multiply(curUpperWorldQ);
      upper.quaternion.copy(parentQ.clone().invert().multiply(nextUpperWorldQ));
      upper.updateMatrixWorld(true);

      // Aim forearm toward barbell grip target
      const newEPos = fore.getWorldPosition(new THREE.Vector3());
      const curHPos = hand.getWorldPosition(new THREE.Vector3());
      const curForeDir = curHPos.sub(newEPos).normalize();
      const newForeDir = target.clone().sub(newEPos).normalize();
      const qForeWorldDelta = new THREE.Quaternion().setFromUnitVectors(curForeDir, newForeDir);
      const foreParentQ = fore.parent.getWorldQuaternion(new THREE.Quaternion());
      const curForeWorldQ = fore.getWorldQuaternion(new THREE.Quaternion());
      const nextForeWorldQ = qForeWorldDelta.multiply(curForeWorldQ);
      fore.quaternion.copy(foreParentQ.invert().multiply(nextForeWorldQ));
      fore.updateMatrixWorld(true);
    }
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.scene);
  }
}
