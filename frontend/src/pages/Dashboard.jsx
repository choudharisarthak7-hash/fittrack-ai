import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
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
  ArrowRight
} from 'lucide-react';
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
  const navigate = useNavigate();

  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [waterAdding, setWaterAdding] = useState(false);

  useEffect(() => {
    fetchSummary();
  }, []);

  const fetchSummary = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/progress/summary');
      setSummary(res.data);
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
          <p className="text-xs text-slate-400 font-semibold">Loading FitTrack AI Engine...</p>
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
                Welcome back, <span className="text-cyan-400">{user.full_name}</span>!
              </h1>
              <span className="text-xs font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 px-3 py-1 rounded-full">
                {user.fitness_goal}
              </span>
            </div>
            <p className="text-sm text-slate-400 mt-2">
              You are on a <strong className="text-orange-400">{user.streak} day streak</strong>! Ready for today's AI workout?
            </p>
          </div>

          <button
            onClick={() => navigate('/workouts')}
            className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-sm shadow-xl shadow-cyan-500/25 transition flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>Generate & Start Workout</span>
          </button>
        </div>
      </div>

      {/* Grid Cards: Weight, BMI, Water, Sleep, Calories */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Weight Card */}
        <div className="glass-card rounded-2xl p-5 border border-slate-800 hover:border-cyan-500/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Current Weight</span>
            <Activity className="w-5 h-5 text-cyan-400" />
          </div>
          <div className="mt-3">
            <span className="text-3xl font-black text-white">{user.weight}</span>
            <span className="text-sm font-semibold text-slate-400 ml-1">kg</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Height: {user.height} cm</p>
        </div>

        {/* BMI Card */}
        <div className="glass-card rounded-2xl p-5 border border-slate-800 hover:border-cyan-500/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">BMI Index</span>
            <Zap className="w-5 h-5 text-amber-400" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-black text-white">{bmi}</span>
            <span className="text-xs font-bold text-emerald-400 px-2 py-0.5 bg-emerald-500/10 rounded-full border border-emerald-500/20">
              {bmiCategory}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Healthy Range: 18.5 - 24.9</p>
        </div>

        {/* Water Intake Card */}
        <div className="glass-card rounded-2xl p-5 border border-slate-800 hover:border-cyan-500/40 transition relative group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Daily Water</span>
            <Droplets className="w-5 h-5 text-blue-400" />
          </div>
          <div className="mt-3">
            <span className="text-3xl font-black text-white">{user.water_ml}</span>
            <span className="text-sm font-semibold text-slate-400 ml-1">/ {user.water_target} ml</span>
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
              title="Add 250ml"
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
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Sleep Tracker</span>
            <Moon className="w-5 h-5 text-purple-400" />
          </div>
          <div className="mt-3">
            <span className="text-3xl font-black text-white">{user.sleep_hrs}</span>
            <span className="text-sm font-semibold text-slate-400 ml-1">/ {user.sleep_target} hrs</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Optimal Recovery</p>
        </div>

        {/* Calories Card */}
        <div 
          onClick={() => navigate('/calories')}
          className="glass-card rounded-2xl p-5 border border-slate-800 hover:border-cyan-500/40 transition cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Calories Burned</span>
            <Flame className="w-5 h-5 text-orange-400" />
          </div>
          <div className="mt-3">
            <span className="text-3xl font-black text-white">{user.calories_burned}</span>
            <span className="text-sm font-semibold text-slate-400 ml-1">kcal</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Goal: {user.calorie_target} kcal</p>
        </div>
      </div>

      {/* Main Grid: Weekly Chart & AI Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart Column (2 Cols) */}
        <div className="lg:col-span-2 glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-cyan-400" />
                <span>Weekly Calorie & Activity Progress</span>
              </h3>
              <p className="text-xs text-slate-400">Calories burned over the last 7 days</p>
            </div>
            <button 
              onClick={() => navigate('/progress')}
              className="text-xs font-bold text-cyan-400 hover:underline flex items-center gap-1"
            >
              View Full Analytics <ArrowRight className="w-3 h-3" />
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
                <XAxis dataKey="day" stroke="#64748b" fontSize={12} tickLine={false} />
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
                <h3 className="text-base font-extrabold text-white">AI Coach Insights</h3>
                <p className="text-xs text-slate-400">Tailored to {user.fitness_goal}</p>
              </div>
            </div>

            <div className="space-y-3">
              {(summary?.ai_recommendations || []).map((tip, i) => (
                <div key={i} className="p-3.5 rounded-xl bg-slate-800/60 border border-slate-700/60 flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-300 leading-relaxed">{tip}</p>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => navigate('/diet')}
            className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition flex items-center justify-center gap-2"
          >
            <span>View Goal Diet Plan</span>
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
              <span>Today's Target Workout</span>
            </h3>
            <span className="text-xs font-bold text-slate-400 bg-slate-800 px-3 py-1 rounded-full border border-slate-700">
              30 Min
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-gradient-to-r from-cyan-950/60 to-blue-950/60 border border-cyan-800/60 flex items-center justify-between">
            <div>
              <h4 className="text-lg font-black text-white">{summary?.today_workout_name || 'Beginner Full Body'}</h4>
              <p className="text-xs text-slate-300 mt-1">5 Exercises • Estimated 350 kcal burn</p>
            </div>
            <button
              onClick={() => navigate('/workouts')}
              className="p-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs shadow-lg shadow-cyan-500/20 transition flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>Start</span>
            </button>
          </div>
        </div>

        {/* Recent Workout History */}
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <h3 className="text-base font-extrabold text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <span>Recent Activity History</span>
          </h3>

          {(summary?.recent_workouts || []).length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-800/40 text-center text-xs text-slate-400">
              No recorded workouts yet. Click "Generate Workout" to perform your first AI camera workout!
            </div>
          ) : (
            <div className="space-y-2.5">
              {(summary?.recent_workouts || []).map((w) => (
                <div key={w.id} className="p-3.5 rounded-xl bg-slate-800/50 border border-slate-700/50 flex items-center justify-between text-xs">
                  <div>
                    <strong className="text-slate-100 text-sm block">{w.workout_name}</strong>
                    <span className="text-slate-400">{w.total_reps} reps • Form Score: <span className="text-cyan-400 font-bold">{w.avg_form_score}%</span></span>
                  </div>
                  <span className="font-extrabold text-orange-400">+{w.calories_burned} kcal</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
