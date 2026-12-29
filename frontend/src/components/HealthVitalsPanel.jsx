import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { Heart, Wind, Moon, Droplets, Flame, Footprints, Plus, CheckCircle2 } from 'lucide-react';
import { ProvenanceBadge, ErrorBanner, LoadingState } from './ui/StateViews';

const METRIC_META = [
  { key: 'heart_rate', label: 'Heart Rate', unit: 'bpm', Icon: Heart, color: 'text-rose-500', bg: 'bg-rose-500/10', placeholder: 'e.g. 72', min: 25, max: 240, step: 1 },
  { key: 'spo2', label: 'Oxygen (SpO2)', unit: '%', Icon: Wind, color: 'text-teal-500', bg: 'bg-teal-500/10', placeholder: 'e.g. 98', min: 50, max: 100, step: 0.5 },
  { key: 'sleep', label: 'Sleep Duration', unit: 'hrs', Icon: Moon, color: 'text-purple-500', bg: 'bg-purple-500/10', placeholder: 'e.g. 7.5', min: 0, max: 24, step: 0.1 },
  { key: 'steps', label: 'Daily Steps', unit: 'steps', Icon: Footprints, color: 'text-amber-500', bg: 'bg-amber-500/10', placeholder: 'e.g. 6500', min: 0, max: 200000, step: 10 },
  { key: 'water', label: 'Add Water', unit: 'ml', Icon: Droplets, color: 'text-blue-500', bg: 'bg-blue-500/10', placeholder: 'e.g. 250', min: 0, max: 5000, step: 50 },
  { key: 'calories_burned', label: 'Add Calories Burned', unit: 'kcal', Icon: Flame, color: 'text-orange-500', bg: 'bg-orange-500/10', placeholder: 'e.g. 220', min: 0, max: 10000, step: 10 },
];

export const HealthVitalsPanel = ({ onUpdated, refreshTrigger = 0 }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [metricType, setMetricType] = useState('spo2');
  const [value, setValue] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadMetrics = useCallback(async () => {
    try {
      const res = await axios.get('/api/progress/health-metrics?days=14');
      setData(res.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load health tracker records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics, refreshTrigger]);

  const activeMeta = METRIC_META.find((m) => m.key === metricType) || METRIC_META[0];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (value === '') return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await axios.post('/api/progress/health-metrics', {
        metric_type: metricType,
        value: Number(value),
        provenance: 'manual',
        source_name: 'Manual Entry',
        notes: notes.trim() || undefined,
      });
      setValue('');
      setNotes('');
      setSuccess(`Saved ${activeMeta.label} reading (labeled Manual Entry).`);
      await loadMetrics();
      onUpdated?.();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save reading.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading health & vitals tracker..." />;

  const snap = data?.snapshot || {};
  const entries = (data?.entries || []).slice(0, 8);

  return (
    <div className="ft-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold text-navy-900 dark:text-white">
            Health & Vitals Tracker
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Real readings only — missing wearable values stay blank until synced from a device or entered manually.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <ProvenanceBadge kind="live" />
          <ProvenanceBadge kind="synchronized" />
          <ProvenanceBadge kind="manual" />
          <ProvenanceBadge kind="estimated" />
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadMetrics} />
      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* 6 Metric Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {METRIC_META.map(({ key, label, unit, Icon, color, bg }) => {
          const item = snap[key] || {};
          const hasVal = item.value !== null && item.value !== undefined && !(key === 'calories_burned' && item.value === 0 && !item.provenance);
          return (
            <div key={key} className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/45 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`w-8 h-8 rounded-xl ${bg} ${color} flex items-center justify-center shrink-0`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300 truncate">{label.replace('Add ', '')}</span>
                </div>
                {item.provenance ? (
                  <ProvenanceBadge kind={item.provenance} />
                ) : (
                  <span className="text-[10px] font-semibold text-slate-400">No data</span>
                )}
              </div>
              <div className="text-xl font-extrabold text-navy-900 dark:text-white">
                {hasVal ? `${item.value} ${unit}` : '—'}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {item.source_name || 'Connect wearable or log manually'}
              </p>
            </div>
          );
        })}
      </div>

      {/* Honest Manual Log Form */}
      <form onSubmit={handleSubmit} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-4">
          <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Metric</label>
          <select
            value={metricType}
            onChange={(e) => setMetricType(e.target.value)}
            className="ft-input w-full px-3 py-2 text-xs font-bold"
          >
            {METRIC_META.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label} ({m.unit})
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
            Value ({activeMeta.unit})
          </label>
          <input
            type="number"
            required
            min={activeMeta.min}
            max={activeMeta.max}
            step={activeMeta.step}
            placeholder={activeMeta.placeholder}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="ft-input w-full px-3 py-2 text-xs font-bold"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Note (optional)</label>
          <input
            type="text"
            placeholder="Morning check"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="ft-input w-full px-3 py-2 text-xs"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="ft-btn-primary w-full py-2 px-3 text-xs inline-flex items-center justify-center gap-1 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving' : 'Log'}</span>
          </button>
        </div>
      </form>

      {/* Recent Readings History */}
      {entries.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Recent Health Log Entries
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {entries.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-navy-900 dark:text-white capitalize">
                    {entry.metric_type.replace('_', ' ')}: {entry.value} {entry.unit}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {entry.date} · {entry.source_name}{entry.notes ? ` · ${entry.notes}` : ''}
                  </div>
                </div>
                <ProvenanceBadge kind={entry.provenance} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
