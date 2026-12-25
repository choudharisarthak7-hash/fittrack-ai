import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Flame, Footprints, Watch, Clock } from 'lucide-react';
import { useWearable } from '../context/WearableContext';

function formatWatchDur(sec) {
  if (sec === null || sec === undefined) return '--:--';
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Isolated Smartwatch Overlay Widget for AICameraWorkout.
 * Subscribes independently to WearableContext so heart-rate / step updates NEVER trigger
 * camera stream restarts, MediaPipe reloads, or rep-counter re-renders.
 */
export const WearableCameraWidget = ({ exerciseName, isPaused, cameraState, completedWorkoutId, elapsedSeconds }) => {
  const wearable = useWearable();
  const startedForExerciseRef = useRef(false);
  const completedRef = useRef(false);

  const snapshot = wearable?.snapshot;
  const hasDevice = Boolean(snapshot?.device);
  const status = snapshot?.status || 'disconnected';

  // Auto-start monitoring only if user already connected a compatible wearable
  useEffect(() => {
    if (!wearable || !hasDevice) return;
    if (!startedForExerciseRef.current && status === 'connected') {
      startedForExerciseRef.current = true;
      wearable.startMonitoring({ exerciseName }).catch(() => {});
    }
  }, [wearable, hasDevice, status, exerciseName]);

  // Pause / resume in sync with workout without blocking MediaPipe
  useEffect(() => {
    if (!wearable || !hasDevice) return;
    if (isPaused && status === 'monitoring') {
      wearable.pauseMonitoring().catch(() => {});
    } else if (!isPaused && status === 'paused') {
      wearable.resumeMonitoring().catch(() => {});
    }
  }, [wearable, hasDevice, isPaused, status]);

  // Finalize wearable session when workout completes & attach WorkoutHistory ID
  useEffect(() => {
    if (!wearable || !hasDevice || completedRef.current) return;
    if (cameraState === 'WORKOUT_COMPLETED' || completedWorkoutId) {
      completedRef.current = true;
      wearable
        .stopMonitoring({
          workoutHistoryId: completedWorkoutId || null,
          durationSeconds: elapsedSeconds || null,
        })
        .catch(() => {});
    }
  }, [wearable, hasDevice, cameraState, completedWorkoutId, elapsedSeconds]);

  if (!wearable) return null;

  const metrics = snapshot?.metrics || {};
  const zone = metrics.heart_rate_zone;

  if (!hasDevice || status === 'disconnected') {
    return (
      <div className="pointer-events-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/80 border border-slate-700/70 backdrop-blur-md text-[11px] text-slate-300 shadow-lg">
        <Watch className="w-3.5 h-3.5 text-slate-400" />
        <span>No wearable connected</span>
        <Link to="/smartwatches" className="text-cyan-400 hover:text-cyan-300 font-bold underline">
          Connect Watch
        </Link>
      </div>
    );
  }

  const badgeColor =
    status === 'monitoring'
      ? 'text-emerald-300 bg-emerald-500/20 border-emerald-500/40'
      : status === 'paused'
      ? 'text-amber-300 bg-amber-500/20 border-amber-500/40'
      : 'text-cyan-300 bg-cyan-500/20 border-cyan-500/40';

  return (
    <div className="pointer-events-auto glass-card rounded-2xl px-3.5 py-2.5 border border-slate-700/70 bg-slate-950/85 backdrop-blur-md shadow-2xl space-y-2 max-w-xs">
      <div className="flex items-center justify-between gap-2 text-[10px]">
        <span className="font-extrabold text-white flex items-center gap-1.5 truncate">
          <Watch className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="truncate">
            {snapshot.device?.brand} {snapshot.device?.model}
          </span>
        </span>
        <span className={`px-2 py-0.5 rounded-full font-extrabold uppercase border ${badgeColor}`}>{status}</span>
      </div>

      <div className="grid grid-cols-4 gap-2 text-center">
        <div className="bg-slate-900/90 rounded-xl py-1.5 px-1 border border-slate-800">
          <div className="text-[9px] text-slate-400 font-bold flex items-center justify-center gap-0.5">
            <Heart className="w-2.5 h-2.5 text-rose-400" /> BPM
          </div>
          <div className="text-sm font-black text-rose-300">
            {metrics.heart_rate_bpm !== null ? metrics.heart_rate_bpm : 'N/A'}
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-xl py-1.5 px-1 border border-slate-800">
          <div className="text-[9px] text-slate-400 font-bold flex items-center justify-center gap-0.5">
            <Flame className="w-2.5 h-2.5 text-amber-400" /> KCAL
          </div>
          <div className="text-xs font-black text-amber-300">
            {metrics.active_calories_kcal !== null ? metrics.active_calories_kcal : 'N/A'}
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-xl py-1.5 px-1 border border-slate-800">
          <div className="text-[9px] text-slate-400 font-bold flex items-center justify-center gap-0.5">
            <Footprints className="w-2.5 h-2.5 text-emerald-400" /> STEPS
          </div>
          <div className="text-xs font-black text-emerald-300">
            {metrics.steps !== null ? metrics.steps : 'N/A'}
          </div>
        </div>

        <div className="bg-slate-900/90 rounded-xl py-1.5 px-1 border border-slate-800">
          <div className="text-[9px] text-slate-400 font-bold flex items-center justify-center gap-0.5">
            <Clock className="w-2.5 h-2.5 text-cyan-400" /> TIME
          </div>
          <div className="text-xs font-black text-cyan-200">{formatWatchDur(metrics.workout_duration_sec)}</div>
        </div>
      </div>

      {zone && (
        <div className="text-[10px] font-bold text-cyan-300 bg-cyan-950/60 border border-cyan-800/60 rounded-lg px-2 py-1 text-center">
          {zone.label} • {zone.pct_max}% Est. Max HR
        </div>
      )}
    </div>
  );
};
