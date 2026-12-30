import * as THREE from 'three';

/**
 * Exact 12 requested anatomical muscle groups aligned with the standing human GLB rig.
 * Offsets are defined in meters relative to live bone-to-bone segments so highlights track
 * natural idle stance, body type presets, and entered height/proportion adjustments.
 */
export const TWIN_MUSCLE_GROUPS = [
  {
    id: 'chest',
    name: 'Chest',
    region: 'front',
    cameraView: 'front',
    color: '#22d3ee',
    description: 'Pectoral muscles spanning the upper anterior torso.',
  },
  {
    id: 'shoulders',
    name: 'Shoulders',
    region: 'front',
    cameraView: 'front',
    color: '#38bdf8',
    description: 'Deltoid caps wrapping the upper arm and shoulder joints.',
  },
  {
    id: 'biceps',
    name: 'Biceps',
    region: 'front',
    cameraView: 'front',
    color: '#06b6d4',
    description: 'Anterior upper-arm flexors driving elbow curling movements.',
  },
  {
    id: 'triceps',
    name: 'Triceps',
    region: 'back',
    cameraView: 'back',
    color: '#60a5fa',
    description: 'Posterior upper-arm extensors powering pushing and dips.',
  },
  {
    id: 'forearms',
    name: 'Forearms',
    region: 'front',
    cameraView: 'front',
    color: '#38bdf8',
    description: 'Lower-arm flexors and extensors supporting grip and wrist stability.',
  },
  {
    id: 'abs',
    name: 'Abs',
    region: 'front',
    cameraView: 'front',
    color: '#22d3ee',
    description: 'Central rectus abdominis supporting trunk stability and flexion.',
  },
  {
    id: 'obliques',
    name: 'Obliques',
    region: 'side',
    cameraView: 'right',
    color: '#0ea5e9',
    description: 'Lateral core muscles stabilizing rotation and side flexion.',
  },
  {
    id: 'back',
    name: 'Back',
    region: 'back',
    cameraView: 'back',
    color: '#3b82f6',
    description: 'Upper and lower posterior torso muscles supporting posture and pulls.',
  },
  {
    id: 'quadriceps',
    name: 'Quadriceps',
    region: 'front',
    cameraView: 'front',
    color: '#22d3ee',
    description: 'Front thigh muscles driving knee extension and squat ascent.',
  },
  {
    id: 'hamstrings',
    name: 'Hamstrings',
    region: 'back',
    cameraView: 'back',
    color: '#60a5fa',
    description: 'Rear thigh muscles assisting hip hinges and knee flexion.',
  },
  {
    id: 'glutes',
    name: 'Glutes',
    region: 'back',
    cameraView: 'back',
    color: '#38bdf8',
    description: 'Posterior hip extensors powering squats, bridges, and lunges.',
  },
  {
    id: 'calves',
    name: 'Calves',
    region: 'back',
    cameraView: 'back',
    color: '#06b6d4',
    description: 'Lower rear leg muscles controlling ankle extension and balance.',
  },
];

export const TWIN_MUSCLE_MAP = Object.fromEntries(TWIN_MUSCLE_GROUPS.map((m) => [m.id, m]));

export const TWIN_BODY_TYPES = [
  { id: 'lean', label: 'Lean', desc: 'Narrower torso & limb XZ bone scale' },
  { id: 'athletic', label: 'Athletic', desc: 'Balanced baseline model proportions' },
  { id: 'muscular', label: 'Muscular', desc: 'Broader shoulder, chest & limb XZ scale' },
];

export const TWIN_SKIN_TONES = [
  { id: 'fair', label: 'Fair', hex: '#f0cbb2' },
  { id: 'light', label: 'Light Warm', hex: '#e4b391' },
  { id: 'medium', label: 'Medium', hex: '#d8a17d' },
  { id: 'olive', label: 'Olive / Tan', hex: '#be855f' },
  { id: 'brown', label: 'Brown', hex: '#94613f' },
  { id: 'deep', label: 'Deep', hex: '#633c25' },
];

