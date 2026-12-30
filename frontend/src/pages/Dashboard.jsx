import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useAlarms } from '../context/AlarmContext';
import { useWearable } from '../context/WearableContext';
import { useChartTheme } from '../utils/chartTheme';
import { ErrorBanner, LoadingState, ProvenanceBadge } from '../components/ui/StateViews';
import { DashboardGoalPicker } from '../components/DashboardGoalPicker';
import {
  Activity,
  Flame,
  Droplets,
  Moon,
  Heart,
  Wind,
  Footprints,
  Dumbbell,
  Utensils,
  AlarmClock,
  Camera,
  ScanLine,
  Calculator,
  Box,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Plus,
  Watch,
  Beef,
  RefreshCw,
  Battery,
  Smartphone,
  Bluetooth,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

const FITNESS_GOALS = [
  'Weight Loss',
  'Weight Gain',
  'Muscle Building',
  'General Fitness',
  'Yoga',
  'Sports Training',
];

export const Dashboard = () => {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const alarmCtx = useAlarms();
  const wearableCtx = useWearable();
  const chartTheme = useChartTheme();

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [switchingGoal, setSwitchingGoal] = useState(false);
  const [addingWater, setAddingWater] = useState(false);
  const [bleStatus, setBleStatus] = useState(null);

  const loadSummary = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [res, bleRes] = await Promise.all([
        axios.get('/api/progress/summary?days=7'),
        axios.get('/api/v1/transport/ble-gatt/status').catch(() => ({ data: null })),
      ]);
      setSummary(res.data);
      if (bleRes?.data) setBleStatus(bleRes.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load dashboard data.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [user?.fitness_goal, loadSummary]);

  // Silent periodic refresh so newly synced Android phone readings appear automatically
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadSummary(true);
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [loadSummary]);

  const handleGoalSwitch = async (nextGoal) => {
    if (!nextGoal || nextGoal === summary?.nutrition_summary?.goal) return;
    setSwitchingGoal(true);
    setError('');
    try {
      await axios.post('/api/workouts/goal/switch', { fitness_goal: nextGoal, sync_diet: true });
      await refreshUser?.();
      await loadSummary(true);
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not switch fitness goal.');
    } finally {
      setSwitchingGoal(false);
    }
  };

  const handleQuickWater = async (amountMl) => {
    setAddingWater(true);
    try {
      await axios.post('/api/progress/water', { amount_ml: amountMl });
      await loadSummary(true);
      await refreshUser?.();
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not log water.');
    } finally {
      setAddingWater(false);
    }
  };

  if (loading && !summary) {
    return <LoadingState label="Loading your live FitTrack AI dashboard..." />;
  }

  const nut = summary?.nutrition_summary || {};
  const health = summary?.health_snapshot || {};
  const wearableStatus = summary?.wearable_status || {};
  const upcomingWorkouts = summary?.upcoming_workouts || [];
  const upcomingReminders = summary?.upcoming_reminders || alarmCtx?.dashboard?.upcoming || [];
  const weekly = summary?.weekly_progress || [];
  const recs = summary?.ai_recommendations || [];

  // Prefer live wearable snapshot metrics if actively connected & emitting
  const liveHr = wearableCtx?.snapshot?.metrics?.heart_rate_bpm ?? null;
  const hrDisplay = liveHr ?? health?.heart_rate?.value;
  const hrProvenance = liveHr != null ? 'live' : health?.heart_rate?.provenance;

  const spo2Val = health?.spo2?.value;
  const sleepVal = health?.sleep?.value;
  const liveSteps = wearableCtx?.snapshot?.metrics?.steps ?? null;
  const stepsVal = liveSteps ?? health?.steps?.value;
  const stepsProv = liveSteps != null ? 'live' : health?.steps?.provenance;
  const totalSyncedCal = health?.total_calories?.value ?? null;

  const calConsumed = nut.calories_consumed ?? 0;
  const calTarget = nut.daily_calorie_target ?? null;
  const calBurned = nut.calories_burned_today ?? health?.calories_burned?.value ?? 0;
  const proteinConsumed = nut.protein_consumed_g ?? 0;
  const proteinTarget = nut.protein_target_g ?? null;
  const waterMl = nut.water_ml ?? health?.water?.value ?? 0;
  const waterTarget = nut.water_target_ml ?? health?.water?.target ?? null;
  const workoutPct = summary?.workout_completion_pct ?? 0;
  const dietPct = nut.meals_completion_pct ?? 0;

  return (
    <div className="space-y-6 pb-12 ft-fade-in">
      {/* Hero Banner & Quick Goal Switcher */}
      <div className="ft-card ft-dashboard-hero p-6 sm:p-9 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
        <div className="space-y-3 relative z-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{nut.goal || user?.fitness_goal || 'General Fitness'}</span>
            </span>
            {summary?.bmi != null && summary.bmi > 0 && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                BMI {summary.bmi} · {summary.bmi_category}
              </span>
            )}
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-navy-900 dark:text-white tracking-tight max-w-2xl leading-tight">
            Your strongest chapter starts today, {user?.full_name?.split(' ')[0] || 'Athlete'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Train smarter. Track every win. Your activity, nutrition and connected-device insights are together in one place.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <DashboardGoalPicker
            disabled={switchingGoal}
            value={nut.goal || user?.fitness_goal || 'General Fitness'}
            onChange={handleGoalSwitch}
          />

          <button
            type="button"
            onClick={() => navigate('/ai-trainer')}
            className="ft-btn-primary px-4 py-2.5 text-xs inline-flex items-center justify-center gap-1.5"
          >
            <Camera className="w-4 h-4" />
            <span>Start AI Workout</span>
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={() => loadSummary()} />

      {/* Quick Action Strip (Cross-Module Integration) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Scan Food Photo', sub: 'AI Food Camera', path: '/food-camera', Icon: ScanLine, tint: 'text-teal-500 bg-teal-500/10' },
          { label: 'Nutrition Calc', sub: 'Macros & Vitamins', path: '/nutrition-calculator', Icon: Calculator, tint: 'text-purple-500 bg-purple-500/10' },
          { label: 'Exercise 3D', sub: 'Anatomy & Clips', path: '/exercise-3d', Icon: Box, tint: 'text-amber-500 bg-amber-500/10' },
          { label: 'Digital Twin', sub: '3D Body & Metrics', path: '/digital-twin', Icon: Sparkles, tint: 'text-cyan-500 bg-cyan-500/10' },
          { label: 'Health & Watches', sub: 'BLE & Vitals Log', path: '/smartwatches', Icon: Watch, tint: 'text-rose-500 bg-rose-500/10' },
        ].map(({ label, sub, path, Icon, tint }) => (
          <button
            key={path}
            type="button"
            onClick={() => navigate(path)}
            className="ft-card p-3.5 flex items-center gap-3 text-left hover:border-teal-500/60 transition"
          >
            <div className={`w-9 h-9 rounded-xl ${tint} flex items-center justify-center shrink-0`}>
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-navy-900 dark:text-white truncate">{label}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{sub}</div>
            </div>
          </button>
        ))}
      </div>

      {/* Wearable Connection & Sync Status Strip */}
      <div className="ft-card p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-extrabold border ${
              (wearableStatus.active_connections || 0) > 0 || wearableCtx?.snapshot?.device
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            {(wearableStatus.active_connections || 0) > 0
              ? `Wearable Linked (${wearableStatus.active_connections})`
              : wearableCtx?.snapshot?.device
              ? 'BLE Watch Connected'
              : 'Wearable Not Linked'}
          </span>
          {wearableStatus.latest_device_name && (
            <span className="font-bold text-navy-900 dark:text-slate-200 inline-flex items-center gap-1">
              <Watch className="w-3.5 h-3.5 text-teal-500" />
              {wearableStatus.latest_device_name}
            </span>
          )}
          {wearableStatus.battery_level_pct != null && (
            <span className="font-bold text-emerald-600 dark:text-emerald-300 inline-flex items-center gap-1">
              <Battery className="w-3.5 h-3.5" />
              {wearableStatus.battery_level_pct}%
            </span>
          )}
          <span className="text-slate-500 dark:text-slate-400">
            {wearableStatus.last_sync_at
              ? `Last sync: ${new Date(wearableStatus.last_sync_at).toLocaleString()} (${wearableStatus.last_sync_status || 'ok'}${wearableStatus.last_transport ? ` via ${wearableStatus.last_transport.toUpperCase()}` : ''} · ${wearableStatus.total_metrics_stored || 0} records)`
              : 'No phone sync yet'}
          </span>
          {bleStatus && (
            <button
              type="button"
              onClick={() => navigate('/smartwatches')}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                bleStatus.state === 'advertising'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60'
                  : bleStatus.state === 'radio_off' || bleStatus.state === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-700/60'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
              title="Open BLE GATT receiver controls on Smartwatches"
            >
              <Bluetooth className="w-3 h-3" />
              <span>
                BLE: {bleStatus.state === 'advertising' ? 'Ready' : bleStatus.state === 'radio_off' ? 'Radio Off' : bleStatus.running ? bleStatus.state : 'Off'}
                {bleStatus.pending_transfers > 0 ? ` · ${bleStatus.pending_transfers} pending` : ''}
                {bleStatus.user_transfer_error_count > 0 ? ` · ${bleStatus.user_transfer_error_count} err` : ''}
              </span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadSummary(true)}
            className="ft-btn-secondary px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1"
            title="Refresh dashboard vitals"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/smartwatches')}
            className="ft-btn-primary px-3 py-1.5 text-[11px] font-bold inline-flex items-center gap-1"
          >
            <Watch className="w-3 h-3" />
            <span>{(wearableStatus.active_connections || 0) > 0 ? 'Manage' : 'Pair QR'}</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Grid (All 8 Health & Nutrition Vitals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Calories Consumed */}
        <div className="ft-card p-4 space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold uppercase text-slate-500">Calories In</span>
            <Utensils className="w-4 h-4 text-teal-500" />
          </div>
          <div className="text-2xl font-black text-navy-900 dark:text-white">
            {calConsumed}
            <span className="text-xs font-semibold text-slate-400 ml-1">
              {calTarget ? `/ ${calTarget}` : 'kcal'}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-teal-500 rounded-full" style={{ width: `${Math.min(100, calTarget ? (calConsumed / calTarget) * 100 : 0)}%` }} />
          </div>
        </div>

        {/* Calories Burned */}
        <div className="ft-card p-4 space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold uppercase text-slate-500">Calories Burned</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-navy-900 dark:text-white">{calBurned}</span>
            <span className="text-xs font-semibold text-slate-400">kcal</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {health?.calories_burned?.provenance ? (
              <ProvenanceBadge kind={health.calories_burned.provenance} />
            ) : (
              <span className="text-[10px] text-slate-400">Complete a workout to log burn</span>
            )}
            {totalSyncedCal != null && (
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                Total: {totalSyncedCal} kcal
              </span>
            )}
          </div>
        </div>

        {/* Protein */}
        <div className="ft-card p-4 space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold uppercase text-slate-500">Protein</span>
            <Beef className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-black text-navy-900 dark:text-white">
            {proteinConsumed}g
            <span className="text-xs font-semibold text-slate-400 ml-1">
              {proteinTarget ? `/ ${proteinTarget}g` : ''}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-purple-500 rounded-full" style={{ width: `${Math.min(100, proteinTarget ? (proteinConsumed / proteinTarget) * 100 : 0)}%` }} />
          </div>
        </div>

        {/* Water Intake + Quick +250ml */}
        <div className="ft-card p-4 space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold uppercase text-slate-500">Water</span>
            <Droplets className="w-4 h-4 text-blue-500" />
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="text-xl font-black text-navy-900 dark:text-white">
              {waterMl}
              <span className="text-[11px] font-semibold text-slate-400 ml-1">
                {waterTarget ? `/ ${waterTarget} ml` : 'ml'}
              </span>
            </div>
            <button
              type="button"
              disabled={addingWater}
              onClick={() => handleQuickWater(250)}
              className="px-2 py-1 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-600 dark:text-blue-300 text-[10px] font-extrabold inline-flex items-center gap-0.5 shrink-0"
              title="Quick log +250ml water"
            >
              <Plus className="w-3 h-3" />250
            </button>
          </div>
          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-blue-500 rounded-full" style={{ width: `${Math.min(100, waterTarget ? (waterMl / waterTarget) * 100 : 0)}%` }} />
          </div>
        </div>

        {/* Daily Steps */}
        <div className="ft-card p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Steps</span>
            <Footprints className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-navy-900 dark:text-white">
            {stepsVal != null ? Number(stepsVal).toLocaleString() : '—'}
          </div>
          {stepsProv ? <ProvenanceBadge kind={stepsProv} /> : <span className="text-[10px] text-slate-400">No reading yet</span>}
        </div>

        {/* Heart Rate */}
        <div className="ft-card p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Heart Rate</span>
            <Heart className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-black text-navy-900 dark:text-white">
            {hrDisplay != null ? `${hrDisplay}` : '—'}
            {hrDisplay != null && <span className="text-xs font-semibold text-slate-400 ml-1">bpm</span>}
          </div>
          {hrProvenance ? <ProvenanceBadge kind={hrProvenance} /> : <span className="text-[10px] text-slate-400">Connect watch or log</span>}
        </div>

        {/* Oxygen Level (SpO2) */}
        <div className="ft-card p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Oxygen (SpO2)</span>
            <Wind className="w-4 h-4 text-teal-500" />
          </div>
          <div className="text-2xl font-black text-navy-900 dark:text-white">
            {spo2Val != null ? `${spo2Val}%` : '—'}
          </div>
          {health?.spo2?.provenance ? <ProvenanceBadge kind={health.spo2.provenance} /> : <span className="text-[10px] text-slate-400">No SpO2 reading yet</span>}
        </div>

        {/* Sleep Duration */}
        <div className="ft-card p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Sleep</span>
            <Moon className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-black text-navy-900 dark:text-white">
            {sleepVal != null ? `${sleepVal}` : '—'}
            {sleepVal != null && <span className="text-xs font-semibold text-slate-400 ml-1">hrs</span>}
          </div>
          {health?.sleep?.provenance ? <ProvenanceBadge kind={health.sleep.provenance} /> : <span className="text-[10px] text-slate-400">No sleep log yet</span>}
        </div>
      </div>

      {/* Progress Row + 7-day Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 ft-card p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-base font-extrabold text-navy-900 dark:text-white">
                7-Day Energy Balance
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Calories consumed vs calories burned from real logged data</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/progress')}
              className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Full Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
                <XAxis dataKey="day" tick={chartTheme.tick} stroke={chartTheme.axis} />
                <YAxis tick={chartTheme.tick} stroke={chartTheme.axis} />
                <Tooltip contentStyle={chartTheme.tooltipStyle} itemStyle={chartTheme.itemStyle} labelStyle={chartTheme.labelStyle} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="calories_consumed" name="Consumed (kcal)" fill={chartTheme.teal} radius={[6, 6, 0, 0]} />
                <Bar dataKey="calories" name="Burned (kcal)" fill={chartTheme.amber} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Workout & Diet Progress + AI Insights */}
        <div className="lg:col-span-4 space-y-4">
          <div className="ft-card p-5 space-y-4">
            <h2 className="text-sm font-extrabold text-navy-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-teal-500" />
              <span>Daily & Weekly Progress</span>
            </h2>
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span className="text-slate-600 dark:text-slate-300">Workout Progress</span>
                  <span className="text-teal-600 dark:text-teal-400">{workoutPct}% ({summary?.workouts_this_week ?? 0}/{summary?.planned_active_days ?? 0})</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-teal-500 rounded-full transition-all" style={{ width: `${Math.min(100, workoutPct)}%` }} />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span className="text-slate-600 dark:text-slate-300">Diet Plan Progress</span>
                  <span className="text-purple-600 dark:text-purple-400">{dietPct}% ({nut.meals_eaten_today ?? 0}/{nut.meals_total_today ?? 0})</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-purple-500 rounded-full transition-all" style={{ width: `${Math.min(100, dietPct)}%` }} />
                </div>
              </div>
            </div>
          </div>

          <div className="ft-card p-5 space-y-2.5">
            <h3 className="text-sm font-extrabold text-navy-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Coach Insights</span>
            </h3>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {recs.map((tip, i) => (
                <li key={i} className="flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-teal-500 mt-0.5 shrink-0" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Upcoming Workouts & Upcoming Reminders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="ft-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-navy-900 dark:text-white flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-teal-500" />
              <span>Upcoming Scheduled Workouts</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('/weekly-schedule')}
              className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline"
            >
              Open Schedule →
            </button>
          </div>
          {upcomingWorkouts.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No upcoming scheduled workouts found.</p>
          ) : (
            <div className="space-y-2">
              {upcomingWorkouts.map((w, idx) => (
                <button
                  key={`${w.day}-${idx}`}
                  type="button"
                  onClick={() => navigate(`/workouts/${w.plan_id}`)}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/45 hover:border-teal-500/60 flex items-center justify-between gap-2 text-left transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-navy-900 dark:text-white">{w.day}: {w.focus}</span>
                      {w.is_today && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-500 text-navy-950">TODAY</span>
                      )}
                      {w.completed && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">DONE</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {w.exercises.slice(0, 4).join(', ')}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-slate-400 shrink-0">{w.exercise_count} ex</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="ft-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-navy-900 dark:text-white flex items-center gap-2">
              <AlarmClock className="w-4 h-4 text-purple-500" />
              <span>Upcoming Reminders</span>
            </h2>
            <button
              type="button"
              onClick={() => navigate('/reminders')}
              className="text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline"
            >
              Manage Alarms →
            </button>
          </div>
          {upcomingReminders.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">No active reminders scheduled yet.</p>
              <button
                type="button"
                onClick={() => navigate('/reminders')}
                className="ft-btn-secondary px-3 py-1.5 text-xs font-bold"
              >
                Create Workout / Meal / Water Alarm
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {upcomingReminders.slice(0, 5).map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/45 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-navy-900 dark:text-white truncate">{r.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {r.category || r.workout_category} · {r.frequency}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 font-extrabold shrink-0">
                    {r.scheduled_time}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
