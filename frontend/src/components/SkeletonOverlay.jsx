import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { LANDMARKS, getLandmarkVis, KEY_TRACKED_LANDMARKS } from '../utils/poseAnalyzer';

const CONNECTIONS = [
  [LANDMARKS.NOSE, LANDMARKS.LEFT_SHOULDER],
  [LANDMARKS.NOSE, LANDMARKS.RIGHT_SHOULDER],
  [LANDMARKS.LEFT_SHOULDER, LANDMARKS.RIGHT_SHOULDER],
  [LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_ELBOW],
  [LANDMARKS.LEFT_ELBOW, LANDMARKS.LEFT_WRIST],
  [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_ELBOW],
  [LANDMARKS.RIGHT_ELBOW, LANDMARKS.RIGHT_WRIST],
  [LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_HIP],
  [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_HIP],
  [LANDMARKS.LEFT_HIP, LANDMARKS.RIGHT_HIP],
  [LANDMARKS.LEFT_HIP, LANDMARKS.LEFT_KNEE],
  [LANDMARKS.LEFT_KNEE, LANDMARKS.LEFT_ANKLE],
  [LANDMARKS.RIGHT_HIP, LANDMARKS.RIGHT_KNEE],
  [LANDMARKS.RIGHT_KNEE, LANDMARKS.RIGHT_ANKLE],
  [LANDMARKS.LEFT_ANKLE, LANDMARKS.LEFT_HEEL],
  [LANDMARKS.RIGHT_ANKLE, LANDMARKS.RIGHT_HEEL],
];

const KEY_JOINT_SET = new Set([
  ...KEY_TRACKED_LANDMARKS,
  LANDMARKS.LEFT_HEEL,
  LANDMARKS.RIGHT_HEEL,
]);

const PALETTES = {
  green: {
    stroke: '#10b981',
    fill: '#34d399',
    glow: 'rgba(16, 185, 129, 0.45)',
  },
  yellow: {
    stroke: '#f59e0b',
    fill: '#fbbf24',
    glow: 'rgba(245, 158, 11, 0.45)',
  },
  red: {
    stroke: '#f43f5e',
    fill: '#fb7185',
    glow: 'rgba(244, 63, 94, 0.55)',
  },
};

function getCoverProjection(canvasW, canvasH, videoW, videoH) {
  if (!videoW || !videoH || !canvasW || !canvasH) {
    return { scaleX: canvasW, scaleY: canvasH, offsetX: 0, offsetY: 0 };
  }
  const scale = Math.max(canvasW / videoW, canvasH / videoH);
  const renderedW = videoW * scale;
  const renderedH = videoH * scale;
  return {
    scaleX: renderedW,
    scaleY: renderedH,
    offsetX: (canvasW - renderedW) / 2,
    offsetY: (canvasH - renderedH) / 2,
  };
}

export const SkeletonOverlay = forwardRef(
  ({ landmarks, isFormCorrect = true, statusLevel = 'green', errorJoints = [], mirrored = true }, ref) => {
    const canvasRef = useRef(null);

    const drawFrame = (lms, options = {}) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const displayW = canvas.clientWidth || 1280;
      const displayH = canvas.clientHeight || 720;
      if (canvas.width !== displayW || canvas.height !== displayH) {
        canvas.width = displayW;
        canvas.height = displayH;
      }

      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!lms || lms.length < 29) return;

      const level = options.statusLevel || (options.isFormCorrect === false ? 'red' : 'green');
      const errorSet = new Set(options.errorJoints || []);
      const basePalette = PALETTES[level] || PALETTES.green;
      const hasTargetedErrors = errorSet.size > 0;

      const proj = getCoverProjection(
        canvas.width,
        canvas.height,
        options.videoWidth || 640,
        options.videoHeight || 480
      );

      const toX = (nx) => nx * proj.scaleX + proj.offsetX;
      const toY = (ny) => ny * proj.scaleY + proj.offsetY;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // 1. Draw Bones (highlight segments connected to problematic joints in Rose Red)
      for (let i = 0; i < CONNECTIONS.length; i++) {
        const [startIdx, endIdx] = CONNECTIONS[i];
        const p1 = lms[startIdx];
        const p2 = lms[endIdx];
        if (getLandmarkVis(p1) >= 0.40 && getLandmarkVis(p2) >= 0.40) {
          const isSegmentError = errorSet.has(startIdx) || errorSet.has(endIdx);
          const segPalette = isSegmentError
            ? PALETTES.red
            : hasTargetedErrors
            ? PALETTES.green
            : basePalette;

          ctx.shadowBlur = isSegmentError ? 14 : 8;
          ctx.shadowColor = segPalette.stroke;
          ctx.strokeStyle = segPalette.stroke;
          ctx.lineWidth = isSegmentError ? 6 : 4;

          ctx.beginPath();
          ctx.moveTo(toX(p1.x), toY(p1.y));
          ctx.lineTo(toX(p2.x), toY(p2.y));
          ctx.stroke();
        }
      }

      // 2. Draw Joints (problematic joints get prominent red alert ring)
      KEY_JOINT_SET.forEach((idx) => {
        const lm = lms[idx];
        const vis = getLandmarkVis(lm);
        if (lm && vis >= 0.40) {
          const cx = toX(lm.x);
          const cy = toY(lm.y);
          const isJointError = errorSet.has(idx);
          const jPalette = isJointError
            ? PALETTES.red
            : hasTargetedErrors
            ? PALETTES.green
            : basePalette;

          ctx.shadowBlur = isJointError ? 18 : 10;
          ctx.shadowColor = jPalette.glow;

          if (isJointError) {
            ctx.strokeStyle = '#fb7185';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, cy, 13, 0, 2 * Math.PI);
            ctx.stroke();
          }

          ctx.fillStyle = jPalette.glow;
          ctx.beginPath();
          ctx.arc(cx, cy, isJointError ? 10 : 7.5, 0, 2 * Math.PI);
          ctx.fill();

          ctx.fillStyle = lm.carriedOver ? '#f59e0b' : jPalette.fill;
          ctx.beginPath();
          ctx.arc(cx, cy, isJointError ? 5.5 : 4.5, 0, 2 * Math.PI);
          ctx.fill();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      });

      ctx.restore();
    };

    useImperativeHandle(ref, () => ({
      draw: (lms, options) => drawFrame(lms, options),
      clear: () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      },
    }));

    useEffect(() => {
      if (landmarks) {
        drawFrame(landmarks, { isFormCorrect, statusLevel, errorJoints });
      }
    }, [landmarks, isFormCorrect, statusLevel, errorJoints]);

    return (
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 pointer-events-none z-10 w-full h-full ${mirrored ? 'transform -scale-x-100' : ''}`}
      />
    );
  }
);
