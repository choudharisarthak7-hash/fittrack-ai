import React, { useEffect, useRef } from 'react';
import { LANDMARKS } from '../utils/poseAnalyzer';

const CONNECTIONS = [
  // Upper body
  [LANDMARKS.LEFT_SHOULDER, LANDMARKS.RIGHT_SHOULDER],
  [LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_ELBOW],
  [LANDMARKS.LEFT_ELBOW, LANDMARKS.LEFT_WRIST],
  [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_ELBOW],
  [LANDMARKS.RIGHT_ELBOW, LANDMARKS.RIGHT_WRIST],
  // Torso
  [LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_HIP],
  [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_HIP],
  [LANDMARKS.LEFT_HIP, LANDMARKS.RIGHT_HIP],
  // Lower body
  [LANDMARKS.LEFT_HIP, LANDMARKS.LEFT_KNEE],
  [LANDMARKS.LEFT_KNEE, LANDMARKS.LEFT_ANKLE],
  [LANDMARKS.RIGHT_HIP, LANDMARKS.RIGHT_KNEE],
  [LANDMARKS.RIGHT_KNEE, LANDMARKS.RIGHT_ANKLE],
];

export const SkeletonOverlay = ({ landmarks, width, height, isFormCorrect }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    
    // Clear previous frame
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!landmarks || landmarks.length < 15) return;

    const strokeColor = isFormCorrect ? '#10b981' : '#f43f5e'; // Emerald Green vs Rose Red
    const jointFillColor = isFormCorrect ? '#34d399' : '#fb7185';
    const glowColor = isFormCorrect ? 'rgba(16, 185, 129, 0.4)' : 'rgba(244, 63, 94, 0.4)';

    // Enable smooth line glow
    ctx.shadowBlur = 12;
    ctx.shadowColor = strokeColor;

    // 1. Draw Skeleton Lines
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    CONNECTIONS.forEach(([startIdx, endIdx]) => {
      const p1 = landmarks[startIdx];
      const p2 = landmarks[endIdx];

      if (p1 && p2 && (p1.visibility === undefined || p1.visibility > 0.15) && (p2.visibility === undefined || p2.visibility > 0.15)) {
        ctx.beginPath();
        ctx.moveTo(p1.x * canvas.width, p1.y * canvas.height);
        ctx.lineTo(p2.x * canvas.width, p2.y * canvas.height);
        ctx.stroke();
      }
    });

    // Reset shadow for joint dots
    ctx.shadowBlur = 16;
    ctx.shadowColor = glowColor;

    // 2. Draw Joint Dots
    landmarks.forEach((lm, idx) => {
      // Only draw key torso & limb joints
      if (lm && (lm.visibility === undefined || lm.visibility > 0.15) && idx <= 32) {
        const cx = lm.x * canvas.width;
        const cy = lm.y * canvas.height;

        // Outer glowing halo ring
        ctx.fillStyle = glowColor;
        ctx.beginPath();
        ctx.arc(cx, cy, 9, 0, 2 * Math.PI);
        ctx.fill();

        // Inner solid joint dot
        ctx.fillStyle = jointFillColor;
        ctx.beginPath();
        ctx.arc(cx, cy, 5, 0, 2 * Math.PI);
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });
  }, [landmarks, width, height, isFormCorrect]);

  return (
    <canvas
      ref={canvasRef}
      width={width || 1280}
      height={height || 720}
      className="absolute inset-0 pointer-events-none z-10 w-full h-full object-cover transform -scale-x-100"
    />
  );
};
