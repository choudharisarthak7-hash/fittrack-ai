import React, { useState, useEffect, useRef } from 'react';
import { X, Play, Pause, RotateCcw, AlertTriangle, ShieldCheck, Target, Eye, Layers } from 'lucide-react';
import { TrainerModel } from './3d/TrainerModel';
import { Canvas } from '@react-three/fiber';
import { PerspectiveCamera, OrbitControls } from '@react-three/drei';
import { ExerciseEnvironment } from './3d/ExerciseEnvironment';
import { ThreeErrorBoundary } from './3d/ThreeErrorBoundary';
import { EXERCISE_CARD_DATA } from '../utils/exerciseData';
import { useLanguage } from '../utils/i18n';

export const BadRepReplayModal = ({ badRep, isOpen, onClose }) => {
  const { t, td } = useLanguage();
  if (!isOpen || !badRep) return null;

  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(0.5);
  const canvasRef = useRef(null);
  const animTimerRef = useRef(null);

  const frames = badRep.frames || [];
  const totalFrames = frames.length || 1;
  const cardData = EXERCISE_CARD_DATA[badRep.exercise] || EXERCISE_CARD_DATA['Squat'];

  useEffect(() => {
    if (!isPlaying || totalFrames === 0) return;

    const intervalMs = Math.round(1000 / (30 * speed));
    animTimerRef.current = setInterval(() => {
      setCurrentFrameIndex((prev) => (prev + 1) % totalFrames);
    }, intervalMs);

    return () => {
      if (animTimerRef.current) clearInterval(animTimerRef.current);
    };
  }, [isPlaying, totalFrames, speed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || totalFrames === 0) return;
    const ctx = canvas.getContext('2d');
    const landmarks = frames[currentFrameIndex];
    if (!landmarks || landmarks.length === 0) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, width, height);

    const POSE_CONNECTIONS = [
      [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
      [11, 23], [12, 24], [23, 24],
      [23, 25], [24, 26], [25, 27], [26, 28]
    ];

    ctx.lineWidth = 4;
    ctx.strokeStyle = '#38bdf8';
    POSE_CONNECTIONS.forEach(([i, j]) => {
      const p1 = landmarks[i];
      const p2 = landmarks[j];
      if (p1 && p2 && p1.visibility > 0.3 && p2.visibility > 0.3) {
        ctx.beginPath();
        ctx.moveTo(p1.x * width, p1.y * height);
        ctx.lineTo(p2.x * width, p2.y * height);
        ctx.stroke();
      }
    });

    landmarks.forEach((lm, idx) => {
      if (lm && lm.visibility > 0.3) {
        const x = lm.x * width;
        const y = lm.y * height;

        const isFailingJoint =
          (badRep.exercise.toLowerCase().includes('squat') && (idx === 25 || idx === 26)) ||
          (badRep.exercise.toLowerCase().includes('push') && (idx === 13 || idx === 14)) ||
          (badRep.exercise.toLowerCase().includes('curl') && (idx === 13 || idx === 14)) ||
          (badRep.exercise.toLowerCase().includes('press') && (idx === 13 || idx === 14 || idx === 11 || idx === 12));

        ctx.beginPath();
        ctx.arc(x, y, isFailingJoint ? 8 : 4, 0, 2 * Math.PI);
        ctx.fillStyle = isFailingJoint ? '#ef4444' : '#0284c7';
        ctx.fill();

        if (isFailingJoint) {
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#f87171';
          ctx.stroke();
        }
      }
    });
  }, [currentFrameIndex, frames, totalFrames, badRep]);

  const handleSeek = (index) => {
    setIsPlaying(false);
    setCurrentFrameIndex(index);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/90 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden p-4 sm:p-6 my-4 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-rose-950 text-rose-400 border border-rose-800">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-extrabold text-white">
                  {t('replay_bad_rep_title')}{badRep.repNumber} ({td(badRep.exercise)})
                </h2>
                <span className="text-[10px] font-extrabold bg-rose-950 text-rose-400 border border-rose-800 px-2.5 py-0.5 rounded-full">
                  {t('invalid_form_badge')}
                </span>
              </div>
              <p className="text-xs text-rose-300 mt-0.5 font-semibold">
                ❌ {badRep.reason}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span className="flex items-center gap-1.5 text-rose-400">
                <Target className="w-4 h-4" /> {t('recorded_bad_rep_motion')}
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {t('frame_label')} {currentFrameIndex + 1} / {totalFrames}
              </span>
            </div>

            <div className="relative w-full h-64 sm:h-72 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-inner flex items-center justify-center">
              <canvas
                ref={canvasRef}
                width={400}
                height={300}
                className="w-full h-full object-contain"
              />

              <div className="absolute top-3 left-3 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-800 text-xs font-mono font-extrabold text-slate-200 shadow-lg">
                <span>{t('angle_label')} </span>
                <span className="text-rose-400">{badRep.jointAngle}°</span>
                <span className="text-slate-500 mx-1">/</span>
                <span className="text-emerald-400">{badRep.targetAngle}° {t('target_label')}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span className="flex items-center gap-1.5 text-emerald-400">
                <ShieldCheck className="w-4 h-4" /> {t('correct_3d_reference')}
              </span>
              <span className="text-[11px] font-extrabold text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded border border-cyan-800">
                {t('target_pose_badge')}
              </span>
            </div>

            <div className="relative w-full h-64 sm:h-72 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-inner">
              <ThreeErrorBoundary>
                <Canvas shadows>
                  <PerspectiveCamera makeDefault position={[0, 0.3, 3.5]} fov={45} />
                  <ExerciseEnvironment />
                  <TrainerModel
                    exerciseName={badRep.exercise}
                    isPlaying={true}
                    speed={speed}
                  />
                  <OrbitControls enableZoom={false} autoRotate={false} />
                </Canvas>
              </ThreeErrorBoundary>
            </div>
          </div>
        </div>

        <div className="glass-card p-3 rounded-2xl border border-slate-800 flex flex-col sm:flex-row items-center gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setIsPlaying((prev) => !prev)}
              className="p-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition flex items-center gap-1.5 text-xs shadow-md"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{isPlaying ? t('pause_replay') : t('play_replay')}</span>
            </button>

            <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
              {[0.25, 0.5, 1.0].map((s) => (
                <button
                  key={s}
                  onClick={() => setSpeed(s)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-extrabold transition ${
                    speed === s ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>

          <div className="w-full flex items-center gap-3">
            <input
              type="range"
              min="0"
              max={totalFrames - 1}
              value={currentFrameIndex}
              onChange={(e) => handleSeek(parseInt(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
          </div>
        </div>

        <div className="bg-slate-800/60 p-4 rounded-2xl border border-slate-700/60 space-y-2 text-xs">
          <h4 className="font-extrabold text-white text-sm flex items-center gap-2">
            <Target className="w-4 h-4 text-cyan-400" />
            <span>{t('form_correction_instructions')}</span>
          </h4>
          <p className="text-slate-300 leading-relaxed">
            <strong className="text-rose-400">{t('what_went_wrong')}</strong> {badRep.reason}. {t('bad_rep_explanation_1')} <span className="text-rose-400 font-extrabold">{badRep.jointAngle}°</span>, {t('bad_rep_explanation_2')} <span className="text-emerald-400 font-extrabold">{badRep.targetAngle}°</span> {t('bad_rep_explanation_3')}
          </p>
          <div className="pt-1 flex flex-wrap gap-2">
            {cardData.instructions.map((inst, idx) => (
              <span key={idx} className="bg-slate-900 text-slate-300 px-3 py-1 rounded-xl border border-slate-800 font-semibold">
                ✓ {td(inst)}
              </span>
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-extrabold text-xs shadow-lg transition"
          >
            {t('got_it_continue')}
          </button>
        </div>
      </div>
    </div>
  );
};
