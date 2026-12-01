import React, { useState, useRef, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { useNavigate } from 'react-router-dom';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Camera,
  Eye,
  Sliders,
  Video,
  Layers,
  ArrowLeft,
  MoreVertical,
  Volume2,
  ChevronDown
} from 'lucide-react';
import { EXERCISE_3D_CONFIG } from '../../utils/exercise3DConfig';
import { EXERCISE_CARD_DATA } from '../../utils/exerciseData';
import { TrainerModel } from './TrainerModel';
import { ExerciseEnvironment } from './ExerciseEnvironment';
import { ExerciseEquipment } from './ExerciseEquipment';
import { ExerciseAngleOverlay } from './ExerciseAngleOverlay';
import { ThreeErrorBoundary } from './ThreeErrorBoundary';
import { ExerciseReferenceComparison } from './ExerciseReferenceComparison';
import { useLanguage } from '../../utils/i18n';
import { voiceCoach } from '../../utils/voiceCoach';

export const Exercise3DGuide = ({ exerciseName = "Push-up", onBack }) => {
  const navigate = useNavigate();
  const { language, t, td } = useLanguage();
  const config = EXERCISE_3D_CONFIG[exerciseName] || EXERCISE_3D_CONFIG["Push-up"];
  const cardData = EXERCISE_CARD_DATA[exerciseName] || EXERCISE_CARD_DATA["Push-up"];

  // View Mode: '3d' or 'compare'
  const [viewMode, setViewMode] = useState('3d');

  // Playback & View States (Initial isPlaying = false per requirement)
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(config.speed || 1.0);
  const [cameraView, setCameraView] = useState(config.defaultView || 'side');
  const [progress, setProgress] = useState(0.0);
  const [showAngles, setShowAngles] = useState(false);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);

  const controlsRef = useRef();

  // Camera preset positions
  const getCameraPosition = () => {
    const base = config.cameraPosition || [0, 0.3, 3.5];
    if (cameraView === 'front') return [0, base[1], base[2]];
    if (cameraView === 'side') return [base[2], base[1], 0];
    return [2.4, base[1], 2.4]; // 45 degree view
  };

  const handleStartWorkout = () => {
    if (!isPlaying) {
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  };

  const handlePause = () => {
    setIsPlaying(false);
  };

  const handleStop = () => {
    setIsPlaying(false);
    setProgress(0.0);
  };

  const handleSeek = (fraction) => {
    setIsPlaying(false);
    setProgress(fraction);
  };

  const handleResetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
  };

  const handleSpeakInstructions = () => {
    const speechText = `${cardData.name}. ${t('instructions_label')} ${cardData.instructions.join('. ')}`;
    voiceCoach.speak(speechText, true, language);
  };

  const handleNavigateToCamera = () => {
    handleStop();
    navigate(`/ai-trainer?workout=${encodeURIComponent(cardData.name)}`);
  };

  if (viewMode === 'compare') {
    return (
      <div className="w-full flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 p-1 bg-slate-900/90 rounded-xl border border-slate-800">
            <button
              onClick={() => setViewMode('3d')}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-400 hover:text-white transition flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{t('guide_3d_only')}</span>
            </button>
            <button
              onClick={() => setViewMode('compare')}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 text-white shadow-md flex items-center gap-1.5"
            >
              <Video className="w-3.5 h-3.5" />
              <span>{t('compare_ref_video')}</span>
            </button>
          </div>
        </div>

        <ExerciseReferenceComparison exerciseName={exerciseName} />
      </div>
    );
  }

  return (
    <div className="w-full bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-6 shadow-2xl space-y-4">
      {/* Top Header matching reference image: ← [Exercise Name] ⋮ */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              title={t('back')}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            <span>{td(cardData.name)}</span>
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {/* Mode Switcher */}
          <div className="hidden sm:flex items-center gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800">
            <button
              onClick={() => setViewMode('3d')}
              className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-blue-600 text-white shadow flex items-center gap-1"
            >
              <Layers className="w-3 h-3" />
              <span>{t('tab_3d')}</span>
            </button>
            <button
              onClick={() => setViewMode('compare')}
              className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-slate-400 hover:text-white transition flex items-center gap-1"
            >
              <Video className="w-3 h-3" />
              <span>{t('tab_compare')}</span>
            </button>
          </div>

          <button
            onClick={handleSpeakInstructions}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
            title={t('read_exercise_instructions')}
          >
            <Volume2 className="w-5 h-5 text-cyan-400" />
          </button>

          <button className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition">
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* 3D Canvas Viewport Container matching reference style */}
      <div className="relative w-full h-80 sm:h-96 bg-gradient-to-b from-slate-950 to-slate-900 rounded-2xl overflow-hidden border border-slate-800 shadow-inner">
        <ThreeErrorBoundary>
          <Canvas shadows>
            <PerspectiveCamera makeDefault position={getCameraPosition()} fov={45} />

            <Suspense fallback={null}>
              <ExerciseEnvironment />
              <ExerciseEquipment equipmentType={config.equipment} />
              <TrainerModel
                exerciseName={exerciseName}
                isPlaying={isPlaying}
                speed={speed}
                progress={progress}
                onProgressUpdate={(p) => setProgress(p)}
              />
            </Suspense>

            <OrbitControls
              ref={controlsRef}
              autoRotate={false}
              enableZoom={true}
              enablePan={true}
              maxPolarAngle={Math.PI / 2 + 0.1}
              minDistance={1.8}
              maxDistance={7.0}
            />
          </Canvas>
        </ThreeErrorBoundary>

        {/* Real-time Angle Overlay Indicator */}
        <ExerciseAngleOverlay exerciseName={exerciseName} showAngles={showAngles} />

        {/* Viewport Overlay Controls - Bottom Left: Start Workout Button */}
        <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2">
          <button
            onClick={handleStartWorkout}
            className={`px-5 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm shadow-xl transition flex items-center gap-2 active:scale-95 ${
              isPlaying
                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/30'
            }`}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{isPlaying ? t('pause_demo') : t('start_workout')}</span>
          </button>

          <button
            onClick={handleNavigateToCamera}
            className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-extrabold text-xs sm:text-sm shadow-lg transition flex items-center gap-1.5 active:scale-95"
            title={t('start_camera_pose_detection')}
          >
            <Camera className="w-4 h-4" />
            <span className="hidden sm:inline">{t('camera_mode')}</span>
          </button>
        </div>

        {/* Viewport Overlay Controls - Bottom Right: Play/Pause, Stop & Speed Selector */}
        <div className="absolute bottom-4 right-4 z-20 flex items-center gap-2 bg-slate-900/90 backdrop-blur-md p-1.5 rounded-xl border border-slate-800 shadow-xl">
          {/* Pause / Play Toggle */}
          <button
            onClick={() => setIsPlaying((prev) => !prev)}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            title={isPlaying ? t('pause') : t('play')}
          >
            {isPlaying ? <Pause className="w-4 h-4 text-amber-400" /> : <Play className="w-4 h-4 text-emerald-400 fill-current" />}
          </button>

          {/* Stop / Reset */}
          <button
            onClick={handleStop}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            title={t('stop_and_reset')}
          >
            <Square className="w-4 h-4 text-rose-400 fill-current" />
          </button>

          {/* Speed Selector */}
          <div className="relative">
            <button
              onClick={() => setSpeedMenuOpen((prev) => !prev)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono font-extrabold text-xs border border-slate-700 flex items-center gap-1"
            >
              <span>{speed.toFixed(1)}x</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {speedMenuOpen && (
              <div className="absolute bottom-full right-0 mb-2 w-20 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl p-1 z-30 flex flex-col gap-0.5">
                {[0.5, 1.0, 1.5, 2.0].map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      setSpeed(s);
                      setSpeedMenuOpen(false);
                    }}
                    className={`w-full py-1 rounded-lg text-xs font-mono font-bold transition ${
                      speed === s ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Viewport Top Right Camera Controls */}
        <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5">
          <button
            onClick={() => setShowAngles((prev) => !prev)}
            className={`p-2 rounded-xl text-xs font-bold transition flex items-center gap-1 backdrop-blur-md ${
              showAngles
                ? 'bg-cyan-600/30 text-cyan-300 border border-cyan-500/50'
                : 'bg-slate-900/80 text-slate-400 border border-slate-800'
            }`}
            title={t('toggle_joint_angles')}
          >
            <Eye className="w-4 h-4" />
          </button>

          <button
            onClick={handleResetCamera}
            className="p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 border border-slate-800 transition"
            title={t('reset_camera_view')}
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Timeline Scrubbing Bar */}
      <div className="glass-card p-2.5 rounded-xl border border-slate-800/80 flex items-center gap-3">
        <div className="flex items-center gap-1.5 shrink-0">
          <Sliders className="w-3.5 h-3.5 text-blue-400" />
          <span className="text-[11px] font-bold text-slate-400">{t('timeline_label')}</span>
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={progress}
          onChange={(e) => handleSeek(parseFloat(e.target.value))}
          className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
        />
        <span className="text-xs font-mono font-extrabold text-blue-400 shrink-0 w-10 text-right">
          {Math.round(progress * 100)}%
        </span>
      </div>

      {/* Exercise Information Grid matching reference layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        {/* Left Column: Exercise Instructions */}
        <div className="space-y-3">
          <h3 className="text-sm font-black text-white tracking-wide uppercase">
            {t('exercise_instructions_heading')}
          </h3>
          <ul className="space-y-2">
            {cardData.instructions.map((inst, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs font-semibold text-slate-300">
                <span className="text-blue-500 font-extrabold select-none">•</span>
                <span>{td(inst)}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Right Column: Primary & Secondary Muscles */}
        <div className="space-y-4">
          {/* Primary Muscles */}
          <div className="space-y-2">
            <h3 className="text-sm font-black text-white tracking-wide uppercase">
              {t('primary_muscles')}
            </h3>
            <div className="flex flex-wrap items-center gap-3">
              {cardData.primaryMuscles.map((muscle, idx) => (
                <div key={idx} className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 shadow-sm shadow-red-500/50 inline-block"></span>
                  <span>{td(muscle)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Secondary Muscles */}
          <div className="space-y-2">
            <h3 className="text-sm font-black text-white tracking-wide uppercase">
              {t('secondary_muscles')}
            </h3>
            <div className="flex flex-wrap items-center gap-3">
              {cardData.secondaryMuscles.map((muscle, idx) => (
                <div key={idx} className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-400 shadow-sm shadow-blue-400/50 inline-block"></span>
                  <span>{td(muscle)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

