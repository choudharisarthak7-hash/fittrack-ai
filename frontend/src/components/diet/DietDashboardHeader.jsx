import React, { useState } from 'react';
import {
  Sparkles,
  Droplets,
  Plus,
  Minus,
  SlidersHorizontal,
  Save,
  Flame,
  Info,
} from 'lucide-react';

const ALLERGY_OPTIONS = ['Dairy', 'Peanuts', 'Gluten', 'Soy', 'Eggs', 'Tree Nuts', 'Fish/Seafood', 'Sesame'];
const GOAL_OPTIONS = [
  { value: 'Weight Gain', label: 'Weight Gain' },
  { value: 'Weight Loss', label: 'Weight Loss' },
  { value: 'Muscle Building', label: 'Muscle Building' },
  { value: 'General Fitness', label: 'General Workout / Fitness' },
  { value: 'Yoga', label: 'Yoga' },
  { value: 'Sports Training', label: 'Sports Training' },
];
const ACTIVITY_OPTIONS = ['Sedentary', 'Light', 'Moderate', 'Active', 'Athlete'];
const PREF_OPTIONS = ['Veg', 'Non-Veg', 'Eggetarian', 'Vegan', 'Both'];
const SCHEDULE_OPTIONS = ['Morning', 'Afternoon', 'Evening', 'Rest Day'];

const ProgressRing = ({ percent, size = 128, stroke = 11, color = '#06b6d4', label, value, sublabel }) => {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex flex-col items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="rgba(51,65,85,0.55)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</span>
        <span className="text-xl font-black text-white leading-tight">{value}</span>
        {sublabel && <span className="text-[10px] font-semibold text-cyan-400">{sublabel}</span>}
      </div>
    </div>
  );
};

const MacroProgressBar = ({ label, consumed, target, unit = 'g', colorClass, bgClass }) => {
  const pct = target > 0 ? Math.min(100, Math.round((consumed / target) * 100)) : 0;
  return (
    <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 space-y-2.5 backdrop-blur-sm">
      <div className="flex items-center justify-between text-xs">
        <span className="font-bold text-slate-400 uppercase tracking-wider">{label}</span>
        <span className="font-black text-white">
          {consumed}{unit}
          <span className="text-slate-500 font-semibold"> / {target}{unit}</span>
        </span>
      </div>
      <div className="w-full h-2 bg-slate-800/90 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${colorClass}`} style={{ width: `${pct}%` }} />
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span className={`font-bold ${bgClass}`}>{pct}%</span>
        <span className="text-slate-500">{Math.max(0, +(target - consumed).toFixed(1))}{unit} left</span>
      </div>
    </div>
  );
};

