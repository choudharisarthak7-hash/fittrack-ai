import * as THREE from 'three';

/**
 * Pure JavaScript port of human-muscle-rig's anatomical Rig solver (MIT).
 * Composes per-joint DOF rotations in exact metadata order, applies:
 *  - scapulohumeral rhythm (drivers.shoulder_rhythm)
 *  - clavicle follow (drivers.follow)
 *  - in-between soft-tissue ease joints (_ease1 / _ease2)
 *  - anatomical range-of-motion clamping
 *  - forward kinematics & floor grounding
 */

const IDENTITY = new THREE.Quaternion();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const degToRad = THREE.MathUtils.degToRad;
const radToDeg = THREE.MathUtils.radToDeg;

export const FINGER_CHAINS = {
  index: ['index_01', 'index_02', 'index_03'],
  middle: ['middle_01', 'middle_02', 'middle_03'],
  ring: ['ring_01', 'ring_02', 'ring_03'],
  little: ['little_01', 'little_02', 'little_03'],
};

/**
 * Builds anatomically plausible finger-curl angles for gripping a cylindrical bar or dumbbell handle.
 * Based on human-muscle-rig's verified grip angles (chin_up_hang).
 */
export function buildGripFingerAngles(side = 'both', curl = 1.0) {
  const s = THREE.MathUtils.clamp(curl, 0, 1);
  const sides = side === 'r' ? ['_r'] : side === 'l' ? ['_l'] : ['_r', '_l'];
  const angles = {};
  for (const suffix of sides) {
    angles[`index_01${suffix}`] = { flexion: 68 * s };
    angles[`index_02${suffix}`] = { flexion: 78 * s };
    angles[`index_03${suffix}`] = { flexion: 28 * s };
    angles[`middle_01${suffix}`] = { flexion: 75 * s };
    angles[`middle_02${suffix}`] = { flexion: 92 * s };
    angles[`middle_03${suffix}`] = { flexion: 22 * s };
    angles[`ring_01${suffix}`] = { flexion: 78 * s };
    angles[`ring_02${suffix}`] = { flexion: 82 * s };
    angles[`ring_03${suffix}`] = { flexion: 25 * s };
    angles[`little_01${suffix}`] = { flexion: 72 * s };
    angles[`little_02${suffix}`] = { flexion: 70 * s };
    angles[`little_03${suffix}`] = { flexion: 36 * s };
    angles[`thumb_01${suffix}`] = { flexion: -10 * s, abduction: 18 * s, rotation: 14 * s };
    angles[`thumb_02${suffix}`] = { flexion: 16 * s };
    angles[`thumb_03${suffix}`] = { flexion: 48 * s };
  }
  return angles;
}

/**
 * Returns the rest palm grip anchor for a dumbbell/barbell inside `hand_r` or `hand_l`.
 */
export function resolveHandGripAnchor(meta, side = 'r') {
  const key = side === 'l' ? 'palm_l' : 'palm_r';
  const anchor = meta?.anchors?.[key];
  const fallbackSign = side === 'l' ? 1 : -1;
  if (anchor && Array.isArray(anchor.offset) && Array.isArray(anchor.along)) {
    return {
      jointName: anchor.joint || `hand_${side}`,
      offset: new THREE.Vector3(...anchor.offset),
      along: new THREE.Vector3(...anchor.along).normalize(),
      back: anchor.back ? new THREE.Vector3(...anchor.back).normalize() : new THREE.Vector3(0, 0, -1),
    };
  }
  return {
    jointName: `hand_${side}`,
    offset: new THREE.Vector3(fallbackSign * 0.023, -0.065, 0.041),
    along: new THREE.Vector3(0.971 * -fallbackSign, 0.23, 0.062).normalize(),
    back: new THREE.Vector3(0.162 * fallbackSign, -0.26, -0.952).normalize(),
  };
}

/**
 * Expands convenience keys (`upper_arm`, `forearm`, `thigh`, `spine`, etc.) into per-joint angle objects.
 */
