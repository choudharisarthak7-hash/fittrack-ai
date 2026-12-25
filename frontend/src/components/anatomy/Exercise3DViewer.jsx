import React, { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import {
  AlertTriangle,
  Camera,
  Eye,
  Gauge,
  Layers,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import * as THREE from 'three';
import { AnatomicalModel } from './AnatomicalModel';
import { CameraController } from './CameraController';
import { ExerciseInformationPanel } from './ExerciseInformationPanel';
import { ExerciseStudioProps } from '../../utils/anatomy/EquipmentController';
import { resolveAnatomyExercise } from '../../utils/anatomy/exerciseMotionCatalog';
import { getExerciseMuscleActivation, MUSCLE_COLORS } from '../../utils/anatomy/MuscleMappingRegistry';

class ViewerErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'WebGL rendering error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full min-h-[340px] flex flex-col items-center justify-center bg-black text-center p-6 rounded-2xl border border-rose-500/30">
          <AlertTriangle className="w-8 h-8 text-rose-400 mb-2" />
          <p className="text-sm font-bold text-white">3D Viewer Unavailable</p>
          <p className="text-xs text-zinc-400 mt-1 max-w-md">{this.state.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5];
const CAMERA_PRESETS = [
  { id: 'auto', label: '3/4' },
  { id: 'front', label: 'Front' },
  { id: 'back', label: 'Back' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
];

/**
 * Exercise3DViewer
 *
 * Interactive dark-studio WebGL viewer featuring:
 *  - Pure black studio background matching reference anatomical renders
 *  - Realistic rigged BodyParts3D / human-muscle-rig male & female models (CC BY 4.0)
 *  - Palette-texture muscle highlighting (#FF3038 primary, #B83F46 secondary)
 *  - Play / Pause, Restart, Speed, Timeline Scrub, Rep Counter
 *  - Orbit, Zoom, Front / Back / Left / Right / Optimal 3/4 views
 *  - Primary & Secondary muscle toggles + X-Ray mode
 *  - Click-to-inspect anatomical structure names (English + Latin + Left/Right)
 */
export function Exercise3DViewer({
  exerciseName,
  exerciseObj = null,
  heightClass = 'h-[430px] sm:h-[520px]',
  defaultGender = 'male',
  showInfoPanel = true,
  initialPlaybackMode = 'continuous', // 'continuous' | 'stage'
  initialPoseStep = 2,
  onSelectExercise = null,
  instructionsOverride = '',
  mistakesOverride = [],
  infoLabels = {},
  externalGender = null,
  externalCameraPreset = null,
  externalShowMuscle = null,
  externalPlaybackMode = null,
  externalPoseStep = null,
  hideHeaderControls = false,
}) {
  const spec = useMemo(() => resolveAnatomyExercise(exerciseName), [exerciseName]);
  const [gender, setGender] = useState(externalGender || defaultGender);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [cameraPreset, setCameraPreset] = useState(externalCameraPreset || 'auto');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [showPrimary, setShowPrimary] = useState(true);
  const [showSecondary, setShowSecondary] = useState(true);
  const [displayMode, setDisplayMode] = useState('normal'); // 'normal' | 'xray'
  const [playbackMode, setPlaybackMode] = useState(initialPlaybackMode);
  const [poseStep, setPoseStep] = useState(initialPoseStep);
  const [repCount, setRepCount] = useState(0);
  const [showRepCounter, setShowRepCounter] = useState(true);
  const [selectedStructure, setSelectedStructure] = useState(null);
  const [hoveredStructure, setHoveredStructure] = useState(null);
  const [loadedMeta, setLoadedMeta] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [restartToken, setRestartToken] = useState(0);
  const [progressDisplay, setProgressDisplay] = useState(0);

  const progressBarRef = useRef(null);
  const scrubProgressRef = useRef(null);
  const [contextLost, setContextLost] = useState(false);

  // Sync optional controlled props from parent Exercise3DDemoSection
  useEffect(() => {
    if (externalGender) setGender(externalGender);
  }, [externalGender]);

  useEffect(() => {
    if (externalCameraPreset) {
      setCameraPreset(externalCameraPreset);
      setPresetTrigger((n) => n + 1);
    }
  }, [externalCameraPreset]);

  useEffect(() => {
    if (externalShowMuscle !== null) {
      setShowPrimary(externalShowMuscle);
      setShowSecondary(externalShowMuscle);
    }
  }, [externalShowMuscle]);

  useEffect(() => {
    if (externalPlaybackMode) setPlaybackMode(externalPlaybackMode);
  }, [externalPlaybackMode]);

  useEffect(() => {
    if (externalPoseStep) setPoseStep(externalPoseStep);
  }, [externalPoseStep]);

  useEffect(() => {
    setSelectedStructure(null);
    setHoveredStructure(null);
    setRepCount(0);
    setIsPlaying(true);
    setCameraPreset('auto');
    setPresetTrigger((n) => n + 1);
  }, [exerciseName]);

  const muscleActivation = useMemo(
    () => (spec.supported ? getExerciseMuscleActivation(spec.id, loadedMeta) : { supported: false, primaryLabels: [], secondaryLabels: [], stabilizerLabels: [] }),
    [spec, loadedMeta],
  );

  const handleProgress = useCallback((ratio) => {
    const clamped = Math.max(0, Math.min(1, ratio));
    if (progressBarRef.current) {
      progressBarRef.current.style.width = `${Math.round(clamped * 100)}%`;
    }
    setProgressDisplay(Math.round(clamped * 100));
  }, []);

  const handleRestart = () => {
    scrubProgressRef.current = 0;
    setRestartToken((n) => n + 1);
    setRepCount(0);
    setIsPlaying(true);
    setPlaybackMode('continuous');
    if (progressBarRef.current) progressBarRef.current.style.width = '0%';
    setProgressDisplay(0);
  };

  const handleScrub = (e) => {
    const pct = Number(e.target.value) / 100;
    scrubProgressRef.current = pct;
    setIsPlaying(false);
    setPlaybackMode('continuous');
    if (progressBarRef.current) progressBarRef.current.style.width = `${Math.round(pct * 100)}%`;
    setProgressDisplay(Math.round(pct * 100));
  };

  const jumpToStage = (step) => {
    setPoseStep(step);
    setPlaybackMode('stage');
    setIsPlaying(false);
    const p =
      step === 1
        ? spec.stages?.start?.progress ?? 0
        : step === 3
        ? spec.stages?.end?.progress ?? 0.96
        : spec.stages?.middle?.progress ?? 0.5;
    if (progressBarRef.current) progressBarRef.current.style.width = `${Math.round(p * 100)}%`;
    setProgressDisplay(Math.round(p * 100));
  };

  const displayName = spec.supported ? spec.id : exerciseName;
  const activeEquipment = exerciseObj?.equipment || (spec.supported ? spec.equipmentLabel : 'Unknown');
  const effectiveInstructions =
    instructionsOverride || exerciseObj?.instructions || (spec.supported ? spec.instructions : '');
  const effectiveMistakes =
    mistakesOverride?.length > 0
      ? mistakesOverride
      : Array.isArray(exerciseObj?.mistakes)
      ? exerciseObj.mistakes
      : typeof exerciseObj?.mistakes === 'string' && exerciseObj.mistakes.trim()
      ? exerciseObj.mistakes.split('.').map((s) => s.trim()).filter(Boolean)
      : spec.supported
      ? spec.mistakes
      : [];

  return (
    <div className="space-y-4 w-full">
      {/* Honest Unsupported State Banner */}
      {!spec.supported && (
        <div className="rounded-2xl p-4 bg-amber-950/30 border border-amber-500/40 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-extrabold text-amber-200">
              Animation Not Available for “{exerciseName}”
            </p>
            <p className="text-xs text-zinc-300 mt-0.5">
              {spec.reason} The model remains in neutral standing stance rather than playing an unrelated exercise animation.
            </p>
          </div>
        </div>
      )}

      {/* Main Dark Studio Viewer Card */}
      <div className="rounded-2xl overflow-hidden bg-black border border-white/10 shadow-2xl">
        {/* Top Interactive Control Strip */}
        {!hideHeaderControls && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-zinc-950/95 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-white tracking-tight">
                {displayName}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/5 text-zinc-300 border border-white/10">
                {activeEquipment}
              </span>
              {showRepCounter && spec.supported && playbackMode === 'continuous' && (
                <span
                  data-testid="rep-counter"
                  className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/35"
                >
                  Reps: {repCount}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {/* Primary / Secondary Muscle Toggles */}
              <button
                type="button"
                aria-pressed={showPrimary}
                onClick={() => setShowPrimary((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 ${
                  showPrimary
                    ? 'bg-[#FF3038]/20 text-red-200 border-[#FF3038]/60'
                    : 'bg-zinc-900 text-zinc-500 border-white/10'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: showPrimary ? MUSCLE_COLORS.primary : '#52525b' }} />
                Primary
              </button>
              <button
                type="button"
                aria-pressed={showSecondary}
                onClick={() => setShowSecondary((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 ${
                  showSecondary
                    ? 'bg-[#B83F46]/25 text-rose-200 border-[#B83F46]/60'
                    : 'bg-zinc-900 text-zinc-500 border-white/10'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: showSecondary ? MUSCLE_COLORS.secondary : '#52525b' }} />
                Secondary
              </button>

              {/* Normal / X-Ray Layer Mode */}
              <button
                type="button"
                aria-pressed={displayMode === 'xray'}
                onClick={() => setDisplayMode((m) => (m === 'normal' ? 'xray' : 'normal'))}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition flex items-center gap-1 ${
                  displayMode === 'xray'
                    ? 'bg-sky-500/20 text-sky-200 border-sky-400/50'
                    : 'bg-zinc-900 text-zinc-300 border-white/10 hover:text-white'
                }`}
                title="Toggle X-Ray view to inspect deep muscles"
              >
                <Layers className="w-3 h-3" />
                {displayMode === 'xray' ? 'X-Ray' : 'Surface'}
              </button>

              {/* Male / Female Anatomical Model */}
              <div className="inline-flex rounded-lg bg-zinc-900 p-0.5 border border-white/10 text-[10px] font-bold">
                {['male', 'female'].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGender(g)}
                    className={`px-2 py-0.5 rounded-md capitalize transition ${
                      gender === g ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 3D WebGL Canvas Area (Pure Black Studio Backdrop matching references) */}
        <div className={`relative w-full ${heightClass} bg-black`}>
          {!loadedMeta && !loadError && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/95 text-zinc-300 gap-3 pointer-events-none">
              <div className="w-9 h-9 border-2 border-[#FF3038] border-t-transparent rounded-full animate-spin" />
              <span className="text-xs font-semibold tracking-wide">
                Loading Anatomical 3D Model ({gender})…
              </span>
            </div>
          )}

          {(loadError || contextLost) && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/95 text-center p-6">
              <AlertTriangle className="w-8 h-8 text-rose-400 mb-2" />
              <p className="text-sm font-bold text-white">
                {contextLost ? 'WebGL Context Lost' : 'Failed to Load Anatomical Model'}
              </p>
              <p className="text-xs text-zinc-400 mt-1 max-w-sm">
                {loadError?.message || 'Reload the viewer or check hardware acceleration settings.'}
              </p>
            </div>
          )}

          {/* Live Hover Tooltip */}
          {hoveredStructure && (
            <div className="absolute top-3 left-3 z-10 pointer-events-none px-3 py-1.5 rounded-xl bg-black/80 backdrop-blur-md border border-white/15 text-[11px] text-white shadow-lg">
              <div className="font-bold">
                {hoveredStructure.names?.en || hoveredStructure.en || hoveredStructure.id}
                {hoveredStructure.side && hoveredStructure.side !== 'midline' && (
                  <span className="text-zinc-400 ml-1">
                    ({hoveredStructure.side === 'r' || hoveredStructure.side === 'right' ? 'Right' : 'Left'})
                  </span>
                )}
              </div>
              {(hoveredStructure.names?.la || hoveredStructure.la) && (
                <div className="text-[10px] italic text-zinc-400">
                  {hoveredStructure.names?.la || hoveredStructure.la}
                </div>
              )}
            </div>
          )}

          {/* Minimal Floating Camera Preset Buttons */}
          <div className="absolute top-3 right-3 z-10 flex flex-wrap items-center gap-1 bg-black/70 backdrop-blur-md border border-white/10 rounded-xl p-1">
            <Camera className="w-3.5 h-3.5 text-zinc-400 mx-1" />
            {CAMERA_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setCameraPreset(p.id);
                  setPresetTrigger((n) => n + 1);
                }}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition ${
                  cameraPreset === p.id
                    ? 'bg-white text-black'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <ViewerErrorBoundary>
            <Canvas
              shadows
              dpr={[1, 2]}
              gl={{
                antialias: true,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.08,
                preserveDrawingBuffer: true,
              }}
              camera={{
                position: spec.supported
                  ? spec.cameraView.position
                  : [-1.45, 1.15, 2.35],
                fov: spec.supported ? spec.cameraView.fov : 36,
                near: 0.08,
                far: 25,
              }}
              onCreated={({ gl }) => {
                gl.setClearColor('#000000', 1);
                const canvas = gl.domElement;
                canvas.addEventListener('webglcontextlost', (e) => {
                  e.preventDefault();
                  setContextLost(true);
                });
                canvas.addEventListener('webglcontextrestored', () => {
                  setContextLost(false);
                });
              }}
            >
              <color attach="background" args={['#000000']} />

              {/* Dramatic studio anatomical 3-point lighting matching reference contrast */}
              <ambientLight intensity={0.28} color="#f3f4f6" />
              <hemisphereLight intensity={0.48} color="#ffffff" groundColor="#18181b" />
              <directionalLight
                position={[3.2, 4.8, 3.6]}
                intensity={2.0}
                color="#ffffff"
                castShadow
                shadow-mapSize-width={1024}
                shadow-mapSize-height={1024}
                shadow-camera-near={0.5}
                shadow-camera-far={12}
                shadow-camera-left={-2}
                shadow-camera-right={2}
                shadow-camera-top={2.5}
                shadow-camera-bottom={-0.5}
                shadow-bias={-0.0004}
              />
              {/* Soft cool fill from opposite front-left to preserve muscular groove detail */}
              <directionalLight position={[-3.4, 2.2, 2.8]} intensity={0.85} color="#dbe4f0" />
              {/* Crisp rim backlight to carve anatomical silhouette against pure black */}
              <directionalLight position={[-1.5, 3.2, -3.5]} intensity={1.35} color="#f8fafc" />
              <directionalLight position={[2.2, 1.8, -3.0]} intensity={0.65} color="#e5e7eb" />

              <ExerciseStudioProps propType={spec.supported ? spec.propType : 'none'} />

              <Suspense fallback={null}>
                <AnatomicalModel
                  gender={gender}
                  exerciseSpec={spec}
                  isPlaying={isPlaying}
                  playbackSpeed={speed}
                  playbackMode={playbackMode}
                  poseStep={poseStep}
                  scrubProgressRef={scrubProgressRef}
                  restartToken={restartToken}
                  showPrimary={showPrimary}
                  showSecondary={showSecondary}
                  displayMode={displayMode}
                  selectedStructureId={selectedStructure?.id || null}
                  onSelectStructure={(s) => setSelectedStructure((prev) => (prev?.id === s.id ? null : s))}
                  onHoverStructure={setHoveredStructure}
                  onProgress={handleProgress}
                  onRepCount={setRepCount}
                  onLoaded={(m) => {
                    setLoadedMeta(m);
                    setLoadError(null);
                  }}
                  onError={(err) => setLoadError(err)}
                />
              </Suspense>

              <CameraController
                preset={cameraPreset}
                exerciseCamera={spec.supported ? spec.cameraView : null}
                exerciseId={spec.supported ? spec.id : exerciseName}
                presetTrigger={presetTrigger}
              />
            </Canvas>
          </ViewerErrorBoundary>

          {/* Subtle bottom-right drag hint */}
          <div className="absolute bottom-2.5 right-3 z-10 pointer-events-none text-[10px] text-zinc-500 hidden sm:block">
            Drag to orbit · Scroll to zoom · Click muscle to inspect
          </div>
        </div>

        {/* Bottom Playback & Phase Scrubber Bar */}
        <div className="px-3.5 py-3 bg-zinc-950/95 border-t border-white/10 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!spec.supported}
                onClick={() => {
                  if (playbackMode === 'stage') {
                    setPlaybackMode('continuous');
                    setIsPlaying(true);
                  } else {
                    setIsPlaying((p) => !p);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FF3038] hover:bg-[#ff4249] disabled:opacity-40 text-white font-bold text-xs transition shadow"
              >
                {isPlaying && playbackMode === 'continuous' ? (
                  <>
                    <Pause className="w-3.5 h-3.5" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-white" /> Play
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!spec.supported}
                onClick={handleRestart}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-200 font-bold text-xs transition disabled:opacity-40"
                title="Restart animation"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Restart</span>
              </button>

              <button
                type="button"
                onClick={() => setShowRepCounter((v) => !v)}
                className={`px-2 py-1.5 rounded-xl border text-[10px] font-bold transition ${
                  showRepCounter
                    ? 'bg-zinc-800 text-zinc-100 border-white/15'
                    : 'bg-zinc-950 text-zinc-500 border-white/10'
                }`}
                title="Toggle repetition counter"
              >
                <Eye className="w-3 h-3 inline mr-1" />
                Reps
              </button>
            </div>

            {/* Quick Phase Buttons */}
            {spec.supported && spec.stages && (
              <div className="flex items-center gap-1 bg-zinc-900 border border-white/10 rounded-xl p-0.5 text-[10px] font-bold">
                {[
                  { step: 1, label: 'Start' },
                  { step: 2, label: 'Peak' },
                  { step: 3, label: 'Return' },
                ].map((s) => (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => jumpToStage(s.step)}
                    className={`px-2.5 py-1 rounded-lg transition ${
                      playbackMode === 'stage' && poseStep === s.step
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            {/* Speed Selector */}
            <div className="inline-flex items-center gap-1 bg-zinc-900 border border-white/10 rounded-xl px-2 py-1 text-[10px] font-bold">
              <Gauge className="w-3.5 h-3.5 text-zinc-400" />
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSpeed(spd)}
                  className={`px-1.5 py-0.5 rounded transition ${
                    speed === spd ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {spd}×
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Timeline Scrubber */}
          {spec.supported && (
            <div className="space-y-1">
              <div className="relative h-2 flex items-center">
                <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    ref={progressBarRef}
                    className="h-full bg-gradient-to-r from-[#B83F46] via-[#FF3038] to-[#B83F46] rounded-full"
                    style={{ width: `${progressDisplay}%` }}
                  />
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={progressDisplay}
                  aria-label="Animation progress scrubber"
                  onChange={handleScrub}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
              <div className="flex justify-between text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                <span>Start</span>
                <span className="text-zinc-300">
                  {playbackMode === 'stage'
                    ? (poseStep === 1
                        ? spec.stages?.start?.label
                        : poseStep === 3
                        ? spec.stages?.end?.label
                        : spec.stages?.middle?.label)
                    : 'Continuous Rep Cycle'}
                </span>
                <span>Return</span>
              </div>
            </div>
          )}

          {/* Mandatory CC BY 4.0 Asset Attribution */}
          <p className="text-[9.5px] text-zinc-500 pt-0.5 leading-snug">
            3D Anatomy: <a href="https://github.com/robin38n/human-muscle-rig" target="_blank" rel="noreferrer" className="underline hover:text-zinc-300">human-muscle-rig</a> © 2026 Robin Neubauer (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline hover:text-zinc-300">CC BY 4.0</a>), adapted from <a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/" target="_blank" rel="noreferrer" className="underline hover:text-zinc-300">BodyParts3D</a> © DBCLS.
          </p>
        </div>
      </div>

      {/* Synchronized Stage Cards (in stage mode or subtle quick-jump bar) */}
      {spec.supported && spec.stages && playbackMode === 'stage' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { step: 1, chip: 'START', data: spec.stages.start },
            { step: 2, chip: 'PEAK', data: spec.stages.middle },
            { step: 3, chip: 'RETURN', data: spec.stages.end },
          ].map(({ step, chip, data }) => {
            const active = poseStep === step;
            return (
              <button
                key={step}
                type="button"
                onClick={() => jumpToStage(step)}
                className={`text-left rounded-2xl p-3.5 border transition ${
                  active
                    ? 'bg-zinc-900 border-[#FF3038]/70 shadow-lg shadow-red-950/30'
                    : 'bg-zinc-950/80 border-white/10 hover:border-white/25'
                }`}
              >
                <span
                  className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                    active ? 'bg-[#FF3038] text-white' : 'bg-zinc-800 text-zinc-400'
                  }`}
                >
                  {chip}
                </span>
                <p className="text-xs font-extrabold text-white mt-2">{data.label}</p>
                <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">{data.desc}</p>
              </button>
            );
          })}
        </div>
      )}

      {/* Exercise Anatomical Info Panel */}
      {showInfoPanel && (
        <ExerciseInformationPanel
          exerciseName={exerciseName}
          spec={spec}
          muscleActivation={muscleActivation}
          selectedStructure={selectedStructure}
          instructionsText={effectiveInstructions}
          mistakeList={effectiveMistakes}
          labels={infoLabels}
        />
      )}
    </div>
  );
}
