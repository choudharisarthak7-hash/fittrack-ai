import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  ALL_MAPPED_ANATOMY_EXERCISES,
  EXERCISE_MUSCLE_MAPPINGS,
  MUSCLE_COLORS,
  expandWithSurfaceProxies,
  filterStructuresBySide,
  getExerciseMuscleActivation,
  getMirrorStructureId,
  getStructureSide,
} from '../src/utils/anatomy/MuscleMappingRegistry.js';
import { MuscleActivationManager } from '../src/utils/anatomy/MuscleActivationManager.js';
import {
  ALL_ANATOMY_EXERCISES,
  resolveAnatomyExercise,
} from '../src/utils/anatomy/exerciseMotionCatalog.js';
import { ALL_3D_ANIMATED_EXERCISES } from '../src/utils/exerciseAnimations3D.js';
import { ALL_SUPPORTED_EXERCISES } from '../src/utils/exerciseRegistry.js';
import { EXERCISE_GUIDES } from '../src/utils/exerciseData.js';

const maleMeta = JSON.parse(
  fs.readFileSync(new URL('../public/models/anatomy/human-muscle-rig.json', import.meta.url), 'utf8'),
);
const femaleMeta = JSON.parse(
  fs.readFileSync(new URL('../public/models/anatomy/human-muscle-rig.female.json', import.meta.url), 'utf8'),
);

const maleIds = new Set(maleMeta.structures.map((s) => s.id));
const femaleIds = new Set(femaleMeta.structures.map((s) => s.id));

test('All existing FitTrack exercises plus Barbell Squat resolve to mapped anatomical animations', () => {
  const expected = new Set([
    ...ALL_SUPPORTED_EXERCISES,
    ...Object.keys(EXERCISE_GUIDES),
    ...ALL_3D_ANIMATED_EXERCISES,
    'Barbell Squat',
    'Biceps Curl',
  ]);
  for (const name of expected) {
    const motion = resolveAnatomyExercise(name);
    assert.equal(motion.supported, true, `Expected anatomical motion for "${name}"`);
    assert.ok(motion.cameraView?.position?.length === 3, `Missing cameraView for "${name}"`);
    assert.ok(motion.keyframes?.length >= 2, `Missing keyframes for "${name}"`);
    const act = getExerciseMuscleActivation(motion.id, maleMeta);
    assert.equal(act.supported, true, `Expected muscle mapping for "${motion.id}"`);
    assert.ok(act.primaryIds.length >= 2, `Expected bilateral primary muscles for "${motion.id}"`);
  }
  assert.equal(ALL_ANATOMY_EXERCISES.length, ALL_MAPPED_ANATOMY_EXERCISES.length);
  assert.ok(ALL_ANATOMY_EXERCISES.length >= 37);
});

test('Every mapped muscle ID exists in BOTH male and female GLB metadata with strict L/R symmetry', () => {
  for (const [exerciseId, mapping] of Object.entries(EXERCISE_MUSCLE_MAPPINGS)) {
    const pSet = new Set(mapping.primary);
    const sSet = new Set(mapping.secondary);
    const stSet = new Set(mapping.stabilizers);

    // No overlap between primary, secondary, and stabilizer sets
    for (const id of sSet) {
      assert.equal(pSet.has(id), false, `${exerciseId}: ${id} duplicated in primary & secondary`);
    }
    for (const id of stSet) {
      assert.equal(pSet.has(id), false, `${exerciseId}: ${id} duplicated in primary & stabilizers`);
      assert.equal(sSet.has(id), false, `${exerciseId}: ${id} duplicated in secondary & stabilizers`);
    }

    for (const [roleName, list] of [
      ['primary', mapping.primary],
      ['secondary', mapping.secondary],
      ['stabilizers', mapping.stabilizers],
    ]) {
      const listSet = new Set(list);
      for (const id of list) {
        assert.ok(maleIds.has(id), `${exerciseId}.${roleName}: "${id}" missing from male metadata`);
        assert.ok(femaleIds.has(id), `${exerciseId}.${roleName}: "${id}" missing from female metadata`);
        const side = getStructureSide(id);
        if (side === 'right' || side === 'left') {
          const mirror = getMirrorStructureId(id);
          assert.ok(
            listSet.has(mirror),
            `${exerciseId}.${roleName}: "${id}" missing symmetrical twin "${mirror}"`,
          );
        }
      }
    }
  }
});

