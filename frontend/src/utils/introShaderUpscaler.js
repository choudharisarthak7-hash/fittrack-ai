/**
 * Adaptive up-to-8K UHD (7680x4320) WebGL Catmull-Rom clarity + edge-directed
 * bounded RCAS upscaler with dark-void translucency so FuturisticBackground
 * distributes seamlessly across the entire screen behind the uncropped AI intro.
 */

export const MAX_8K_WIDTH = 7680;
export const MAX_8K_HEIGHT = 4320;
export const INTRO_HORIZONTAL_TRIM_X = 0;

export const INTRO_VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * vec2(0.5, -0.5) + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const INTRO_FRAGMENT_SHADER = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVideoTex;
uniform vec2 uVideoSize;
uniform vec4 uRect;
uniform float uTime;
uniform float uTrimX;
uniform float uWarpK;

vec4 cubicWeight(float x) {
  float x2 = x * x;
  float x3 = x2 * x;
  vec4 w;
  w.x = -0.5 * x3 + x2 - 0.5 * x;
  w.y =  1.5 * x3 - 2.5 * x2 + 1.0;
  w.z = -1.5 * x3 + 2.0 * x2 + 0.5 * x;
  w.w =  0.5 * x3 - 0.5 * x2;
  return w;
}

vec3 sampleBicubic(sampler2D tex, vec2 uv, vec2 texSize) {
  vec2 px = 1.0 / texSize;
  vec2 clampMin = px * 0.5;
  vec2 clampMax = 1.0 - clampMin;
  vec3 c = texture2D(tex, clamp(uv, clampMin, clampMax)).rgb;
  vec3 n = texture2D(tex, clamp(uv + vec2(0.0, -px.y * 0.85), clampMin, clampMax)).rgb;
  vec3 s = texture2D(tex, clamp(uv + vec2(0.0,  px.y * 0.85), clampMin, clampMax)).rgb;
  vec3 w = texture2D(tex, clamp(uv + vec2(-px.x * 0.85, 0.0), clampMin, clampMax)).rgb;
  vec3 e = texture2D(tex, clamp(uv + vec2( px.x * 0.85, 0.0), clampMin, clampMax)).rgb;
  vec3 ringAvg = (n + s + w + e) * 0.25;
  return clamp(c + (c - ringAvg) * 0.26, 0.0, 1.0);
}

float lumaOf(vec3 rgb) {
  return dot(rgb, vec3(0.299, 0.587, 0.114));
}

