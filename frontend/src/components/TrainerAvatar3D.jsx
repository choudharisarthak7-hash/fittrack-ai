import React, { useEffect, useRef, useState } from 'react';

const PERSON_IMG_SRC = '/assets/fittrack-person.png';
const FALLBACK_IMG_SRC = '/assets/fittrack-presenter.jpg';
const SRC_W = 460;
const SRC_H = 691;

const PERSON_BOUNDS = {
  centerX: 238,
  centerY: 336,
  contentW: 296,
  contentH: 672,
};

const RIG = {
  leftEye: { x: 217.8, y: 57.0, rx: 6.4, ry: 3.0, angle: 0.04 },
  rightEye: { x: 241.8, y: 59.4, rx: 6.0, ry: 2.9, angle: 0.04 },
  leftBrow: { sx: 205, sy: 45, sw: 21, sh: 9 },
  rightBrow: { sx: 233, sy: 47, sw: 21, sh: 9 },
  mouth: { cx: 226.5, cavityY: 83.8, halfW: 11.2, angle: 0.04 },
  jawPatch: { sx: 204, sy: 84, sw: 45, sh: 24 },
  neckBridge: { sx: 208, sy: 102, sw: 38, sh: 13 },
  headRect: { sx: 184, sy: 2, sw: 92, sh: 112, pivotX: 226, pivotY: 106 },
  // Connected full-arm regions (deltoid/bicep down to fingertips) for shoulder-to-hand coherence
  leftArmFull: { sx: 96, sy: 126, sw: 76, sh: 146, shoulderX: 150, shoulderY: 148, elbowX: 144, elbowY: 214 },
  rightArmFull: { sx: 274, sy: 126, sw: 112, sh: 146, shoulderX: 294, shoulderY: 148, elbowX: 304, elbowY: 214 },
  leftForearmRect: { sx: 96, sy: 188, sw: 70, sh: 84, pivotX: 144, pivotY: 214 },
  rightForearmRect: { sx: 280, sy: 192, sw: 106, sh: 80, pivotX: 304, pivotY: 214 },
  hipY: 314,
  ankleY: 610,
  floorY: 658,
  centerX: 222,
};

