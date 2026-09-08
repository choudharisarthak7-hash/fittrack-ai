import React, { useState, useRef, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { Play, Pause, RotateCcw, Camera, Eye, Sliders, Video, Layers } from 'lucide-react';
import { EXERCISE_3D_CONFIG } from '../../utils/exercise3DConfig';
import { TrainerModel } from './TrainerModel';
import { ExerciseEnvironment } from './ExerciseEnvironment';
import { ExerciseEquipment } from './ExerciseEquipment';
import { ExerciseAngleOverlay } from './ExerciseAngleOverlay';
import { ThreeErrorBoundary } from './ThreeErrorBoundary';
import { ExerciseReferenceComparison } from './ExerciseReferenceComparison';

export const Exercise3DGuide = ({ exerciseName }) => {
  const config = EXERCISE_3D_CONFIG[exerciseName] || EXERCISE_3D_CONFIG["Squat"];

  // View Mode: '3d' or 'compare'
  const [viewMode, setViewMode] = useState('3d');

  // Playback & View States (Initial isPlaying = false per testing spec)
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(config.speed || 1.0);
  const [cameraView, setCameraView] = useState(config.defaultView || 'side');
  const [progress, setProgress] = useState(0.0);
  const [showAngles, setShowAngles] = useState(true);

  const controlsRef = useRef();

  // Camera preset positions
  const getCameraPosition = () => {
    const base = config.cameraPosition || [0, 0.3, 3.5];
    if (cameraView === 'front') return [0, base[1], base[2]];
    if (cameraView === 'side') return [base[2], base[1], 0];
    return [2.4, base[1], 2.4]; // 45 degree view
  };

  const handleSeek = (fraction) => {
    setIsPlaying(false);
    setProgress(fraction);
  };

  const handleRestart = () => {
    setProgress(0.0);
    setIsPlaying(true);
  };

  const handleResetCamera = () => {
    if (controlsRef.current) {
      controlsRef.current.reset();
    }
  };

  if (viewMode === 'compare') {
    return (
      <div className="w-full flex flex-col gap-3">
        {/* Mode Selector Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 p-1 bg-slate-900/90 rounded-xl border border-slate-800">
            <button
              onClick={() => setViewMode('3d')}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-400 hover:text-white transition flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>3D Guide Only</span>
            </button>
            <button
              onClick={() => setViewMode('compare')}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-purple-600 text-white shadow-md flex items-center gap-1.5"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Compare Reference Video</span>
            </button>
          </div>
        </div>

        <ExerciseReferenceComparison exerciseName={exerciseName} />
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-3">
      {/* Mode Selector Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 p-1 bg-slate-900/90 rounded-xl border border-slate-800">
          <button
            onClick={() => setViewMode('3d')}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-cyan-600 text-white shadow-md flex items-center gap-1.5"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>3D Guide Only</span>
          </button>
          <button
            onClick={() => setViewMode('compare')}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-400 hover:text-white transition flex items-center gap-1.5"
          >
            <Video className="w-3.5 h-3.5" />
            <span>Compare Reference Video</span>
          </button>
        </div>
      </div>
      {/* 3D Canvas Viewport */}
      <div className="relative w-full h-80 sm:h-96 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl">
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

        {/* Viewport Top Right Actions */}
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
          <button
            onClick={() => setShowAngles((prev) => !prev)}
            className={`p-2 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 backdrop-blur-md ${
              showAngles
                ? 'bg-cyan-600/30 text-cyan-300 border-cyan-500/50'
                : 'bg-slate-900/80 text-slate-400 border-slate-800'
            }`}
            title="Toggle Joint Angles Overlay"
          >
            <Eye className="w-4 h-4" />
            <span className="hidden sm:inline">Show Angles</span>
          </button>

          <button
            onClick={handleResetCamera}
            className="p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-300 border border-slate-800 transition"
            title="Reset Camera View"
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>

        {/* Viewport Label */}
        <div className="pointer-events-none absolute bottom-3 right-4 z-10 text-[10px] text-slate-500 font-mono">
          R3F 3D Anatomical Guide Viewport
        </div>
      </div>

      {/* Animation Progress Slider & Keyframe Seeks */}
      <div className="glass-card p-3 rounded-xl border border-slate-800/80 flex flex-col sm:flex-row items-center gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <Sliders className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="text-xs font-bold text-slate-400">Timeline</span>
        </div>
        <div className="w-full flex items-center gap-3">
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={progress}
            onChange={(e) => handleSeek(parseFloat(e.target.value))}
            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
          />
          <span className="text-xs font-mono font-bold text-cyan-300 shrink-0 w-10 text-right">
            {Math.round(progress * 100)}%
          </span>
        </div>
        {/* Quick Pose Keyframe Buttons */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => handleSeek(0.0)}
            className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
          >
            START
          </button>
          <button
            onClick={() => handleSeek(0.5)}
            className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
          >
            MID
          </button>
          <button
            onClick={() => handleSeek(0.95)}
            className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
          >
            END
          </button>
        </div>
      </div>

      {/* Comprehensive Control Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Playback Controls */}
        <div className="glass-card p-2.5 rounded-xl border border-slate-800/80 flex items-center justify-center gap-2">
          <button
            onClick={() => setIsPlaying((prev) => !prev)}
            className={`p-2 rounded-lg font-bold text-xs transition flex items-center gap-1.5 ${
              isPlaying
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-emerald-600 text-white shadow-md'
            }`}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            onClick={handleRestart}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            title="Restart Animation"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Speed Controls */}
        <div className="glass-card p-2.5 rounded-xl border border-slate-800/80 flex items-center justify-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 mr-1">Speed:</span>
          {[0.5, 1.0, 1.5].map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition ${
                speed === s
                  ? 'bg-cyan-600 text-white shadow'
                  : 'bg-slate-800 text-slate-400 hover:text-white border border-slate-700'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>

        {/* Camera Preset Buttons */}
        <div className="glass-card p-2.5 rounded-xl border border-slate-800/80 flex items-center justify-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 mr-1">View:</span>
          {['front', 'side', '45'].map((v) => (
            <button
              key={v}
              onClick={() => setCameraView(v)}
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold capitalize transition ${
                cameraView === v
                  ? 'bg-purple-600 text-white shadow'
                  : 'bg-slate-800 text-slate-400 hover:text-white border border-slate-700'
              }`}
            >
              {v === '45' ? '45°' : v}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
