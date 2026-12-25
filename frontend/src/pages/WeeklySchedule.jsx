import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import {
  Calendar,
  Camera,
  Dumbbell,
  RefreshCw,
  Sparkles,
  Coffee,
  CheckCircle2,
  Circle,
  Box,
  Utensils,
  Calculator,
  TrendingUp,
  History,
} from 'lucide-react';
import { ErrorBanner, LoadingState } from '../components/ui/StateViews';

export const WeeklySchedule = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [program, setProgram] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [togglingDate, setTogglingDate] = useState('');

  const loadSchedule = useCallback(async () => {
    setError('');
    try {
      setLoading(true);
      const [progRes, histRes] = await Promise.all([
        axios.get('/api/workouts/program/personalized'),
        axios.get('/api/workouts/history?days=14').catch(() => ({ data: { sessions: [] } })),
      ]);
      setProgram(progRes.data?.program || null);
      setHistory((histRes.data?.sessions || []).slice(0, 5));
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load weekly schedule.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchedule();
  }, [user?.fitness_goal, user?.available_equipment, user?.fitness_experience, user?.workout_duration_min, loadSchedule]);

  const toggleDayCompletion = async (entry) => {
    if (!program || !entry.date) return;
    setTogglingDate(entry.date);
    setError('');
    try {
      await axios.post('/api/workouts/schedule/complete', {
        date: entry.date,
        day_of_week: entry.day,
        workout_plan_id: program.id,
        workout_focus: entry.focus || '',
        completed: !entry.completed,
      });
      await loadSchedule();
      refreshUser?.();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to update completion status.');
    } finally {
      setTogglingDate('');
    }
  };

  if (loading || !program) {
    return <LoadingState label="Building your personalized weekly schedule..." />;
  }

  const exMap = {};
  (program.exercises || []).forEach((e) => {
    exMap[e.name.toLowerCase()] = e;
  });

  const schedule = program.weekly_schedule || [];
  const activeDays = schedule.filter((d) => (d.exercises || []).length > 0).length;
  const completedDays = schedule.filter((d) => d.completed && (d.exercises || []).length > 0).length;
  const pMeta = program.personalization || {};

  return (
    <div className="space-y-6 pb-12 ft-fade-in">
      {/* Header Banner */}
      <div className="ft-card p-6 md:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-3 py-1 rounded-full border border-teal-200 dark:border-teal-800/60">
              {program.goal}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800/60 px-3 py-1 rounded-full">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Today ({program.today_day}): {program.today_focus}
            </span>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-3 py-1 rounded-full">
              {completedDays} / {activeDays} days done
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-navy-900 dark:text-white flex items-center gap-2.5">
            <Calendar className="w-7 h-7 text-teal-500" />
            <span>Weekly Workout Schedule</span>
          </h1>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400">
            <strong className="text-navy-900 dark:text-slate-200">{program.name}</strong> · {program.duration} · {program.equipment} · {program.difficulty}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate('/workouts')}
            className="ft-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Dumbbell className="w-3.5 h-3.5 text-teal-500" />
            <span>Customize Plan</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/diet')}
            className="ft-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Utensils className="w-3.5 h-3.5 text-purple-500" />
            <span>Diet Planner</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/nutrition-calculator')}
            className="ft-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Calculator className="w-3.5 h-3.5 text-amber-500" />
            <span>Nutrition Calc</span>
          </button>
          <button
            type="button"
            onClick={loadSchedule}
            className="ft-btn-secondary p-2"
            title="Refresh Schedule"
            aria-label="Refresh Schedule"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadSchedule} />

      {/* Progress-Based Adaptation Insights */}
      {pMeta.adjustment_reason && (
        <div
          className={`p-4 rounded-2xl border flex items-start gap-3 text-xs ${
            pMeta.deload_recommended
              ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-700/60 text-amber-900 dark:text-amber-200'
              : 'bg-teal-50 dark:bg-teal-950/35 border-teal-200 dark:border-teal-800/60 text-teal-900 dark:text-teal-200'
          }`}
        >
          <TrendingUp className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="font-bold">Performance-Based Plan Adjustment</p>
            <p className="opacity-90">{pMeta.adjustment_reason}</p>
            {(program.recommendations || []).slice(1).map((r, i) => (
              <p key={i} className="opacity-85">• {r}</p>
            ))}
          </div>
        </div>
      )}

      {/* 7-Day Schedule Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {schedule.map((entry) => {
          const isToday = entry.is_today || entry.day.toLowerCase() === (program.today_day || '').toLowerCase();
          const dayExerciseNames = entry.exercises || [];
          const isRest = dayExerciseNames.length === 0;
          const aiExercises = dayExerciseNames
            .map((name) => exMap[name.toLowerCase()])
            .filter((e) => e && e.ai_supported);
          const firstAi = aiExercises[0];

          return (
            <div
              key={entry.day}
              className={`ft-card p-5 flex flex-col justify-between space-y-4 transition ${
                entry.completed
                  ? 'border-emerald-400/70 dark:border-emerald-600/70 bg-emerald-50/30 dark:bg-emerald-950/15'
                  : isToday
                  ? 'ring-2 ring-teal-500/60 border-teal-500'
                  : ''
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-black text-navy-900 dark:text-white leading-tight">{entry.day}</h2>
                    {entry.date && (
                      <span className="text-[10px] font-semibold text-slate-400">{entry.date}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {entry.completed ? (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                        DONE
                      </span>
                    ) : isToday ? (
                      <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-teal-500 text-navy-950">
                        TODAY
                      </span>
                    ) : isRest ? (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                        REST
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {dayExerciseNames.length} Ex
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-sm font-extrabold text-teal-600 dark:text-teal-400">{entry.focus}</div>

                {isRest ? (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 text-xs text-slate-500 dark:text-slate-400 flex items-start gap-2.5">
                    <Coffee className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>Scheduled rest &amp; recovery day. Hydrate, stretch lightly, and prioritize sleep.</span>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {dayExerciseNames.map((exName) => {
                      const detail = exMap[exName.toLowerCase()];
                      return (
                        <li
                          key={exName}
                          className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => navigate(`/exercise-3d?exercise=${encodeURIComponent(exName)}`)}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left hover:text-teal-600 dark:hover:text-teal-400 transition"
                            title={`Open 3D demonstration for ${exName}`}
                          >
                            <Box className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                            <span className="font-bold text-navy-900 dark:text-slate-100 truncate">{exName}</span>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {detail && (
                              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                {detail.sets}×{detail.reps === 1 ? 'Hold' : detail.reps}
                              </span>
                            )}
                            {detail?.ai_supported && (
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `/ai-trainer?workout=${encodeURIComponent(program.name)}&workoutId=${encodeURIComponent(
                                      program.id
                                    )}&exercise=${encodeURIComponent(detail.ai_exercise_key || exName)}&reps=${detail.reps || 12}&sets=${detail.sets || 3}`
                                  )
                                }
                                title={`Launch AI Camera for ${exName}`}
                                aria-label={`Launch AI Camera for ${exName}`}
                                className="p-1 rounded-lg bg-teal-500/15 hover:bg-teal-500/30 text-teal-600 dark:text-teal-300 transition"
                              >
                                <Camera className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {!isRest && firstAi && (
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/ai-trainer?workout=${encodeURIComponent(program.name)}&workoutId=${encodeURIComponent(
                          program.id
                        )}&exercise=${encodeURIComponent(firstAi.ai_exercise_key || firstAi.name)}&reps=${firstAi.reps || 12}&sets=${firstAi.sets || 3}`
                      )
                    }
                    className="ft-btn-primary w-full py-2 text-xs inline-flex items-center justify-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Start AI Session</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Recent Workout History Strip */}
      {history.length > 0 && (
        <div className="ft-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-navy-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-purple-500" />
              <span>Recent Workout Reports (14 Days)</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('/rep-replay')}
              className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline"
            >
              Open Rep Replay →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {history.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => navigate(`/rep-replay/${s.id}`)}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/50 text-left hover:border-teal-500/60 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-navy-900 dark:text-white truncate">{s.workout_name}</span>
                  <span className="text-[11px] font-bold text-teal-600 dark:text-teal-400">{Math.round(s.avg_form_score)}%</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {s.total_reps} reps · {s.calories_burned} kcal · {Math.round((s.duration_seconds || 0) / 60)}m
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
