import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_SUPPORTED_EXERCISES } from '../src/utils/exerciseRegistry.js';

// Keep the rest of the source-level test suite runnable in offline environments.
// These checks are explicitly skipped (not silently passed) until `npm ci` installs Three.js.
let THREE = null;
let animationModule = null;
try {
  THREE = await import('three');
  animationModule = await import('../src/utils/exerciseAnimations3D.js');
} catch {
  // The test cases below report the missing dependency as their skip reason.
}
const ALL_3D_ANIMATED_EXERCISES = animationModule?.ALL_3D_ANIMATED_EXERCISES;
const TRAINER_BONES = animationModule?.TRAINER_BONES;
const buildExerciseAnimationClip = animationModule?.buildExerciseAnimationClip;
const resolveExerciseAnimation = animationModule?.resolveExerciseAnimation;
const skip3D = THREE ? false : 'Three.js is not installed; run npm ci to execute 3D animation checks.';

const BACKEND_INITIAL_EXERCISES = [
  'Squat',
  'Push-up',
  'Lunge',
  'Glute Bridge',
  'Dumbbell Row',
  'Shoulder Press',
  'Bicep Curl',
  'Hammer Curl',
  'Tricep Extension',
  'Calf Raise',
  'Plank',
  'Jumping Jack',
  'High Knees',
  'Mountain Climber',
  'Reverse Lunge',
  'Step-up',
  'Marching in Place',
  'Burpee',
  'Incline Push-up',
  'Dumbbell Bench Press',
  'Lateral Raise',
  'Romanian Deadlift',
  'Wall Push-up',
  'Arm Circles',
  'Shoulder Warm-up',
  'Bird Dog',
  'Cat-Cow Stretch',
  'Hamstring Stretch',
];

test('All AI registry exercises and backend workout catalog exercises resolve to dedicated 3D clips', { skip: skip3D }, () => {
  const combined = Array.from(new Set([...ALL_SUPPORTED_EXERCISES, ...BACKEND_INITIAL_EXERCISES]));
  for (const name of combined) {
    const resolved = resolveExerciseAnimation(name);
    assert.equal(resolved.supported, true, `Expected supported 3D animation for "${name}"`);
    assert.ok(resolved.stages.start?.desc && resolved.stages.middle?.desc && resolved.stages.end?.desc);

    const clip = buildExerciseAnimationClip(name);
    assert.ok(clip instanceof THREE.AnimationClip, `Expected AnimationClip for "${name}"`);
    assert.equal(clip.tracks.length, 1 + TRAINER_BONES.length);
    for (const track of clip.tracks) {
      assert.equal(track.times.length, 3, `Track ${track.name} must have 3 keyframes (START/MIDDLE/END)`);
      for (const v of track.values) {
        assert.ok(Number.isFinite(v), `Non-finite keyframe value in ${name}.${track.name}`);
      }
    }
  }
  assert.ok(ALL_3D_ANIMATED_EXERCISES.length >= 28);
});

test('Core required exercises produce distinct biomechanically accurate AnimationClips', { skip: skip3D }, () => {
  const required = ['Push-up', 'Squat', 'Lunge', 'Bicep Curl', 'Plank', 'Shoulder Press'];
  const clips = {};

  for (const name of required) {
    clips[name] = buildExerciseAnimationClip(name);
    const resolved = resolveExerciseAnimation(name);
    assert.equal(resolved.id, name);
  }

  // Push-up pitches horizontal in START and lowers pelvis Y cleanly in MIDDLE
  const pushSpec = resolveExerciseAnimation('Push-up');
  assert.ok(pushSpec.stages.start.pose.pelvis[0] > 1.0, 'Push-up start torso must be prone horizontal');
  assert.ok(
    pushSpec.stages.middle.pose.pelvisPos[1] < pushSpec.stages.start.pose.pelvisPos[1],
    'Push-up middle must lower torso closer to floor'
  );

  // Squat stands upright in START and lowers hips + bends knees in MIDDLE
  const squatSpec = resolveExerciseAnimation('Squat');
  assert.ok(Math.abs(squatSpec.stages.start.pose.pelvis[0]) < 0.2, 'Squat starts upright');
  assert.ok(squatSpec.stages.middle.pose.leftKnee[0] > 1.2, 'Squat middle bends knees');
  assert.ok(squatSpec.stages.middle.pose.pelvisPos[1] < 0.7, 'Squat middle drops hips');

  // Bicep Curl keeps torso upright while flexing elbows strongly in MIDDLE
  const curlSpec = resolveExerciseAnimation('Bicep Curl');
  assert.equal(curlSpec.props, 'dumbbells');
  assert.ok(Math.abs(curlSpec.stages.middle.pose.leftElbow[0]) > 1.8, 'Bicep curl peak flexes elbow');

  // Lunge produces asymmetric split leg posture in MIDDLE
  const lungeSpec = resolveExerciseAnimation('Lunge');
  assert.notDeepEqual(
    lungeSpec.stages.middle.pose.rightHip,
    lungeSpec.stages.middle.pose.leftHip,
    'Lunge middle must produce asymmetric split stance'
  );

  // Shoulder Press presses dumbbells overhead above shoulder rack height
  const pressSpec = resolveExerciseAnimation('Shoulder Press');
  assert.equal(pressSpec.props, 'dumbbells');
  assert.ok(
    Math.abs(pressSpec.stages.middle.pose.leftShoulder[2]) > Math.abs(pressSpec.stages.start.pose.leftShoulder[2]),
    'Shoulder press overhead raises arms upward'
  );

  // Plank holds horizontal mat posture and releases in END
  const plankSpec = resolveExerciseAnimation('Plank');
  assert.equal(plankSpec.props, 'mat');
  assert.ok(plankSpec.stages.middle.pose.pelvis[0] > 1.2, 'Plank middle stays horizontal');
});

test('Unknown exercise names return honest unsupported fallback instead of reusing Squat or Push-up', { skip: skip3D }, () => {
  for (const unknown of ['Underwater Basket Weaving', '', null]) {
    const resolved = resolveExerciseAnimation(unknown);
    assert.equal(resolved.supported, false);
    assert.ok(resolved.reason);
    assert.equal(buildExerciseAnimationClip(unknown), null);
  }
});
