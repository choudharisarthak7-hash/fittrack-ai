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
            Compare your logged calories, macronutrients, hydration, meal consistency, and body weight over time.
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

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Calorie Consumption vs Burned & Balance */}
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-400" /> Daily Calories Consumed, Burned & Net Balance
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} />
                <XAxis dataKey="label" stroke={chartTheme.axis} fontSize={11} />
                <YAxis stroke={chartTheme.axis} fontSize={11} />
                <Tooltip contentStyle={chartTheme.tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="calories_consumed" name="Consumed (kcal)" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="calories_burned" name="Burned (kcal)" fill="#f97316" radius={[4, 4, 0, 0]} />
                <Bar dataKey="calorie_balance" name="Net Balance" fill="#a855f7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Protein, Carbs, Fats Trends */}
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <h3 className="text-sm font-extrabold text-white">Macronutrient Intake Trend (g)</h3>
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
                  <th className="py-2">Macros (P / C / F)</th>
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
                      {log.protein_g}g / {log.carbs_g}g / {log.fats_g}g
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
