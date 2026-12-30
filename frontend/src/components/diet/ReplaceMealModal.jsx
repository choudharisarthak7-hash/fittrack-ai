import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { X, ArrowRightLeft, Check, Sparkles, IndianRupee, Search } from 'lucide-react';
import { FoodImage } from './FoodImage';

export const ReplaceMealModal = ({ meal, onClose, onConfirmReplace }) => {
  const [loading, setLoading] = useState(true);
  const [original, setOriginal] = useState(meal);
  const [alternatives, setAlternatives] = useState([]);
  const [selected, setSelected] = useState(null);
  const [customPortion, setCustomPortion] = useState(1.0);
  const [searchQuery, setSearchQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchAlternatives = (q = '') => {
    if (!meal?.planned_meal_id) return;
    setLoading(true);
    axios
      .get(`/api/diet/meals/${meal.planned_meal_id}/alternatives`, {
        params: q.trim() ? { q: q.trim() } : {},
      })
      .then((res) => {
        if (res.data.original) setOriginal(res.data.original);
        const alts = res.data.alternatives || [];
        setAlternatives(alts);
        if (alts.length > 0) {
          setSelected(alts[0]);
          setCustomPortion(alts[0].portion_multiplier || 1.0);
        } else {
          setSelected(null);
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const t = setTimeout(() => fetchAlternatives(searchQuery), 150);
    return () => clearTimeout(t);
  }, [meal?.planned_meal_id, searchQuery]);

  const handleSelectAlt = (alt) => {
    setSelected(alt);
    setCustomPortion(alt.portion_multiplier || 1.0);
  };

  const handleConfirm = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await onConfirmReplace(meal.planned_meal_id, selected.id, customPortion || selected.portion_multiplier || 1.0);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const fmtDiff = (val, unit = '') => {
    if (val === 0) return `0${unit}`;
    return val > 0 ? `+${val}${unit}` : `${val}${unit}`;
  };

  const selectedScale = selected ? (customPortion / (selected.portion_multiplier || 1.0)) : 1.0;
  const selKcal = selected ? Math.round(selected.calories * selectedScale) : 0;
  const selProt = selected ? +(selected.protein_g * selectedScale).toFixed(1) : 0;
  const selFib = selected ? +(selected.fiber_g * selectedScale).toFixed(1) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="glass-card w-full max-w-4xl rounded-3xl border border-slate-700/80 overflow-hidden shadow-2xl my-auto">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ArrowRightLeft className="w-5 h-5 text-cyan-400" />
            <div>
              <h3 className="text-lg font-extrabold text-white">Smart Meal Replacement ({meal.meal_slot})</h3>
              <p className="text-xs text-slate-400">Matched to your diet preference, allergies &amp; nutrition goals. Totals recalculate automatically.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-full bg-slate-800 text-slate-300 hover:bg-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search compatible replacements (e.g., Paneer, Dal, Idli, Egg, Poha)..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <>
              {/* Original vs Selected Comparison Banner */}
              {original && selected && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-900/80 p-4 rounded-2xl border border-slate-800">
                  <div className="space-y-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Current Meal</span>
                    <div className="flex items-center gap-3">
                      <FoodImage src={original.image_url} alt={original.name} dietType={original.diet_type} className="w-16 h-16 rounded-xl shrink-0" />
                      <div>
                        <div className="text-sm font-bold text-white">{original.name}</div>
                        <div className="text-xs text-slate-400">{original.serving_size} × {original.portion_multiplier}</div>
                        <div className="text-xs font-semibold text-cyan-300 mt-1">
                          {original.calories} kcal • P:{original.protein_g}g • C:{original.carbs_g}g • Fib:{original.fiber_g}g
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 border-t md:border-t-0 md:border-l border-slate-800 pt-3 md:pt-0 md:pl-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> Selected Replacement
                      </span>
                      <div className="flex items-center gap-1">
                        {[0.75, 1.0, 1.25, 1.5].map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setCustomPortion(p)}
                            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                              Math.abs(customPortion - p) < 0.05 ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {p}x
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <FoodImage src={selected.image_url} alt={selected.name} dietType={selected.diet_type} className="w-16 h-16 rounded-xl shrink-0" />
                      <div>
                        <div className="text-sm font-bold text-white">{selected.name}</div>
                        <div className="text-xs text-slate-400">{selected.serving_size} × {customPortion} ({Math.round(selected.serving_grams * selectedScale)}g)</div>
                        <div className="text-xs font-semibold text-emerald-300 mt-1">
                          {selKcal} kcal ({fmtDiff(selKcal - original.calories)}) • P:{selProt}g ({fmtDiff(+(selProt - original.protein_g).toFixed(1), 'g')}) • Fib:{selFib}g
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Candidate cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {alternatives.map((alt) => {
                  const isSel = selected?.id === alt.id;
                  return (
                    <button
                      type="button"
                      key={alt.id}
                      onClick={() => handleSelectAlt(alt)}
                      className={`text-left rounded-2xl border p-3 transition flex gap-3 ${
                        isSel
                          ? 'bg-cyan-950/40 border-cyan-500 shadow-lg shadow-cyan-500/10'
                          : 'bg-slate-800/50 border-slate-700/60 hover:border-slate-600'
                      }`}
                    >
                      <FoodImage src={alt.image_url} alt={alt.name} dietType={alt.diet_type} className="w-24 h-24 rounded-xl shrink-0" />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-bold text-white line-clamp-2">{alt.name}</span>
                          {isSel && <Check className="w-4 h-4 text-cyan-400 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {alt.cuisine} • {alt.portion_details?.scaled_serving_label || `${alt.serving_size} (${alt.portion_multiplier}x)`}
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-bold">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-cyan-300">{alt.calories} kcal</span>
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-emerald-300">P {alt.protein_g}g</span>
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-sky-300">C {alt.carbs_g}g</span>
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-200">Fib {alt.fiber_g}g</span>
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 inline-flex items-center">
                            <IndianRupee className="w-2.5 h-2.5" />{alt.estimated_cost_inr}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              {alternatives.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-6">No compatible alternatives matched your search.</p>
              )}
            </>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-900/90 border-t border-slate-800 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={!selected || submitting}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 text-white font-extrabold text-xs shadow-lg shadow-cyan-500/20"
          >
            {submitting ? 'Replacing...' : 'Confirm Replacement'}
          </button>
        </div>
      </div>
    </div>
  );
};
