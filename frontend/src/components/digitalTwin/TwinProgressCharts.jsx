import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Calendar, Ruler, Scale } from 'lucide-react';
import { MEASUREMENT_META } from '../../utils/digitalTwinConfig';

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(15, 23, 42, 0.96)',
  borderColor: 'rgba(34, 211, 238, 0.35)',
  borderRadius: '12px',
  color: '#f8fafc',
  fontSize: '12px',
};

const TREND_OPTIONS = MEASUREMENT_META.filter((m) => m.key !== 'weight_kg' && m.key !== 'height_cm');

export const TwinProgressCharts = ({
  weightHistory = [],
  measurementHistory = [],
  consistency = null,
  muscles = [],
  windowDays = 30,
}) => {
  const [selectedMetric, setSelectedMetric] = useState('waist_cm');
  const [consistencyRange, setConsistencyRange] = useState('weekly');

  const metricMeta = TREND_OPTIONS.find((m) => m.key === selectedMetric) || TREND_OPTIONS[0];

  const metricSeries = useMemo(() => {
    return (measurementHistory || [])
      .filter((entry) => entry[selectedMetric] !== null && entry[selectedMetric] !== undefined)
      .map((entry) => ({
        date: entry.measured_date,
        value: Number(entry[selectedMetric]),
      }));
  }, [measurementHistory, selectedMetric]);

  const consistencyBucket = consistencyRange === 'monthly' ? consistency?.monthly : consistency?.weekly;
  const consistencySeries = consistencyBucket?.series || [];

  const muscleChartData = useMemo(() => {
    return (muscles || []).map((m) => ({
      name: m.name,
      valid_reps: m.valid_reps || 0,
      sessions: m.sessions_count || 0,
    }));
  }, [muscles]);

  const hasAnyMuscleActivity = muscleChartData.some((d) => d.valid_reps > 0 || d.sessions > 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* 1. Weight History */}
      <div className="glass-card rounded-2xl p-5 border border-cyan-500/15">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Scale className="w-4 h-4 text-cyan-400" />
              Weight History
            </h3>
            <p className="text-[11px] text-slate-400">Real logged profile & measurement entries</p>
          </div>
          {weightHistory.length > 0 && (
            <span className="text-xs font-bold text-cyan-300">
              {weightHistory[weightHistory.length - 1].weight_kg} kg
            </span>
          )}
        </div>
        {weightHistory.length === 0 ? (
          <div className="h-52 flex items-center justify-center rounded-xl bg-slate-900/40 border border-dashed border-slate-700/60 text-xs text-slate-400 text-center px-4">
            No weight records logged yet. Add an entry in Measurements to start tracking.
          </div>
        ) : (
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weightHistory}>
                <defs>
                  <linearGradient id="dtWeightGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <YAxis domain={['auto', 'auto']} tick={{ fill: '#94a3b8', fontSize: 10 }} width={40} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  type="monotone"
                  dataKey="weight_kg"
                  name="Weight (kg)"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  fill="url(#dtWeightGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 2. Body Measurement Changes */}
      <div className="glass-card rounded-2xl p-5 border border-cyan-500/15">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Ruler className="w-4 h-4 text-blue-400" />
              Measurement Changes
            </h3>
            <p className="text-[11px] text-slate-400">Saved circumference trends over time</p>
          </div>
          <select
            value={selectedMetric}
            onChange={(e) => setSelectedMetric(e.target.value)}
            aria-label="Select measurement metric"
            className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            {TREND_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label} ({opt.unit})
              </option>
            ))}
          </select>
        </div>
        {metricSeries.length === 0 ? (
          <div className="h-52 flex items-center justify-center rounded-xl bg-slate-900/40 border border-dashed border-slate-700/60 text-xs text-slate-400 text-center px-4">
            No {metricMeta.label.toLowerCase()} measurements saved yet.
          </div>
        ) : (
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={metricSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <YAxis domain={['auto', 'auto']} tick={{ fill: '#94a3b8', fontSize: 10 }} width={40} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Line
                  type="monotone"
                  dataKey="value"
                  name={`${metricMeta.label} (${metricMeta.unit})`}
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#38bdf8' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 3. Weekly & Monthly Workout Consistency */}
      <div className="glass-card rounded-2xl p-5 border border-cyan-500/15">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-400" />
              Workout Consistency
            </h3>
            <p className="text-[11px] text-slate-400">
              {consistencyBucket
                ? `${consistencyBucket.active_days}/${consistencyBucket.total_days} active days · ${consistencyBucket.sessions} sessions · ${consistencyBucket.valid_reps} valid reps`
                : 'Completed camera & logged sessions'}
            </p>
          </div>
          <div className="inline-flex rounded-lg bg-slate-900 border border-slate-700/80 p-0.5">
            {['weekly', 'monthly'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setConsistencyRange(mode)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                  consistencyRange === mode
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mode === 'weekly' ? '7D' : '30D'}
              </button>
            ))}
          </div>
        </div>
        {!consistencyBucket || consistencyBucket.sessions === 0 ? (
          <div className="h-52 flex items-center justify-center rounded-xl bg-slate-900/40 border border-dashed border-slate-700/60 text-xs text-slate-400 text-center px-4">
            No workout sessions recorded in the past {consistencyRange === 'weekly' ? '7' : '30'} days.
          </div>
        ) : (
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={consistencySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#94a3b8', fontSize: 10 }}
                  interval={consistencyRange === 'monthly' ? 4 : 0}
                />
                <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 10 }} width={34} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="valid_reps" name="Valid Reps" fill="#06b6d4" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 4. Muscle-Group Workout History */}
      <div className="glass-card rounded-2xl p-5 border border-cyan-500/15">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-400" />
              Muscle-Group Frequency ({windowDays}d)
            </h3>
            <p className="text-[11px] text-slate-400">Logged valid reps mapped to the 12 anatomy groups</p>
          </div>
        </div>
        {!hasAnyMuscleActivity ? (
          <div className="h-52 flex items-center justify-center rounded-xl bg-slate-900/40 border border-dashed border-slate-700/60 text-xs text-slate-400 text-center px-4">
            Complete workouts in AI Trainer to populate muscle-group training history.
          </div>
        ) : (
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={muscleChartData} margin={{ bottom: 18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="name"
                  angle={-30}
                  textAnchor="end"
                  interval={0}
                  tick={{ fill: '#94a3b8', fontSize: 9 }}
                  height={48}
                />
                <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 10 }} width={34} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="valid_reps" name="Valid Reps" fill="#38bdf8" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
};
