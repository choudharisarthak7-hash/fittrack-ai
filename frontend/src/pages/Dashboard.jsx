import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useWearable } from '../context/WearableContext';
import { useLanguage, GOAL_KEY_MAP, BMI_CATEGORY_KEY_MAP } from '../utils/i18n';
import {
  Flame,
  Trophy,
  Droplets,
  Moon,
  Activity,
  Zap,
  TrendingUp,
  Dumbbell,
  Play,
  CheckCircle2,
  Sparkles,
  Plus,
  ArrowRight,
  Watch,
  HeartPulse,
  Footprints,
  Wind
} from 'lucide-react';
import { wearableApi } from '../services/wearable/wearableApi';
import { DataSourceBadge } from '../components/wearables/DataSourceBadge';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip
} from 'recharts';

export const Dashboard = () => {
  const { user, refreshUser } = useAuth();
  const wearable = useWearable();
  const { t, td } = useLanguage();
  const navigate = useNavigate();

  const [summary, setSummary] = useState(null);
  const [wearableSummary, setWearableSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [waterAdding, setWaterAdding] = useState(false);

  useEffect(() => {
    fetchSummary();
  }, []);

  const fetchSummary = async () => {
    try {
      setLoading(true);
      const [res, wRes] = await Promise.all([
        axios.get('/api/progress/summary'),
        wearableApi.getHealthSummary().catch(() => null),
      ]);
      setSummary(res.data);
      setWearableSummary(wRes);
    } catch (err) {
      console.error('Failed to load dashboard summary', err);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAddWater = async () => {
    try {
      setWaterAdding(true);
      await axios.post('/api/progress/water', { amount_ml: 250 });
      await refreshUser();
      await fetchSummary();
    } catch (err) {
      console.error(err);
    } finally {
      setWaterAdding(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-slate-400 font-semibold">{t('loading_engine')}</p>
        </div>
      </div>
    );
  }

  const bmi = summary?.bmi || 22.4;
  const bmiCategory = summary?.bmi_category || 'Normal Weight';

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner & Greeting */}
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/40 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl md:text-3xl font-extrabold text-white">
                {t('welcome_back')}, <span className="text-cyan-400">{user.full_name}</span>!
              </h1>
              <span className="text-xs font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 px-3 py-1 rounded-full">
                {t(GOAL_KEY_MAP[user.fitness_goal] || user.fitness_goal)}
              </span>
            </div>
            <p className="text-sm text-slate-400 mt-2">
              {t('you_are_on_a')} <strong className="text-orange-400">{user.streak} {t('day_streak_lowercase')}</strong>{t('ready_for_workout')}
            </p>
          </div>

          <button
            onClick={() => navigate('/workouts')}
            className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-sm shadow-xl shadow-cyan-500/25 transition flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>{t('generate_start_workout')}</span>
          </button>
        </div>
      </div>

      {/* Grid Cards: Weight, BMI, Water, Sleep, Calories */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Weight Card */}
        <div className="glass-card rounded-2xl p-5 border border-slate-800 hover:border-cyan-500/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{t('current_weight')}</span>
            <Activity className="w-5 h-5 text-cyan-400" />
          </div>
          <div className="mt-3">
            <span className="text-3xl font-black text-white">{user.weight}</span>
            <span className="text-sm font-semibold text-slate-400 ml-1">{t('kg_unit')}</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">{t('height_label')}: {user.height} {t('cm_unit')}</p>
        </div>

        {/* BMI Card */}
        <div className="glass-card rounded-2xl p-5 border border-slate-800 hover:border-cyan-500/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{t('bmi_index')}</span>
            <Zap className="w-5 h-5 text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-white">{bmi}</span>
            <span className="text-xs font-bold text-emerald-400 px-2 py-0.5 bg-emerald-500/10 rounded-full border border-emerald-500/20">
              {t(BMI_CATEGORY_KEY_MAP[bmiCategory] || bmiCategory)}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">{t('healthy_range')}</p>
        </div>

        {/* Water Intake Card */}
        <div className="glass-card rounded-2xl p-5 border border-slate-800 hover:border-cyan-500/40 transition relative group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{t('daily_water')}</span>
            <Droplets className="w-5 h-5 text-blue-400" />
          </div>
          <div className="mt-3">
            <span className="text-3xl font-black text-white">{user.water_ml}</span>
            <span className="text-sm font-semibold text-slate-400 ml-1">/ {user.water_target} {t('ml_unit')}</span>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden mr-2">
              <div
                className="bg-blue-500 h-1.5 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, (user.water_ml / user.water_target) * 100)}%` }}
              ></div>
            </div>
            <button
              onClick={handleQuickAddWater}
              disabled={waterAdding}
              className="p-1.5 rounded-lg bg-blue-600/30 hover:bg-blue-600 text-blue-300 transition"
              title={t('add_250ml')}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Sleep Card */}
        <div 
          onClick={() => navigate('/sleep')}
          className="glass-card rounded-2xl p-5 border border-slate-800 hover:border-cyan-500/40 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{t('sleep_tracker')}</span>
            <Moon className="w-5 h-5 text-purple-400" />
          </div>
          <div className="mt-3">
            <span className="text-3xl font-black text-white">{user.sleep_hrs}</span>
            <span className="text-sm font-semibold text-slate-400 ml-1">/ {user.sleep_target} {t('hrs_unit')}</span>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <p className="text-[11px] text-slate-500">{t('optimal_recovery')}</p>
            <DataSourceBadge source={wearableSummary?.sleep?.source || 'manual'} />
          </div>
        </div>

        {/* Calories Card */}
        <div 
          onClick={() => navigate('/calories')}
          className="glass-card rounded-2xl p-5 border border-slate-800 hover:border-cyan-500/40 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{t('calories_burned')}</span>
            <Flame className="w-5 h-5 text-orange-400" />
          </div>
          <div className="mt-3">
            <span className="text-3xl font-black text-white">{user.calories_burned}</span>
            <span className="text-sm font-semibold text-slate-400 ml-1">{t('kcal_unit')}</span>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <p className="text-[11px] text-slate-500">{t('goal_label')}: {user.calorie_target} {t('kcal_unit')}</p>
            <DataSourceBadge source={wearableSummary?.calories?.source || 'manual'} />
          </div>
        </div>
      </div>

      {/* Synced Wearable Vitals Strip */}
      {(() => {
        const liveHr = wearable?.liveMetrics?.heart_rate;
        const liveSpo2 = wearable?.liveMetrics?.spo2;
        const hrVal = liveHr?.value ?? wearableSummary?.heart_rate?.value;
        const spo2Val = liveSpo2?.value ?? wearableSummary?.spo2?.value;
        const stepsVal = wearableSummary?.steps?.today_steps;
        const devLabel = wearable?.connectedDeviceLabel;
        const isConnected = wearable?.bleConnectionState === 'connected' || (wearableSummary?.connected_devices_count || 0) > 0;
        const lastSyncTs = wearable?.lastUpdatedAt || liveHr?.measuredAt || wearableSummary?.heart_rate?.measured_at;

        return (
          <div className="glass-card rounded-2xl p-5 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
                <Watch className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                  {devLabel || `${t('wearables')} Telemetry`}
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                      wearable?.bleConnectionState === 'connected'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {wearable?.bleConnectionState === 'connected'
                      ? 'BLE Connected'
                      : `${wearableSummary?.connected_devices_count || 0} paired`}
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  {lastSyncTs
                    ? `Last updated: ${new Date(lastSyncTs).toLocaleTimeString()}`
                    : isConnected
                    ? 'Connected — awaiting verified standard GATT/gateway telemetry'
                    : 'BPM, SpO2, and Steps routed from connected wearables'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              <div className="flex items-center gap-2.5">
                <HeartPulse className="w-4 h-4 text-rose-400 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-400">BPM Tracker</p>
                  <p className="text-sm font-bold text-white">
                    {hrVal != null
                      ? `${hrVal} bpm`
                      : isConnected
                      ? 'Not available from connected device'
                      : '--'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Wind className="w-4 h-4 text-sky-400 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-400">Oxygen (SpO2)</p>
                  <p className="text-sm font-bold text-white">
                    {spo2Val != null
                      ? `${spo2Val}%`
                      : isConnected
                      ? 'Not available from connected device'
                      : '--'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <Footprints className="w-4 h-4 text-emerald-400 shrink-0" />
                <div>
                  <p className="text-[11px] text-slate-400">Activity (Steps)</p>
                  <p className="text-sm font-bold text-white">
                    {stepsVal > 0
                      ? stepsVal.toLocaleString()
                      : isConnected
                      ? 'Not available from connected device'
                      : '--'}
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={() => navigate('/wearables')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-cyan-300 transition flex items-center justify-center gap-1.5 shrink-0"
            >
              <span>Manage Wearables</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Main Grid: Weekly Chart & AI Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart Column (2 Cols) */}
        <div className="lg:col-span-2 glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-cyan-400" />
                <span>{t('weekly_calorie_progress')}</span>
              </h3>
              <p className="text-xs text-slate-400">{t('calories_last_7_days')}</p>
            </div>
            <button 
              onClick={() => navigate('/progress')}
              className="text-xs font-bold text-cyan-400 hover:underline flex items-center gap-1"
            >
              {t('view_full_analytics')} <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {/* Recharts Area Chart */}
          <div className="h-64 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary?.weekly_progress || []}>
                <defs>
                  <linearGradient id="colorCals" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4}/>
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" stroke="#64748b" fontSize={12} tickLine={false} tickFormatter={(val) => td(val)} />
                <YAxis stroke="#64748b" fontSize={12} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', color: '#fff' }}
                />
                <Area type="monotone" dataKey="calories" stroke="#06b6d4" strokeWidth={3} fillOpacity={1} fill="url(#colorCals)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* AI Personal Coach Card */}
        <div className="glass-card rounded-3xl p-6 border border-slate-800 flex flex-col justify-between space-y-4 bg-gradient-to-b from-slate-900 to-cyan-950/20">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">{t('ai_coach_insights')}</h3>
                <p className="text-xs text-slate-400">{t('tailored_to')} {t(GOAL_KEY_MAP[user.fitness_goal] || user.fitness_goal)}</p>
              </div>
            </div>

            <div className="space-y-3">
              {(summary?.ai_recommendations || []).map((tip, i) => (
                <div key={i} className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60 flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-300 leading-relaxed">{td(tip)}</p>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => navigate('/diet')}
            className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition flex items-center justify-center gap-2"
          >
            <span>{t('view_goal_diet_plan')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Today's Workout Card & Recent History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Recommended Workout */}
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Dumbbell className="w-5 h-5 text-cyan-400" />
              <span>{t('todays_target_workout')}</span>
            </h3>
            <span className="text-xs font-bold text-slate-400 bg-slate-800 px-3 py-1 rounded-full border border-slate-700">
              {t('min_30')}
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-gradient-to-r from-cyan-950/60 to-blue-950/60 border border-cyan-800/60 flex items-center justify-between">
            <div>
              <h4 className="text-lg font-black text-white">{summary?.today_workout_name ? td(summary.today_workout_name) : t('beginner_full_body')}</h4>
              <p className="text-xs text-slate-300 mt-1">{t('five_exercises_burn')}</p>
            </div>
            <button
              onClick={() => navigate('/workouts')}
              className="p-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/20 transition flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>{t('start')}</span>
            </button>
          </div>
        </div>

        {/* Recent Workout History */}
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <h3 className="text-base font-extrabold text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <span>{t('recent_activity_history')}</span>
          </h3>

          {(summary?.recent_workouts || []).length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-800/40 text-center text-xs text-slate-400">
              {t('no_recorded_workouts')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {(summary?.recent_workouts || []).map((w) => (
                <div key={w.id} className="p-3.5 rounded-xl bg-slate-800/50 border border-slate-700/50 flex items-center justify-between text-xs">
                  <div>
                    <strong className="text-slate-100 text-sm block">{td(w.workout_name)}</strong>
                    <span className="text-slate-400">{w.total_reps} {t('reps_lowercase')} • {t('form_score')}: <span className="text-cyan-400 font-bold">{w.avg_form_score}%</span></span>
                  </div>
                  <span className="font-extrabold text-orange-400">+{w.calories_burned} {t('kcal_unit')}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
