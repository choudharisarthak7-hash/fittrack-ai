import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Search,
  Heart,
  PlusCircle,
  ShoppingCart,
  BellPlus,
  CheckSquare,
  Square,
  IndianRupee,
  Clock,
  Sparkles,
} from 'lucide-react';
import { FoodImage } from './FoodImage';

export const FoodExplorerTab = ({
  favorites = [],
  recentConsumed = [],
  onViewRecipe,
  onToggleFavorite,
  onLogCustomFood,
  onOpenGrocery,
  refreshSignal,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [dietType, setDietType] = useState('All');
  const [cuisine, setCuisine] = useState('All');
  const [highProtein, setHighProtein] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const [foods, setFoods] = useState([]);
  const [loading, setLoading] = useState(true);

  const [grocery, setGrocery] = useState(null);

  const [reminderForm, setReminderForm] = useState({ title: 'Healthy Lunch Reminder', scheduled_time: '13:00', meal_slot: 'Lunch' });
  const [reminderSaved, setReminderSaved] = useState('');

  const fetchFoods = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/diet/foods', {
        params: {
          q: query || undefined,
          category,
          diet_type: dietType,
          cuisine,
          high_protein: highProtein,
          favorites_only: favoritesOnly,
        },
      });
      setFoods(res.data.foods || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(fetchFoods, 150);
    return () => clearTimeout(t);
  }, [query, category, dietType, cuisine, highProtein, favoritesOnly, refreshSignal]);

  useEffect(() => {
    axios.get('/api/diet/grocery-list').then((res) => setGrocery(res.data)).catch(console.error);
  }, [refreshSignal]);

  const handleToggleGroceryQuick = async (item) => {
    if (!grocery) return;
    const nextVal = !item.is_purchased;
    setGrocery((prev) => ({
      ...prev,
      purchased_count: nextVal ? (prev.purchased_count || 0) + 1 : Math.max(0, (prev.purchased_count || 0) - 1),
      items: (prev.items || []).map((x) =>
        x.ingredient_key === item.ingredient_key ? { ...x, is_purchased: nextVal } : x
      ),
    }));
    await axios.post('/api/diet/grocery-list/toggle', {
      week_start_date: grocery.week_start_date,
      ingredient_key: item.ingredient_key,
      category: item.category,
      is_purchased: nextVal,
    }).catch(() => {});
  };

  const handleCreateMealReminder = async (e) => {
    e.preventDefault();
    setReminderSaved('');
    try {
      await axios.post('/api/diet/reminders/quick', reminderForm);
      setReminderSaved(`Scheduled "${reminderForm.title}" at ${reminderForm.scheduled_time}!`);
    } catch (err) {
      setReminderSaved('Failed to schedule meal reminder.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Search & Filters Bar */}
      <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Maharashtrian & Indian foods (e.g., Poha, Thalipeeth, Bhakri, Paneer, Chicken)..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white font-semibold"
          >
            {['All', 'Breakfast', 'Lunch', 'Pre-Workout', 'Snack', 'Dinner'].map((c) => (
              <option key={c} value={c}>Category: {c}</option>
            ))}
          </select>

          <select
            value={cuisine}
            onChange={(e) => setCuisine(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white font-semibold"
          >
            {['All', 'Indian', 'Maharashtrian', 'North Indian', 'South Indian', 'Global'].map((c) => (
              <option key={c} value={c}>Cuisine: {c}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['All', 'Veg', 'Vegan', 'Eggetarian', 'Non-Veg'].map((dt) => (
            <button
              key={dt}
              onClick={() => setDietType(dt)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                dietType === dt
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {dt === 'All' ? 'All Diets' : dt}
            </button>
          ))}

          <button
            onClick={() => setHighProtein((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
              highProtein
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> High-Protein (18g+)
          </button>

          <button
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
              favoritesOnly
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            <Heart className="w-3.5 h-3.5" /> Favorites ({favorites.length})
          </button>
        </div>
      </div>

      {/* Recently Consumed Pills */}
      {recentConsumed.length > 0 && (
        <div className="glass-card rounded-2xl p-4 border border-slate-800 flex items-center gap-3 overflow-x-auto">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 shrink-0 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-cyan-400" /> Recently Consumed:
          </span>
          {recentConsumed.slice(0, 6).map((item) => (
            <span
              key={item.id}
              className="shrink-0 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-[11px] text-slate-200 font-semibold"
            >
              {item.food_name} ({item.calories} kcal)
            </span>
          ))}
        </div>
      )}

      {/* Food Catalog Grid */}
      {loading ? (
        <div className="py-10 flex justify-center">
          <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {foods.map((food) => (
            <div key={food.id} className="group rounded-2xl bg-slate-900/75 border border-slate-800 hover:border-cyan-700/60 overflow-hidden flex flex-col">
              <FoodImage src={food.image_url} alt={food.name} dietType={food.diet_type} className="w-full h-36" />
              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-extrabold text-white leading-snug">{food.name}</h4>
                    <button onClick={() => onToggleFavorite?.(food.id)?.then?.(fetchFoods)} className="p-1">
                      <Heart className={`w-4 h-4 ${food.is_favorite ? 'fill-rose-500 text-rose-500' : 'text-slate-400'}`} />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {food.cuisine} • {food.category} • {food.serving_size}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2 text-[11px] font-bold">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300">{food.calories} kcal</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300">P {food.protein_g}g</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-sky-300">C {food.carbs_g}g</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-purple-300">F {food.fats_g}g</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 inline-flex items-center">
                      <IndianRupee className="w-2.5 h-2.5" />{food.estimated_cost_inr}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                  <button
                    onClick={() => onViewRecipe?.(food)}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
                  >
                    View Details
                  </button>
                  <button
                    onClick={() => onLogCustomFood?.(food)}
                    className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-xs font-extrabold flex items-center justify-center gap-1"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Log Today
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Grocery List + Quick Meal Reminder Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-emerald-400" />
              <span>Smart Weekly Grocery List</span>
            </h3>
            <div className="flex items-center gap-2">
              {grocery && (
                <span className="text-xs font-bold text-amber-300 bg-amber-950/50 border border-amber-800/50 px-3 py-1 rounded-full">
                  {grocery.purchased_count || 0}/{grocery.total_items} bought • Est. ₹{grocery.estimated_weekly_cost_inr}/week
                </span>
              )}
              {onOpenGrocery && (
                <button
                  type="button"
                  onClick={onOpenGrocery}
                  className="text-xs font-extrabold text-cyan-300 hover:text-cyan-200 underline"
                >
                  Open Full Categorized List
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
            {(grocery?.items || []).map((item) => {
              const checked = !!item.is_purchased;
              return (
                <button
                  key={item.ingredient_key || item.ingredient}
                  onClick={() => handleToggleGroceryQuick(item)}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border text-left text-xs transition ${
                    checked
                      ? 'bg-emerald-950/30 border-emerald-800/60 text-slate-400 line-through'
                      : 'bg-slate-900/80 border-slate-800 text-slate-200 hover:border-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate pr-2">
                    {checked ? <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" /> : <Square className="w-4 h-4 text-slate-500 shrink-0" />}
                    <span className="truncate">{item.ingredient}</span>
                  </span>
                  <span className="text-[10px] font-bold text-cyan-400 shrink-0">×{item.occurrences}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <h3 className="text-base font-extrabold text-white flex items-center gap-2">
            <BellPlus className="w-5 h-5 text-cyan-400" />
            <span>Schedule Meal Reminder</span>
          </h3>
          <p className="text-xs text-slate-400">
            Hooks directly into FitTrack AI's background alarm & Web Push scheduler.
          </p>
          <form onSubmit={handleCreateMealReminder} className="space-y-3">
            <input
              type="text"
              value={reminderForm.title}
              onChange={(e) => setReminderForm({ ...reminderForm, title: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              placeholder="Reminder title"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={reminderForm.meal_slot}
                onChange={(e) => setReminderForm({ ...reminderForm, meal_slot: e.target.value })}
                className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white"
              >
                {['Breakfast', 'Lunch', 'Pre-Workout', 'Snacks', 'Dinner'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                type="time"
                value={reminderForm.scheduled_time}
                onChange={(e) => setReminderForm({ ...reminderForm, scheduled_time: e.target.value })}
                className="bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-xs text-white"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-extrabold"
            >
              Add Meal Alarm
            </button>
            {reminderSaved && <p className="text-[11px] text-emerald-400 font-bold">{reminderSaved}</p>}
          </form>
        </div>
      </div>
    </div>
  );
};