export const TWIN_OUTFIT_COLORS = [
  { id: 'original', label: 'Default', hex: '' },
  { id: 'slate', label: 'Obsidian', hex: '#1e293b' },
  { id: 'navy', label: 'Deep Navy', hex: '#0f274a' },
  { id: 'cyan', label: 'Tech Slate', hex: '#164e63' },
  { id: 'charcoal', label: 'Graphite', hex: '#334155' },
];

export const TWIN_CAMERA_VIEWS = {
  front: { id: 'front', label: 'Front', position: [0, 0.96, 4.05], target: [0, 0.91, 0] },
  back: { id: 'back', label: 'Back', position: [0, 0.96, -4.05], target: [0, 0.91, 0] },
  left: { id: 'left', label: 'Left', position: [-4.05, 0.96, 0], target: [0, 0.91, 0] },
  right: { id: 'right', label: 'Right', position: [4.05, 0.96, 0], target: [0, 0.91, 0] },
};

export const TWIN_CAMERA_LIMITS = {
  fov: 36,
  minDistance: 1.35,
  maxDistance: 5.4,
  zoomStep: 0.55,
  minPolarAngle: 0.25,
  maxPolarAngle: Math.PI / 2 - 0.03,
};

export const MEASUREMENT_META = [
  { key: 'height_cm', label: 'Height', unit: 'cm', min: 80, max: 250, step: 0.5 },
  { key: 'weight_kg', label: 'Weight', unit: 'kg', min: 20, max: 350, step: 0.1 },
  { key: 'shoulder_cm', label: 'Shoulders', unit: 'cm', min: 25, max: 180, step: 0.5 },
  { key: 'chest_cm', label: 'Chest', unit: 'cm', min: 40, max: 200, step: 0.5 },
  { key: 'waist_cm', label: 'Waist', unit: 'cm', min: 35, max: 200, step: 0.5 },
  { key: 'hip_cm', label: 'Hip', unit: 'cm', min: 45, max: 220, step: 0.5 },
  { key: 'arm_cm', label: 'Arm', unit: 'cm', min: 12, max: 80, step: 0.5 },
  { key: 'thigh_cm', label: 'Thigh', unit: 'cm', min: 20, max: 120, step: 0.5 },
];

/**
 * Defines bilateral surface-overlay patches relative to live humanoid rig bones.
 * Calibrated directly against the vertex slice bounds of human_male.glb and human_female.glb.
 */
