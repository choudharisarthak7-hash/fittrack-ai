import React, { useState, useEffect } from 'react';
import { X, Shield, CheckCircle2 } from 'lucide-react';

const ALL_METRICS = [
  { key: 'heart_rate', label: 'Heart Rate (BPM)' },
  { key: 'spo2', label: 'Blood Oxygen (SpO2 %)' },
  { key: 'sleep_session', label: 'Sleep Duration & Sessions' },
  { key: 'sleep_stage', label: 'Sleep Stages' },
  { key: 'active_energy', label: 'Active Calories Burned' },
  { key: 'total_energy', label: 'Total Energy Expenditure' },
  { key: 'steps', label: 'Daily Step Count' },
  { key: 'distance', label: 'Distance Walked / Run' },
  { key: 'workout', label: 'Exercise Sessions' },
];

export const PermissionDialog = ({
  isOpen,
  source,
  existingPermissions = [],
  onSavePermissions,
  onClose,
}) => {
  const [selected, setSelected] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !source) return;
    const map = {};
    ALL_METRICS.forEach((m) => {
      const match = existingPermissions.find(
        (p) => p.source === source && p.metric_type === m.key
      );
      map[m.key] = match ? !!match.granted : false;
    });
    setSelected(map);
  }, [isOpen, source, existingPermissions]);

  if (!isOpen || !source) return null;

  const toggle = (key) => {
    setSelected((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const grantedList = Object.keys(selected).filter((k) => selected[k]);
      const revokedList = Object.keys(selected).filter((k) => !selected[k]);
      if (grantedList.length > 0) {
        await onSavePermissions({ source, metrics: grantedList, granted: true, consent_note: 'User consented via Permission Dialog' });
      }
      if (revokedList.length > 0) {
        await onSavePermissions({ source, metrics: revokedList, granted: false, consent_note: 'User revoked via Permission Dialog' });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md">
      <div className="glass-card w-full max-w-lg rounded-3xl p-6 border border-slate-800 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">Health Data Permissions</h3>
              <p className="text-xs text-slate-400">
                Explicitly control which metrics <strong className="text-cyan-300">{source}</strong> may sync.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {ALL_METRICS.map((m) => (
            <label
              key={m.key}
              className="flex items-center justify-between p-3 rounded-2xl bg-slate-900/80 border border-slate-800 cursor-pointer hover:border-slate-700"
            >
              <span className="text-xs font-bold text-slate-200">{m.label}</span>
              <input
                type="checkbox"
                checked={!!selected[m.key]}
                onChange={() => toggle(m.key)}
                className="w-4 h-4 accent-cyan-500 cursor-pointer"
              />
            </label>
          ))}
        </div>

        <p className="text-[11px] text-slate-500">
          Revoking a permission immediately blocks future backend ingestion for that metric from this provider.
        </p>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-extrabold text-xs flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Consent'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
