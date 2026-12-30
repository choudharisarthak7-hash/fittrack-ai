import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BACKGROUND_VIDEO_SRC,
  PARTICLE_SPECS,
  VARIANT_PRESETS,
  resolveBackgroundMode,
  resolveBackgroundVariant,
  shouldUseStaticFallback,
} from '../src/utils/backgroundConfig.js';
import {
  createParticleField,
  stepParticleField,
} from '../src/utils/futuristicCanvasRenderer.js';

test('Background video path points to /assets/fittrack-ai-background.mp4', () => {
  assert.equal(BACKGROUND_VIDEO_SRC, '/assets/fittrack-ai-background.mp4');
});

test('resolveBackgroundVariant maps routes cleanly to welcome, auth, workout, and dashboard presets', () => {
  assert.equal(resolveBackgroundVariant('/'), 'welcome');
  assert.equal(resolveBackgroundVariant('/welcome'), 'welcome');
  assert.equal(resolveBackgroundVariant('/login'), 'auth');
  assert.equal(resolveBackgroundVariant('/register'), 'auth');
  assert.equal(resolveBackgroundVariant('/ai-trainer'), 'workout');
  assert.equal(resolveBackgroundVariant('/workouts'), 'dashboard');
  assert.equal(resolveBackgroundVariant('/workouts/squat'), 'workout');
  assert.equal(resolveBackgroundVariant('/dashboard'), 'dashboard');
  assert.equal(resolveBackgroundVariant('/diet'), 'dashboard');
  assert.equal(resolveBackgroundVariant('/progress'), 'dashboard');
});

test('Variant presets keep workout camera subtle/non-obstructive while hero/auth showcase animation', () => {
  assert.ok(VARIANT_PRESETS.welcome.videoOpacity > VARIANT_PRESETS.dashboard.videoOpacity);
  assert.ok(VARIANT_PRESETS.auth.videoOpacity > VARIANT_PRESETS.dashboard.videoOpacity);
  assert.ok(VARIANT_PRESETS.dashboard.videoOpacity > VARIANT_PRESETS.workout.videoOpacity);
  assert.ok(VARIANT_PRESETS.welcome.canvasOpacity > VARIANT_PRESETS.dashboard.canvasOpacity);
  assert.ok(VARIANT_PRESETS.dashboard.canvasOpacity > VARIANT_PRESETS.workout.canvasOpacity);
  assert.equal(VARIANT_PRESETS.welcome.canvasAnimated, true);
  assert.equal(VARIANT_PRESETS.workout.canvasAnimated, false);
  assert.equal(VARIANT_PRESETS.workout.showParticles, false);
  assert.equal(VARIANT_PRESETS.workout.showHolGrid, false);
});

test('shouldUseStaticFallback and resolveBackgroundMode switch cleanly across video, procedural canvas, and reduced-motion', () => {
  assert.deepEqual(
    shouldUseStaticFallback({ prefersReducedMotion: true }),
    { useStaticFallback: true, reason: 'reduced-motion' }
  );
  assert.deepEqual(
    shouldUseStaticFallback({ saveData: true }),
    { useStaticFallback: true, reason: 'low-power' }
  );
  assert.deepEqual(
    shouldUseStaticFallback({ lowMemory: true }),
    { useStaticFallback: true, reason: 'low-power' }
  );
  assert.deepEqual(
    shouldUseStaticFallback({ videoError: true }),
    { useStaticFallback: true, reason: 'video-error' }
  );
  assert.equal(
    resolveBackgroundMode({ videoError: true, canvasAnimated: true }),
    'procedural-active'
  );
  assert.equal(
    resolveBackgroundMode({ videoReady: true, videoError: false }),
    'video-active'
  );
  assert.equal(
    resolveBackgroundMode({ prefersReducedMotion: true }),
    'reduced-motion-static'
  );
  assert.equal(
    resolveBackgroundMode({ canvasAnimated: false }),
    'procedural-static'
  );
});

test('Procedural particle field initializes deterministically and wraps bounds during animation steps', () => {
  const particles = createParticleField(24);
  assert.equal(particles.length, 24);
  const firstY = particles[0].yNorm;
  stepParticleField(particles, 0.03);
  assert.notEqual(particles[0].yNorm, firstY);

  particles[0].yNorm = -0.05;
  stepParticleField(particles, 0.02);
  assert.ok(particles[0].yNorm >= 0 && particles[0].yNorm <= 1.05);
});

test('PARTICLE_SPECS stays lightweight and deterministic', () => {
  assert.ok(PARTICLE_SPECS.length >= 6 && PARTICLE_SPECS.length <= 16);
  for (const particle of PARTICLE_SPECS) {
    assert.ok(particle.id && particle.left && particle.top);
    assert.ok(particle.size >= 2 && particle.size <= 8);
  }
});
