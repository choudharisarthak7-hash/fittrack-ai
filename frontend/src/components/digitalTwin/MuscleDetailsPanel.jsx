import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Camera, Clock, Dumbbell, Info, Target } from 'lucide-react';
import { ALL_SUPPORTED_EXERCISES } from '../../utils/exerciseRegistry';

const AI_SET = new Set(ALL_SUPPORTED_EXERCISES.map((e) => e.toLowerCase()));

function formatDateShort(iso) {
  if (!iso) return 'Not trained yet';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(iso).slice(0, 10);
  }
}

export const MuscleDetailsPanel = ({ muscleSummary, muscleDetail, loadingDetail, windowDays }) => {
  const navigate = useNavigate();

  if (!muscleSummary) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Target className="w-8 h-8 text-cyan-400/70 mb-2" />
        <p className="text-sm font-semibold text-slate-200">Select a Muscle Group</p>
        <p className="text-xs text-slate-400 mt-1 max-w-xs">
          Click directly on the 3D human body or choose any of the 12 muscle chips below to inspect related exercises and real workout history.
        </p>
      </div>
    );
  }

  const primaryExercises = muscleSummary.primary_exercises || [];
  const secondaryExercises = muscleSummary.secondary_exercises || [];
  const history = muscleDetail?.id === muscleSummary.id ? muscleDetail.history || [] : [];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-extrabold text-white tracking-tight">{muscleSummary.name}</h3>
            <span className="text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
              {muscleSummary.region}
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">{muscleSummary.description}</p>
        </div>
      </div>

      <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-slate-900/70 border border-slate-700/60 text-[11px] text-slate-400">
        <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
        <span>
          Surface zone highlight on a single-mesh human model. Counts reflect logged workouts ({windowDays}d), not measured muscle mass.
        </span>
      </div>

      {/* Real Logged Stats */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-slate-900/65 border border-slate-800/80 p-3">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Sessions ({windowDays}d)</div>
          <div className="text-xl font-extrabold text-white mt-0.5">{muscleSummary.sessions_count}</div>
        </div>
        <div className="rounded-xl bg-slate-900/65 border border-slate-800/80 p-3">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Valid Reps</div>
          <div className="text-xl font-extrabold text-cyan-300 mt-0.5">{muscleSummary.valid_reps}</div>
        </div>
        <div className="rounded-xl bg-slate-900/65 border border-slate-800/80 p-3">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Avg Form Score</div>
          <div className="text-xl font-extrabold text-emerald-300 mt-0.5">
            {muscleSummary.avg_form_score !== null && muscleSummary.avg_form_score !== undefined
              ? `${muscleSummary.avg_form_score}%`
              : '—'}
          </div>
        </div>
        <div className="rounded-xl bg-slate-900/65 border border-slate-800/80 p-3">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Last Trained</div>
          <div className="text-xs font-bold text-slate-200 mt-1.5 leading-tight">
            {formatDateShort(muscleSummary.last_trained_at)}
          </div>
        </div>
      </div>

      {/* Primary Exercises */}
      <div>
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2">
          <Dumbbell className="w-3.5 h-3.5 text-cyan-400" />
          Primary Exercises
        </div>
        {primaryExercises.length === 0 ? (
          <p className="text-xs text-slate-500">No primary catalog exercises mapped.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {primaryExercises.map((ex) => {
              const hasAI = AI_SET.has(ex.toLowerCase());
              return (
                <button
                  key={ex}
                  type="button"
                  onClick={() => hasAI && navigate(`/ai-trainer?exercise=${encodeURIComponent(ex)}`)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                    hasAI
                      ? 'bg-cyan-500/10 border-cyan-500/35 text-cyan-200 hover:bg-cyan-500/20'
                      : 'bg-slate-900/70 border-slate-700/70 text-slate-300 cursor-default'
                  }`}
                  title={hasAI ? `Launch ${ex} in AI Camera Trainer` : `${ex} (Catalog exercise)`}
                >
                  <span>{ex}</span>
                  {hasAI && <Camera className="w-3 h-3 text-cyan-400" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Secondary Exercises */}
      {secondaryExercises.length > 0 && (
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            Secondary / Supporting
          </div>
          <div className="flex flex-wrap gap-1.5">
            {secondaryExercises.slice(0, 8).map((ex) => {
              const hasAI = AI_SET.has(ex.toLowerCase());
              return (
                <button
                  key={ex}
                  type="button"
                  onClick={() => hasAI && navigate(`/ai-trainer?exercise=${encodeURIComponent(ex)}`)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium border transition ${
                    hasAI
                      ? 'bg-slate-900/75 border-slate-700 text-slate-200 hover:border-cyan-500/45'
                      : 'bg-slate-900/40 border-slate-800 text-slate-400 cursor-default'
                  }`}
                >
                  {ex}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Real Workout History */}
      <div>
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-2">
          <Clock className="w-3.5 h-3.5 text-cyan-400" />
          Recent Logged History
        </div>
        {loadingDetail ? (
          <div className="text-xs text-slate-400 py-3 flex items-center gap-2">
            <span className="w-3.5 h-3.5 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
            Loading history...
          </div>
        ) : history.length === 0 ? (
          <div className="rounded-xl bg-slate-900/50 border border-dashed border-slate-700/70 p-3 text-center">
            <Activity className="w-4 h-4 text-slate-500 mx-auto mb-1" />
            <p className="text-xs text-slate-400">No workouts targeting {muscleSummary.name.toLowerCase()} in the last {windowDays} days.</p>
          </div>
        ) : (
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {history.slice(0, 10).map((item, idx) => (
              <div
                key={`${item.workout_id}-${item.exercise}-${item.role}-${idx}`}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/65 border border-slate-800/80"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-100 truncate">{item.exercise}</span>
                    <span
                      className={`text-[9px] uppercase px-1.5 py-0.5 rounded font-bold ${
                        item.role === 'primary'
                          ? 'bg-cyan-500/15 text-cyan-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {item.role}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5">{formatDateShort(item.recorded_at)}</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-bold text-emerald-300">{item.valid_reps} valid</div>
                  {item.invalid_reps > 0 && (
                    <div className="text-[10px] text-rose-300">{item.invalid_reps} invalid</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
