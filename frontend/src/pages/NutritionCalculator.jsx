import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Calculator,
  Plus,
  Trash2,
  Search,
  ScanLine,
  Utensils,
  CheckCircle2,
  Info,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useChartTheme } from '../utils/chartTheme';
import { ErrorBanner, LoadingState, ProvenanceBadge, EmptyState } from '../components/ui/StateViews';
import { FoodImage } from '../components/diet/FoodImage';

const MEAL_SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export const NutritionCalculator = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const chartTheme = useChartTheme();

  const [loading, setLoading] = useState(true);
  const [daily, setDaily] = useState(null);
  const [history, setHistory] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeInputTab, setActiveInputTab] = useState('manual'); // manual | custom | camera
  const [mealSlot, setMealSlot] = useState('Lunch');

  const [draftItems, setDraftItems] = useState([]);
  const [calcResult, setCalcResult] = useState(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [customForm, setCustomForm] = useState({
    food_name: '',
    quantity_grams: 100,
    calories: '',
    protein_g: '',
    carbs_g: '',
    fats_g: '',
    fiber_g: '',
  });

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [dailyRes, histRes, foodsRes] = await Promise.all([
        axios.get('/api/nutrition/daily'),
        axios.get('/api/nutrition/history?days=7'),
        axios.get('/api/diet/foods'),
      ]);
      setDaily(dailyRes.data);
      setHistory(histRes.data?.series || []);
      setCatalog(foodsRes.data?.foods || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load nutrition data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Import items sent from AI Food Camera or Basket Planner
  useEffect(() => {
    const incoming = location.state?.importedItems;
    let parsed = incoming;
    if (!parsed) {
      try {
        const raw = sessionStorage.getItem('fittrack_calc_import');
        if (raw) parsed = JSON.parse(raw);
      } catch {}
    }
    if (Array.isArray(parsed) && parsed.length > 0) {
      setDraftItems(
        parsed.map((it, idx) => ({
          uid: `imp-${Date.now()}-${idx}`,
          food_id: it.food_id || null,
          custom_item: it.custom_item || null,
          food_name: it.food_name || it.custom_item?.food_name || 'Food Item',
          image_url: it.image_url || '',
          quantity_grams: Number(it.quantity_grams || 100),
          meal_slot: it.meal_slot || 'Lunch',
          source: it.source || 'ai_camera',
        }))
      );
      setSuccessMsg(`Imported ${parsed.length} item(s) into the centralized Nutrition Calculator. Review and log below.`);
      sessionStorage.removeItem('fittrack_calc_import');
    }
  }, [location.state]);

  // Recalculate draft items centrally via backend whenever draft changes
  useEffect(() => {
    if (draftItems.length === 0) {
      setCalcResult(null);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const payload = {
          items: draftItems.map((it) => ({
            food_id: it.food_id || undefined,
            custom_item: it.custom_item || undefined,
            quantity_grams: Number(it.quantity_grams) || 100,
            meal_slot: it.meal_slot,
            source: it.source,
          })),
        };
        const res = await axios.post('/api/nutrition/calculate', payload);
        setCalcResult(res.data);
      } catch (err) {
        setError(err.response?.data?.detail || 'Calculation failed.');
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [draftItems]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalog.slice(0, 12);
    return catalog
      .filter((f) => f.name.toLowerCase().includes(q) || f.cuisine?.toLowerCase().includes(q) || f.category?.toLowerCase().includes(q))
      .slice(0, 18);
  }, [catalog, searchQuery]);

  const addCatalogItem = (food) => {
    setDraftItems((prev) => [
      ...prev,
      {
        uid: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        food_id: food.id,
        custom_item: null,
        food_name: food.name,
        image_url: food.image_url || '',
        quantity_grams: Number(food.serving_grams || 100),
        meal_slot: mealSlot,
        source: 'manual',
      },
    ]);
  };

  const addCustomItem = (e) => {
    e.preventDefault();
    if (!customForm.food_name.trim() || customForm.calories === '') return;
    const grams = Math.max(1, Number(customForm.quantity_grams) || 100);
    setDraftItems((prev) => [
      ...prev,
      {
        uid: `custom-${Date.now()}`,
        food_id: null,
        food_name: customForm.food_name.trim(),
        image_url: '',
        quantity_grams: grams,
        meal_slot: mealSlot,
        source: 'manual',
        custom_item: {
          food_name: customForm.food_name.trim(),
          base_serving_grams: grams,
          calories: Number(customForm.calories) || 0,
          protein_g: Number(customForm.protein_g) || 0,
          carbs_g: Number(customForm.carbs_g) || 0,
          fats_g: Number(customForm.fats_g) || 0,
          fiber_g: Number(customForm.fiber_g) || 0,
        },
      },
    ]);
    setCustomForm({ food_name: '', quantity_grams: 100, calories: '', protein_g: '', carbs_g: '', fats_g: '', fiber_g: '' });
  };

  const logDraftMeal = async () => {
    if (!draftItems.length) return;
    setSubmitting(true);
    setError('');
    try {
      const hasCam = draftItems.some((i) => i.source === 'ai_camera');
      const res = await axios.post('/api/nutrition/log-meal', {
        source: hasCam ? 'ai_camera' : 'manual',
        items: draftItems.map((it) => ({
          food_id: it.food_id || undefined,
          custom_item: it.custom_item || undefined,
          quantity_grams: Number(it.quantity_grams) || 100,
          meal_slot: it.meal_slot,
          source: it.source,
        })),
      });
      setSuccessMsg(`Logged ${res.data.count} item(s) (+${res.data.logged_calories} kcal). Daily totals updated across all modules.`);
      setDraftItems([]);
      setCalcResult(null);
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to log meal.');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteLoggedItem = async (logId) => {
    try {
      await axios.delete(`/api/nutrition/logs/${logId}`);
      await loadAll();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to delete entry.');
    }
  };

  if (loading) return <LoadingState label="Loading centralized nutrition engine..." />;

  const macros = daily?.gaps?.macros || {};
  const micros = daily?.gaps?.micronutrients || [];

  return (
    <div className="space-y-6 pb-12 ft-fade-in">
      {/* Header */}
      <div className="ft-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60 mb-2">
            <Calculator className="w-3.5 h-3.5" />
            <span>Centralized Nutrition Engine</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 dark:text-white tracking-tight">
            Nutrition Calculator
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Single source of truth for AI Food Camera, Diet Planner baskets, and manual entries — including fiber, vitamins & minerals.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate('/food-camera')}
            className="ft-btn-primary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
          >
            <ScanLine className="w-4 h-4" />
            <span>Scan Food Photo</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/diet')}
            className="ft-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
          >
            <Utensils className="w-4 h-4 text-teal-500" />
            <span>Diet Planner</span>
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadAll} />
      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Daily Target vs Actual Macros */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {[
          { key: 'calories', label: 'Calories', unit: 'kcal', color: 'bg-teal-500', text: 'text-teal-600 dark:text-teal-400' },
          { key: 'protein_g', label: 'Protein', unit: 'g', color: 'bg-purple-500', text: 'text-purple-600 dark:text-purple-400' },
          { key: 'carbs_g', label: 'Carbs', unit: 'g', color: 'bg-blue-500', text: 'text-blue-600 dark:text-blue-400' },
          { key: 'fats_g', label: 'Fats', unit: 'g', color: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' },
          { key: 'fiber_g', label: 'Fiber', unit: 'g', color: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' },
        ].map(({ key, label, unit, color, text }) => {
          const stat = macros[key] || { actual: 0, target: 1, percent: 0 };
          return (
            <div key={key} className="ft-card p-4">
              <div className="flex items-center justify-between text-xs font-bold mb-1">
                <span className="text-slate-500 dark:text-slate-400 uppercase tracking-wide">{label}</span>
                <span className={text}>{Math.round(stat.percent)}%</span>
              </div>
              <div className="text-xl font-extrabold text-navy-900 dark:text-white">
                {stat.actual}
                <span className="text-xs font-semibold text-slate-400 ml-1">/ {stat.target} {unit}</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${Math.min(100, stat.percent)}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Split: Builder vs Draft Result */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 ft-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">Add Foods to Calculator</h2>
            <select
              aria-label="Select meal slot"
              value={mealSlot}
              onChange={(e) => setMealSlot(e.target.value)}
              className="ft-input px-2.5 py-1.5 text-xs font-bold"
            >
              {MEAL_SLOTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="flex gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/70">
            {[
              { id: 'manual', label: 'Food Database' },
              { id: 'custom', label: 'Custom Entry' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveInputTab(tab.id)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                  activeInputTab === tab.id
                    ? 'bg-white dark:bg-navy-900 text-teal-600 dark:text-teal-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeInputTab === 'manual' ? (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Chapati, Dal, Rice, Chicken, Poha..."
                  className="ft-input w-full pl-9 pr-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {filteredCatalog.map((food) => (
                  <div
                    key={food.id}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/70"
                  >
                    <div className="w-11 h-11 rounded-lg overflow-hidden shrink-0">
                      <FoodImage src={food.image_url} alt={food.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-navy-900 dark:text-white truncate">{food.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {Math.round(food.calories)} kcal · P {food.protein_g}g · Fib {food.fiber_g}g · {food.serving_grams}g
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addCatalogItem(food)}
                      className="p-2 rounded-lg bg-teal-500 hover:bg-teal-600 text-white transition"
                      aria-label={`Add ${food.name}`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={addCustomItem} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Food name (e.g., Homemade Paneer Bhurji)"
                value={customForm.food_name}
                onChange={(e) => setCustomForm((f) => ({ ...f, food_name: e.target.value }))}
                className="ft-input w-full px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  ['quantity_grams', 'Grams'],
                  ['calories', 'Calories'],
                  ['protein_g', 'Protein (g)'],
                  ['carbs_g', 'Carbs (g)'],
                  ['fats_g', 'Fats (g)'],
                  ['fiber_g', 'Fiber (g)'],
                ].map(([field, lbl]) => (
                  <label key={field} className="block">
                    <span className="text-[10px] font-bold uppercase text-slate-500">{lbl}</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      required={field === 'calories'}
                      value={customForm[field]}
                      onChange={(e) => setCustomForm((f) => ({ ...f, [field]: e.target.value }))}
                      className="ft-input w-full px-2.5 py-1.5 text-sm mt-0.5"
                    />
                  </label>
                ))}
              </div>
              <button type="submit" className="ft-btn-primary w-full py-2.5 text-sm inline-flex items-center justify-center gap-1.5">
                <Plus className="w-4 h-4" />
                <span>Add Custom Item</span>
              </button>
            </form>
          )}
        </div>

        {/* Live Calculation Breakdown */}
        <div className="lg:col-span-6 ft-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-500" />
              <span>Multi-Food Meal Calculator ({draftItems.length})</span>
            </h2>
            {draftItems.length > 0 && (
              <button
                type="button"
                onClick={() => { setDraftItems([]); setCalcResult(null); }}
                className="text-xs font-semibold text-rose-500 hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          {draftItems.length === 0 ? (
            <EmptyState
              icon={Calculator}
              title="No items in calculator yet"
              description="Add items from the database, enter a custom food, or import detected foods from the AI Food Camera."
            />
          ) : (
            <div className="space-y-3">
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {draftItems.map((it) => {
                  const resItem = calcResult?.items?.find((_, idx) => draftItems[idx]?.uid === it.uid);
                  return (
                    <div
                      key={it.uid}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/70 bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center gap-2 justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-navy-900 dark:text-white truncate">{it.food_name}</span>
                          <ProvenanceBadge kind={it.source === 'ai_camera' ? 'estimated' : 'manual'} label={it.source === 'ai_camera' ? 'Camera' : it.meal_slot} />
                        </div>
                        {resItem && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {resItem.calories} kcal · P {resItem.protein_g}g · C {resItem.carbs_g}g · F {resItem.fats_g}g · Fib {resItem.fiber_g}g
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={5}
                          max={2000}
                          value={it.quantity_grams}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((d) => (d.uid === it.uid ? { ...d, quantity_grams: e.target.value } : d))
                            )
                          }
                          className="ft-input w-16 px-2 py-1 text-xs font-bold text-right"
                        />
                        <span className="text-[11px] text-slate-500">g</span>
                        <button
                          type="button"
                          onClick={() => setDraftItems((prev) => prev.filter((d) => d.uid !== it.uid))}
                          className="p-1 text-slate-400 hover:text-rose-500"
                          aria-label={`Remove ${it.food_name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {calcResult?.totals && (
                <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800/50 space-y-2">
                  <div className="flex flex-wrap justify-between gap-2 text-xs font-bold">
                    <span className="text-teal-800 dark:text-teal-200">Calculated Meal Total</span>
                    <span className="text-navy-900 dark:text-white">{calcResult.totals.calories} kcal</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-[11px] text-center">
                    <div><span className="text-slate-500 block">Protein</span><strong>{calcResult.totals.protein_g}g</strong></div>
                    <div><span className="text-slate-500 block">Carbs</span><strong>{calcResult.totals.carbs_g}g</strong></div>
                    <div><span className="text-slate-500 block">Fats</span><strong>{calcResult.totals.fats_g}g</strong></div>
                    <div><span className="text-slate-500 block">Fiber</span><strong>{calcResult.totals.fiber_g}g</strong></div>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-[10px] text-slate-600 dark:text-slate-300 pt-2 border-t border-teal-200/60 dark:border-teal-800/40 text-center">
                    <span>Iron: <b>{calcResult.totals.iron_mg}mg</b></span>
                    <span>Ca: <b>{calcResult.totals.calcium_mg}mg</b></span>
                    <span>K: <b>{calcResult.totals.potassium_mg}mg</b></span>
                    <span>Na: <b>{calcResult.totals.sodium_mg}mg</b></span>
                    <span>Vit C: <b>{calcResult.totals.vitamin_c_mg}mg</b></span>
                    <span>Vit D: <b>{calcResult.totals.vitamin_d_mcg}µg</b></span>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={logDraftMeal}
                className="w-full ft-btn-primary py-3 text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? 'Saving...' : 'Log Meal to Daily Tracker'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Micronutrients & 7-day Nutrition Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 ft-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">Vitamins, Minerals & Fiber</h2>
            <ProvenanceBadge kind="estimated" label="RDA Est." />
          </div>
          <div className="space-y-2.5">
            {micros.map((m) => (
              <div key={m.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{m.label}</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    <strong className="text-navy-900 dark:text-white">{m.actual}</strong> / {m.target} {m.unit} ({Math.round(m.percent)}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      m.is_limit && m.percent > 100 ? 'bg-rose-500' : m.is_limit ? 'bg-amber-500' : 'bg-teal-500'
                    }`}
                    style={{ width: `${Math.min(100, m.percent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 ft-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-navy-900 dark:text-white">7-Day Intake History</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
                <XAxis dataKey="label" tick={chartTheme.tick} stroke={chartTheme.axis} />
                <YAxis tick={chartTheme.tick} stroke={chartTheme.axis} />
                <Tooltip contentStyle={chartTheme.tooltipStyle} itemStyle={chartTheme.itemStyle} labelStyle={chartTheme.labelStyle} />
                <Bar dataKey="calories" name="Calories (kcal)" fill={chartTheme.teal} radius={[6, 6, 0, 0]} />
                <Bar dataKey="calorie_target" name="Target (kcal)" fill={chartTheme.purple} opacity={0.35} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Meal-wise Breakdown Today */}
      <div className="ft-card p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-sm font-bold text-navy-900 dark:text-white">Today's Meal-Wise Log ({daily?.date})</h2>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <Info className="w-3.5 h-3.5" />
            <span>Values calculated from IFCT 2017 / USDA estimates</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(daily?.meals || []).map((meal) => (
            <div key={meal.meal_slot} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-navy-900 dark:text-white">{meal.meal_slot}</h3>
                <span className="text-xs font-bold text-teal-600 dark:text-teal-400">
                  {meal.totals.calories} kcal · P {meal.totals.protein_g}g
                </span>
              </div>
              {meal.items.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No items logged for {meal.meal_slot}.</p>
              ) : (
                <div className="space-y-1.5">
                  {meal.items.map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between gap-2 text-xs bg-white dark:bg-navy-900 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/70">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-navy-900 dark:text-white truncate">{entry.food_name}</span>
                          <ProvenanceBadge
                            kind={entry.source === 'ai_camera' ? 'estimated' : 'manual'}
                            label={entry.source === 'ai_camera' ? 'Camera' : entry.source === 'basket' ? 'Basket' : entry.source === 'planned' ? 'Plan' : 'Manual'}
                          />
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {entry.calories} kcal · P {entry.protein_g}g · Fib {entry.fiber_g}g
                          {entry.quantity_grams ? ` · ${entry.quantity_grams}g` : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteLoggedItem(entry.id)}
                        className="p-1 text-slate-400 hover:text-rose-500"
                        aria-label={`Delete ${entry.food_name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
