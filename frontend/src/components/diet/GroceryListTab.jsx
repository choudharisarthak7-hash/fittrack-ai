import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  ShoppingCart,
  CheckSquare,
  Square,
  RotateCcw,
  IndianRupee,
  Calendar,
} from 'lucide-react';

export const GroceryListTab = ({ initialWeekStart, refreshSignal }) => {
  const [grocery, setGrocery] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [togglingKey, setTogglingKey] = useState(null);

  const loadGrocery = async (startDate) => {
    setLoading(true);
    try {
      const res = await axios.get('/api/diet/grocery-list', {
        params: startDate ? { start_date: startDate } : {},
      });
      setGrocery(res.data);
    } catch (err) {
      console.error('Failed to fetch grocery list', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGrocery(grocery?.week_start_date || initialWeekStart);
  }, [initialWeekStart, refreshSignal]);

  const handleToggleItem = async (item) => {
    if (!grocery) return;
    const nextState = !item.is_purchased;
    setTogglingKey(item.ingredient_key);

    // Optimistic update backed by DB persistence
    setGrocery((prev) => {
      if (!prev) return prev;
      const updateList = (arr) =>
        arr.map((entry) =>
          entry.ingredient_key === item.ingredient_key
            ? { ...entry, is_purchased: nextState }
            : entry
        );
      const nextItems = updateList(prev.items || []);
      const nextCategories = (prev.categories || []).map((cat) => {
        const cItems = updateList(cat.items || []);
        return {
          ...cat,
          items: cItems,
          purchased: cItems.filter((i) => i.is_purchased).length,
        };
      });
      return {
        ...prev,
        items: nextItems,
        categories: nextCategories,
        purchased_count: nextItems.filter((i) => i.is_purchased).length,
      };
    });

    try {
      await axios.post('/api/diet/grocery-list/toggle', {
        week_start_date: grocery.week_start_date,
        ingredient_key: item.ingredient_key,
        category: item.category,
        is_purchased: nextState,
      });
    } catch (err) {
      console.error('Failed to persist grocery toggle', err);
      loadGrocery(grocery.week_start_date);
    } finally {
      setTogglingKey(null);
    }
  };

  const handleClearPurchased = async () => {
    if (!grocery) return;
    try {
      await axios.post('/api/diet/grocery-list/clear', {
        week_start_date: grocery.week_start_date,
      });
      await loadGrocery(grocery.week_start_date);
    } catch (err) {
      console.error(err);
    }
  };

  if (loading || !grocery) {
    return (
      <div className="py-12 flex justify-center">
        <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const categories = grocery.categories || [];
  const totalItems = grocery.total_items || 0;
  const purchasedCount = grocery.purchased_count || 0;
  const pct = totalItems > 0 ? Math.round((purchasedCount / totalItems) * 100) : 0;

  const visibleCategories =
    selectedCategory === 'All'
      ? categories
      : categories.filter((c) => c.category === selectedCategory);

  return (
    <div className="space-y-6">
      <div className="glass-card rounded-3xl p-5 md:p-6 border border-slate-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-emerald-400" />
              <span>Categorized Weekly Grocery List</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-cyan-400" /> Week starting {grocery.week_start_date}
              </span>
              <span>•</span>
              <span>Automatically generated from your 7-day meal plan (saved in database)</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-amber-950/50 border border-amber-700/50 text-amber-300 text-xs font-extrabold inline-flex items-center gap-1">
              <IndianRupee className="w-3.5 h-3.5" /> Est. ₹{grocery.estimated_weekly_cost_inr}/week
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-950/50 border border-emerald-700/50 text-emerald-300 text-xs font-extrabold">
              {purchasedCount}/{totalItems} Purchased ({pct}%)
            </span>
            {purchasedCount > 0 && (
              <button
                type="button"
                onClick={handleClearPurchased}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Uncheck All
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Category Filter Pills */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              selectedCategory === 'All'
                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            All Categories ({totalItems})
          </button>
          {categories.map((cat) => (
            <button
              type="button"
              key={cat.category}
              onClick={() => setSelectedCategory(cat.category)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                selectedCategory === cat.category
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {cat.category} ({cat.purchased}/{cat.total})
            </button>
          ))}
        </div>
      </div>

      {/* Category Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {visibleCategories.map((cat) => (
          <div key={cat.category} className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-sm font-extrabold text-white">{cat.category}</h3>
              <span className="text-[11px] font-bold text-cyan-300">
                {cat.purchased}/{cat.total} checked
              </span>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {cat.items.map((item) => {
                const checked = !!item.is_purchased;
                return (
                  <button
                    key={item.ingredient_key}
                    type="button"
                    disabled={togglingKey === item.ingredient_key}
                    onClick={() => handleToggleItem(item)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition ${
                      checked
                        ? 'bg-emerald-950/30 border-emerald-800/60 text-slate-400'
                        : 'bg-slate-900/80 border-slate-800 text-slate-200 hover:border-cyan-600/50'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className={`text-xs font-bold ${checked ? 'line-through text-slate-500' : 'text-white'}`}>
                          {item.ingredient}
                        </div>
                        {item.used_in && item.used_in.length > 0 && (
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">
                            Used in: {item.used_in.join(', ')}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-slate-800 text-cyan-300 text-[10px] font-extrabold shrink-0">
                      ×{item.occurrences}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
