import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { TrendingUp, Scale, Droplets, Flame, History, Plus } from 'lucide-react';
import { useChartTheme } from '../../utils/chartTheme';

export const NutritionAnalyticsTab = ({ refreshSignal, onWeightLogged }) => {
  const chartTheme = useChartTheme();
  const [rangeDays, setRangeDays] = useState(7);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [weightInput, setWeightInput] = useState('');
  const [savingWeight, setSavingWeight] = useState(false);

  const loadHistory = async (days) => {
    setLoading(true);
    try {
      const res = await axios.get('/api/diet/history', { params: { days } });
      setData(res.data);
    } catch (err) {
      console.error('Failed to fetch nutrition analytics', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory(rangeDays);
  }, [rangeDays, refreshSignal]);

  const handleWeightSubmit = async (e) => {
    e.preventDefault();
    const val = parseFloat(weightInput);
    if (!val || val < 25 || val > 350) return;
    setSavingWeight(true);
    try {
      await axios.post('/api/diet/weight', { weight_kg: val });
      setWeightInput('');
      await loadHistory(rangeDays);
      onWeightLogged?.();
    } finally {
      setSavingWeight(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="py-12 flex justify-center">
        <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const series = data.daily_series || [];
  const targets = data.targets || {};
  const summary = data.summary || {};

  const targetVsActualData = [
    { metric: 'Protein (g)', Target: targets.protein_g || 0, ActualAvg: summary.avg_protein_g || 0 },
    { metric: 'Carbs (g)', Target: targets.carbs_g || 0, ActualAvg: summary.avg_carbs_g || 0 },
    { metric: 'Fats (g)', Target: targets.fats_g || 0, ActualAvg: summary.avg_fats_g || 0 },
    { metric: 'Fiber (g)', Target: targets.fiber_g || 0, ActualAvg: summary.avg_fiber_g || 0 },
  ];

  return (
    <div className="space-y-6">
      {/* Range Selector Header */}
      <div className="glass-card rounded-3xl p-5 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-cyan-400" />
            <span>Nutrition Progress Analytics (Live Database Records)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Compare target vs actual calories, macronutrients, dietary fiber, hydration, meal consistency, and body weight.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-900 p-1 rounded-xl border border-slate-800">
          {[
            { label: 'Daily (1D)', days: 1 },
            { label: 'Weekly (7D)', days: 7 },
            { label: 'Monthly (30D)', days: 30 },
          ].map((opt) => (
            <button
              key={opt.days}
              onClick={() => setRangeDays(opt.days)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                rangeDays === opt.days
                  ? 'bg-cyan-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Target vs Actual Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-4 border border-slate-800">
          <div className="text-[10px] font-extrabold uppercase text-slate-400">Avg Daily Calories vs Target</div>
          <div className="text-xl font-black text-white mt-1">
            {summary.avg_calories || 0}{' '}
            <span className="text-xs font-bold text-slate-400">/ {targets.daily_calories || 0} kcal</span>
          </div>
          <div className="text-[11px] text-cyan-400 font-bold mt-1">{summary.logged_days || 0} active logged days</div>
        </div>
        <div className="glass-card rounded-2xl p-4 border border-slate-800">
          <div className="text-[10px] font-extrabold uppercase text-slate-400">Avg Protein vs Target</div>
          <div className="text-xl font-black text-emerald-400 mt-1">
            {summary.avg_protein_g || 0}g{' '}
            <span className="text-xs font-bold text-slate-400">/ {targets.protein_g || 0}g</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {targets.protein_g ? Math.min(100, Math.round(((summary.avg_protein_g || 0) / targets.protein_g) * 100)) : 0}% goal attainment
          </div>
        </div>
        <div className="glass-card rounded-2xl p-4 border border-slate-800">
          <div className="text-[10px] font-extrabold uppercase text-slate-400">Avg Fiber vs Target</div>
          <div className="text-xl font-black text-amber-300 mt-1">
            {summary.avg_fiber_g || 0}g{' '}
            <span className="text-xs font-bold text-slate-400">/ {targets.fiber_g || 30}g</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Estimated dietary fiber</div>
        </div>
        <div className="glass-card rounded-2xl p-4 border border-slate-800">
          <div className="text-[10px] font-extrabold uppercase text-slate-400">Avg Daily Hydration</div>
          <div className="text-xl font-black text-blue-400 mt-1">
            {summary.avg_water_ml || 0}{' '}
            <span className="text-xs font-bold text-slate-400">/ {targets.water_target_ml || 3000} ml</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Across {rangeDays}-day window</div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Target vs Actual Calories */}
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-400" /> Calories: Target vs Actual Consumed &amp; Burned
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="label" stroke={chartTheme.axis} fontSize={11} />
                <YAxis stroke={chartTheme.axis} fontSize={11} />
                <Tooltip contentStyle={chartTheme.tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="calorie_target" name="Target (kcal)" fill="#475569" radius={[4, 4, 0, 0]} />
                <Bar dataKey="calories_consumed" name="Actual Consumed (kcal)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="calories_burned" name="Burned (kcal)" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Target vs Actual Macros & Fiber Comparison */}
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <h3 className="text-sm font-extrabold text-white">Target vs Average Macro &amp; Fiber Intake (g)</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={targetVsActualData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="metric" stroke={chartTheme.axis} fontSize={11} />
                <YAxis stroke={chartTheme.axis} fontSize={11} />
                <Tooltip contentStyle={chartTheme.tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Target" name="Daily Target (g)" fill="#475569" radius={[4, 4, 0, 0]} />
                <Bar dataKey="ActualAvg" name="Actual Avg (g)" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Protein, Carbs, Fats & Fiber Trends */}
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <h3 className="text-sm font-extrabold text-white">Daily Macronutrient &amp; Fiber Trend (g)</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="label" stroke={chartTheme.axis} fontSize={11} />
                <YAxis stroke={chartTheme.axis} fontSize={11} />
                <Tooltip contentStyle={chartTheme.tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area type="monotone" dataKey="protein_g" name="Protein (g)" stroke="#10b981" fill="#10b981" fillOpacity={0.2} />
                <Area type="monotone" dataKey="carbs_g" name="Carbs (g)" stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.18} />
                <Area type="monotone" dataKey="fats_g" name="Fats (g)" stroke="#c084fc" fill="#c084fc" fillOpacity={0.15} />
                <Area type="monotone" dataKey="fiber_g" name="Fiber (g)" stroke="#fbbf24" fill="#fbbf24" fillOpacity={0.15} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Water Intake & Meal Consistency */}
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Droplets className="w-4 h-4 text-blue-400" /> Water Intake (ml) & Meal Consistency (%)
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="label" stroke={chartTheme.axis} fontSize={11} />
                <YAxis yAxisId="left" stroke={chartTheme.axis} fontSize={11} />
                <YAxis yAxisId="right" orientation="right" stroke="#10b981" fontSize={11} domain={[0, 100]} />
                <Tooltip contentStyle={chartTheme.tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar yAxisId="left" dataKey="water_ml" name="Water (ml)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar yAxisId="right" dataKey="consistency_pct" name="Meal Consistency %" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Weight Progress & Quick Check-in */}
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-400" /> Weight Progress (kg)
            </h3>
            <form onSubmit={handleWeightSubmit} className="flex items-center gap-2">
              <input
                type="number"
                step="0.1"
                placeholder="Log kg..."
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="w-24 bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-white"
              />
              <button
                type="submit"
                disabled={savingWeight}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Log
              </button>
            </form>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.weight_series || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="label" stroke={chartTheme.axis} fontSize={11} />
                <YAxis stroke={chartTheme.axis} fontSize={11} domain={['auto', 'auto']} />
                <Tooltip contentStyle={chartTheme.tooltipStyle} />
                <Line type="monotone" dataKey="weight_kg" name="Weight (kg)" stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Real Meal Logging History */}
      <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
        <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
          <History className="w-4 h-4 text-cyan-400" /> Meal Logging History
        </h3>
        {(!data.meal_history || data.meal_history.length === 0) ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            No meals logged yet. Mark any planned meal as eaten or log a custom food from the Food Explorer tab!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 uppercase text-[10px]">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Meal</th>
                  <th className="py-2 pr-3">Slot</th>
                  <th className="py-2 pr-3">Portion</th>
                  <th className="py-2 pr-3">Calories</th>
                  <th className="py-2">Macros (P / C / F / Fib)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {data.meal_history.map((log) => (
                  <tr key={log.id} className="text-slate-200">
                    <td className="py-2.5 pr-3 text-slate-400">{log.date}</td>
                    <td className="py-2.5 pr-3 font-bold text-white">{log.food_name}</td>
                    <td className="py-2.5 pr-3">
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 text-[10px] font-bold">
                        {log.meal_slot}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">{log.portion_multiplier}x</td>
                    <td className="py-2.5 pr-3 font-extrabold text-cyan-300">{log.calories} kcal</td>
                    <td className="py-2.5 text-slate-300">
                      {log.protein_g}g / {log.carbs_g}g / {log.fats_g}g / {log.fiber_g || 0}g
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
