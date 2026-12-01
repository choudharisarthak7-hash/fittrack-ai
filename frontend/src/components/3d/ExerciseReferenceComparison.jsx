import React, { useState, useEffect, useRef, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { Play, Pause, RotateCcw, Video, AlertCircle, Eye, Sliders } from 'lucide-react';
import { EXERCISE_REFERENCE_CONFIG } from '../../utils/exerciseReferenceConfig';
import { EXERCISE_BIOMECHANICS } from '../../utils/exerciseBiomechanics';
import { TrainerModel } from './TrainerModel';
import { ExerciseEnvironment } from './ExerciseEnvironment';
import { ExerciseEquipment } from './ExerciseEquipment';
import { ExerciseAngleOverlay } from './ExerciseAngleOverlay';
import { ThreeErrorBoundary } from './ThreeErrorBoundary';
import { useLanguage } from '../../utils/i18n';

export const ExerciseReferenceComparison = ({ exerciseName }) => {
  const { t } = useLanguage();
  const config = EXERCISE_REFERENCE_CONFIG[exerciseName] || EXERCISE_REFERENCE_CONFIG['Squat'];
  const biomechanics = EXERCISE_BIOMECHANICS[exerciseName] || EXERCISE_BIOMECHANICS['Squat'];

  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1.0);
  const [progress, setProgress] = useState(0.0);
  const [cameraView, setCameraView] = useState(config.defaultView || 'side');
  const [showAngles, setShowAngles] = useState(true);

  const [videoAvailable, setVideoAvailable] = useState(false);
  const videoRef = useRef(null);
  const controlsRef = useRef(null);

  useEffect(() => {
    // Check if reference video asset exists
    fetch(config.referenceVideo, { method: 'HEAD' })
      .then((res) => {
        if (res.ok && !res.headers.get('content-type')?.includes('text/html')) {
          setVideoAvailable(true);
        } else {
          setVideoAvailable(false);
        }
      })
      .catch(() => setVideoAvailable(false));
  }, [config.referenceVideo]);

  // Sync Video Play/Pause & Speed
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
      if (isPlaying) {
        videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
      }
    }
  }, [isPlaying, speed]);

  // Sync Video time when timeline progress changes manually
  const handleSeek = (fraction) => {
    setIsPlaying(false);
    setProgress(fraction);
    if (videoRef.current && videoRef.current.duration) {
      videoRef.current.currentTime = fraction * videoRef.current.duration;
    }
  };

  const handleRestart = () => {
    handleSeek(0.0);
    setTimeout(() => setIsPlaying(true), 50);
  };

  // Video timeupdate handler to keep 3D progress synchronized
  const handleVideoTimeUpdate = () => {
    if (videoRef.current && isPlaying && videoRef.current.duration) {
      const frac = videoRef.current.currentTime / videoRef.current.duration;
      setProgress(frac);
    }
  };

  const getCameraPosition = () => {
    if (cameraView === 'front') return [0, 0.3, 3.5];
    if (cameraView === 'side') return [3.5, 0.3, 0];
    return [2.4, 0.3, 2.4];
  };

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Comparison Grid Viewport */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left Side: Real Exercise Reference Video Panel */}
        <div className="relative w-full h-72 sm:h-80 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-xl flex flex-col items-center justify-center p-2">
          <div className="absolute top-3 left-3 z-10 bg-slate-900/90 backdrop-blur-md px-2.5 py-1 rounded-lg border border-slate-700 flex items-center gap-1.5 text-xs font-bold text-slate-200 shadow">
            <Video className="w-3.5 h-3.5 text-cyan-400" />
            <span>{t('real_reference_video')}</span>
          </div>

          {videoAvailable ? (
            <video
              ref={videoRef}
              src={config.referenceVideo}
              muted
              playsInline
              onTimeUpdate={handleVideoTimeUpdate}
              onEnded={() => handleSeek(0.0)}
              className="w-full h-full object-cover rounded-xl"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-center p-6 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 mb-1">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h4 className="text-xs font-extrabold text-white">{t('reference_video_missing')}</h4>
              <p className="text-[11px] text-slate-400 max-w-xs">
                {config.referenceVideo} {t('reference_video_missing_desc')}
              </p>
            </div>
          )}
        </div>

        {/* Right Side: Interactive 3D Model Viewport */}
        <div className="relative w-full h-72 sm:h-80 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-xl">
          <div className="absolute top-3 left-3 z-10 bg-slate-900/90 backdrop-blur-md px-2.5 py-1 rounded-lg border border-slate-700 flex items-center gap-1.5 text-xs font-bold text-slate-200 shadow">
            <Eye className="w-3.5 h-3.5 text-purple-400" />
            <span>{t('demo_3d_model')}</span>
          </div>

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
                  onProgressUpdate={(p) => {
                    if (!videoAvailable) setProgress(p);
                  }}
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

          <ExerciseAngleOverlay exerciseName={exerciseName} showAngles={showAngles} />
        </div>
      </div>

      {/* Biomechanical Thresholds Summary Card */}
      <div className="glass-card p-3 rounded-xl border border-slate-800/80 bg-slate-900/50 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-300">
        <div>
          <span className="font-bold text-cyan-400 mr-2">{t('primary_biomechanics')}</span>
          <span>{biomechanics.primaryJoint}</span>
        </div>
        <div className="flex gap-3 text-[11px]">
          {Object.entries(biomechanics.acceptableRanges).map(([k, v]) => (
            <span key={k} className="bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
              <strong className="text-slate-200 capitalize">{k.replace(/([A-Z])/g, ' $1')}:</strong> {v}
            </span>
          ))}
        </div>
      </div>

      {/* Synchronized Unified Timeline Control Bar */}
      <div className="glass-card p-3 rounded-xl border border-slate-800/80 flex flex-col sm:flex-row items-center gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <Sliders className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="text-xs font-bold text-slate-400">{t('sync_timeline')}</span>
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
      </div>

      {/* Synchronized Control Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="glass-card p-2.5 rounded-xl border border-slate-800/80 flex items-center justify-center gap-2">
          <button
            onClick={() => setIsPlaying((prev) => !prev)}
            className={`px-3 py-2 rounded-lg font-bold text-xs transition flex items-center gap-1.5 ${
              isPlaying
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-emerald-600 text-white shadow-md'
            }`}
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? t('pause_both') : t('play_both')}</span>
          </button>
          <button
            onClick={handleRestart}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition"
            title={t('restart_sync_playback')}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        <div className="glass-card p-2.5 rounded-xl border border-slate-800/80 flex items-center justify-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 mr-1">{t('speed_label')}</span>
          {[0.5, 1.0, 1.5].map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold transition ${
                speed === s ? 'bg-cyan-600 text-white shadow' : 'bg-slate-800 text-slate-400 hover:text-white border border-slate-700'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>

        <div className="glass-card p-2.5 rounded-xl border border-slate-800/80 flex items-center justify-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 mr-1">{t('view_3d_label')}</span>
          {['front', 'side', '45'].map((v) => (
            <button
              key={v}
              onClick={() => setCameraView(v)}
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold capitalize transition ${
                cameraView === v ? 'bg-purple-600 text-white shadow' : 'bg-slate-800 text-slate-400 hover:text-white border border-slate-700'
              }`}
            >
              {v === '45' ? '45°' : t(v === 'front' ? 'view_front' : 'view_side')}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
