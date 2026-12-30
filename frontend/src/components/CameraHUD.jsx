import React from 'react';
import {
  Play,
  Pause,
  Square,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  ShieldCheck,
  Octagon,
  AlertTriangle,
  Activity,
  Camera,
  Crosshair,
  Timer,
  Clock,
  Globe,
  FileVideo,
} from 'lucide-react';
import {
  useLanguage,
  getLocalizedExerciseName,
  getLocalizedViewLabel,
} from '../utils/i18n';
import { ALL_SUPPORTED_EXERCISES } from '../utils/poseAnalyzer';

const PHASE_LABEL_KEYS = {
  WAITING: 'phase_waiting',
  START_POSITION: 'phase_start',
  ECCENTRIC_PHASE: 'phase_eccentric',
  PEAK_ROM: 'phase_peak',
  CONCENTRIC_PHASE: 'phase_concentric',
  FORM_VALIDATION: 'phase_validating',
  VALID_REP: 'phase_valid_rep',
  INVALID_REP: 'phase_invalid_rep',
  RESET: 'phase_reset',
  DOWNWARD_MOVEMENT: 'phase_downward',
  BOTTOM_POSITION: 'phase_bottom',
  UPWARD_MOVEMENT: 'phase_upward',
  COMPLETED_REP: 'phase_completed',
  HOLD: 'phase_hold',
  ADJUST: 'phase_adjust',
  NO_PERSON: 'phase_detecting',
};