export const DietDashboardHeader = ({
  dashboard,
  onSavePreferences,
  onAddWater,
  onUpdateWaterTarget,
}) => {
  const { user, targets, consumed, water, weekly_summary } = dashboard;

  const [showCustomize, setShowCustomize] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customWaterInput, setCustomWaterInput] = useState('');
  const [editingWaterTarget, setEditingWaterTarget] = useState(false);
  const [waterTargetDraft, setWaterTargetDraft] = useState(water.water_target || 3000);
  const [prefs, setPrefs] = useState({
    fitness_goal: user.fitness_goal || 'Muscle Building',
    age: user.age || 25,
    height: user.height || 170,
    weight: user.weight || 70,
    target_weight: user.target_weight || user.weight || 70,
    activity_level: user.activity_level || 'Moderate',
    diet_preference: user.diet_preference || 'Both',
    allergies: user.allergies || [],
    dietary_restrictions: user.dietary_restrictions || '',
    workout_schedule: user.workout_schedule || 'Morning',
    budget_level: user.budget_level || 'Moderate',
    preferred_cuisine: user.preferred_cuisine || 'All',
  });

  const calPct = targets.daily_calories > 0 ? Math.round((consumed.calories / targets.daily_calories) * 100) : 0;
  const waterPct = water.water_target > 0 ? Math.min(100, Math.round((water.water_ml / water.water_target) * 100)) : 0;

  const toggleAllergy = (item) => {
    setPrefs((prev) => ({
      ...prev,
      allergies: prev.allergies.includes(item)
        ? prev.allergies.filter((a) => a !== item)
        : [...prev.allergies, item],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSavePreferences({
        ...prefs,
        age: prefs.age ? parseInt(prefs.age, 10) : undefined,
        height: prefs.height ? parseFloat(prefs.height) : undefined,
        weight: parseFloat(prefs.weight),
        target_weight: parseFloat(prefs.target_weight),
      });
      setShowCustomize(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Clean Hero Summary Card */}
      <div className="glass-card rounded-3xl p-6 md:p-7 border border-slate-800/90 bg-gradient-to-br from-slate-900 via-slate-900/95 to-cyan-950/30 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-cyan-300 bg-cyan-950/80 px-3 py-1 rounded-full border border-cyan-800/70">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Daily Diet Plan
              </span>
              <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-800/70">
                {targets.goal}
              </span>
              <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-slate-800/90 text-slate-300 border border-slate-700/80">
                {user.diet_preference} • {user.age}y • {user.height}cm • {user.weight} → {user.target_weight} kg
              </span>
              {targets.tdee && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-900 text-cyan-300 border border-slate-700/70">
                  <Info className="w-3 h-3" /> BMR {targets.bmr} • TDEE {targets.tdee} kcal (Est.)
                </span>
              )}
            </div>

            <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
              Your Nutrition Overview, {user.full_name?.split(' ')[0]}
            </h1>
            <p className="text-xs md:text-sm text-slate-400 leading-relaxed">{targets.strategy_summary}</p>

            <div className="pt-1">
              <button
                onClick={() => setShowCustomize((s) => !s)}
                className="px-4 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-extrabold inline-flex items-center gap-2 transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{showCustomize ? 'Hide Preferences' : 'Customize Diet & Allergies'}</span>
              </button>
            </div>
          </div>

          {/* Clean Calorie Ring & Key Metrics */}
          <div className="flex items-center gap-5 bg-slate-950/55 px-6 py-4 rounded-2xl border border-slate-800/80 shrink-0">
            <ProgressRing
              percent={calPct}
              size={116}
              stroke={10}
              color="#06b6d4"
              label="Calories"
              value={`${consumed.calories}`}
              sublabel={`/ ${targets.daily_calories} kcal`}
            />
            <div className="space-y-2.5 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Remaining</div>
                <div className="text-lg font-black text-amber-400 flex items-center gap-1">
                  <Flame className="w-4 h-4" />
                  <span>{consumed.remaining_calories} kcal</span>
                </div>
              </div>
              <div className="flex items-center gap-4 pt-1 border-t border-slate-800/80">
                <div>
                  <div className="text-[10px] text-slate-500 font-semibold">Meals</div>
                  <div className="font-extrabold text-emerald-400">
                    {consumed.meals_eaten}/{consumed.meals_total}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 font-semibold">Weekly</div>
                  <div className="font-extrabold text-cyan-300">{weekly_summary.consistency_pct}%</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Expandable Preferences Form */}
        {showCustomize && (
          <form onSubmit={handleSave} className="mt-6 pt-6 border-t border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">Fitness Goal</label>
              <select
                value={prefs.fitness_goal}
                onChange={(e) => setPrefs({ ...prefs, fitness_goal: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white font-semibold"
              >
                {GOAL_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value}>{g.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">Diet Preference</label>
              <select
                value={prefs.diet_preference}
                onChange={(e) => setPrefs({ ...prefs, diet_preference: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white font-semibold"
              >
                {PREF_OPTIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">Activity & Workout Schedule</label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={prefs.activity_level}
                  onChange={(e) => setPrefs({ ...prefs, activity_level: e.target.value })}
                  className="bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-2.5 text-xs text-white font-semibold"
                >
                  {ACTIVITY_OPTIONS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
                <select
                  value={prefs.workout_schedule}
                  onChange={(e) => setPrefs({ ...prefs, workout_schedule: e.target.value })}
                  className="bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-2.5 text-xs text-white font-semibold"
                >
                  {SCHEDULE_OPTIONS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 md:col-span-2">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">Age (yrs)</label>
                <input
                  type="number"
                  min="12"
                  max="100"
                  value={prefs.age}
                  onChange={(e) => setPrefs({ ...prefs, age: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">Height (cm)</label>
                <input
                  type="number"
                  min="90"
                  max="250"
                  step="0.5"
                  value={prefs.height}
                  onChange={(e) => setPrefs({ ...prefs, height: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">Weight (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  value={prefs.weight}
                  onChange={(e) => setPrefs({ ...prefs, weight: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">Target (kg)</label>
                <input
                  type="number"
                  step="0.5"
                  value={prefs.target_weight}
                  onChange={(e) => setPrefs({ ...prefs, target_weight: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">Allergies (Excluded Automatically)</label>
              <div className="flex flex-wrap gap-1.5">
                {ALLERGY_OPTIONS.map((al) => {
                  const active = prefs.allergies.includes(al);
                  return (
                    <button
                      type="button"
                      key={al}
                      onClick={() => toggleAllergy(al)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        active
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                          : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {al}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="sm:col-span-1">
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">Budget &amp; Cuisine</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={prefs.budget_level}
                    onChange={(e) => setPrefs({ ...prefs, budget_level: e.target.value })}
                    className="bg-slate-800 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white"
                  >
                    {['Budget', 'Moderate', 'Flexible'].map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                  <select
                    value={prefs.preferred_cuisine}
                    onChange={(e) => setPrefs({ ...prefs, preferred_cuisine: e.target.value })}
                    className="bg-slate-800 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white"
                  >
                    {['All', 'Indian', 'Maharashtrian', 'North Indian', 'South Indian', 'Global'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">
                  Dietary Restrictions (comma-separated, e.g. Jain, Lactose-Free, Gluten-Free)
                </label>
                <input
                  type="text"
                  value={prefs.dietary_restrictions}
                  onChange={(e) => setPrefs({ ...prefs, dietary_restrictions: e.target.value })}
                  placeholder="Optional restrictions..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex items-end justify-end">
              <button
                type="submit"
                disabled={saving}
                className="w-full md:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Updating Plan...' : 'Save & Regenerate Diet'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Macro Progress (including Fiber) & Smart Hydration Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <MacroProgressBar
          label="Protein"
          consumed={consumed.protein_g}
          target={targets.protein_g}
          colorClass="bg-emerald-500"
          bgClass="text-emerald-400"
        />
        <MacroProgressBar
          label="Carbohydrates"
          consumed={consumed.carbs_g}
          target={targets.carbs_g}
          colorClass="bg-cyan-500"
          bgClass="text-cyan-400"
        />
        <MacroProgressBar
          label="Healthy Fats"
          consumed={consumed.fats_g}
          target={targets.fats_g}
          colorClass="bg-purple-500"
          bgClass="text-purple-400"
        />
        <MacroProgressBar
          label="Dietary Fiber"
          consumed={consumed.fiber_g || 0}
          target={targets.fiber_g || 30}
          colorClass="bg-amber-500"
          bgClass="text-amber-400"
        />

        {/* Smart Hydration Quick Widget */}
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 space-y-2.5 sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-blue-300 uppercase tracking-wider flex items-center gap-1.5">
              <Droplets className="w-4 h-4 text-blue-400" /> Water
            </span>
            <button
              type="button"
              onClick={() => {
                setWaterTargetDraft(water.water_target || 3000);
                setEditingWaterTarget((v) => !v);
              }}
              className="font-extrabold text-white hover:text-cyan-300 transition text-right"
              title="Click to adjust daily water target"
            >
              {water.water_ml} / {water.water_target} ml
            </button>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 rounded-full transition-all duration-500" style={{ width: `${waterPct}%` }} />
          </div>
          {editingWaterTarget ? (
            <div className="flex items-center gap-1.5 pt-0.5">
              <input
                type="number"
                min="1000"
                max="8000"
                step="100"
                value={waterTargetDraft}
                onChange={(e) => setWaterTargetDraft(e.target.value)}
                className="w-20 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  const val = parseInt(waterTargetDraft, 10);
                  if (val >= 1000 && val <= 8000) {
                    await onUpdateWaterTarget?.(val);
                    setEditingWaterTarget(false);
                  }
                }}
                className="px-2 py-1 rounded-lg bg-cyan-500 text-slate-950 text-[10px] font-extrabold"
              >
                Save Goal
              </button>
            </div>
          ) : (
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => onAddWater(250)}
                  className="px-2 py-1 rounded-lg bg-blue-600/30 hover:bg-blue-600/50 border border-blue-500/40 text-[10px] font-bold text-blue-200 inline-flex items-center gap-0.5"
                >
                  <Plus className="w-2.5 h-2.5" /> 250ml
                </button>
                <button
                  type="button"
                  onClick={() => onAddWater(500)}
                  className="px-2 py-1 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-500/40 text-[10px] font-bold text-cyan-200 inline-flex items-center gap-0.5"
                >
                  <Plus className="w-2.5 h-2.5" /> 500ml
                </button>
                <button
                  type="button"
                  onClick={() => onAddWater(-250)}
                  disabled={(water.water_ml || 0) <= 0}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-[10px] font-bold text-slate-300 inline-flex items-center gap-0.5"
                  title="Undo 250ml"
                >
                  <Minus className="w-2.5 h-2.5" /> 250
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const ml = parseInt(customWaterInput, 10);
                  if (ml > 0 && ml <= 3000) {
                    onAddWater(ml);
                    setCustomWaterInput('');
                  }
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="number"
                  min="50"
                  max="3000"
                  step="50"
                  value={customWaterInput}
                  onChange={(e) => setCustomWaterInput(e.target.value)}
                  placeholder="Custom ml"
                  className="flex-1 min-w-0 bg-slate-800/90 border border-slate-700 rounded-lg px-2 py-1 text-[10px] text-white"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded-lg bg-blue-500 hover:bg-blue-400 text-slate-950 text-[10px] font-extrabold"
                >
                  Log
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