function getPatchDefsForGender(gender) {
  const isFemale = gender === 'female';
  const chestZ = isFemale ? 0.156 : 0.148;
  const backZ = isFemale ? -0.105 : -0.138;
  const absZ = isFemale ? 0.148 : 0.138;
  const obliqueX = isFemale ? 0.118 : 0.132;
  const obliqueZ = isFemale ? 0.055 : 0.045;
  const gluteZ = isFemale ? -0.096 : -0.118;

  return {
    chest: [
      { a: 'Spine1', b: 'Spine2', t: 0.68, offset: [0.064, 0.0, chestZ], scale: [0.068, 0.050, 0.032] },
      { a: 'Spine1', b: 'Spine2', t: 0.68, offset: [-0.064, 0.0, chestZ], scale: [0.068, 0.050, 0.032] },
    ],
    shoulders: [
      { a: 'LeftArm', b: 'LeftForeArm', t: 0.12, offset: [0.028, 0.012, 0.0], scale: [0.052, 0.058, 0.052] },
      { a: 'RightArm', b: 'RightForeArm', t: 0.12, offset: [-0.028, 0.012, 0.0], scale: [0.052, 0.058, 0.052] },
    ],
    biceps: [
      { a: 'LeftArm', b: 'LeftForeArm', t: 0.50, offset: [0.0, 0.0, 0.036], scale: [0.034, 0.078, 0.024] },
      { a: 'RightArm', b: 'RightForeArm', t: 0.50, offset: [0.0, 0.0, 0.036], scale: [0.034, 0.078, 0.024] },
    ],
    triceps: [
      { a: 'LeftArm', b: 'LeftForeArm', t: 0.48, offset: [0.0, 0.0, -0.036], scale: [0.034, 0.082, 0.024] },
      { a: 'RightArm', b: 'RightForeArm', t: 0.48, offset: [0.0, 0.0, -0.036], scale: [0.034, 0.082, 0.024] },
    ],
    forearms: [
      { a: 'LeftForeArm', b: 'LeftHand', t: 0.36, offset: [0.010, 0.0, 0.018], scale: [0.029, 0.074, 0.026] },
      { a: 'RightForeArm', b: 'RightHand', t: 0.36, offset: [-0.010, 0.0, 0.018], scale: [0.029, 0.074, 0.026] },
    ],
    abs: [
      { a: 'Spine', b: 'Spine1', t: 0.52, offset: [0.0, 0.0, absZ - 0.012], scale: [0.062, 0.102, 0.024] },
    ],
    obliques: [
      { a: 'Spine', b: 'Spine1', t: 0.35, offset: [obliqueX - 0.008, 0.0, obliqueZ], scale: [0.034, 0.092, 0.052] },
      { a: 'Spine', b: 'Spine1', t: 0.35, offset: [-(obliqueX - 0.008), 0.0, obliqueZ], scale: [0.034, 0.092, 0.052] },
    ],
    back: [
      { a: 'Spine1', b: 'Spine2', t: 0.58, offset: [0.068, 0.0, backZ + 0.012], scale: [0.068, 0.104, 0.026] },
      { a: 'Spine1', b: 'Spine2', t: 0.58, offset: [-0.068, 0.0, backZ + 0.012], scale: [0.068, 0.104, 0.026] },
    ],
    glutes: [
      { a: 'LeftUpLeg', b: 'LeftLeg', t: 0.08, offset: [0.0, 0.0, gluteZ + 0.012], scale: [0.066, 0.064, 0.032] },
      { a: 'RightUpLeg', b: 'RightLeg', t: 0.08, offset: [0.0, 0.0, gluteZ + 0.012], scale: [0.066, 0.064, 0.032] },
    ],
    quadriceps: [
      { a: 'LeftUpLeg', b: 'LeftLeg', t: 0.48, offset: [0.0, 0.0, 0.068], scale: [0.056, 0.128, 0.028] },
      { a: 'RightUpLeg', b: 'RightLeg', t: 0.48, offset: [0.0, 0.0, 0.068], scale: [0.056, 0.128, 0.028] },
    ],
    hamstrings: [
      { a: 'LeftUpLeg', b: 'LeftLeg', t: 0.48, offset: [0.0, 0.0, -0.066], scale: [0.052, 0.122, 0.028] },
      { a: 'RightUpLeg', b: 'RightLeg', t: 0.48, offset: [0.0, 0.0, -0.066], scale: [0.052, 0.122, 0.028] },
    ],
    calves: [
      { a: 'LeftLeg', b: 'LeftFoot', t: 0.36, offset: [0.0, 0.0, -0.058], scale: [0.042, 0.095, 0.026] },
      { a: 'RightLeg', b: 'RightFoot', t: 0.36, offset: [0.0, 0.0, -0.058], scale: [0.042, 0.095, 0.026] },
    ],
  };
}

const _UP = new THREE.Vector3(0, 1, 0);

/**
 * Computes world-space transforms for each highlight patch of `muscleId` anchored directly
 * to live humanoid rig bones. Returns an array of `{ position, quaternion, scale }`.
 */
