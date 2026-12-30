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
    const ctxRef = useRef(null);

    const drawFrame = (lms, options = {}) => {
      const tStart = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      const canvas = canvasRef.current;
      if (!canvas) return 0;

      const displayW = canvas.clientWidth || 1280;
      const displayH = canvas.clientHeight || 720;
      if (canvas.width !== displayW || canvas.height !== displayH) {
        canvas.width = displayW;
        canvas.height = displayH;
      }

      if (!ctxRef.current) {
        ctxRef.current =
          canvas.getContext('2d', { alpha: true, desynchronized: true }) || canvas.getContext('2d');
      }
      const ctx = ctxRef.current;
      if (!ctx) return 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!lms || lms.length < 29) return 0;

      const level = options.statusLevel || (options.isFormCorrect === false ? 'red' : 'green');
      const errorSet = new Set(options.errorJoints || []);
      const errorsOnly = Boolean(options.errorsOnly);
      if (errorsOnly && errorSet.size === 0) {
        return 0;
      }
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

      // 1. Fast vector-glow + core bones (avoids slow shadowBlur Gaussian passes per frame)
      for (let i = 0; i < CONNECTIONS.length; i++) {
        const [startIdx, endIdx] = CONNECTIONS[i];
        const p1 = lms[startIdx];
        const p2 = lms[endIdx];
        if (getLandmarkVis(p1) >= 0.40 && getLandmarkVis(p2) >= 0.40) {
          const isSegmentError = errorSet.has(startIdx) || errorSet.has(endIdx);
          if (errorsOnly && !isSegmentError) continue;
          const segPalette = isSegmentError
            ? PALETTES.red
            : hasTargetedErrors
            ? PALETTES.green
            : basePalette;

          const x1 = toX(p1.x);
          const y1 = toY(p1.y);
          const x2 = toX(p2.x);
          const y2 = toY(p2.y);

          ctx.strokeStyle = segPalette.glow;
          ctx.lineWidth = isSegmentError ? 10 : 7;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          ctx.strokeStyle = segPalette.stroke;
          ctx.lineWidth = isSegmentError ? 5 : 3.5;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      // 2. Crisp joint markers (problematic joints get wider red alert halo)
      KEY_JOINT_SET.forEach((idx) => {
        const lm = lms[idx];
        const vis = getLandmarkVis(lm);
        if (lm && vis >= 0.40) {
          const cx = toX(lm.x);
          const cy = toY(lm.y);
          const isJointError = errorSet.has(idx);
          if (errorsOnly && !isJointError) return;
          const jPalette = isJointError
            ? PALETTES.red
            : hasTargetedErrors
            ? PALETTES.green
            : basePalette;

          if (isJointError) {
            ctx.strokeStyle = '#fb7185';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, cy, 12.5, 0, 2 * Math.PI);
            ctx.stroke();
          }

          ctx.fillStyle = jPalette.glow;
          ctx.beginPath();
          ctx.arc(cx, cy, isJointError ? 9.5 : 7, 0, 2 * Math.PI);
          ctx.fill();

          ctx.fillStyle = lm.carriedOver ? '#f59e0b' : jPalette.fill;
          ctx.beginPath();
          ctx.arc(cx, cy, isJointError ? 5.5 : 4.2, 0, 2 * Math.PI);
          ctx.fill();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      });

      ctx.restore();
      const tEnd = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      return Math.max(0, Math.round((tEnd - tStart) * 10) / 10);
    };

    useImperativeHandle(ref, () => ({
      draw: (lms, options) => drawFrame(lms, options),
      clear: () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = ctxRef.current || canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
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
