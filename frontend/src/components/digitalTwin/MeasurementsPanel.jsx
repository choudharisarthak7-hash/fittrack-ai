import React, { useState } from 'react';
import { Check, Pencil, Plus, Ruler, Trash2, X } from 'lucide-react';
import { MEASUREMENT_META, formatMeasurementDelta } from '../../utils/digitalTwinConfig';

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function emptyDraft() {
  return {
    measured_date: todayISO(),
    height_cm: '',
    weight_kg: '',
    shoulder_cm: '',
    chest_cm: '',
    waist_cm: '',
    hip_cm: '',
    arm_cm: '',
    thigh_cm: '',
    notes: '',
  };
}

export const MeasurementsPanel = ({
  latest,
  deltas,
  history,
  saving,
  onSave,
  onUpdate,
  onDelete,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const openCreate = () => {
    setEditingId(null);
    setDraft(emptyDraft());
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (entry) => {
    setEditingId(entry.id);
    setDraft({
      measured_date: entry.measured_date || todayISO(),
      height_cm: entry.height_cm ?? '',
      weight_kg: entry.weight_kg ?? '',
      shoulder_cm: entry.shoulder_cm ?? '',
      chest_cm: entry.chest_cm ?? '',
      waist_cm: entry.waist_cm ?? '',
      hip_cm: entry.hip_cm ?? '',
      arm_cm: entry.arm_cm ?? '',
      thigh_cm: entry.thigh_cm ?? '',
      notes: entry.notes || '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const payload = {
      measured_date: draft.measured_date || todayISO(),
      notes: (draft.notes || '').trim(),
    };
    let hasAnyValue = false;
    for (const meta of MEASUREMENT_META) {
      const raw = String(draft[meta.key] ?? '').trim();
      if (raw === '') {
        payload[meta.key] = null;
        continue;
      }
      const num = Number(raw);
      if (!Number.isFinite(num) || num < meta.min || num > meta.max) {
        setFormError(`${meta.label} must be between ${meta.min} and ${meta.max} ${meta.unit}.`);
        return;
      }
      payload[meta.key] = num;
      hasAnyValue = true;
    }

    if (!hasAnyValue) {
      setFormError('Enter at least one measurement value before saving.');
      return;
    }

    const res = editingId ? await onUpdate(editingId, payload) : await onSave(payload);
    if (res?.ok) {
      setFormOpen(false);
      setEditingId(null);
      setDraft(emptyDraft());
    } else if (res?.error) {
      setFormError(res.error);
    }
  };

  const sortedHistory = [...(history || [])].sort((a, b) => {
    if (a.measured_date !== b.measured_date) return a.measured_date < b.measured_date ? 1 : -1;
    return (b.id || 0) - (a.id || 0);
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-white flex items-center gap-2">
            <Ruler className="w-4 h-4 text-cyan-400" />
            Body Measurements
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Leave blank for unmeasured fields — values are never invented.
          </p>
        </div>
        {!formOpen && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs font-bold shadow-md shadow-cyan-900/30 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Log
          </button>
        )}
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-slate-900/80 border border-cyan-500/30 p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
              {editingId ? 'Edit Measurement' : 'New Measurement Entry'}
            </span>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="text-slate-400 hover:text-white"
              aria-label="Close measurement form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Date
            </label>
            <input
              type="date"
              value={draft.measured_date}
              onChange={(e) => setDraft((prev) => ({ ...prev, measured_date: e.target.value }))}
              className="w-full rounded-lg bg-slate-950/90 border border-slate-700/80 px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {MEASUREMENT_META.map((m) => (
              <div key={m.key}>
                <label className="block text-[10px] font-semibold text-slate-400 mb-1">
                  {m.label} ({m.unit})
                </label>
                <input
                  type="number"
                  step={m.step}
                  min={m.min}
                  max={m.max}
                  placeholder="—"
                  value={draft[m.key]}
                  onChange={(e) => setDraft((prev) => ({ ...prev, [m.key]: e.target.value }))}
                  className="w-full rounded-lg bg-slate-950/90 border border-slate-700/80 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-slate-400 mb-1">Notes (optional)</label>
            <input
              type="text"
              maxLength={500}
              placeholder="e.g. Morning fasted measurement"
              value={draft.notes}
              onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
              className="w-full rounded-lg bg-slate-950/90 border border-slate-700/80 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {formError && <p className="text-[11px] text-rose-400 font-medium">{formError}</p>}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white text-xs font-bold"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : editingId ? 'Update' : 'Save Entry'}
            </button>
          </div>
        </form>
      )}

      {/* Latest Snapshot */}
      <div className="grid grid-cols-2 gap-2">
        {MEASUREMENT_META.map((m) => {
          const val = latest?.[m.key];
          const deltaStr = formatMeasurementDelta(deltas?.[m.key], m.unit);
          return (
            <div
              key={m.key}
              className="rounded-xl bg-slate-900/60 border border-slate-800/80 px-3 py-2 flex flex-col"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {m.label}
              </span>
              <div className="flex items-baseline justify-between gap-1 mt-0.5">
                <span className="text-sm font-extrabold text-white">
                  {val !== null && val !== undefined ? `${val} ${m.unit}` : '—'}
                </span>
                {deltaStr && (
                  <span
                    className={`text-[10px] font-bold ${
                      deltas[m.key] > 0
                        ? 'text-cyan-300'
                        : deltas[m.key] < 0
                        ? 'text-emerald-300'
                        : 'text-slate-400'
                    }`}
                  >
                    {deltaStr}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* History List */}
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
          Saved History ({sortedHistory.length})
        </div>
        {sortedHistory.length === 0 ? (
          <div className="rounded-xl bg-slate-900/50 border border-dashed border-slate-700/70 p-3 text-center text-xs text-slate-400">
            No measurement logs yet. Click <span className="text-cyan-300 font-semibold">Log</span> to record your first dated entry.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
            {sortedHistory.map((entry) => {
              const summaryParts = [];
              if (entry.weight_kg != null) summaryParts.push(`${entry.weight_kg} kg`);
              if (entry.chest_cm != null) summaryParts.push(`C ${entry.chest_cm}`);
              if (entry.waist_cm != null) summaryParts.push(`W ${entry.waist_cm}`);
              if (entry.hip_cm != null) summaryParts.push(`H ${entry.hip_cm}`);
              if (entry.arm_cm != null) summaryParts.push(`A ${entry.arm_cm}`);
              if (entry.thigh_cm != null) summaryParts.push(`T ${entry.thigh_cm}`);
              if (entry.shoulder_cm != null) summaryParts.push(`S ${entry.shoulder_cm}`);

              return (
                <div
                  key={entry.id}
                  className="rounded-xl bg-slate-900/65 border border-slate-800/80 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-100">{entry.measured_date}</div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">
                      {summaryParts.join(' · ') || 'Height updated'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(entry)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800"
                      title="Edit record"
                      aria-label={`Edit measurement ${entry.measured_date}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {confirmDeleteId === entry.id ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await onDelete(entry.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-[10px] font-bold text-white"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-800"
                        title="Delete record"
                        aria-label={`Delete measurement ${entry.measured_date}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