function easeInOutCubic(x) {
  const t = Math.max(0, Math.min(1, x));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function cueBell(p) {
  const t = Math.max(0, Math.min(1, p));
  if (t < 0.25) return easeInOutCubic(t / 0.25);
  if (t > 0.74) return easeInOutCubic((1 - t) / 0.26);
  return 1;
}

/**
 * Evaluates natural human trainer posture across shoulders, upper arms, forearms, torso, and head
 * synchronized strictly to the narration timeline (stops animations cleanly on completion/pause).
 */
export function evaluateCuePose(pose, cueProgress, timeSec, status) {
  if (status === 'paused') {
    return null; // Preserve frozen posture while paused
  }

  if (status === 'completed') {
    // Settle gracefully after narration into subtle breathing & poised standing posture
    const restW = timeSec * 1.05;
    const breath = Math.sin(restW);
    return {
      hipDrop: 0,
      bodySwayX: Math.sin(restW * 0.5) * 0.9,
      bodyLean: Math.sin(restW * 0.5) * 0.0025,
      chestScale: 1.005 + breath * 0.004,
      leftShoulderY: -breath * 0.5,
      rightShoulderY: -breath * 0.5,
      leftUpperRot: 0.015,
      rightUpperRot: -0.015,
      leftAngle: 0.02 + Math.sin(restW * 0.7) * 0.008,
      rightAngle: -0.02 - Math.sin(restW * 0.7) * 0.008,
      leftLift: -0.9 - breath * 0.4,
      rightLift: -0.9 - breath * 0.4,
      headRot: Math.sin(restW * 0.55) * 0.008,
      headY: breath * 0.35,
    };
  }

  if (status !== 'playing') {
    // Realistic idle breathing, subtle shoulder/forearm sway & poised standing balance
    const idleW = timeSec * 1.18;
    const breathPhase = Math.sin(idleW);
    const swayPhase = Math.sin(idleW * 0.55);
    return {
      hipDrop: 0,
      bodySwayX: swayPhase * 1.6,
      bodyLean: swayPhase * 0.0045,
      chestScale: 1 + breathPhase * 0.0055,
      leftShoulderY: -breathPhase * 0.75,
      rightShoulderY: -breathPhase * 0.75,
      leftUpperRot: Math.sin(idleW * 0.7) * 0.008,
      rightUpperRot: -Math.sin(idleW * 0.7) * 0.008,
      leftAngle: 0.015 + Math.sin(idleW * 0.85) * 0.014,
      rightAngle: -0.015 - Math.sin(idleW * 0.85 + 0.5) * 0.014,
      leftLift: -1.1 * (breathPhase * 0.5 + 0.5),
      rightLift: -1.1 * (Math.sin(idleW + 0.3) * 0.5 + 0.5),
      headRot: Math.sin(idleW * 0.65) * 0.012,
      headY: breathPhase * 0.45,
    };
  }

  const b = cueBell(cueProgress);
  const nodWave = Math.sin(cueProgress * Math.PI * 2) * 0.5;
  const breath = Math.sin(cueProgress * Math.PI) * 0.006;

  switch (pose) {
    case 'raise_one_hand_greet':
      return {
        hipDrop: 0,
        bodySwayX: 2.2 * b,
        bodyLean: 0.01 * b,
        chestScale: 1 + 0.008 * b,
        leftShoulderY: 0,
        rightShoulderY: -2.4 * b,
        leftUpperRot: -0.02 * b,
        rightUpperRot: -0.08 * b,
        leftAngle: -0.03 * b,
        rightAngle: -0.32 * b,
        leftLift: 0,
        rightLift: -18 * b,
        headRot: 0.028 * b,
        headY: -1.4 * b,
      };

    case 'welcome_open_hands':
      return {
        hipDrop: 0.8 * b,
        bodySwayX: 0,
        bodyLean: 0.006 * b,
        chestScale: 1 + 0.012 * b,
        leftShoulderY: -1.4 * b,
        rightShoulderY: -1.4 * b,
        leftUpperRot: 0.06 * b,
        rightUpperRot: -0.06 * b,
        leftAngle: 0.24 * b,
        rightAngle: -0.24 * b,
        leftLift: -10 * b,
        rightLift: -10 * b,
        headRot: 0.016 * nodWave,
        headY: 1.0 * b,
      };

    case 'explain_left':
      return {
        hipDrop: 0.4 * b,
        bodySwayX: -3.8 * b,
        bodyLean: -0.015 * b,
        chestScale: 1 + breath,
        leftShoulderY: -1.8 * b,
        rightShoulderY: 0,
        leftUpperRot: 0.05 * b,
        rightUpperRot: 0,
        leftAngle: 0.22 * b,
        rightAngle: 0.02 * b,
        leftLift: -12 * b,
        rightLift: -1.5 * b,
        headRot: -0.032 * b,
        headY: 0.9 * b,
      };

    case 'explain_right':
      return {
        hipDrop: 0.4 * b,
        bodySwayX: 3.8 * b,
        bodyLean: 0.015 * b,
        chestScale: 1 + breath,
        leftShoulderY: 0,
        rightShoulderY: -1.8 * b,
        leftUpperRot: 0,
        rightUpperRot: -0.05 * b,
        leftAngle: -0.02 * b,
        rightAngle: -0.22 * b,
        leftLift: -1.5 * b,
        rightLift: -12 * b,
        headRot: 0.032 * b,
        headY: 0.9 * b,
      };

    case 'confident_posture':
      return {
        hipDrop: 0,
        bodySwayX: 0,
        bodyLean: 0,
        chestScale: 1 + 0.016 * b,
        leftShoulderY: -1.2 * b,
        rightShoulderY: -1.2 * b,
        leftUpperRot: 0.02 * b,
        rightUpperRot: -0.02 * b,
        leftAngle: 0.07 * b,
        rightAngle: -0.07 * b,
        leftLift: -3.5 * b,
        rightLift: -3.5 * b,
        headRot: 0,
        headY: -1.5 * b,
      };

    case 'workout_present':
      return {
        hipDrop: 1.0 * b,
        bodySwayX: 0,
        bodyLean: 0.008 * b,
        chestScale: 1 + 0.015 * b,
        leftShoulderY: -1.8 * b,
        rightShoulderY: -1.8 * b,
        leftUpperRot: 0.05 * b,
        rightUpperRot: -0.05 * b,
        leftAngle: 0.2 * b,
        rightAngle: -0.2 * b,
        leftLift: -10 * b,
        rightLift: -10 * b,
        headRot: 0.014 * nodWave,
        headY: 1.2 * b,
      };

    case 'reassuring_nod':
      return {
        hipDrop: 0,
        bodySwayX: 1.2 * b,
        bodyLean: 0.006 * b,
        chestScale: 1 + 0.008 * b,
        leftShoulderY: -0.8 * b,
        rightShoulderY: -0.8 * b,
        leftUpperRot: 0.02 * b,
        rightUpperRot: -0.03 * b,
        leftAngle: 0.09 * b,
        rightAngle: -0.12 * b,
        leftLift: -4 * b,
        rightLift: -5 * b,
        headRot: 0.018 * b,
        headY: 2.0 * easeInOutCubic(Math.sin(cueProgress * Math.PI)),
      };

    case 'feature_left':
      return {
        hipDrop: 0,
        bodySwayX: -3.5 * b,
        bodyLean: -0.014 * b,
        chestScale: 1 + breath,
        leftShoulderY: -1.8 * b,
        rightShoulderY: 0,
        leftUpperRot: 0.05 * b,
        rightUpperRot: 0,
        leftAngle: 0.24 * b,
        rightAngle: 0,
        leftLift: -13 * b,
        rightLift: -1.5 * b,
        headRot: -0.028 * b,
        headY: 0.8 * b,
      };

    case 'feature_right':
      return {
        hipDrop: 0,
        bodySwayX: 3.5 * b,
        bodyLean: 0.014 * b,
        chestScale: 1 + breath,
        leftShoulderY: 0,
        rightShoulderY: -1.8 * b,
        leftUpperRot: 0,
        rightUpperRot: -0.05 * b,
        leftAngle: 0,
        rightAngle: -0.24 * b,
        leftLift: -1.5 * b,
        rightLift: -13 * b,
        headRot: 0.028 * b,
        headY: 0.8 * b,
      };

    case 'gesture_ai_trainer':
      return {
        hipDrop: 0,
        bodySwayX: 1.8 * b,
        bodyLean: 0.012 * b,
        chestScale: 1 + 0.014 * b,
        leftShoulderY: -0.8 * b,
        rightShoulderY: -2.0 * b,
        leftUpperRot: 0.02 * b,
        rightUpperRot: -0.07 * b,
        leftAngle: 0.1 * b,
        rightAngle: -0.26 * b,
        leftLift: -4 * b,
        rightLift: -14 * b,
        headRot: 0.022 * b,
        headY: -0.8 * b,
      };

    case 'rep_cadence_explain':
      return {
        hipDrop: 0.8 * b,
        bodySwayX: -1.2 * b,
        bodyLean: 0.008 * b,
        chestScale: 1 + 0.012 * b,
        leftShoulderY: -1.5 * b,
        rightShoulderY: -1.5 * b,
        leftUpperRot: 0.04 * b,
        rightUpperRot: -0.04 * b,
        leftAngle: 0.18 * b,
        rightAngle: -0.18 * b,
        leftLift: -9 * b,
        rightLift: -9 * b,
        headRot: 0.016 * nodWave,
        headY: 1.1 * b,
      };

    case 'upward_progress':
      return {
        hipDrop: 0,
        bodySwayX: 1.4 * b,
        bodyLean: 0.009 * b,
        chestScale: 1 + 0.012 * b,
        leftShoulderY: 0,
        rightShoulderY: -2.2 * b,
        leftUpperRot: 0,
        rightUpperRot: -0.07 * b,
        leftAngle: 0.04 * b,
        rightAngle: -0.3 * b,
        leftLift: -2 * b,
        rightLift: -16 * b,
        headRot: 0.018 * b,
        headY: -1.8 * b,
      };

    case 'balanced_emphasis':
      return {
        hipDrop: 0.4 * b,
        bodySwayX: 0,
        bodyLean: 0,
        chestScale: 1 + 0.01 * b,
        leftShoulderY: -1.2 * b,
        rightShoulderY: -1.2 * b,
        leftUpperRot: 0.03 * b,
        rightUpperRot: -0.03 * b,
        leftAngle: 0.16 * b,
        rightAngle: -0.16 * b,
        leftLift: -8 * b,
        rightLift: -8 * b,
        headRot: 0.018 * nodWave,
        headY: 0.7 * b,
      };

    case 'extend_hand_invite':
      return {
        hipDrop: 0,
        bodySwayX: 2.5 * b,
        bodyLean: 0.014 * b,
        chestScale: 1 + 0.014 * b,
        leftShoulderY: -0.6 * b,
        rightShoulderY: -2.0 * b,
        leftUpperRot: 0.02 * b,
        rightUpperRot: -0.07 * b,
        leftAngle: 0.07 * b,
        rightAngle: -0.3 * b,
        leftLift: -3 * b,
        rightLift: -15 * b,
        headRot: 0.026 * b,
        headY: -0.8 * b,
      };

    case 'thank_you_close':
      return {
        hipDrop: 0,
        bodySwayX: 0,
        bodyLean: 0,
        chestScale: 1.008,
        leftShoulderY: -0.8 * b,
        rightShoulderY: -0.8 * b,
        leftUpperRot: 0.02 * b,
        rightUpperRot: -0.02 * b,
        leftAngle: 0.06 * b,
        rightAngle: -0.06 * b,
        leftLift: -3 * b,
        rightLift: -3 * b,
        headRot: 0,
        headY: 1.2 * easeInOutCubic(Math.sin(cueProgress * Math.PI)),
      };

    case 'neutral':
    default:
      return {
        hipDrop: 0,
        bodySwayX: 0,
        bodyLean: 0,
        chestScale: 1,
        leftShoulderY: 0,
        rightShoulderY: 0,
        leftUpperRot: 0,
        rightUpperRot: 0,
        leftAngle: 0,
        rightAngle: 0,
        leftLift: 0,
        rightLift: 0,
        headRot: 0,
        headY: 0,
      };
  }
}

function createFeatheredCrop(img, rect, featherEdge) {
  const { sx, sy, sw, sh } = rect;
  const off = document.createElement('canvas');
  off.width = sw;
  off.height = sh;
  const octx = off.getContext('2d');
  octx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  if (featherEdge === 'jaw' || featherEdge === 'brow') {
    octx.globalCompositeOperation = 'destination-in';
    const grad = octx.createRadialGradient(sw / 2, sh * 0.46, sw * 0.16, sw / 2, sh * 0.48, sw * 0.52);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.68, 'rgba(255,255,255,0.92)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, sw, sh);
  } else if (featherEdge === 'head') {
    octx.globalCompositeOperation = 'destination-in';
    const grad = octx.createLinearGradient(0, sh - 18, 0, sh);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, sw, sh);
  } else if (featherEdge === 'leftArm') {
    octx.globalCompositeOperation = 'destination-in';
    const grad = octx.createRadialGradient(sw * 0.36, sh * 0.58, sw * 0.26, sw * 0.46, sh * 0.52, sw * 0.62);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.75, 'rgba(255,255,255,0.96)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, sw, sh);
  } else if (featherEdge === 'rightArm') {
    octx.globalCompositeOperation = 'destination-in';
    const grad = octx.createRadialGradient(sw * 0.64, sh * 0.56, sw * 0.26, sw * 0.52, sh * 0.52, sw * 0.6);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.75, 'rgba(255,255,255,0.96)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, sw, sh);
  }

  octx.globalCompositeOperation = 'source-over';
  return off;
}