test('Biceps Curl and Barbell Squat match biomechanical muscle roles and equipment specs', () => {
  assert.equal(MUSCLE_COLORS.primary.toUpperCase(), '#FF3038');
  assert.equal(MUSCLE_COLORS.secondary.toUpperCase(), '#B83F46');

  const curlMotion = resolveAnatomyExercise('Biceps Curl');
  assert.equal(curlMotion.id, 'Bicep Curl');
  assert.equal(curlMotion.propType, 'dumbbells');
  const curlAct = getExerciseMuscleActivation(curlMotion.id, maleMeta);
  for (const id of ['biceps_brachii_long_r', 'biceps_brachii_long_l', 'biceps_brachii_short_r', 'biceps_brachii_short_l', 'brachialis_r', 'brachialis_l']) {
    assert.ok(curlAct.primaryIds.includes(id), `Bicep Curl primary missing ${id}`);
  }
  assert.ok(curlAct.secondaryIds.includes('brachioradialis_r'));
  assert.ok(curlAct.secondaryIds.includes('brachioradialis_l'));

  const squatMotion = resolveAnatomyExercise('Barbell Squat');
  assert.equal(squatMotion.id, 'Barbell Squat');
  assert.equal(squatMotion.propType, 'barbell');
  assert.equal(squatMotion.clipName, 'squat');
  assert.equal(squatMotion.barbellIk, true);
  const squatAct = getExerciseMuscleActivation(squatMotion.id, maleMeta);
  for (const id of ['rectus_femoris_r', 'vastus_lateralis_l', 'vastus_medialis_r', 'gluteus_maximus_r', 'gluteus_maximus_l']) {
    assert.ok(squatAct.primaryIds.includes(id), `Barbell Squat primary missing ${id}`);
  }
  assert.ok(squatAct.secondaryIds.includes('adductor_magnus_r'));
  assert.ok(squatAct.secondaryIds.includes('adductor_magnus_l'));
  assert.ok(squatAct.stabilizerIds.includes('erector_spinae_r'));
  assert.ok(squatAct.stabilizerIds.includes('rectus_abdominis_l'));

  // Surface fascia expansion maps lumbar erector spinae -> thoracolumbar fascia
  const expanded = expandWithSurfaceProxies(['erector_spinae_r'], maleMeta, true);
  assert.ok(expanded.includes('thoracolumbar_fascia_r'));

  // Side filters isolate right vs left accurately
  assert.deepEqual(filterStructuresBySide(curlAct.primaryIds, 'right').every((id) => id.endsWith('_r')), true);
  assert.deepEqual(filterStructuresBySide(curlAct.primaryIds, 'left').every((id) => id.endsWith('_l')), true);
});

test('Unknown exercise returns explicit unsupported status with no fabricated muscle or animation', () => {
  for (const bad of ['Nonexistent Exercise', '', null, undefined]) {
    const motion = resolveAnatomyExercise(bad);
    assert.equal(motion.supported, false);
    assert.ok(motion.reason);
    const act = getExerciseMuscleActivation(bad, maleMeta);
    assert.equal(act.supported, false);
    assert.deepEqual(act.primaryIds, []);
    assert.deepEqual(act.secondaryIds, []);
  }
});

test('MuscleActivationManager writes palette colors, toggles layers, and resolves UV clicks', () => {
  const manager = new MuscleActivationManager(maleMeta);
  assert.equal(manager.texture.image.width, 2048);
  assert.equal(manager.texture.image.height, 8);

  const curlAct = getExerciseMuscleActivation('Bicep Curl', maleMeta);
  const bicepsR = maleMeta.structures.find((s) => s.id === 'biceps_brachii_long_r');
  const bicepsL = maleMeta.structures.find((s) => s.id === 'biceps_brachii_long_l');

  // UV lookup maps cell center straight back to exact structure
  const uR = (bicepsR.cell + 0.5) / manager.cells;
  assert.equal(manager.getStructureAtU(uR)?.id, 'biceps_brachii_long_r');

  // Primary on, peak right / resting left
  manager.update({
    primaryIds: curlAct.primaryIds,
    secondaryIds: curlAct.secondaryIds,
    stabilizerIds: curlAct.stabilizerIds,
    showPrimary: true,
    showSecondary: true,
    primaryIntensity: { right: 1.0, left: 0.0 },
    secondaryIntensity: { right: 1.0, left: 0.0 },
    lerpAlpha: 1.0,
  });

  // Top shading row (brightest row = rows - 1) red channel for right biceps should hit 255
  const brightRow = manager.rows - 1;
  const rIdx = (brightRow * manager.width + bicepsR.cell * manager.cellPixels) * 4;
  const lIdx = (brightRow * manager.width + bicepsL.cell * manager.cellPixels) * 4;
  assert.equal(manager.data[rIdx], 255, 'Peak active primary muscle reaches #FF3038 red channel');
  assert.equal(manager.data[rIdx + 1], 48, 'Peak active primary muscle reaches #FF3038 green channel');
  assert.equal(manager.data[rIdx + 2], 56, 'Peak active primary muscle reaches #FF3038 blue channel');
  assert.ok(manager.data[rIdx] > manager.data[lIdx], 'Active right biceps brighter than resting left biceps');

  // Turning primary off resets right biceps back to neutral gray
  manager.update({
    primaryIds: curlAct.primaryIds,
    secondaryIds: curlAct.secondaryIds,
    showPrimary: false,
    showSecondary: false,
    lerpAlpha: 1.0,
  });
  assert.equal(manager.data[rIdx], 152);
  assert.equal(manager.data[rIdx + 1], 156);
  assert.equal(manager.data[rIdx + 2], 163);

  manager.dispose();
});