export function expandJointAngles(rawAngles = {}, chains = {}) {
  const out = {};
  const add = (jointName, dofMap) => {
    if (!dofMap || typeof dofMap !== 'object') return;
    if (!out[jointName]) out[jointName] = {};
    for (const [dof, val] of Object.entries(dofMap)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        out[jointName][dof] = (out[jointName][dof] || 0) + val;
      }
    }
  };

  for (const [key, value] of Object.entries(rawAngles || {})) {
    if (!value || typeof value !== 'object') continue;
    if (chains && chains[key]) {
      for (const jointName of chains[key]) {
        add(jointName, value);
      }
    } else if (key.endsWith('_r') || key.endsWith('_l') || ['root', 'pelvis', 'head'].includes(key)) {
      add(key, value);
    } else {
      // Check if callers passed a paired base name like "upper_arm", "forearm", "thigh", "shin", "foot"
      add(key, value);
    }
  }
  return out;
}

/**
 * Deeply merges angle maps (override replaces individual DOF values inside matching joints).
 */
export function mergeAngles(...layers) {
  const out = {};
  for (const layer of layers) {
    if (!layer) continue;
    for (const [joint, dofs] of Object.entries(layer)) {
      if (!dofs) continue;
      if (!out[joint]) out[joint] = {};
      Object.assign(out[joint], dofs);
    }
  }
  return out;
}

/**
 * Smoothly interpolates two angle maps (in degrees) across all joints present in either map.
 */
export function interpolateAngles(anglesA = {}, anglesB = {}, t = 0) {
  const alpha = THREE.MathUtils.clamp(t, 0, 1);
  const out = {};
  const joints = new Set([...Object.keys(anglesA || {}), ...Object.keys(anglesB || {})]);
  for (const joint of joints) {
    const aMap = anglesA?.[joint] || {};
    const bMap = anglesB?.[joint] || {};
    const dofs = new Set([...Object.keys(aMap), ...Object.keys(bMap)]);
    const res = {};
    for (const dof of dofs) {
      const a = aMap[dof] ?? 0;
      const b = bMap[dof] ?? 0;
      res[dof] = a + (b - a) * alpha;
    }
    out[joint] = res;
  }
  return out;
}

/**
 * Samples a cyclic or non-cyclic keyframe list [{ t: 0..1, angles, ease? }] at normalized progress u in [0, 1].
 */
export function sampleAngleKeyframes(keyframes = [], progress = 0) {
  if (!keyframes.length) return {};
  if (keyframes.length === 1) return keyframes[0].angles || {};

  const u = THREE.MathUtils.clamp(progress, 0, 1);
  if (u <= keyframes[0].t) return keyframes[0].angles || {};
  const last = keyframes[keyframes.length - 1];
  if (u >= last.t) return last.angles || {};

  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (u >= a.t && u <= b.t) {
      const span = Math.max(1e-6, b.t - a.t);
      const local = (u - a.t) / span;
      const ease = b.ease === 'linear'
        ? local
        : THREE.MathUtils.smoothstep(local, 0, 1);
      return interpolateAngles(a.angles, b.angles, ease);
    }
  }
  return keyframes[0].angles || {};
}

export class AnatomicalRigSolver {
  constructor(meta) {
    if (!meta || !Array.isArray(meta.joints)) {
      throw new Error('AnatomicalRigSolver requires valid human-muscle-rig metadata.');
    }
    this.meta = meta;
    this.chains = meta.chains || {};
    this.index = new Map(meta.joints.map((j, i) => [j.name, i]));
    this.joints = meta.joints.map((j, i) => {
      const parent = j.parent === null ? -1 : this.index.get(j.parent);
      if (parent >= i) {
        throw new Error(`Joint ${j.name} appears before its parent ${j.parent}`);
      }
      const position = new THREE.Vector3(...j.position);
      const offset = parent < 0
        ? position.clone()
        : position.clone().sub(new THREE.Vector3(...meta.joints[parent].position));
      return {
        name: j.name,
        index: i,
        parent,
        mirror: j.mirror || j.name,
        position,
        offset,
        dof: Object.entries(j.dof || {}).map(([name, axis]) => [
          name,
          new THREE.Vector3(...axis).normalize(),
        ]),
        limits: j.limits || {},
        ease: j.ease ? { of: this.index.get(j.ease.of), share: j.ease.share } : null,
      };
    });

    this.rhythm = null;
    this.arms = [];
    const rule = meta.drivers?.shoulder_rhythm;
    if (rule) {
      this.rhythm = rule;
      for (const side of ['_r', '_l']) {
        const arm = this.index.get(rule.arm + side);
        if (arm === undefined) continue;
        const childIdx = this.joints.findIndex((j) => j.parent === arm && !j.ease);
        if (childIdx < 0) continue;
        const bone = this.joints[childIdx].position.clone().sub(this.joints[arm].position).normalize();
        const girdle = Object.entries(rule.split).map(([target, part]) => {
          const [joint, dof] = target.split('.');
          return { joint: this.index.get(joint + side), dof, part };
        });
        this.arms.push({ arm, bone, girdle });
      }
    }

    this.follows = [];
    for (const f of meta.drivers?.follow || []) {
      for (const [side, flip] of [['_r', 1], ['_l', -1]]) {
        const joint = this.index.get(f.joint + side);
        const leader = this.index.get(f.of + side);
        if (joint === undefined || leader === undefined) continue;
        this.follows.push({
          joint,
          leader,
          point: new THREE.Vector3(f.point[0] * flip, f.point[1], f.point[2]),
        });
      }
    }
  }