function createUpperTorsoCanvas(img) {
  const off = document.createElement('canvas');
  off.width = SRC_W;
  off.height = RIG.hipY + 18;
  const octx = off.getContext('2d');
  octx.drawImage(img, 0, 0, SRC_W, RIG.hipY + 18, 0, 0, SRC_W, RIG.hipY + 18);

  octx.globalCompositeOperation = 'destination-out';

  const headGrad = octx.createLinearGradient(0, 96, 0, 114);
  headGrad.addColorStop(0, 'rgba(255,255,255,1)');
  headGrad.addColorStop(1, 'rgba(255,255,255,0)');
  octx.fillStyle = headGrad;
  octx.fillRect(175, 0, 115, 114);

  const lGrad = octx.createRadialGradient(126, 224, 24, 134, 224, 42);
  lGrad.addColorStop(0, 'rgba(255,255,255,1)');
  lGrad.addColorStop(0.72, 'rgba(255,255,255,0.95)');
  lGrad.addColorStop(1, 'rgba(255,255,255,0)');
  octx.fillStyle = lGrad;
  octx.beginPath();
  octx.ellipse(130, 226, 38, 44, 0, 0, Math.PI * 2);
  octx.fill();

  const rGrad = octx.createRadialGradient(340, 232, 30, 330, 230, 52);
  rGrad.addColorStop(0, 'rgba(255,255,255,1)');
  rGrad.addColorStop(0.72, 'rgba(255,255,255,0.95)');
  rGrad.addColorStop(1, 'rgba(255,255,255,0)');
  octx.fillStyle = rGrad;
  octx.beginPath();
  octx.ellipse(335, 230, 52, 42, 0, 0, Math.PI * 2);
  octx.fill();

  const hipGrad = octx.createLinearGradient(0, RIG.hipY + 2, 0, RIG.hipY + 18);
  hipGrad.addColorStop(0, 'rgba(255,255,255,0)');
  hipGrad.addColorStop(1, 'rgba(255,255,255,1)');
  octx.fillStyle = hipGrad;
  octx.fillRect(0, RIG.hipY + 2, SRC_W, 18);

  octx.globalCompositeOperation = 'source-over';
  return off;
}