export function computeMuscleHighlightPatches(muscleId, rig, rootObj, gender = 'male') {
  if (!muscleId || !rig?.bones || !rootObj) return [];
  const defs = getPatchDefsForGender(gender)[muscleId];
  if (!defs) return [];

  rootObj.updateMatrixWorld(true);
  const rootQuat = rootObj.getWorldQuaternion(new THREE.Quaternion());
  const rootScale = rootObj.getWorldScale(new THREE.Vector3());

  const out = [];
  for (const def of defs) {
    const boneA = rig.bones[def.a];
    const boneB = rig.bones[def.b];
    if (!boneA || !boneB) continue;

    const pA = boneA.getWorldPosition(new THREE.Vector3());
    const pB = boneB.getWorldPosition(new THREE.Vector3());
    const dir = pB.clone().sub(pA);
    if (dir.lengthSq() < 1e-6) continue;
    dir.normalize();

    const pos = pA.clone().lerp(pB, def.t);
    const scaledOffset = new THREE.Vector3(
      def.offset[0] * rootScale.x,
      def.offset[1] * rootScale.y,
      def.offset[2] * rootScale.z
    ).applyQuaternion(rootQuat);
    pos.add(scaledOffset);

    const quat = new THREE.Quaternion().setFromUnitVectors(_UP, dir);
    out.push({
      position: pos,
      quaternion: quat,
      scale: new THREE.Vector3(
        def.scale[0] * rootScale.x,
        def.scale[1] * rootScale.y,
        def.scale[2] * rootScale.z
      ),
    });
  }
  return out;
}

/**
 * Classifies a 3D surface click/hover world point on the standing human rig into one of
 * the 12 anatomical muscle groups by finding the nearest calibrated bone-anchored muscle patch.
 * Works identically in Front, Back, Left, and Right views and ignores head/neck/feet.
 */
export function inferTwinMuscleFromWorldPoint(point, rig, rootObj, gender = 'male') {
  if (!point || !rig?.bones || !rootObj) return null;
  const local = rootObj.worldToLocal(point.clone());
  // Ignore head/neck and feet/shoes outside muscle anatomy regions
  const maxMuscleY = gender === 'female' ? 1.47 : 1.52;
  if (local.y > maxMuscleY || local.y < 0.17) return null;

  let bestId = null;
  let bestScore = Infinity;

  for (const muscle of TWIN_MUSCLE_GROUPS) {
    const patches = computeMuscleHighlightPatches(muscle.id, rig, rootObj, gender);
    for (const p of patches) {
      const dx = (point.x - p.position.x) / Math.max(0.05, p.scale.x * 1.45);
      const dy = (point.y - p.position.y) / Math.max(0.06, p.scale.y * 1.25);
      const dz = (point.z - p.position.z) / Math.max(0.045, p.scale.z * 1.9);
      const dist = dx * dx + dy * dy + dz * dz;
      if (dist < bestScore) {
        bestScore = dist;
        bestId = muscle.id;
      }
    }
  }

  return bestScore <= 4.5 ? bestId : null;
}

/**
 * Sanitizes backend `proportion_scales` object into safe clamped numeric multipliers
 * compatible with `applyBodyPresetToBones` + root height scale.
 */
export function normalizeTwinScale(rawScales) {
  if (!rawScales || typeof rawScales !== 'object') return null;
  const clamp = (v, lo, hi) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined;

  const out = {};
  const h = clamp(rawScales.height_scale, 0.9, 1.12);
  const c = clamp(rawScales.chest_scale, 0.86, 1.18);
  const w = clamp(rawScales.waist_scale, 0.86, 1.18);
  const a = clamp(rawScales.arm_scale, 0.86, 1.18);
  const t = clamp(rawScales.thigh_scale, 0.86, 1.18);
  const s = clamp(rawScales.shoulder_scale, 0.9, 1.15);

  if (h !== undefined) out.height_scale = h;
  if (c !== undefined) out.chest_scale = c;
  if (w !== undefined) out.waist_scale = w;
  if (a !== undefined) out.arm_scale = a;
  if (t !== undefined) out.thigh_scale = t;
  if (s !== undefined) out.shoulder_scale = s;

  return Object.keys(out).length > 0 ? out : null;
}

export function detectWebGLSupport() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export function formatMeasurementDelta(delta, unit = 'cm') {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) return null;
  if (Math.abs(delta) < 0.01) return `0 ${unit}`;
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(1)} ${unit}`;
}
