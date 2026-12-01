import React from 'react';
import { Play, Pause, Square, Maximize2, Minimize2, Volume2, VolumeX, ShieldCheck, Octagon, RotateCcw, Mic } from 'lucide-react';
import { useLanguage } from '../utils/i18n';

export const CameraHUD = ({
  exerciseName,
  reps,
  invalidReps = 0,
  targetReps = 12,
  formScore = 95,
  statusLabel = "EXCELLENT",
  instruction = "Keep your knees aligned",
  warning = null,
  confidence = 94,
  isPaused,
  isFullscreen,
  isVoiceOn,
  lastBadRep = null,
  onReplayBadRep,
  isAssistantListening = false,
  onToggleAssistant,
  speechBubble = null,
  onTogglePause,
  onStop,
  onEndTaskClick,
  onToggleFullscreen,
  onToggleVoice
}) => {
  const { t, td } = useLanguage();

  // Score styling logic
  const scoreColor = formScore >= 88 ? 'text-emerald-400' : formScore >= 70 ? 'text-amber-400' : 'text-rose-400';
  const statusBg = formScore >= 88 ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : formScore >= 70 ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

  return (
    <div className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between p-4 md:p-6 text-white font-sans">
      {/* Top Bar HUD */}
      <div className="flex items-start justify-between gap-4 pointer-events-auto">
        {/* Exercise & Rep Counter */}
        <div className="glass-card rounded-2xl p-4 border border-slate-700/60 shadow-xl flex items-center gap-5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-cyan-400 tracking-wide uppercase">{td(exerciseName)}</h2>
              <span className="text-[10px] font-bold bg-cyan-950 text-cyan-300 border border-cyan-800 px-2 py-0.5 rounded">
                {t('ai_pose_badge')}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">{t('mediapipe_active')}</p>
          </div>

          <div className="h-10 w-px bg-slate-700"></div>

          {/* Valid & Invalid Rep Indicators */}
          <div className="flex items-center gap-4">
            <div className="text-center">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">{t('valid_reps')}</span>
              <div className="text-2xl font-black text-white">
                <span className="text-emerald-400">{reps}</span> <span className="text-slate-500 text-xs">/ {targetReps}</span>
              </div>
            </div>

            <div className="h-8 w-px bg-slate-700"></div>

            <div className="text-center">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-400">{t('invalid_reps')}</span>
              <div className="text-2xl font-black text-rose-400">
                {invalidReps}
              </div>
            </div>
          </div>

          {/* Replay Bad Rep Quick Button */}
          {lastBadRep && (
            <div className="h-10 flex items-center pl-2 border-l border-slate-700">
              <button
                onClick={() => onReplayBadRep && onReplayBadRep(lastBadRep)}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-lg flex items-center gap-1.5 transition active:scale-95 border border-rose-400/40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>🔄 {t('replay_bad_rep_btn')}{lastBadRep.repNumber}</span>
              </button>
            </div>
          )}
        </div>

        {/* Form Score Card */}
        <div className="glass-card rounded-2xl p-4 border border-slate-700/60 shadow-xl text-center min-w-[130px]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{t('form_score')}</span>
          <div className={`text-3xl font-black ${scoreColor}`}>
            {formScore}
          </div>
          <span className={`inline-block mt-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${statusBg}`}>
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Center Stack: Dynamic Instruction Banner & Speech Conversation Toast */}
      <div className="self-center flex flex-col items-center gap-3">
        {/* Dynamic Speech Conversation Toast Bubble */}
        {speechBubble && (
          <div className="glass-card bg-slate-900/95 border border-cyan-500/60 p-3.5 rounded-2xl shadow-2xl max-w-md text-xs space-y-1.5 animate-bounce pointer-events-auto">
            <div className="flex items-center gap-1.5 text-cyan-300 font-bold">
              <Mic className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t('you_label')}: "{speechBubble.userText}"</span>
            </div>
            <div className="flex items-start gap-1.5 text-slate-100 font-semibold pt-1 border-t border-slate-800">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <span>{t('fittrack_ai_label')}: "{speechBubble.aiText}"</span>
            </div>
          </div>
        )}

        {/* Dynamic Form Instruction Banner */}
        <div className={`glass-card rounded-2xl px-6 py-3 border shadow-2xl flex items-center gap-3 animate-pulse ${
          formScore < 75 || warning ? 'bg-rose-950/80 border-rose-500/80 text-rose-200' : 'border-cyan-500/40 text-slate-100'
        }`}>
          {formScore < 75 || warning ? (
            <Octagon className="w-5 h-5 text-rose-400 fill-rose-500/20" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-cyan-400" />
          )}
          <div className="flex flex-col">
            {warning && <span className="text-[10px] font-bold text-rose-400 uppercase tracking-widest">⚠️ {warning}</span>}
            <span className="text-sm font-extrabold tracking-wide">
              {instruction}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Bar Controls & Confidence */}
      <div className="flex items-end justify-between gap-4 pointer-events-auto">
        {/* Confidence Indicator */}
        <div className="glass-card px-3.5 py-2 rounded-xl border border-slate-700/60 text-xs font-semibold text-slate-300 flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
          <span>{t('confidence')}: <strong className="text-cyan-300">{confidence}%</strong></span>
        </div>

        {/* Control Buttons */}
        <div className="glass-card p-2 rounded-2xl border border-slate-700/60 shadow-2xl flex items-center gap-2">
          {/* AI Natural Voice Assistant Mic Button */}
          <button
            onClick={onToggleAssistant}
            className={`px-3 py-2.5 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
              isAssistantListening
                ? 'bg-rose-600 text-white shadow-lg shadow-rose-600/40 border border-rose-400 animate-pulse'
                : 'bg-slate-800 text-slate-300 hover:text-white border border-slate-700'
            }`}
            title={t('ai_voice_conv_title')}
          >
            <Mic className={`w-4 h-4 ${isAssistantListening ? 'text-white' : 'text-cyan-400'}`} />
            <span className="hidden sm:inline">{isAssistantListening ? t('listening') : t('ai_voice')}</span>
          </button>

          {/* END TASK BUTTON */}
          <button
            onClick={onEndTaskClick}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-lg shadow-rose-600/30 transition flex items-center gap-1.5 border border-rose-400/40"
            title={t('end_task')}
          >
            <Octagon className="w-4 h-4 fill-white text-rose-600" />
            <span>🛑 {t('end_task')}</span>
          </button>

          <button
            onClick={onToggleVoice}
            className={`p-3 rounded-xl transition ${isVoiceOn ? 'bg-cyan-600/30 text-cyan-400 border border-cyan-500/50' : 'bg-slate-800 text-slate-400 hover:text-white'}`}
            title={t('toggle_voice_coach')}
          >
            {isVoiceOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>

          <button
            onClick={onTogglePause}
            className="p-3 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500/30 transition"
            title={isPaused ? t('resume') : t('pause')}
          >
            {isPaused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
          </button>

          <button
            onClick={onStop}
            className="p-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
            title={t('stop_camera')}
          >
            <Square className="w-5 h-5" />
          </button>

          <button
            onClick={onToggleFullscreen}
            className="p-3 rounded-xl bg-slate-800 text-cyan-400 hover:bg-slate-700 border border-slate-700 transition flex items-center gap-1.5 font-bold text-xs"
            title={isFullscreen ? t('exit_fullscreen') : t('expand_camera')}
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
            <span className="hidden sm:inline">{isFullscreen ? t('exit_fullscreen') : t('expand_camera')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

