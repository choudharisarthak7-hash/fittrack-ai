import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { ShieldCheck, Plus, Edit3, Trash2, Upload, Save, X } from 'lucide-react';
import { FoodImage } from './FoodImage';

const EMPTY_FORM = {
  name: '',
  category: 'Lunch',
  cuisine: 'Maharashtrian',
  diet_type: 'Veg',
  goal_tags: ['General Fitness'],
  meal_slot_tags: ['Lunch'],
  serving_size: '1 bowl (250g)',
  serving_grams: 250,
  calories: 350,
  protein_g: 15,
  carbs_g: 45,
  fats_g: 10,
  fiber_g: 6,
  estimated_cost_inr: 50,
  prep_time_min: 15,
  ingredientsText: 'Ingredient 1, Ingredient 2',
  instructionsText: 'Step 1.\nStep 2.',
  health_benefits: '',
  best_time: 'Lunch',
  allergensText: '',
  image_url: '',
  is_featured_suggestion: true,
};

export const AdminFoodManagerTab = ({ onCatalogChanged }) => {
  const [foods, setFoods] = useState([]);
  const [dietPlans, setDietPlans] = useState([]);
  const [editingPlan, setEditingPlan] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showForm, setShowForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const loadFoods = async () => {
    const [fRes, pRes] = await Promise.all([
      axios.get('/api/diet/foods'),
      axios.get('/api/diet/admin/plans').catch(() => ({ data: { plans: [] } })),
    ]);
    setFoods(fRes.data.foods || []);
    setDietPlans(pRes.data.plans || []);
  };

  useEffect(() => {
    loadFoods();
  }, []);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await axios.post('/api/diet/admin/foods/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm((prev) => ({ ...prev, image_url: res.data.image_url }));
      setStatusMsg('Image uploaded successfully!');
    } catch (err) {
      setStatusMsg(err.response?.data?.detail || 'Image upload failed');
    } finally {
      setUploading(false);
    }
  };

  const openEdit = (food) => {
    setEditingId(food.id);
    setForm({
      name: food.name,
      category: food.category,
      cuisine: food.cuisine,
      diet_type: food.diet_type,
      goal_tags: food.goal_tags || ['General Fitness'],
      meal_slot_tags: food.meal_slot_tags || [food.category],
      serving_size: food.serving_size,
      serving_grams: food.serving_grams,
      calories: food.calories,
      protein_g: food.protein_g,
      carbs_g: food.carbs_g,
      fats_g: food.fats_g,
      fiber_g: food.fiber_g,
      estimated_cost_inr: food.estimated_cost_inr,
      prep_time_min: food.prep_time_min,
      ingredientsText: (food.ingredients || []).join(', '),
      instructionsText: (food.cooking_instructions || []).join('\n'),
      health_benefits: food.health_benefits || '',
      best_time: food.best_time || 'Lunch',
      allergensText: (food.allergens || []).join(', '),
      image_url: food.image_url || '',
      is_featured_suggestion: Boolean(food.is_featured_suggestion),
    });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      category: form.category,
      cuisine: form.cuisine,
      diet_type: form.diet_type,
      goal_tags: form.goal_tags,
      meal_slot_tags: form.meal_slot_tags,
      serving_size: form.serving_size,
      serving_grams: parseFloat(form.serving_grams),
      calories: parseFloat(form.calories),
      protein_g: parseFloat(form.protein_g),
      carbs_g: parseFloat(form.carbs_g),
      fats_g: parseFloat(form.fats_g),
      fiber_g: parseFloat(form.fiber_g),
      estimated_cost_inr: parseFloat(form.estimated_cost_inr),
      prep_time_min: parseInt(form.prep_time_min, 10),
      ingredients: form.ingredientsText.split(',').map((s) => s.trim()).filter(Boolean),
      cooking_instructions: form.instructionsText.split('\n').map((s) => s.trim()).filter(Boolean),
      health_benefits: form.health_benefits,
      best_time: form.best_time,
      allergens: form.allergensText.split(',').map((s) => s.trim()).filter(Boolean),
      image_url: form.image_url,
      is_featured_suggestion: form.is_featured_suggestion,
    };

    try {
      if (editingId) {
        await axios.put(`/api/diet/admin/foods/${editingId}`, payload);
        setStatusMsg(`Updated "${payload.name}"`);
      } else {
        await axios.post('/api/diet/admin/foods', payload);
        setStatusMsg(`Added "${payload.name}" to database`);
      }
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadFoods();
      onCatalogChanged?.();
    } catch (err) {
      setStatusMsg(err.response?.data?.detail || 'Save failed');
    }
  };

  const handleDelete = async (id, name) => {
    try {
      await axios.delete(`/api/diet/admin/foods/${id}`);
      setStatusMsg(`Deleted "${name}"`);
      await loadFoods();
      onCatalogChanged?.();
    } catch (err) {
      setStatusMsg(err.response?.data?.detail || 'Delete failed');
    }
  };

  const toggleGoalTag = (g) => {
    setForm((prev) => ({
      ...prev,
      goal_tags: prev.goal_tags.includes(g) ? prev.goal_tags.filter((x) => x !== g) : [...prev.goal_tags, g],
    }));
  };

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-3xl p-5 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">Admin Diet & Food Catalog Studio</h2>
            <p className="text-xs text-slate-400">Add, edit, delete foods, upload photos, and manage meal categories & suggestions.</p>
          </div>
        </div>

        <button
          onClick={() => {
            setEditingId(null);
            setForm(EMPTY_FORM);
            setShowForm(true);
          }}
          className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-extrabold text-xs flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add New Food
        </button>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded-xl bg-cyan-950/60 border border-cyan-800 text-cyan-300 text-xs font-bold">
          {statusMsg}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="glass-card rounded-3xl p-6 border border-cyan-800/60 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold text-white">{editingId ? 'Edit Food Item' : 'Create Food Item'}</h3>
            <button type="button" onClick={() => setShowForm(false)} className="p-1.5 rounded-lg bg-slate-800 text-slate-300">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Food name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              className="md:col-span-2 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value, meal_slot_tags: [e.target.value] })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              {['Breakfast', 'Lunch', 'Pre-Workout', 'Snack', 'Dinner'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={form.diet_type}
              onChange={(e) => setForm({ ...form, diet_type: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              {['Veg', 'Vegan', 'Eggetarian', 'Non-Veg'].map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>

            <input
              type="text"
              placeholder="Cuisine (e.g. Maharashtrian)"
              value={form.cuisine}
              onChange={(e) => setForm({ ...form, cuisine: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              placeholder="Serving Size"
              value={form.serving_size}
              onChange={(e) => setForm({ ...form, serving_size: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              placeholder="Calories"
              value={form.calories}
              onChange={(e) => setForm({ ...form, calories: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              step="0.1"
              placeholder="Protein (g)"
              value={form.protein_g}
              onChange={(e) => setForm({ ...form, protein_g: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              step="0.1"
              placeholder="Carbs (g)"
              value={form.carbs_g}
              onChange={(e) => setForm({ ...form, carbs_g: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              step="0.1"
              placeholder="Fats (g)"
              value={form.fats_g}
              onChange={(e) => setForm({ ...form, fats_g: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              step="0.1"
              placeholder="Fiber (g)"
              value={form.fiber_g}
              onChange={(e) => setForm({ ...form, fiber_g: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              placeholder="Est Cost (INR)"
              value={form.estimated_cost_inr}
              onChange={(e) => setForm({ ...form, estimated_cost_inr: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400 font-bold">Goal Tags:</span>
            {['Weight Gain', 'Weight Loss', 'Muscle Building', 'General Fitness'].map((g) => (
              <button
                type="button"
                key={g}
                onClick={() => toggleGoalTag(g)}
                className={`px-2.5 py-1 rounded-lg font-bold border ${
                  form.goal_tags.includes(g) ? 'bg-cyan-600 text-white border-cyan-500' : 'bg-slate-900 text-slate-400 border-slate-700'
                }`}
              >
                {g}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-2 text-slate-300 font-bold">
              <input
                type="checkbox"
                checked={form.is_featured_suggestion}
                onChange={(e) => setForm({ ...form, is_featured_suggestion: e.target.checked })}
                className="accent-cyan-500"
              />
              Featured Suggestion
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Image URL or upload below"
              value={form.image_url}
              onChange={(e) => setForm({ ...form, image_url: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <label className="cursor-pointer bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl px-3 py-2 text-xs text-cyan-300 font-bold flex items-center justify-center gap-2">
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'Uploading...' : 'Upload Food Photo'}</span>
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Ingredients (comma-separated)"
              value={form.ingredientsText}
              onChange={(e) => setForm({ ...form, ingredientsText: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              placeholder="Allergens (comma-separated, e.g. Dairy, Peanuts)"
              value={form.allergensText}
              onChange={(e) => setForm({ ...form, allergensText: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>

          <textarea
            rows={2}
            placeholder="Health benefits..."
            value={form.health_benefits}
            onChange={(e) => setForm({ ...form, health_benefits: e.target.value })}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-extrabold flex items-center gap-2"
            >
              <Save className="w-4 h-4" /> {editingId ? 'Save Changes' : 'Create Food'}
            </button>
          </div>
        </form>
      )}

      {/* Existing Catalog List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {foods.map((food) => (
          <div key={food.id} className="glass-card rounded-2xl p-3 border border-slate-800 flex items-center gap-3">
            <FoodImage src={food.image_url} alt={food.name} dietType={food.diet_type} className="w-16 h-16 rounded-xl shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-extrabold text-white truncate">{food.name}</div>
              <div className="text-[11px] text-slate-400">
                {food.category} • {food.cuisine} • {food.calories} kcal • P:{food.protein_g}g
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={() => openEdit(food)} className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300" title="Edit">
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => handleDelete(food.id, food.name)} className="p-2 rounded-lg bg-slate-800 hover:bg-rose-950 text-rose-400" title="Delete">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Manage Active Weekly Diet Plans */}
      {dietPlans.length > 0 && (
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <h3 className="text-sm font-extrabold text-white">Manage Generated Weekly Diet Plans</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {dietPlans.slice(0, 8).map((pl) => (
              <div key={pl.id} className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2 text-xs">
                <div>
                  <strong className="text-white">{pl.fitness_goal}</strong> ({pl.week_start_date})
                  <div className="text-[11px] text-slate-400">
                    {pl.daily_calorie_target} kcal • P:{pl.protein_target_g}g • C:{pl.carbs_target_g}g • F:{pl.fats_target_g}g
                  </div>
                </div>
                <button
                  onClick={() => setEditingPlan({ ...pl })}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 font-bold"
                >
                  Edit
                </button>
              </div>
            ))}
          </div>

          {editingPlan && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await axios.put(`/api/diet/admin/plans/${editingPlan.id}`, {
                  fitness_goal: editingPlan.fitness_goal,
                  daily_calorie_target: parseInt(editingPlan.daily_calorie_target, 10),
                  protein_target_g: parseInt(editingPlan.protein_target_g, 10),
                  carbs_target_g: parseInt(editingPlan.carbs_target_g, 10),
                  fats_target_g: parseInt(editingPlan.fats_target_g, 10),
                });
                setStatusMsg(`Updated diet plan #${editingPlan.id}`);
                setEditingPlan(null);
                await loadFoods();
                onCatalogChanged?.();
              }}
              className="p-4 rounded-2xl bg-slate-950/70 border border-cyan-700/50 grid grid-cols-2 md:grid-cols-6 gap-2 items-end"
            >
              <select
                value={editingPlan.fitness_goal}
                onChange={(e) => setEditingPlan({ ...editingPlan, fitness_goal: e.target.value })}
                className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white"
              >
                {['Weight Gain', 'Weight Loss', 'Muscle Building', 'General Fitness'].map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <input type="number" value={editingPlan.daily_calorie_target} onChange={(e) => setEditingPlan({ ...editingPlan, daily_calorie_target: e.target.value })} className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white" placeholder="Kcal" />
              <input type="number" value={editingPlan.protein_target_g} onChange={(e) => setEditingPlan({ ...editingPlan, protein_target_g: e.target.value })} className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white" placeholder="Protein" />
              <input type="number" value={editingPlan.carbs_target_g} onChange={(e) => setEditingPlan({ ...editingPlan, carbs_target_g: e.target.value })} className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white" placeholder="Carbs" />
              <input type="number" value={editingPlan.fats_target_g} onChange={(e) => setEditingPlan({ ...editingPlan, fats_target_g: e.target.value })} className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white" placeholder="Fats" />
              <button type="submit" className="px-3 py-2 rounded-xl bg-cyan-500 text-slate-950 font-extrabold text-xs">Save Plan</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
