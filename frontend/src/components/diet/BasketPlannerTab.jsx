import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ShoppingBasket, Plus, Trash2, CheckCircle2, AlertCircle, Sparkles, Calculator } from 'lucide-react';
import { FoodImage } from './FoodImage';
import { LoadingState, ErrorBanner } from '../ui/StateViews';

const SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export const BasketPlannerTab = ({ onLogged }) => {
  const navigate = useNavigate();
  const [slot, setSlot] = useState('Breakfast');
  const [loading, setLoading] = useState(true);
  const [optionsData, setOptionsData] = useState(null);
  const [basket, setBasket] = useState([]); // [{ food_id, food_name, image_url, quantity_grams, base_serving_grams }]
  const [evaluation, setEvaluation] = useState(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const loadSlotOptions = useCallback(async (targetSlot) => {
    setLoading(true);
    setError('');
    try {
      const res = await axios.get(`/api/nutrition/basket-options?meal_slot=${encodeURIComponent(targetSlot)}`);
      setOptionsData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load meal options.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSlotOptions(slot);
    setBasket([]);
    setEvaluation(null);
    setSuccessMsg('');
  }, [slot, loadSlotOptions]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await axios.post('/api/nutrition/basket-evaluate', {
          meal_slot: slot,
          items: basket.map((b) => ({
            food_id: b.food_id,
            quantity_grams: Number(b.quantity_grams) || 100,
            meal_slot: slot,
            source: 'basket',
          })),
        });
        if (active) setEvaluation(res.data);
      } catch {}
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [basket, slot]);

  const addToBasket = (opt) => {
    setBasket((prev) => {
      const existing = prev.find((i) => i.food_id === opt.food_id);
      if (existing) {
        return prev.map((i) =>
          i.food_id === opt.food_id
            ? { ...i, quantity_grams: Math.round(Number(i.quantity_grams) + (opt.base_serving_grams || 100)) }
            : i
        );
      }
      return [
        ...prev,
        {
          food_id: opt.food_id,
          food_name: opt.food_name,
          image_url: opt.image_url,
          quantity_grams: opt.base_serving_grams || opt.quantity_grams || 100,
          base_serving_grams: opt.base_serving_grams || 100,
        },
      ];
    });
  };

  const logBasket = async () => {
    if (!basket.length) return;
    setSaving(true);
    setError('');
    try {
      const res = await axios.post('/api/nutrition/log-meal', {
        source: 'basket',
        items: basket.map((b) => ({
          food_id: b.food_id,
          quantity_grams: Number(b.quantity_grams) || 100,
          meal_slot: slot,
          source: 'basket',
        })),
      });
      setSuccessMsg(`Logged ${slot} basket (${res.data.logged_calories} kcal) into your daily tracker.`);
      setBasket([]);
      onLogged?.();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to log meal basket.');
    } finally {
      setSaving(false);
    }
  };

  const openInCalc = () => {
    const payload = basket.map((b) => ({ ...b, meal_slot: slot, source: 'basket' }));
    sessionStorage.setItem('fittrack_calc_import', JSON.stringify(payload));
    navigate('/nutrition-calculator', { state: { importedItems: payload, origin: 'basket' } });
  };

  const statusStyle = {
    on_target: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200',
    empty: 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300',
    low_protein: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-700/60 text-amber-800 dark:text-amber-200',
    over_calories: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-700/60 text-rose-800 dark:text-rose-200',
    under_both: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-700/60 text-amber-800 dark:text-amber-200',
    under_calories: 'bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-700/60 text-teal-800 dark:text-teal-200',
  };

  return (
    <div className="space-y-5 ft-fade-in">
      {/* Meal Slot Switcher */}
      <div className="ft-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-navy-900 dark:text-white flex items-center gap-2">
            <ShoppingBasket className="w-5 h-5 text-teal-500" />
            <span>Flexible Basket-Based Meal Planner</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Choose what is available at home — AI checks your selection against the meal target and recommends quantity adjustments or swaps.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SLOTS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSlot(s)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                slot === s
                  ? 'bg-navy-900 text-white dark:bg-teal-500 dark:text-navy-950 keep-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <ErrorBanner message={error} />
      {optionsData?.warning && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700/60 text-amber-800 dark:text-amber-200 text-xs">
          {optionsData.warning}
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Options Grid */}
        <div className="lg:col-span-7 space-y-3">
          {optionsData?.slot_target && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-navy-900 dark:text-white">{slot} Target:</span>
              <span className="px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-bold">
                {optionsData.slot_target.calories} kcal
              </span>
              <span className="px-2.5 py-1 rounded-full bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 font-bold">
                {optionsData.slot_target.protein_g}g protein
              </span>
              <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                {optionsData.slot_target.share_pct}% of daily budget
              </span>
            </div>
          )}

          {loading ? (
            <LoadingState label={`Finding ${slot} options matching your preferences...`} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(optionsData?.options || []).map((opt) => {
                const inBasket = basket.some((b) => b.food_id === opt.food_id);
                return (
                  <div
                    key={opt.food_id}
                    className={`ft-card p-3 flex gap-3 items-center transition ${
                      inBasket ? 'ring-2 ring-teal-500/60' : ''
                    }`}
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0">
                      <FoodImage src={opt.image_url} alt={opt.food_name} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-navy-900 dark:text-white truncate">{opt.food_name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {opt.calories} kcal · P {opt.protein_g}g · {opt.base_serving_grams}g
                      </p>
                      <button
                        type="button"
                        onClick={() => addToBasket(opt)}
                        className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-500 hover:bg-teal-600 text-white text-[11px] font-bold transition"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{inBasket ? 'Add More' : 'Add to Basket'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Basket & Evaluation Panel */}
        <div className="lg:col-span-5">
          <div className="ft-card p-5 space-y-4 sticky top-20">
            <h3 className="text-sm font-extrabold text-navy-900 dark:text-white">
              Your {slot} Basket ({basket.length})
            </h3>

            {basket.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                Pick one or more dishes from the left to compare against your {slot.toLowerCase()} target.
              </p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {basket.map((item) => (
                  <div
                    key={item.food_id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
                  >
                    <span className="text-xs font-bold text-navy-900 dark:text-white truncate flex-1">{item.food_name}</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={10}
                        max={2000}
                        value={item.quantity_grams}
                        onChange={(e) =>
                          setBasket((prev) =>
                            prev.map((b) =>
                              b.food_id === item.food_id ? { ...b, quantity_grams: e.target.value } : b
                            )
                          )
                        }
                        className="ft-input w-16 px-2 py-1 text-xs font-bold text-right"
                      />
                      <span className="text-[11px] text-slate-500">g</span>
                      <button
                        type="button"
                        onClick={() => setBasket((prev) => prev.filter((b) => b.food_id !== item.food_id))}
                        className="p-1 text-slate-400 hover:text-rose-500"
                        aria-label={`Remove ${item.food_name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {evaluation && (
              <div className={`p-3.5 rounded-2xl border space-y-2 text-xs ${statusStyle[evaluation.status] || statusStyle.empty}`}>
                <div className="flex items-start gap-2 font-bold">
                  {evaluation.status === 'on_target' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{evaluation.summary}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                  <div>
                    Calories: <strong>{evaluation.totals.calories}</strong> / {evaluation.target.calories} kcal ({evaluation.calorie_fulfillment_pct}%)
                  </div>
                  <div>
                    Protein: <strong>{evaluation.totals.protein_g}g</strong> / {evaluation.target.protein_g}g ({evaluation.protein_fulfillment_pct}%)
                  </div>
                </div>

                {evaluation.quantity_suggestions?.length > 0 && (
                  <div className="pt-2 border-t border-current/15 space-y-1">
                    <div className="font-bold flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      <span>AI Adjustment Suggestions:</span>
                    </div>
                    {evaluation.quantity_suggestions.map((tip, i) => (
                      <p key={i} className="text-[11px] opacity-90">• {tip}</p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {basket.length > 0 && (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={logBasket}
                  className="ft-btn-primary w-full py-2.5 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{saving ? 'Logging...' : `Log ${slot} Basket`}</span>
                </button>
                <button
                  type="button"
                  onClick={openInCalc}
                  className="ft-btn-secondary w-full py-2 text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <Calculator className="w-3.5 h-3.5 text-teal-500" />
                  <span>Open in Nutrition Calculator</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
