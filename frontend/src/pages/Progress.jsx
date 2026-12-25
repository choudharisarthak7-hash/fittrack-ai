import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  TrendingUp,
  Flame,
  Utensils,
  Activity,
  Droplets,
  Scale,
  Award,
  RefreshCw,
  Target,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ComposedChart,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

import { useChartTheme } from '../utils/chartTheme';

const MACRO_COLORS = ['#14B8A6', '#8B5CF6', '#F59E0B'];

export const Progress = () => {
  const chartTheme = useChartTheme();
  const CUSTOM_TOOLTIP_STYLE = chartTheme.tooltipStyle;
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState(null);
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(true);
  const [targetWeightDraft, setTargetWeightDraft] = useState('');
  const [savingTarget, setSavingTarget] = useState(false);
  const [targetMsg, setTargetMsg] = useState('');

  const loadAnalytics = async (rangeDays = days) => {
    try {
      setLoading(true);
      const [sumRes, histRes] = await Promise.all([
        axios.get('/api/progress/summary', { params: { days: rangeDays } }),
        axios.get('/api/diet/history', { params: { days: rangeDays } }),
      ]);
      setSummary(sumRes.data);
      setHistory(histRes.data);
    } catch (err) {
      console.error('Failed to load progress analytics', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics(days);
  }, [days]);

  if (loading && !summary) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-9 h-9 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const weeklyWorkoutSeries = summary?.weekly_progress || [];
  const dailySeries = history?.daily_series || [];
  const weightSeries = history?.weight_series || [];
  const recentWorkouts = summary?.recent_workouts || [];
  const nut = summary?.nutrition_summary || {};

  // Derived real KPI metrics from live DB records
  const totalWeeklyReps = weeklyWorkoutSeries.reduce((s, d) => s + (d.reps || 0), 0);
  const totalWeeklyBurned = weeklyWorkoutSeries.reduce((s, d) => s + (d.calories || 0), 0);
  const avgFormScore = recentWorkouts.length
    ? Math.round(recentWorkouts.reduce((s, w) => s + (w.avg_form_score || 0), 0) / recentWorkouts.length)
    : 0;

  const avgConsistency = dailySeries.length
    ? Math.round(dailySeries.reduce((s, d) => s + (d.consistency_pct || 0), 0) / dailySeries.length)
    : 0;

  const totalP = dailySeries.reduce((s, d) => s + (d.protein_g || 0), 0);
  const totalC = dailySeries.reduce((s, d) => s + (d.carbs_g || 0), 0);
  const totalF = dailySeries.reduce((s, d) => s + (d.fats_g || 0), 0);
  const hasMacros = totalP + totalC + totalF > 0;

  const macroDonutData = hasMacros
    ? [
        { name: 'Protein (kcal)', value: Math.round(totalP * 4) },
        { name: 'Carbs (kcal)', value: Math.round(totalC * 4) },
        { name: 'Fats (kcal)', value: Math.round(totalF * 9) },
      ]
    : [];

  const formTrendData = [...recentWorkouts]
    .reverse()
    .map((w, idx) => ({
      session: `#${idx + 1}`,
      name: w.workout_name,
      form_score: Math.round(w.avg_form_score || 0),
      reps: w.total_reps || 0,
    }));

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/40 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cyan-300 bg-cyan-950/80 px-3 py-1 rounded-full border border-cyan-800">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Live Performance Analytics
            </span>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-800/70">
              Goal: {nut.goal || summary?.user?.fitness_goal}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-white">Progress &amp; Insights Dashboard</h1>
          <p className="text-xs md:text-sm text-slate-400">
            Interactive charts powered by your real workout sessions, AI posture scores, nutrition intake, hydration, and weight logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
            {[
              { label: '7D', val: 7 },
              { label: '14D', val: 14 },
              { label: '30D', val: 30 },
            ].map((opt) => (
              <button
                key={opt.val}
                onClick={() => setDays(opt.val)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                  days === opt.val
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => loadAnalytics(days)}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 transition"
            title="Refresh Analytics"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPI Highlight Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-5 border border-slate-800 bg-gradient-to-br from-slate-900 to-cyan-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">7-Day Rep Volume</span>
            <Activity className="w-5 h-5 text-cyan-400" />
          </div>
          <div className="text-3xl font-black text-white mt-2">{totalWeeklyReps}</div>
          <p className="text-xs text-cyan-300 font-semibold mt-1">
            {summary?.workouts_this_week || 0} / {summary?.planned_active_days || 6} sessions completed
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 border border-slate-800 bg-gradient-to-br from-slate-900 to-emerald-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Avg AI Form Score</span>
            <Award className="w-5 h-5 text-emerald-400" />
          </div>
          <div className="text-3xl font-black text-emerald-400 mt-2">
            {recentWorkouts.length ? `${avgFormScore}%` : '—'}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Across {recentWorkouts.length} logged AI session{recentWorkouts.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 border border-slate-800 bg-gradient-to-br from-slate-900 to-orange-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">7-Day Active Burn</span>
            <Flame className="w-5 h-5 text-orange-400" />
          </div>
          <div className="text-3xl font-black text-orange-400 mt-2">{totalWeeklyBurned} kcal</div>
          <p className="text-xs text-slate-400 mt-1">
            Today intake: <strong className="text-white">{nut.calories_consumed || 0}</strong> / {nut.daily_calorie_target || 2200} kcal
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 border border-slate-800 bg-gradient-to-br from-slate-900 to-purple-950/20">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Meal Plan Adherence</span>
            <Target className="w-5 h-5 text-purple-400" />
          </div>
          <div className="text-3xl font-black text-purple-400 mt-2">{avgConsistency}%</div>
          <p className="text-xs text-slate-400 mt-1">
            Water today: <strong className="text-blue-300">{nut.water_ml || 0}</strong> / {nut.water_target_ml || 3000} ml
          </p>
        </div>
      </div>

      {/* Charts Row 1: Rep & Burn Area Chart + Macro Energy Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base md:text-lg font-extrabold text-white flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-cyan-400" />
                <span>7-Day Reps &amp; Active Calorie Burn</span>
              </h2>
              <p className="text-xs text-slate-400">Daily repetition volume and workout energy expenditure</p>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklyWorkoutSeries}>
                <defs>
                  <linearGradient id="gradReps" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="gradBurn" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="day" stroke={chartTheme.axis} fontSize={12} tickLine={false} />
                <YAxis stroke={chartTheme.axis} fontSize={12} tickLine={false} />
                <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="reps"
                  name="Valid Reps"
                  stroke="#06b6d4"
                  strokeWidth={3}
                  fill="url(#gradReps)"
                />
                <Area
                  type="monotone"
                  dataKey="calories"
                  name="Calories Burned (kcal)"
                  stroke="#f97316"
                  strokeWidth={2.5}
                  fill="url(#gradBurn)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Macro Energy Split Donut */}
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4 flex flex-col justify-between">
          <div>
            <h2 className="text-base md:text-lg font-extrabold text-white flex items-center gap-2">
              <Utensils className="w-5 h-5 text-emerald-400" />
              <span>{hasMacros ? `${days}-Day Macro Energy Split` : 'Target Macro Split'}</span>
            </h2>
            <p className="text-xs text-slate-400">
              {hasMacros ? 'Caloric contribution from logged meals' : 'Log meals in Diet Plan to view consumed macro ratio'}
            </p>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {hasMacros ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={macroDonutData}
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {macroDonutData.map((entry, idx) => (
                      <Cell key={entry.name} fill={MACRO_COLORS[idx % MACRO_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center px-4 text-xs text-slate-400">
                No meal macro logs recorded in this {days}-day window yet. Log meals via Diet Planner, Food Camera, or Nutrition Calculator.
              </div>
            )}
          </div>

          {hasMacros && (
            <div className="grid grid-cols-3 gap-2 text-center text-xs pt-2 border-t border-slate-800">
              <div>
                <div className="text-[10px] text-slate-400 font-bold">PROTEIN</div>
                <div className="font-black text-emerald-400">{Math.round(totalP)}g</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-bold">CARBS</div>
                <div className="font-black text-cyan-400">{Math.round(totalC)}g</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400 font-bold">FATS</div>
                <div className="font-black text-purple-400">{Math.round(totalF)}g</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2: Calorie Balance Composed Chart + Macronutrient Wave */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <div>
            <h2 className="text-base md:text-lg font-extrabold text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-400" />
              <span>Calorie Intake vs Burn &amp; Net Balance ({days}D)</span>
            </h2>
            <p className="text-xs text-slate-400">Daily consumed calories compared against active expenditure</p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="label" stroke={chartTheme.axis} fontSize={11} />
                <YAxis stroke={chartTheme.axis} fontSize={11} />
                <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="calories_consumed" name="Consumed (kcal)" fill="#06b6d4" radius={[5, 5, 0, 0]} />
                <Bar dataKey="calories_burned" name="Burned (kcal)" fill="#f97316" radius={[5, 5, 0, 0]} />
                <Line
                  type="monotone"
                  dataKey="calorie_balance"
                  name="Net Balance"
                  stroke="#a855f7"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <div>
            <h2 className="text-base md:text-lg font-extrabold text-white flex items-center gap-2">
              <Utensils className="w-5 h-5 text-emerald-400" />
              <span>Macronutrient Intake Trend ({days}D)</span>
            </h2>
            <p className="text-xs text-slate-400">Protein, carbohydrates, and healthy fats logged in grams</p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries}>
                <defs>
                  <linearGradient id="gradPro" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradCarb" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="label" stroke={chartTheme.axis} fontSize={11} />
                <YAxis stroke={chartTheme.axis} fontSize={11} />
                <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area type="monotone" dataKey="protein_g" name="Protein (g)" stroke="#10b981" strokeWidth={2.5} fill="url(#gradPro)" />
                <Area type="monotone" dataKey="carbs_g" name="Carbs (g)" stroke="#0ea5e9" strokeWidth={2} fill="url(#gradCarb)" />
                <Area type="monotone" dataKey="fats_g" name="Fats (g)" stroke="#c084fc" strokeWidth={2} fillOpacity={0.1} fill="#c084fc" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 3: AI Posture Form Score, Hydration & Weight Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-emerald-400" />
              <span>AI Form Score Progression</span>
            </h2>
            <p className="text-xs text-slate-400">MediaPipe posture accuracy across recent workouts</p>
          </div>

          {formTrendData.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400 bg-slate-900/50 rounded-2xl border border-slate-800 p-4 text-center">
              Complete an AI Camera workout to plot your posture accuracy curve.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={formTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                  <XAxis dataKey="session" stroke={chartTheme.axis} fontSize={11} />
                  <YAxis stroke={chartTheme.axis} fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
                  <Line
                    type="monotone"
                    dataKey="form_score"
                    name="Form Score %"
                    stroke="#10b981"
                    strokeWidth={3}
                    dot={{ r: 4, fill: '#10b981' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              <Droplets className="w-5 h-5 text-blue-400" />
              <span>Hydration &amp; Adherence ({days}D)</span>
            </h2>
            <p className="text-xs text-slate-400">Daily water intake (ml) &amp; meal completion %</p>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="label" stroke={chartTheme.axis} fontSize={11} />
                <YAxis yAxisId="left" stroke={chartTheme.axis} fontSize={11} />
                <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={11} domain={[0, 100]} />
                <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar yAxisId="left" dataKey="water_ml" name="Water (ml)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar yAxisId="right" dataKey="consistency_pct" name="Meal % " fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          {(() => {
            const curW = Number(summary?.user?.weight || 0);
            const tgtW = Number(summary?.user?.target_weight || curW);
            const goal = String(summary?.user?.fitness_goal || nut.goal || '');
            const gainConflict = goal === 'Weight Gain' && tgtW > 0 && tgtW <= curW;
            const lossConflict = goal === 'Weight Loss' && tgtW > 0 && tgtW >= curW;
            const suggestedTarget = gainConflict ? Math.round(curW + 4) : (lossConflict ? Math.max(40, Math.round(curW - 4)) : tgtW);

            const saveTarget = async (nextVal) => {
              const num = Number(nextVal);
              if (!num || num < 30 || num > 250) return;
              setSavingTarget(true);
              setTargetMsg('');
              try {
                await axios.put('/api/user/profile', { target_weight: num });
                setTargetWeightDraft('');
                setTargetMsg(`Updated target weight to ${num} kg.`);
                await loadAnalytics(days);
              } catch {
                setTargetMsg('Could not update target weight.');
              } finally {
                setSavingTarget(false);
              }
            };

            return (
              <div className="space-y-2">
                <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Scale className="w-5 h-5 text-cyan-400" />
                  <span>Body Weight Trajectory (kg)</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Current: <strong className="text-white">{curW} kg</strong> → Target:{' '}
                  <strong className={gainConflict || lossConflict ? 'text-amber-400' : 'text-teal-400'}>
                    {tgtW} kg
                  </strong>
                  <span className="ml-2 text-[11px] text-slate-500">({goal || 'General Fitness'})</span>
                </p>

                {(gainConflict || lossConflict) && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-600/50 text-[11px] text-amber-800 dark:text-amber-200 space-y-2">
                    <p className="font-bold">
                      {gainConflict
                        ? `Target (${tgtW} kg) is not higher than current weight (${curW} kg) for your Weight Gain goal.`
                        : `Target (${tgtW} kg) is not lower than current weight (${curW} kg) for your Weight Loss goal.`}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={30}
                        max={250}
                        step="0.5"
                        placeholder={`e.g. ${suggestedTarget}`}
                        value={targetWeightDraft}
                        onChange={(e) => setTargetWeightDraft(e.target.value)}
                        className="ft-input w-24 px-2 py-1 text-xs font-bold"
                      />
                      <button
                        type="button"
                        disabled={savingTarget}
                        onClick={() => saveTarget(targetWeightDraft || suggestedTarget)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-navy-950 font-extrabold text-[11px] transition disabled:opacity-50"
                      >
                        {savingTarget ? 'Saving...' : `Set Target (${targetWeightDraft || suggestedTarget} kg)`}
                      </button>
                    </div>
                  </div>
                )}
                {targetMsg && <p className="text-[11px] text-emerald-500 font-semibold">{targetMsg}</p>}
              </div>
            );
          })()}

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weightSeries}>
                <defs>
                  <linearGradient id="gradWeight" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="label" stroke={chartTheme.axis} fontSize={11} />
                <YAxis stroke={chartTheme.axis} fontSize={11} domain={['auto', 'auto']} />
                <Tooltip contentStyle={CUSTOM_TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="weight_kg"
                  name="Weight (kg)"
                  stroke="#38bdf8"
                  strokeWidth={3}
                  fill="url(#gradWeight)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
