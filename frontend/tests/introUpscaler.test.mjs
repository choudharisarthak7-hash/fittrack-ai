import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTRO_FRAGMENT_SHADER,
  INTRO_HORIZONTAL_TRIM_X,
  INTRO_VERTEX_SHADER,
  MAX_8K_HEIGHT,
  MAX_8K_WIDTH,
  computeContainRect,
  computeTargetCanvasDimensions,
  computeWidescreenIntroLayout,
} from '../src/utils/introShaderUpscaler.js';

test('computeContainRect preserves full 16:9 frame uncropped across desktop, laptop, and portrait mobile viewports', () => {
  const r169 = computeContainRect(1280, 720, 848, 480);
  assert.ok(r169.width >= 0.99 && r169.height >= 0.99);

  const laptop = computeContainRect(1366, 630, 848, 480);
  assert.ok(Math.abs(laptop.height - 1) < 0.001);
  assert.ok(laptop.width > 0.8 && laptop.width < 1);
  assert.ok(Math.abs(laptop.x - (1 - laptop.width) / 2) < 0.001);
  assert.ok(Math.abs(laptop.y) < 0.001);

  const desk = computeContainRect(1280, 800, 848, 480);
  assert.ok(Math.abs(desk.width - 1) < 0.001);
  assert.ok(desk.height > 0.85 && desk.height < 1);
  assert.ok(Math.abs(desk.y - (1 - desk.height) / 2) < 0.001);

  const mob = computeContainRect(375, 812, 848, 480);
  assert.ok(Math.abs(mob.width - 1) < 0.001);
  assert.ok(mob.height > 0.2 && mob.height < 0.35);
});

test('computeTargetCanvasDimensions scales cleanly up to 8K UHD bounded by GPU max viewport limits', () => {
  assert.deepEqual(
    computeTargetCanvasDimensions({ cssWidth: 1920, cssHeight: 1080, dpr: 1, scaleBudget: 4 }),
    { width: MAX_8K_WIDTH, height: MAX_8K_HEIGHT }
  );
  assert.deepEqual(
    computeTargetCanvasDimensions({ cssWidth: 1920, cssHeight: 1080, dpr: 1, scaleBudget: 8 }),
    { width: MAX_8K_WIDTH, height: MAX_8K_HEIGHT }
  );
  assert.deepEqual(
    computeTargetCanvasDimensions({
      cssWidth: 1920,
      cssHeight: 1080,
      dpr: 1,
      scaleBudget: 4,
      maxGpuWidth: 4096,
      maxGpuHeight: 4096,
    }),
    { width: 4096, height: 2304 }
  );
  assert.deepEqual(
    computeTargetCanvasDimensions({ cssWidth: 1280, cssHeight: 800, dpr: 1.5, scaleBudget: 4 }),
    { width: 5120, height: 3200 }
  );
});

test('computeWidescreenIntroLayout fills 100% horizontal width on wide viewports with zero clipping', () => {
  const wide = computeWidescreenIntroLayout(1366, 630, 848, 480);
  assert.equal(wide.rect.x, 0);
  assert.equal(wide.rect.y, 0);
  assert.equal(wide.rect.width, 1);
  assert.equal(wide.rect.height, 1);
  assert.equal(wide.trimX, 0);
  assert.equal(INTRO_HORIZONTAL_TRIM_X, 0);
  assert.ok(wide.warpK > 1.1 && wide.warpK <= 1.26);

  const hd = computeWidescreenIntroLayout(1920, 1080, 848, 480);
  assert.equal(hd.rect.width, 1);
  assert.equal(hd.rect.height, 1);
  assert.equal(hd.trimX, 0);
  assert.ok(hd.warpK >= 1 && hd.warpK <= 1.1);

  const tallDesktop = computeWidescreenIntroLayout(1280, 800, 848, 480);
  assert.equal(tallDesktop.rect.width, 1);
  assert.ok(tallDesktop.rect.height > 0.88 && tallDesktop.rect.height < 1);
  assert.equal(tallDesktop.trimX, 0);
  assert.equal(tallDesktop.warpK, 1);

  const mob = computeWidescreenIntroLayout(375, 812, 848, 480);
  assert.equal(mob.rect.width, 1);
  assert.ok(mob.rect.height > 0.22 && mob.rect.height < 0.35);
  assert.equal(mob.warpK, 1);
});

test('CAS/RCAS upscaler shaders expose expected uniforms, widescreen mapping, and attributes', () => {
  assert.ok(INTRO_VERTEX_SHADER.includes('attribute vec2 aPos;'));
  assert.ok(INTRO_FRAGMENT_SHADER.includes('uniform sampler2D uVideoTex;'));
  assert.ok(INTRO_FRAGMENT_SHADER.includes('uniform vec4 uRect;'));
  assert.ok(INTRO_FRAGMENT_SHADER.includes('uniform vec2 uVideoSize;'));
  assert.ok(INTRO_FRAGMENT_SHADER.includes('uniform float uTrimX;'));
  assert.ok(INTRO_FRAGMENT_SHADER.includes('uniform float uWarpK;'));
  assert.ok(INTRO_FRAGMENT_SHADER.includes('detailSolid'));
});