  /**
   * Resolves a paired/chain angle dictionary cleanly into explicit per-joint names and clamps to joint limits.
   */
  normalizeAngles(rawAngles = {}, { clamp = true } = {}) {
    const expanded = {};
    const add = (name, dofMap) => {
      if (!dofMap) return;
      if (!expanded[name]) expanded[name] = {};
      for (const [dof, val] of Object.entries(dofMap)) {
        if (typeof val === 'number' && Number.isFinite(val)) {
          expanded[name][dof] = (expanded[name][dof] || 0) + val;
        }
      }
    };

    for (const [key, val] of Object.entries(rawAngles || {})) {
      if (!val || typeof val !== 'object') continue;
      if (this.chains[key]) {
        for (const jn of this.chains[key]) add(jn, val);
      } else if (this.index.has(key)) {
        add(key, val);
      } else if (this.index.has(`${key}_r`) && this.index.has(`${key}_l`)) {
        add(`${key}_r`, val);
        add(`${key}_l`, val);
      }
    }

    if (!clamp) return expanded;

    for (const [name, dofMap] of Object.entries(expanded)) {
      const idx = this.index.get(name);
      if (idx === undefined) continue;
      const joint = this.joints[idx];
      for (const dof of Object.keys(dofMap)) {
        const lim = joint.limits[dof]?.limit;
        if (lim) {
          dofMap[dof] = THREE.MathUtils.clamp(dofMap[dof], lim[0], lim[1]);
        }
      }
    }
    return expanded;
  }

  compose(jointIdx, anglesForJoint, out = new THREE.Quaternion()) {
    out.identity();
    const dofList = this.joints[jointIdx].dof;
    for (let i = 0; i < dofList.length; i++) {
      const [name, axis] = dofList[i];
      const deg = anglesForJoint?.[name];
      if (deg) {
        out.multiply(_q.setFromAxisAngle(axis, degToRad(deg)));
      }
    }
    return out;
  }