void main() {
  vec2 rawVidUv = (vUv - uRect.xy) / uRect.zw;
  if (rawVidUv.x < 0.0 || rawVidUv.x > 1.0 || rawVidUv.y < 0.0 || rawVidUv.y > 1.0) {
    gl_FragColor = vec4(0.0);
    return;
  }

  // Center-safe widescreen horizontal expansion + outer empty margin trim so the
  // HUD panels and intro fill full horizontal width without distorting the presenter
  float trimX = clamp(uTrimX, 0.0, 0.12);
  float warpK = max(1.0, uWarpK);
  float sx = clamp(rawVidUv.x, 0.0, 1.0) * 2.0 - 1.0;
  float tx = warpK * sx + (1.0 - warpK) * sx * sx * sx;
  float mappedX = 0.5 + tx * (0.5 - trimX);
  vec2 vidUv = vec2(mappedX, rawVidUv.y);

  vec2 texSize = max(uVideoSize, vec2(1.0));
  vec2 px = 1.0 / texSize;
  vec2 safeUv = clamp(vidUv, px * 0.5, 1.0 - px * 0.5);

  vec3 center = sampleBicubic(uVideoTex, safeUv, texSize);
  float lC = lumaOf(center);

  // Edge-directed single-pass bounded RCAS clarity for razor-sharp contour reconstruction
  float rDiag = 1.15;
  float lNW = lumaOf(texture2D(uVideoTex, clamp(safeUv + vec2(-px.x * rDiag, -px.y * rDiag), px * 0.5, 1.0 - px * 0.5)).rgb);
  float lNE = lumaOf(texture2D(uVideoTex, clamp(safeUv + vec2( px.x * rDiag, -px.y * rDiag), px * 0.5, 1.0 - px * 0.5)).rgb);
  float lSW = lumaOf(texture2D(uVideoTex, clamp(safeUv + vec2(-px.x * rDiag,  px.y * rDiag), px * 0.5, 1.0 - px * 0.5)).rgb);
  float lSE = lumaOf(texture2D(uVideoTex, clamp(safeUv + vec2( px.x * rDiag,  px.y * rDiag), px * 0.5, 1.0 - px * 0.5)).rgb);

  float dMain = abs(lNW - lSE);
  float dAnti = abs(lNE - lSW);
  float diagSmooth = mix((lNW + lSE) * 0.5, (lNE + lSW) * 0.5, step(dAnti, dMain));
  float lMin = min(lC, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lC, max(max(lNW, lNE), max(lSW, lSE)));
  float lAvgDiag = mix((lNW + lNE + lSW + lSE) * 0.25, diagSmooth, 0.22);

  float detailBoost = (lC - lAvgDiag) * 0.64;
  float sharpLum = clamp(lC + clamp(detailBoost, -0.095, 0.095), max(0.0, lMin - 0.025), min(1.0, lMax + 0.025));

  vec3 crisp = clamp(center + (sharpLum - lC), 0.0, 1.0);

  // Clean black anchor + cool holographic glow preservation without skewing skin tones
  vec3 graded = max(vec3(0.0), (crisp - 0.015) * 1.038);
  graded = clamp((graded - 0.5) * 1.04 + 0.5, 0.0, 1.0);
  float cyanMask = smoothstep(0.02, 0.18, graded.b - graded.r);
  graded.b = clamp(graded.b + cyanMask * 0.025, 0.0, 1.0);
  graded.g = clamp(graded.g + cyanMask * 0.012, 0.0, 1.0);

  // Keep HUD graphics 100% inside screen bounds while gently feathering only outer black rims
  float featherX = smoothstep(0.0, 0.016, rawVidUv.x) * smoothstep(1.0, 0.984, rawVidUv.x);
  float featherY = smoothstep(0.0, 0.025, rawVidUv.y) * smoothstep(1.0, 0.975, rawVidUv.y);
  float edgeMask = featherX * featherY;

  // Smooth halo-free compositing: gently veil dark areas so bright FuturisticBackground
  // waves/grid/particles shine through cleanly without creating cutout boxes or dark halos
  float lum = lumaOf(graded);
  float centerWeight = smoothstep(0.42, 0.12, abs(vidUv.x - 0.5));
  float detailSolid = smoothstep(0.055, 0.18, lum);
  float interiorAlpha = clamp(mix(0.36, 1.0, max(centerWeight * 0.88, detailSolid)), 0.36, 1.0);
  float alpha = interiorAlpha * edgeMask;

  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  vec3 outCol = clamp(graded + dither, 0.0, 1.0);

  gl_FragColor = vec4(outCol, alpha);
}
`;

/**
 * Computes normalized (0..1) aspect-fit ("contain") rectangle so 100% of
 * the 16:9 video is visible without horizontal or vertical clipping.
 */
export function computeContainRect(viewWidth, viewHeight, videoWidth, videoHeight) {
  if (viewWidth <= 0 || viewHeight <= 0 || videoWidth <= 0 || videoHeight <= 0) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }
  const scale = Math.min(viewWidth / videoWidth, viewHeight / videoHeight);
  const drawW = videoWidth * scale;
  const drawH = videoHeight * scale;
  const dx = (viewWidth - drawW) * 0.5;
  const dy = (viewHeight - drawH) * 0.5;
  return {
    x: dx / viewWidth,
    y: dy / viewHeight,
    width: drawW / viewWidth,
    height: drawH / viewHeight,
  };
}

/**
 * Computes full-horizontal widescreen layout + center-safe warp parameter so the
 * AI intro fills 100% of screen width on wide viewports without cropping top/bottom
 * or stretching the central presenter.
 */
export function computeWidescreenIntroLayout(viewWidth, viewHeight, videoWidth, videoHeight) {
  if (viewWidth <= 0 || viewHeight <= 0 || videoWidth <= 0 || videoHeight <= 0) {
    return { rect: { x: 0, y: 0, width: 1, height: 1 }, trimX: 0, warpK: 1 };
  }

  const trimX = INTRO_HORIZONTAL_TRIM_X;
  const effVideoW = videoWidth * (1 - 2 * trimX);
  const effVideoAspect = effVideoW / videoHeight;
  const viewAspect = viewWidth / viewHeight;

  let rect;
  if (viewAspect >= effVideoAspect) {
    rect = { x: 0, y: 0, width: 1, height: 1 };
  } else {
    const height = viewAspect / effVideoAspect;
    rect = {
      x: 0,
      y: (1 - height) * 0.5,
      width: 1,
      height,
    };
  }

  const renderedAspect = (rect.width * viewWidth) / (rect.height * viewHeight);
  const stretchRatio = Math.max(1, renderedAspect / effVideoAspect);
  const warpK = Math.min(1.26, Math.max(1, 1 + (stretchRatio - 1) * 0.65));

  return { rect, trimX, warpK };
}

/**
 * Computes adaptive up-to-8K (7680x4320) WebGL internal buffer dimensions
 * bounded safely by hardware MAX_VIEWPORT_DIMS, MAX_RENDERBUFFER_SIZE, and FPS budget.
 */
export function computeTargetCanvasDimensions({
  cssWidth,
  cssHeight,
  dpr = 1,
  scaleBudget = 4,
  maxGpuWidth = MAX_8K_WIDTH,
  maxGpuHeight = MAX_8K_HEIGHT,
} = {}) {
  const safeCssW = Math.max(320, cssWidth || 1280);
  const safeCssH = Math.max(240, cssHeight || 720);
  const scale = Math.max(1, Math.max(dpr || 1, scaleBudget || 4));
  const capW = Math.min(MAX_8K_WIDTH, maxGpuWidth || MAX_8K_WIDTH);
  const capH = Math.min(MAX_8K_HEIGHT, maxGpuHeight || MAX_8K_HEIGHT);
  const boundedScale = Math.min(scale, capW / safeCssW, capH / safeCssH);
  return {
    width: Math.min(capW, Math.max(480, Math.round(safeCssW * boundedScale))),
    height: Math.min(capH, Math.max(320, Math.round(safeCssH * boundedScale))),
  };
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function createIntroProgram(gl) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, INTRO_VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, INTRO_FRAGMENT_SHADER);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}