function drawDarkGymBackdrop(ctx, w, h, mouth, isSpeaking, timeSec) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#020617');
  bg.addColorStop(0.55, '#07152e');
  bg.addColorStop(0.84, '#040c1f');
  bg.addColorStop(1, '#020617');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle deep blue atmospheric radial dome
  const dome = ctx.createRadialGradient(w * 0.5, h * 0.28, 12, w * 0.5, h * 0.38, Math.max(w, h) * 0.62);
  dome.addColorStop(0, 'rgba(29, 78, 216, 0.22)');
  dome.addColorStop(0.5, 'rgba(14, 116, 144, 0.10)');
  dome.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = dome;
  ctx.fillRect(0, 0, w, h);

  const horizonY = h * 0.84;
  const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  floorGrad.addColorStop(0, 'rgba(8, 21, 46, 0.92)');
  floorGrad.addColorStop(1, '#020617');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  const lineGrad = ctx.createLinearGradient(0, horizonY, w, horizonY);
  lineGrad.addColorStop(0, 'rgba(6, 182, 212, 0)');
  lineGrad.addColorStop(0.22, 'rgba(6, 182, 212, 0.28)');
  lineGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.65)');
  lineGrad.addColorStop(0.78, 'rgba(6, 182, 212, 0.28)');
  lineGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(w, horizonY);
  ctx.stroke();

  const glowPulse = isSpeaking ? 0.42 + mouth * 0.16 : 0.3 + Math.sin(timeSec * 1.1) * 0.04;
  for (const px of [w * 0.1, w * 0.9]) {
    const pGlow = ctx.createRadialGradient(px, h * 0.46, 2, px, h * 0.46, w * 0.2);
    pGlow.addColorStop(0, `rgba(6, 182, 212, ${(glowPulse * 0.18).toFixed(3)})`);
    pGlow.addColorStop(0.6, 'rgba(37, 99, 235, 0.05)');
    pGlow.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = pGlow;
    ctx.fillRect(px - w * 0.2, h * 0.08, w * 0.4, h * 0.76);

    const barGrad = ctx.createLinearGradient(px, h * 0.12, px, horizonY);
    barGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    barGrad.addColorStop(0.5, `rgba(34, 211, 238, ${(glowPulse * 0.85).toFixed(2)})`);
    barGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
    ctx.fillStyle = barGrad;
    ctx.fillRect(px - 1, h * 0.12, 2, horizonY - h * 0.12);
  }

  // Subtle low-contrast studio gym silhouettes in deep navy
  ctx.save();
  ctx.fillStyle = 'rgba(15, 31, 61, 0.5)';
  const rackX = w * 0.04;
  const rackW = w * 0.15;
  ctx.fillRect(rackX, horizonY - h * 0.12, rackW, h * 0.018);
  ctx.fillRect(rackX + 4, horizonY - h * 0.07, rackW - 8, h * 0.018);
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(rackX + rackW * (0.16 + i * 0.22), horizonY - h * 0.135, Math.max(3, w * 0.011), 0, Math.PI * 2);
    ctx.fill();
  }
  const benchX = w * 0.79;
  ctx.fillRect(benchX, horizonY - h * 0.075, w * 0.15, h * 0.018);
  ctx.fillRect(benchX + w * 0.035, horizonY - h * 0.055, w * 0.015, h * 0.055);
  ctx.fillRect(benchX + w * 0.1, horizonY - h * 0.055, w * 0.015, h * 0.055);
  ctx.restore();

  const centerAura = ctx.createRadialGradient(w * 0.5, h * 0.44, 18, w * 0.5, h * 0.44, Math.max(w, h) * 0.44);
  centerAura.addColorStop(0, `rgba(6, 182, 212, ${(isSpeaking ? 0.2 + mouth * 0.08 : 0.15).toFixed(3)})`);
  centerAura.addColorStop(0.5, 'rgba(37, 99, 235, 0.08)');
  centerAura.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = centerAura;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Full-Body Photorealistic Male AI Presenter
 * Reads continuous animation telemetry directly from `frameRef` (0 unnecessary React re-renders),
 * animates shoulders/arms/hands/head/brows/smile/blinks/viseme lips smoothly, and falls back
 * gracefully if Canvas 2D or image assets fail.
 */
