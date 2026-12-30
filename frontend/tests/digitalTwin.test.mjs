import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { applyNaturalIdlePose, captureHumanoidRig } from '../src/utils/humanRigAnimator.js';
import {
  TWIN_CAMERA_LIMITS,
  TWIN_CAMERA_VIEWS,
  TWIN_MUSCLE_GROUPS,
  computeMuscleHighlightPatches,
  formatMeasurementDelta,
  inferTwinMuscleFromWorldPoint,
  normalizeTwinScale,
} from '../src/utils/digitalTwinConfig.js';

const EXPECTED_12_MUSCLES = [
  'chest',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'back',
  'quadriceps',
  'hamstrings',
  'glutes',
  'calves',
];

function withImageBitmapPolyfill(fn) {
  const origSelf = globalThis.self;
  const origBitmap = globalThis.createImageBitmap;
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 512, height: 512, close() {} });
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      globalThis.self = origSelf;
      globalThis.createImageBitmap = origBitmap;
    });
}

test('Digital Twin exposes exact 12 requested muscles and valid camera presets', () => {
  const ids = TWIN_MUSCLE_GROUPS.map((m) => m.id);
  assert.deepEqual(ids, EXPECTED_12_MUSCLES);

  for (const key of ['front', 'back', 'left', 'right']) {
    const view = TWIN_CAMERA_VIEWS[key];
    assert.ok(view, `Missing camera preset: ${key}`);
    const pos = new THREE.Vector3(...view.position);
    const tgt = new THREE.Vector3(...view.target);
    const dist = pos.distanceTo(tgt);
    assert.ok(
      dist >= TWIN_CAMERA_LIMITS.minDistance && dist <= TWIN_CAMERA_LIMITS.maxDistance,
      `Camera preset ${key} distance ${dist} outside [${TWIN_CAMERA_LIMITS.minDistance}, ${TWIN_CAMERA_LIMITS.maxDistance}]`
    );
  }
});

test('All 12 muscles map to finite bone-anchored patches and round-trip raycast hits on male and female GLBs', async () => {
  await withImageBitmapPolyfill(async () => {
    const modelsDir = path.resolve(process.cwd(), 'public/models');
    for (const [gender, file] of [
      ['male', 'human_male.glb'],
      ['female', 'human_female.glb'],
    ]) {
      const buf = fs.readFileSync(path.join(modelsDir, file));
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const gltf = await new Promise((resolve, reject) => {
        new GLTFLoader().parse(ab, '', resolve, reject);
      });

      const root = new THREE.Group();
      root.add(gltf.scene);
      const rig = captureHumanoidRig(gltf.scene);
      applyNaturalIdlePose(rig, 0);
      root.updateMatrixWorld(true);

      for (const muscleId of EXPECTED_12_MUSCLES) {
        const patches = computeMuscleHighlightPatches(muscleId, rig, root, gender);
        assert.ok(patches.length >= 1, `Expected >=1 patch for ${muscleId} on ${gender}`);
        for (const p of patches) {
          assert.ok(Number.isFinite(p.position.x) && Number.isFinite(p.position.y) && Number.isFinite(p.position.z));
          assert.ok(p.position.y > 0.16 && p.position.y < 1.55, `Unexpected Y ${p.position.y} for ${muscleId}`);
        }
        const hit = inferTwinMuscleFromWorldPoint(patches[0].position, rig, root, gender);
        assert.equal(hit, muscleId, `Expected click on ${muscleId} patch (${gender}) to resolve to ${muscleId}, got ${hit}`);
      }

      // Head and feet must be ignored
      assert.equal(inferTwinMuscleFromWorldPoint(new THREE.Vector3(0, 1.66, 0.08), rig, root, gender), null);
      assert.equal(inferTwinMuscleFromWorldPoint(new THREE.Vector3(0.1, 0.05, 0.05), rig, root, gender), null);
    }
  });
});

test('normalizeTwinScale clamps values conservatively and rejects missing/invalid inputs', () => {
  assert.equal(normalizeTwinScale(null), null);
  assert.equal(normalizeTwinScale({}), null);
  assert.deepEqual(
    normalizeTwinScale({
      height_scale: 1.5,
      chest_scale: 0.4,
      waist_scale: 1.05,
      arm_scale: Number.NaN,
    }),
    {
      height_scale: 1.12,
      chest_scale: 0.86,
      waist_scale: 1.05,
    }
  );
});

test('formatMeasurementDelta handles positive, negative, zero, and null deltas', () => {
  assert.equal(formatMeasurementDelta(1.5, 'cm'), '+1.5 cm');
  assert.equal(formatMeasurementDelta(-2.25, 'kg'), '-2.3 kg');
  assert.equal(formatMeasurementDelta(0, 'cm'), '0 cm');
  assert.equal(formatMeasurementDelta(null, 'cm'), null);
});