function formatDuration(totalSec) {
  const safe = Math.max(0, Math.floor(totalSec || 0));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export const CameraHUD = ({
  exerciseName,
  availableExercises = ALL_SUPPORTED_EXERCISES,
  onSelectExercise,
  reps,
  incorrectReps = 0,
  incompleteReps = 0,
  rejectedRepsLog = [],
  repStateCategory = 'MOVEMENT_NOT_DETECTED',
  targetReps = 12,
  formScore = 95,
  statusLabel = '',
  statusLevel = 'green',
  exercisePhase = 'WAITING',
  instruction = '',
  warning = null,
  confidence = 94,
  fps = 0,
  latencyMs = 0,
  elapsedSeconds = 0,
  cameraPositionStatus = 'NO_PERSON',
  recommendedView = 'Side or Front View',
  viewGuidance = '',
  cameraViewMode = 'front',
  onChangeCameraViewMode,
  viewCompatibility = null,
  isCalibrated = false,
  onCalibrateStart,
  isPaused,
  isFullscreen,
  isVoiceOn,
  voiceStatus = null,
  onUnlockVoice,
  restSecondsLeft = 0,
  onStartRestTimer,
  onTogglePause,
  onStop,
  onEndTaskClick,
  onToggleFullscreen,
  onToggleVoice,
  inputMode = 'camera',
  onToggleInputMode,
  showDebug = true,
  onToggleDebug,
}) => {
  const { language, changeLanguage, t } = useLanguage();
  const phaseLabel = PHASE_LABEL_KEYS[exercisePhase] ? t(PHASE_LABEL_KEYS[exercisePhase]) : exercisePhase;
  const currentFormText =
    statusLevel === 'red'
      ? t('incorrect_short')
      : statusLevel === 'yellow'
      ? t('adjust_short')
      : t('correct_short');

  const localizedView = getLocalizedViewLabel(recommendedView, language);

  const statusBg =
    statusLevel === 'red'
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
      : statusLevel === 'yellow' || formScore < 85
      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';

  const bannerTheme =
    statusLevel === 'red' || (warning && cameraPositionStatus !== 'ADJUST_CAMERA')
      ? 'bg-rose-950/90 border-rose-500/80 text-rose-100'
      : statusLevel === 'yellow' || cameraPositionStatus === 'ADJUST_CAMERA'
      ? 'bg-amber-950/90 border-amber-500/70 text-amber-100'
      : 'bg-emerald-950/80 border-emerald-500/50 text-emerald-100';

  const camStatusLabel =
    cameraPositionStatus === 'READY'
      ? t('ready_view', { view: localizedView })
      : cameraPositionStatus === 'ADJUST_CAMERA'
      ? t('adjust_camera_view', { view: localizedView })
      : t('waiting_for_body');

  const suitabilityLevel = viewCompatibility?.level || 'supported';
  const suitabilityBadge =
    suitabilityLevel === 'unsupported'
      ? { text: t('suitability_unsupported'), cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' }
      : suitabilityLevel === 'limited'
      ? { text: t('suitability_limited'), cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' }
      : { text: t('suitability_supported'), cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' };

  const showSeparateWarning = Boolean(warning && warning !== instruction);

  return (
    <div
      data-testid="camera-skeleton-hud"
      className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between p-2.5 sm:p-4 text-white font-sans"
    >
      {/* Top Compact Status Row */}
      <div className="relative z-10 flex flex-wrap lg:flex-nowrap items-start justify-between gap-2 pointer-events-auto">
        {/* Selected Exercise Selector & Rep Counters */}
        <div className="glass-card rounded-2xl p-2.5 sm:p-3 border border-slate-700/60 shadow-xl flex flex-wrap items-center gap-2 sm:gap-3.5 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {onSelectExercise ? (
                <select
                  value={exerciseName}
                  onChange={(e) => onSelectExercise(e.target.value)}
                  className="bg-slate-900/90 border border-cyan-500/40 rounded-lg px-2 py-0.5 text-xs sm:text-sm font-extrabold text-cyan-400 uppercase tracking-wide focus:outline-none cursor-pointer"
                  title="Switch workout exercise"
                >
                  {availableExercises.map((ex) => (
                    <option key={ex} value={ex} className="bg-slate-900 text-white">
                      {getLocalizedExerciseName(ex, language)}
                    </option>
                  ))}
                </select>
              ) : (
                <h2 className="text-sm sm:text-base font-extrabold text-cyan-400 tracking-wide uppercase">
                  {getLocalizedExerciseName(exerciseName, language)}
                </h2>
              )}

              <span className="text-[10px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800 px-1.5 py-0.5 rounded">
                {t('phase_label')}: {phaseLabel}
              </span>

              <span className={`text-[10px] font-bold border px-1.5 py-0.5 rounded hidden md:inline-block ${suitabilityBadge.cls}`}>
                {suitabilityBadge.text}
              </span>
            </div>

            <div className="text-[10px] sm:text-[11px] text-slate-300 mt-1 flex items-center gap-2 flex-wrap">
              <span className="flex items-center gap-1">
                <Camera className="w-3 h-3 text-cyan-400" />
                <strong className={cameraPositionStatus === 'READY' ? 'text-emerald-300' : 'text-amber-300'}>
                  {camStatusLabel}
                </strong>
              </span>

              <span className="flex items-center gap-1 text-cyan-300 font-bold tabular-nums">
                <Clock className="w-3 h-3" />
                <span>{formatDuration(elapsedSeconds)}</span>
              </span>

              <span className="text-slate-300 font-semibold hidden md:inline tabular-nums">
                {fps} FPS • {latencyMs} ms
              </span>

              {onChangeCameraViewMode && (
                <select
                  value={cameraViewMode}
                  onChange={(e) => onChangeCameraViewMode(e.target.value)}
                  className="bg-slate-900/90 border border-slate-700 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-slate-200 focus:outline-none cursor-pointer"
                  title={t('camera_view_mode')}
                >
                  <option value="front">{t('view_mode_front')}</option>
                  <option value="side">{t('view_mode_side')}</option>
                  <option value="auto">{t('view_mode_auto')}</option>
                </select>
              )}

              <span className="hidden xl:inline text-slate-400">
                •{' '}
                <strong className="text-cyan-300">
                  {repStateCategory === 'TRACKING_UNAVAILABLE'
                    ? t('state_tracking_unavailable')
                    : repStateCategory === 'CORRECT_REPETITION'
                    ? t('state_correct_rep')
                    : repStateCategory === 'INCORRECT_REPETITION'
                    ? t('state_incorrect_rep')
                    : repStateCategory === 'INCOMPLETE_REPETITION'
                    ? t('state_incomplete_rep')
                    : repStateCategory === 'ACTIVE_MOVEMENT'
                    ? phaseLabel
                    : t('state_movement_not_detected')}
                </strong>
              </span>
            </div>
          </div>

          <div className="h-8 w-px bg-slate-700 hidden sm:block" />

          {/* Valid / Invalid / Partial Reps */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="text-center">
              <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-400 block">
                {t('valid_reps')}
              </span>
              <div className="text-lg sm:text-xl font-black text-white tabular-nums leading-tight">
                <span className="text-emerald-400">{reps}</span>
                <span className="text-slate-400 text-[10px] ml-0.5">/{targetReps}</span>
              </div>
            </div>

            <div className="h-7 w-px bg-slate-700" />

            <div className="text-center">
              <span className="text-[9px] font-bold uppercase tracking-wider text-rose-400 block">
                {t('invalid_reps')}
              </span>
              <div className="text-lg sm:text-xl font-black text-rose-400 tabular-nums leading-tight">
                {incorrectReps}
              </div>
            </div>

            <div className="h-7 w-px bg-slate-700" />

            <div className="text-center">
              <span className="text-[9px] font-bold uppercase tracking-wider text-amber-400 block">
                {t('incomplete_reps')}
              </span>
              <div className="text-lg sm:text-xl font-black text-amber-300 tabular-nums leading-tight">{incompleteReps}</div>
            </div>
          </div>
        </div>

        {/* Form Status, Language & Score Card */}
        <div className="glass-card rounded-2xl p-2.5 sm:p-3 border border-slate-700/60 shadow-xl text-left w-full sm:w-auto sm:min-w-[225px] sm:max-w-[285px] shrink-0 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {t('current_posture')}
            </span>
            <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-full border ${statusBg}`}>
              {currentFormText} ({formScore}%)
            </span>
          </div>

          <div className="text-[11px] text-slate-300 flex items-center justify-between gap-2">
            <span className="truncate">
              <span className="text-slate-400">{t('form_error')}: </span>
              <strong className={warning ? 'text-rose-300' : 'text-emerald-300'}>
                {warning || t('none_label')}
              </strong>
            </span>
          </div>
          {rejectedRepsLog.length > 0 && (
            <div className="text-[10px] bg-rose-950/60 border border-rose-500/40 rounded-lg px-2 py-0.5 text-rose-200 max-w-[270px] truncate">
              <span className="font-bold text-rose-300 uppercase mr-1">{t('rejected_reps_label')}:</span>
              <span>{rejectedRepsLog[0].text}</span>
            </div>
          )}
          <div className="text-xs text-slate-300 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1">
              <Globe className="w-3 h-3 text-cyan-400" />
              <select
                value={language}
                onChange={(e) => changeLanguage(e.target.value)}
                className="bg-slate-900/90 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] font-bold text-cyan-300 focus:outline-none cursor-pointer"
                title={t('voice_language_label')}
              >
                <option value="en">{t('lang_en_short')}</option>
                <option value="mr">{t('lang_mr_short')}</option>
                <option value="hi">{t('lang_hi_short')}</option>
              </select>
            </span>

            {onCalibrateStart && (
              <button
                onClick={onCalibrateStart}
                className={`text-[10px] font-bold px-2 py-0.5 rounded border transition flex items-center gap-1 ${
                  isCalibrated
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-cyan-300'
                }`}
                title="Calibrate current resting posture as your starting angle"
              >
                <Crosshair className="w-3 h-3" />
                <span>{isCalibrated ? t('calibrated') : t('calibrate')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Stack: Feedback Banners + Telemetry + Controls (keeps center mirror view clear!) */}
      <div className="relative z-10 flex flex-col gap-1.5 sm:gap-2 pointer-events-auto">
        {/* Compact Feedback & Setup Guidance Banners */}
        <div className="self-center flex flex-col items-center gap-1.5 max-w-xl w-full">
          {isVoiceOn && voiceStatus?.noticeKey && (
            <div className="px-3 py-1 rounded-xl bg-amber-950/90 border border-amber-500/60 text-amber-200 text-[10px] font-bold text-center shadow-lg">
              {t(voiceStatus.noticeKey)}
            </div>
          )}

          {isVoiceOn && voiceStatus?.autoplayBlocked && onUnlockVoice && (
            <button
              onClick={onUnlockVoice}
              className="px-3 py-1 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-extrabold shadow-lg transition flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>{t('enable_voice_audio')}</span>
            </button>
          )}

          {restSecondsLeft > 0 && (
            <div className="px-4 py-1.5 rounded-2xl bg-cyan-950/90 border border-cyan-400/60 text-cyan-200 text-xs sm:text-sm font-black flex items-center gap-2 shadow-xl">
              <Timer className="w-4 h-4 text-cyan-400 animate-pulse" />
              <span>{t('rest_active_label', { seconds: restSecondsLeft })}</span>
            </div>
          )}

          {cameraPositionStatus !== 'READY' && viewGuidance && (
            <div className="hidden sm:block px-3 py-1.5 rounded-xl bg-slate-950/75 backdrop-blur-md border border-cyan-500/40 text-slate-200 text-[11px] font-semibold text-center shadow-lg w-full">
              <span className="text-cyan-400 font-extrabold uppercase tracking-wider text-[10px] mr-1.5">
                {t('prestart_guidance_title')}:
              </span>
              <span>{viewGuidance}</span>
            </div>
          )}

          <div className={`rounded-2xl backdrop-blur-md px-3.5 py-2 border shadow-2xl flex items-center gap-2.5 w-full ${bannerTheme}`}>
            {statusLevel === 'red' ? (
              <Octagon className="w-4 h-4 sm:w-5 sm:h-5 text-rose-400 fill-rose-500/20 flex-shrink-0" />
            ) : statusLevel === 'yellow' || cameraPositionStatus === 'ADJUST_CAMERA' ? (
              <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 flex-shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 flex-shrink-0" />
            )}
            <div className="flex flex-col min-w-0">
              {showSeparateWarning && (
                <span className="text-[10px] font-extrabold text-rose-200 uppercase tracking-wide truncate">
                  {warning}
                </span>
              )}
              <span className="text-xs sm:text-sm font-extrabold tracking-wide leading-snug">
                {instruction || warning}
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Bar Controls & Telemetry */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="glass-card px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-700/60 text-[11px] font-semibold text-slate-300 flex items-center gap-2 flex-wrap">
            <span className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${confidence >= 50 ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              <span>
                {t('confidence')}: <strong className="text-cyan-300 tabular-nums">{confidence}%</strong>
              </span>
            </span>
            <span className="text-slate-600">|</span>
            <span className="flex items-center gap-1">
              <Activity className="w-3 h-3 text-cyan-400" />
              <span>{statusLabel}</span>
            </span>
            <span className="text-slate-600 hidden sm:inline">|</span>
            <span className="text-cyan-200 hidden sm:inline font-bold">
              {t('voice_language_label')}: {language.toUpperCase()}
            </span>
          </div>

          {/* Control Buttons */}
          <div className="glass-card p-1.5 rounded-2xl border border-slate-700/60 shadow-2xl flex items-center gap-1.5 flex-wrap">
            {onToggleDebug && (
              <button
                onClick={onToggleDebug}
                className={`p-2 sm:px-2.5 sm:py-2 rounded-xl border text-xs font-extrabold transition ${
                  showDebug
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/60'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                }`}
                title="Toggle Developer Debug Panel"
              >
                Debug
              </button>
            )}

            {onToggleInputMode && (
              <button
                onClick={onToggleInputMode}
                className={`p-2 sm:px-2.5 sm:py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition ${
                  inputMode === 'video'
                    ? 'bg-purple-600/30 text-purple-200 border-purple-400/60'
                    : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-slate-700'
                }`}
                title={inputMode === 'video' ? t('live_camera_mode') : t('test_recorded_video')}
              >
                {inputMode === 'video' ? <Camera className="w-4 h-4" /> : <FileVideo className="w-4 h-4" />}
                <span className="hidden md:inline">
                  {inputMode === 'video' ? t('live_camera_mode') : t('test_recorded_video')}
                </span>
              </button>
            )}

            <button
              onClick={onEndTaskClick}
              className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-lg shadow-rose-600/30 transition flex items-center gap-1 border border-rose-400/40"
              title={t('end_task')}
            >
              <Octagon className="w-3.5 h-3.5 fill-white text-rose-600" />
              <span>{t('end_task')}</span>
            </button>

            {onStartRestTimer && (
              <button
                onClick={() => onStartRestTimer(30)}
                className={`p-2 sm:px-2.5 sm:py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1 transition ${
                  restSecondsLeft > 0
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/60'
                    : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-slate-700'
                }`}
                title={t('rest_button')}
              >
                <Timer className="w-4 h-4" />
                <span>{restSecondsLeft > 0 ? `${restSecondsLeft}s` : t('rest_button')}</span>
              </button>
            )}

            <button
              onClick={onToggleVoice}
              className={`p-2 rounded-xl transition ${
                isVoiceOn
                  ? 'bg-cyan-600/30 text-cyan-400 border border-cyan-500/50'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
              title="Toggle Voice Coach"
            >
              {isVoiceOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              onClick={onTogglePause}
              className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500/30 transition"
              title={isPaused ? t('resume') : t('pause')}
            >
              {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>

            <button
              onClick={onStop}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
              title={t('stop_camera')}
            >
              <Square className="w-4 h-4" />
            </button>

            <button
              onClick={onToggleFullscreen}
              className="p-2 rounded-xl bg-slate-800 text-cyan-400 hover:bg-slate-700 border border-slate-700 transition flex items-center gap-1 font-bold text-xs"
              title={isFullscreen ? t('exit_fullscreen') : t('expand_camera')}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