  #rhythmTurn(arm, armRotation) {
    if (!this.rhythm) return 0;
    const { from, share, limit } = this.rhythm;
    const r = (d) => THREE.MathUtils.clamp((d - from) * share, 0, limit);
    const direction = _v.copy(arm.bone).applyQuaternion(armRotation);
    const lifted = radToDeg(Math.acos(THREE.MathUtils.clamp(arm.bone.dot(direction), -1, 1)));
    const behind = radToDeg(Math.asin(THREE.MathUtils.clamp(-direction.z, 0, 1)));
    return r(lifted) - 2 * r(behind);
  }

  /**
   * Computes local quaternions for all 76 joints given named DOF angles in degrees.
   */
  solve(rawAngles = {}, options = {}) {
    const angles = this.normalizeAngles(rawAngles, { clamp: options.clamp !== false });
    const q = this.joints.map((j) => this.compose(j.index, angles[j.name]));

    if (this.rhythm) {
      for (const arm of this.arms) {
        const turn = this.#rhythmTurn(arm, q[arm.arm]);
        const carried = new THREE.Quaternion();
        const sortedGirdle = [...arm.girdle].sort((a, b) => a.joint - b.joint);
        for (const g of sortedGirdle) {
          const jName = this.joints[g.joint].name;
          const driven = { ...(angles[jName] || {}) };
          driven[g.dof] = (driven[g.dof] ?? 0) + turn * g.part;
          const lim = this.joints[g.joint].limits[g.dof]?.limit;
          if (lim && options.clamp !== false) {
            driven[g.dof] = THREE.MathUtils.clamp(driven[g.dof], lim[0], lim[1]);
          }
          this.compose(g.joint, driven, q[g.joint]);
          carried.multiply(q[g.joint]);
        }
        q[arm.arm].premultiply(carried.invert());
      }
    }

    for (const { joint, leader, point } of this.follows) {
      const pivot = this.joints[leader].position;
      const moved = point.clone().sub(pivot).applyQuaternion(q[leader]).add(pivot);
      const origin = this.joints[joint].position;
      const restDir = point.clone().sub(origin).normalize();
      const targetDir = moved.sub(origin).normalize();
      if (restDir.lengthSq() > 1e-8 && targetDir.lengthSq() > 1e-8) {
        q[joint].setFromUnitVectors(restDir, targetDir);
      }
    }

    for (const j of this.joints) {
      if (j.ease && j.ease.of !== undefined) {
        q[j.index].slerpQuaternions(IDENTITY, q[j.ease.of], j.ease.share);
      }
    }

    return q;
  }

  /**
   * Computes world-space positions & rotations of every joint from solved local quaternions.
   */
  world(quats, rootTranslation = [0, 0, 0]) {
    const rotation = [];
    const position = [];
    const tx = rootTranslation[0] || 0;
    const ty = rootTranslation[1] || 0;
    const tz = rootTranslation[2] || 0;
    for (const j of this.joints) {
      if (j.parent < 0) {
        rotation.push(quats[j.index].clone());
        position.push(new THREE.Vector3(j.offset.x + tx, j.offset.y + ty, j.offset.z + tz));
      } else {
        rotation.push(rotation[j.parent].clone().multiply(quats[j.index]));
        position.push(j.offset.clone().applyQuaternion(rotation[j.parent]).add(position[j.parent]));
      }
    }
    return { rotation, position };
  }

  /**
   * Estimates root vertical offset so the lowest foot/support joint rests solidly at floor y = 0.
   * Uses ankle/toe sole clearance (~0.068m at foot_r/foot_l and ~0.015m at toes/hands/pelvis).
   */
  estimateFloorTranslation(quats, explicitOffset = null) {
    if (Array.isArray(explicitOffset) && explicitOffset.length === 3) {
      return explicitOffset;
    }
    const { position } = this.world(quats, [0, 0, 0]);
    const CLEARANCE = {
      foot_r: 0.084,
      foot_l: 0.084,
      toes_r: 0.016,
      toes_l: 0.016,
      shin_r: 0.06,
      shin_l: 0.06,
      hand_r: 0.055,
      hand_l: 0.055,
      forearm_r: 0.05,
      forearm_l: 0.05,
      pelvis: 0.135,
      spine_01: 0.125,
      spine_02: 0.125,
      spine_03: 0.13,
      spine_04: 0.135,
      spine_05: 0.135,
      head: 0.115,
    };
    let minSurfaceY = Infinity;
    for (const j of this.joints) {
      const c = CLEARANCE[j.name];
      if (c === undefined) continue;
      const surfaceY = position[j.index].y - c;
      if (surfaceY < minSurfaceY) minSurfaceY = surfaceY;
    }
    if (!Number.isFinite(minSurfaceY)) return [0, 0, 0];
    return [0, -minSurfaceY, 0];
  }

  /**
   * Mirrors a quaternion pose dictionary across x = 0 plane (swapping _r and _l twins).
   */
  mirrorRotations(rotations = {}) {
    const out = {};
    for (const [name, q] of Object.entries(rotations)) {
      const idx = this.index.get(name);
      const twin = idx !== undefined ? this.joints[idx].mirror : name;
      out[twin] = [q[0], -q[1], -q[2], q[3]];
    }
    return out;
  }

  /**
   * Returns a quaternion dictionary keyed by joint name from solved array.
   */
  toRotationMap(quats) {
    const map = {};
    for (const j of this.joints) {
      map[j.name] = quats[j.index];
    }
    return map;
  }
}

/**
 * Convenience helper to apply solved quaternions + root translation directly to Three.js bone map.
 */
export function applySolvedPoseToBones(rigSolver, boneByName, restPositions, quats, rootTranslation = [0, 0, 0]) {
  for (let i = 0; i < rigSolver.joints.length; i++) {
    const j = rigSolver.joints[i];
    const bone = boneByName.get(j.name);
    if (!bone) continue;
    bone.quaternion.copy(quats[i]);
    if (j.parent < 0) {
      const restP = restPositions.get(j.name);
      if (restP) {
        bone.position.set(
          restP.x + (rootTranslation[0] || 0),
          restP.y + (rootTranslation[1] || 0),
          restP.z + (rootTranslation[2] || 0),
        );
      }
    }
  }
}