export const TrainerAvatar3D = ({ frameRef, status = 'idle' }) => {
  const canvasRef = useRef(null);
  const statusRef = useRef(status);

  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    let rafId = null;
    let alive = true;
    const img = new Image();
    img.src = PERSON_IMG_SRC;

    let layers = null;
    const animState = {
      smoothMouth: 0,
      smoothWidth: 1.0,
      smoothSmile: 0.2,
      smoothBrow: 0.08,
      hipDrop: 0,
      bodySwayX: 0,
      bodyLean: 0,
      chestScale: 1,
      leftShoulderY: 0,
      rightShoulderY: 0,
      leftUpperRot: 0,
      rightUpperRot: 0,
      leftAngle: 0,
      rightAngle: 0,
      leftLift: 0,
      rightLift: 0,
      headRot: 0,
      headY: 0,
      nextBlinkAt: 2.0,
      blinkElapsed: -1,
      lastTs: performance.now(),
    };

    const drawEyelidBlink = (ctx, eye, closeAmt) => {
      if (closeAmt <= 0.02) return;
      ctx.save();
      ctx.translate(eye.x, eye.y);
      ctx.rotate(eye.angle);

      const coverH = eye.ry * (0.35 + closeAmt * 1.9);
      const grad = ctx.createRadialGradient(0, -eye.ry * 0.4, 1, 0, 0, eye.rx * 1.15);
      grad.addColorStop(0, 'rgba(202, 146, 118, 0.96)');
      grad.addColorStop(0.75, 'rgba(182, 126, 100, 0.9)');
      grad.addColorStop(1, 'rgba(170, 115, 90, 0)');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.ellipse(0, -eye.ry * 0.25 + coverH * 0.35, eye.rx * 1.08, coverH, 0, 0, Math.PI * 2);
      ctx.fill();

      if (closeAmt > 0.35) {
        ctx.strokeStyle = `rgba(38, 22, 18, ${(closeAmt * 0.65).toFixed(2)})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(0, eye.ry * 0.15, eye.rx * 0.85, Math.max(0.4, eye.ry * 0.2), 0, 0, Math.PI);
        ctx.stroke();
      }
      ctx.restore();
    };

    const renderFrame = (now) => {
      if (!alive) return;
      const canvas = canvasRef.current;
      if (!canvas || !img.complete || img.naturalWidth === 0) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setImgError(true);
        return;
      }

      if (!layers) {
        layers = {
          torso: createUpperTorsoCanvas(img),
          head: createFeatheredCrop(img, RIG.headRect, 'head'),
          leftBrow: createFeatheredCrop(img, RIG.leftBrow, 'brow'),
          rightBrow: createFeatheredCrop(img, RIG.rightBrow, 'brow'),
          leftArm: createFeatheredCrop(img, RIG.leftForearmRect, 'leftArm'),
          rightArm: createFeatheredCrop(img, RIG.rightForearmRect, 'rightArm'),
          jaw: createFeatheredCrop(img, RIG.jawPatch, 'jaw'),
        };
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - animState.lastTs) / 1000));
      animState.lastTs = now;
      const t = now / 1000;

      const curStatus = statusRef.current;
      const f = frameRef?.current || {
        activeCuePose: 'neutral',
        activeCueProgress: 0,
        smileIntensity: 0.2,
        browLift: 0.08,
        mouthOpenness: 0,
        mouthWidth: 1.0,
      };

      const isPlaying = curStatus === 'playing';
      const targetMouth = isPlaying ? f.mouthOpenness || 0 : 0;
      const targetWidth = isPlaying ? f.mouthWidth || 1.0 : 1.0;
      const targetSmile = curStatus === 'completed' ? 0.65 : isPlaying ? f.smileIntensity || 0.2 : 0.25;
      const targetBrow = isPlaying ? f.browLift || 0.08 : 0.05;

      animState.smoothMouth += (targetMouth - animState.smoothMouth) * Math.min(1, dt * 24);
      animState.smoothWidth += (targetWidth - animState.smoothWidth) * Math.min(1, dt * 18);
      animState.smoothSmile += (targetSmile - animState.smoothSmile) * Math.min(1, dt * 7);
      animState.smoothBrow += (targetBrow - animState.smoothBrow) * Math.min(1, dt * 8);

      const target = evaluateCuePose(f.activeCuePose, f.activeCueProgress, t, curStatus);

      if (target) {
        const lerp = Math.min(1, dt * 10);
        animState.hipDrop += (target.hipDrop - animState.hipDrop) * lerp;
        animState.bodySwayX += (target.bodySwayX - animState.bodySwayX) * lerp;
        animState.bodyLean += (target.bodyLean - animState.bodyLean) * lerp;
        animState.chestScale += (target.chestScale - animState.chestScale) * lerp;
        animState.leftShoulderY += (target.leftShoulderY - animState.leftShoulderY) * lerp;
        animState.rightShoulderY += (target.rightShoulderY - animState.rightShoulderY) * lerp;
        animState.leftUpperRot += (target.leftUpperRot - animState.leftUpperRot) * lerp;
        animState.rightUpperRot += (target.rightUpperRot - animState.rightUpperRot) * lerp;
        animState.leftAngle += (target.leftAngle - animState.leftAngle) * lerp;
        animState.rightAngle += (target.rightAngle - animState.rightAngle) * lerp;
        animState.leftLift += (target.leftLift - animState.leftLift) * lerp;
        animState.rightLift += (target.rightLift - animState.rightLift) * lerp;
        animState.headRot += (target.headRot - animState.headRot) * lerp;
        animState.headY += (target.headY - animState.headY) * lerp;
      }

      if (curStatus !== 'paused' && curStatus !== 'completed') {
        animState.nextBlinkAt -= dt;
        if (animState.nextBlinkAt <= 0 && animState.blinkElapsed < 0) {
          animState.blinkElapsed = 0;
          animState.nextBlinkAt = 2.6 + ((Math.sin(t * 7.3) + 1) * 0.5) * 2.0;
        }
      }
      let blinkClose = 0;
      if (animState.blinkElapsed >= 0) {
        animState.blinkElapsed += dt * 6.5;
        if (animState.blinkElapsed >= 1) {
          animState.blinkElapsed = -1;
        } else {
          blinkClose = Math.sin(animState.blinkElapsed * Math.PI);
        }
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(200, Math.round(rect.width * dpr));
      const targetH = Math.max(300, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, targetW, targetH);

      drawDarkGymBackdrop(ctx, targetW, targetH, animState.smoothMouth, isPlaying, t);

      const scale = Math.min(targetW / PERSON_BOUNDS.contentW, targetH / PERSON_BOUNDS.contentH) * 0.96;

      ctx.save();
      ctx.translate(targetW / 2, targetH * 0.5);
      ctx.scale(scale, scale);
      ctx.translate(-PERSON_BOUNDS.centerX, -PERSON_BOUNDS.centerY);

      const floorGrad = ctx.createRadialGradient(RIG.centerX + 10, RIG.floorY + 5, 10, RIG.centerX + 10, RIG.floorY + 5, 155);
      floorGrad.addColorStop(0, 'rgba(6, 182, 212, 0.32)');
      floorGrad.addColorStop(0.5, 'rgba(37, 99, 235, 0.14)');
      floorGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.ellipse(RIG.centerX + 10, RIG.floorY + 5, 155, 22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Grounded dual-shoe contact shadows on the floor
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.beginPath();
      ctx.ellipse(148, RIG.floorY + 2, 34, 8, 0, 0, Math.PI * 2);
      ctx.ellipse(294, RIG.floorY + 2, 34, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // 1. Feet grounded on floor
      ctx.drawImage(
        img,
        0,
        RIG.ankleY,
        SRC_W,
        SRC_H - RIG.ankleY,
        0,
        RIG.ankleY,
        SRC_W,
        SRC_H - RIG.ankleY
      );

      // 2. Flexing legs
      const legSpan = RIG.ankleY - RIG.hipY;
      const flexedLegSpan = Math.max(120, legSpan - animState.hipDrop);
      const legShearAngle = Math.atan2(animState.bodySwayX, flexedLegSpan);
      ctx.save();
      ctx.translate(RIG.centerX, RIG.ankleY);
      ctx.transform(1, 0, -Math.tan(legShearAngle), 1, 0, 0);
      ctx.drawImage(
        img,
        0,
        RIG.hipY,
        SRC_W,
        legSpan + 4,
        -RIG.centerX,
        -flexedLegSpan,
        SRC_W,
        flexedLegSpan + 4
      );
      ctx.restore();

      // 3. Upper Body Group
      ctx.save();
      ctx.translate(RIG.centerX + animState.bodySwayX, RIG.hipY + animState.hipDrop);
      ctx.rotate(animState.bodyLean);
      ctx.scale(animState.chestScale, animState.chestScale);
      ctx.translate(-RIG.centerX, -RIG.hipY);

      ctx.drawImage(layers.torso, 0, 0);

      // Connected Left Shoulder + Forearm + Hand
      ctx.save();
      ctx.translate(RIG.leftArmFull.shoulderX, RIG.leftArmFull.shoulderY + animState.leftShoulderY);
      ctx.rotate(animState.leftUpperRot);
      ctx.translate(-RIG.leftArmFull.shoulderX, -RIG.leftArmFull.shoulderY);
      ctx.translate(RIG.leftForearmRect.pivotX, RIG.leftForearmRect.pivotY + animState.leftLift);
      ctx.rotate(animState.leftAngle);
      ctx.drawImage(
        layers.leftArm,
        RIG.leftForearmRect.sx - RIG.leftForearmRect.pivotX,
        RIG.leftForearmRect.sy - RIG.leftForearmRect.pivotY
      );
      ctx.restore();

      // Connected Right Shoulder + Forearm + Hand
      ctx.save();
      ctx.translate(RIG.rightArmFull.shoulderX, RIG.rightArmFull.shoulderY + animState.rightShoulderY);
      ctx.rotate(animState.rightUpperRot);
      ctx.translate(-RIG.rightArmFull.shoulderX, -RIG.rightArmFull.shoulderY);
      ctx.translate(RIG.rightForearmRect.pivotX, RIG.rightForearmRect.pivotY + animState.rightLift);
      ctx.rotate(animState.rightAngle);
      ctx.drawImage(
        layers.rightArm,
        RIG.rightForearmRect.sx - RIG.rightForearmRect.pivotX,
        RIG.rightForearmRect.sy - RIG.rightForearmRect.pivotY
      );
      ctx.restore();

      // Head, Eyebrows, Blinking, Smile Warmth & Viseme Lip-Sync
      ctx.save();
      ctx.translate(RIG.headRect.pivotX, RIG.headRect.pivotY + animState.headY);
      ctx.rotate(animState.headRot);
      ctx.translate(-RIG.headRect.pivotX, -RIG.headRect.pivotY);

      ctx.drawImage(layers.head, RIG.headRect.sx, RIG.headRect.sy);

      // Subtle Eyebrow Expression Lift
      const browLiftPx = -animState.smoothBrow * 2.2;
      if (Math.abs(browLiftPx) > 0.1) {
        ctx.drawImage(layers.leftBrow, RIG.leftBrow.sx, RIG.leftBrow.sy + browLiftPx);
        ctx.drawImage(layers.rightBrow, RIG.rightBrow.sx, RIG.rightBrow.sy + browLiftPx);
      }

      // Natural Eye Blinking
      drawEyelidBlink(ctx, RIG.leftEye, blinkClose);
      drawEyelidBlink(ctx, RIG.rightEye, blinkClose);

      // Dynamic Smile Cheek Warmth & Corner Lift
      const smile = animState.smoothSmile;
      if (smile > 0.3) {
        const sAlpha = Math.min(0.22, (smile - 0.3) * 0.28);
        ctx.fillStyle = `rgba(224, 130, 110, ${sAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(211, 74, 5.5, 3.2, 0, 0, Math.PI * 2);
        ctx.ellipse(244, 75, 5.5, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Viseme-Driven Mouth & Jaw Articulation
      const mouth = animState.smoothMouth;
      if (mouth > 0.015) {
        const dropPx = mouth * 4.8;
        const wScale = animState.smoothWidth * (1 + Math.max(0, smile - 0.4) * 0.08);
        const { cx, cavityY, halfW, angle } = RIG.mouth;
        const nb = RIG.neckBridge;

        ctx.drawImage(
          img,
          nb.sx,
          nb.sy,
          nb.sw,
          nb.sh,
          nb.sx,
          nb.sy + dropPx * 0.45,
          nb.sw,
          Math.max(4, nb.sh - dropPx * 0.35)
        );

        ctx.save();
        ctx.translate(cx, cavityY + dropPx * 0.32);
        ctx.rotate(angle);
        const mouthGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, halfW * wScale);
        mouthGrad.addColorStop(0, 'rgba(22, 6, 8, 0.94)');
        mouthGrad.addColorStop(0.7, 'rgba(38, 12, 16, 0.85)');
        mouthGrad.addColorStop(1, 'rgba(38, 12, 16, 0)');
        ctx.fillStyle = mouthGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, halfW * 0.86 * wScale, 1.4 + dropPx * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(236, 232, 228, 0.78)';
        ctx.beginPath();
        ctx.ellipse(0, -dropPx * 0.32 - 0.6, halfW * 0.58 * wScale, 1.25, 0, 0, Math.PI);
        ctx.fill();
        ctx.restore();

        ctx.drawImage(layers.jaw, RIG.jawPatch.sx, RIG.jawPatch.sy + dropPx);
      }

      ctx.restore(); // end head
      ctx.restore(); // end upper body
      ctx.restore(); // end viewport

      rafId = requestAnimationFrame(renderFrame);
    };

    img.onload = () => {
      if (!alive) return;
      setImgLoaded(true);
      rafId = requestAnimationFrame(renderFrame);
    };
    img.onerror = () => {
      if (!alive) return;
      setImgError(true);
    };

    return () => {
      alive = false;
      if (rafId) cancelAnimationFrame(rafId);
      layers = null;
      img.onload = null;
      img.onerror = null;
    };
  }, [frameRef]);

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      {!imgError ? (
        <canvas
          ref={canvasRef}
          className="w-full h-full block"
          aria-label="FitTrack AI animated trainer"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
          <img
            src={FALLBACK_IMG_SRC}
            alt="FitTrack AI Trainer"
            className="max-h-[82%] w-auto rounded-2xl object-contain border border-slate-800 shadow-lg"
          />
          <p className="text-xs text-slate-400 mt-2">
            Animated canvas unavailable in this browser; displaying fallback presenter view.
          </p>
        </div>
      )}

      {!imgLoaded && !imgError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-9 h-9 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-semibold text-cyan-200">Loading AI Presenter...</span>
        </div>
      )}
    </div>
  );
};
