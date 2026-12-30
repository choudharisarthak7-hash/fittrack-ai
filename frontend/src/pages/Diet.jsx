import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import {
  Utensils,
  Calendar,
  TrendingUp,
  Search,
  Bot,
  ShieldCheck,
  Heart,
  Info,
  ShoppingBasket,
  ShoppingCart,
  ScanLine,
  Calculator,
} from 'lucide-react';
import { DietDashboardHeader } from '../components/diet/DietDashboardHeader';
import { MealCard } from '../components/diet/MealCard';
import { FoodDetailModal } from '../components/diet/FoodDetailModal';
import { ReplaceMealModal } from '../components/diet/ReplaceMealModal';
import { WeeklyPlannerTab } from '../components/diet/WeeklyPlannerTab';
import { GroceryListTab } from '../components/diet/GroceryListTab';
import { NutritionAnalyticsTab } from '../components/diet/NutritionAnalyticsTab';
import { FoodExplorerTab } from '../components/diet/FoodExplorerTab';
import { AINutritionAssistant } from '../components/diet/AINutritionAssistant';
import { AdminFoodManagerTab } from '../components/diet/AdminFoodManagerTab';
import { BasketPlannerTab } from '../components/diet/BasketPlannerTab';
import { ErrorBanner } from '../components/ui/StateViews';

export const Diet = () => {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('today');
  const [mealFilter, setMealFilter] = useState('all'); // 'all' | 'pending' | 'eaten'
  const [detailFood, setDetailFood] = useState(null);
  const [replaceMeal, setReplaceMeal] = useState(null);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const toastTimerRef = useRef(null);

  const showToast = (msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fetchDashboard = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await axios.get('/api/diet/dashboard');
      setDashboard(res.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load diet dashboard.');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [user?.fitness_goal]);

  const bumpRefresh = () => {
    fetchDashboard(true);
    setRefreshSignal((n) => n + 1);
  };

  const runAction = async (fn, successMessage) => {
    setError('');
    try {
      const res = await fn();
      if (successMessage) showToast(typeof successMessage === 'function' ? successMessage(res) : successMessage);
      return res;
    } catch (err) {
      setError(err.response?.data?.detail || 'Action failed. Please try again.');
      return null;
    }
  };

  const handleSavePreferences = (prefs) =>
    runAction(async () => {
      await axios.put('/api/diet/preferences', prefs);
      await refreshUser();
      bumpRefresh();
    }, 'Preferences saved & personalized meal plan regenerated!');

  const handleAddWater = (amountMl) =>
    runAction(async () => {
      await axios.post('/api/progress/water', { amount_ml: amountMl });
      await refreshUser();
      bumpRefresh();
    }, amountMl >= 0 ? `Logged +${amountMl} ml water!` : `Removed ${Math.abs(amountMl)} ml water.`);

  const handleUpdateWaterTarget = (newTarget) =>
    runAction(async () => {
      await axios.put('/api/progress/water/target', { water_target: newTarget });
      await refreshUser();
      bumpRefresh();
    }, `Daily water target updated to ${newTarget} ml!`);

  const handleToggleComplete = (plannedMealId) =>
    runAction(async () => {
      const res = await axios.post(`/api/diet/meals/${plannedMealId}/complete`);
      await refreshUser();
      bumpRefresh();
      return res;
    }, (res) => (res?.data?.status === 'eaten' ? 'Meal marked as eaten!' : 'Meal unmarked.'));

  const handleUpdatePortion = (plannedMealId, portion) =>
    runAction(async () => {
      await axios.patch(`/api/diet/meals/${plannedMealId}/portion`, { portion_multiplier: portion });
      bumpRefresh();
    }, `Portion updated to ${portion}x.`);

  const handleConfirmReplace = (plannedMealId, newFoodId, portionMultiplier) =>
    runAction(async () => {
      await axios.post(`/api/diet/meals/${plannedMealId}/replace`, {
        new_food_id: newFoodId,
        portion_multiplier: portionMultiplier,
      });
      bumpRefresh();
    }, 'Meal replaced and totals updated!');

  const handleRegenerateSingle = (plannedMealId) =>
    runAction(async () => {
      await axios.post(`/api/diet/meals/${plannedMealId}/regenerate`);
      bumpRefresh();
    }, 'Meal refreshed with a smart alternative!');

  const handleToggleFavorite = (foodId) =>
    runAction(async () => {
      const res = await axios.post(`/api/diet/favorites/${foodId}`);
      if (detailFood && (detailFood.food_id === foodId || detailFood.id === foodId)) {
        setDetailFood({ ...detailFood, is_favorite: res.data.is_favorite });
      }
      bumpRefresh();
      return res;
    }, (res) => (res?.data?.is_favorite ? 'Added to Favorites!' : 'Removed from Favorites.'));

  const handleLogCustomFood = (food) =>
    runAction(async () => {
      await axios.post('/api/diet/log-custom', {
        food_id: food.food_id || food.id,
        meal_slot: food.category || 'Snack',
        portion_multiplier: food.portion_multiplier || 1.0,
      });
      await refreshUser();
      bumpRefresh();
    }, `Logged ${food.name} (+10 XP)!`);

  if (loading || !dashboard) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-teal-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const tabs = [
    { id: 'today', label: "Today's Plan", icon: Utensils },
    { id: 'basket', label: 'Basket Planner', icon: ShoppingBasket },
    { id: 'weekly', label: 'Weekly Planner', icon: Calendar },
    { id: 'grocery', label: 'Grocery List', icon: ShoppingCart },
    { id: 'analytics', label: 'Analytics', icon: TrendingUp },
    { id: 'explorer', label: 'Food Explorer', icon: Search },
    { id: 'assistant', label: 'AI Nutritionist', icon: Bot },
  ];
  if (dashboard.user?.is_admin) {
    tabs.push({ id: 'admin', label: 'Admin Food Studio', icon: ShieldCheck });
  }

  const todayMeals = dashboard.today_meals || [];

  return (
    <div className="space-y-6 pb-12 ft-fade-in">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl bg-navy-900 border border-teal-500/60 text-teal-300 text-xs font-extrabold shadow-2xl keep-white">
          {toast}
        </div>
      )}

      <ErrorBanner message={error} onRetry={() => fetchDashboard()} />

      {/* Quick Cross-Module Bridge: Food Camera & Centralized Calculator */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => navigate('/food-camera')}
          className="ft-card p-3.5 flex items-center justify-between gap-3 text-left hover:border-teal-500/60 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <ScanLine className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-navy-900 dark:text-white">AI Food Camera</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Scan or upload meal photo to estimate macros</div>
            </div>
          </div>
          <span className="text-xs font-bold text-teal-600 dark:text-teal-400 shrink-0">Open →</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/nutrition-calculator')}
          className="ft-card p-3.5 flex items-center justify-between gap-3 text-left hover:border-purple-500/60 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-navy-900 dark:text-white">Nutrition Calculator</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Macros, fiber, vitamins, minerals & daily gaps</div>
            </div>
          </div>
          <span className="text-xs font-bold text-purple-600 dark:text-purple-400 shrink-0">Open →</span>
        </button>
      </div>

      {/* AI Nutrition Dashboard Header */}
      <DietDashboardHeader
        dashboard={dashboard}
        onSavePreferences={handleSavePreferences}
        onAddWater={handleAddWater}
        onUpdateWaterTarget={handleUpdateWaterTarget}
      />

      {/* Synchronize Goal Prompt if workout goal changed without syncing diet */}
      {dashboard.plan_goal_mismatch && (
        <div className="glass-card rounded-2xl p-4 border border-amber-500/50 bg-amber-950/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-amber-100">
            <strong className="text-amber-300 block">
              Your active fitness goal is &ldquo;{dashboard.targets?.goal}&rdquo;, while this week&apos;s meal plan was generated for &ldquo;{dashboard.plan_goal}&rdquo;.
            </strong>
            Sync your Diet Plan to match your updated goal? Past logged meal &amp; workout history will be preserved.
          </div>
          <button
            onClick={() => handleSavePreferences({ fitness_goal: dashboard.targets?.goal })}
            className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-navy-950 font-extrabold text-xs shrink-0"
          >
            Sync Diet Plan Now
          </button>
        </div>
      )}

      {/* Clean Pill Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/70 p-1.5 rounded-2xl border border-slate-800/80 backdrop-blur-md">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                active
                  ? 'bg-teal-500 text-navy-950 font-extrabold shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'today' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <Utensils className="w-5 h-5 text-teal-400" />
                <span>Today&apos;s Meals</span>
                <span className="text-xs font-semibold text-slate-400">({dashboard.date})</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Personalized Indian &amp; balanced meals aligned with your {dashboard.targets?.goal} goal.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center bg-slate-900/80 p-1 rounded-xl border border-slate-800">
                {[
                  { id: 'all', label: `All (${todayMeals.length})` },
                  { id: 'pending', label: `Remaining (${todayMeals.filter((m) => m.status !== 'eaten').length})` },
                  { id: 'eaten', label: `Eaten (${todayMeals.filter((m) => m.status === 'eaten').length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setMealFilter(f.id)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
                      mealFilter === f.id
                        ? 'bg-slate-800 text-teal-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 bg-slate-900/70 px-3 py-1.5 rounded-xl border border-slate-800/80">
                <Info className="w-3.5 h-3.5 text-teal-400" />
                IFCT / USDA est.
              </span>
            </div>
          </div>

          {dashboard.planned_totals && (
            <div className="glass-card rounded-2xl p-4 border border-slate-800/90 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-extrabold uppercase tracking-wider text-[10px] text-teal-400">
                  Daily Nutrition Summary (Est.)
                </span>
                <span>
                  Eaten / Planned / Target:{' '}
                  <strong className="text-white">{dashboard.consumed?.calories ?? 0}</strong>
                  {' / '}
                  <strong className="text-teal-300">{dashboard.planned_totals.calories}</strong>
                  {' / '}
                  <span className="text-slate-400">{dashboard.targets?.daily_calories} kcal</span>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                <span className="text-emerald-400">
                  P: {dashboard.consumed?.protein_g ?? 0} / {dashboard.planned_totals.protein_g}g
                </span>
                <span className="text-sky-400">
                  C: {dashboard.consumed?.carbs_g ?? 0} / {dashboard.planned_totals.carbs_g}g
                </span>
                <span className="text-purple-400">
                  F: {dashboard.consumed?.fats_g ?? 0} / {dashboard.planned_totals.fats_g}g
                </span>
                <span className="text-amber-300">
                  Fiber: {dashboard.consumed?.fiber_g ?? 0} / {dashboard.planned_totals.fiber_g}g
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {todayMeals
              .filter((meal) => {
                if (mealFilter === 'eaten') return meal.status === 'eaten';
                if (mealFilter === 'pending') return meal.status !== 'eaten';
                return true;
              })
              .map((meal) => (
                <MealCard
                  key={meal.planned_meal_id}
                  meal={meal}
                  onToggleComplete={handleToggleComplete}
                  onOpenReplace={setReplaceMeal}
                  onViewRecipe={setDetailFood}
                  onToggleFavorite={handleToggleFavorite}
                  onUpdatePortion={handleUpdatePortion}
                  onRegenerateSingle={handleRegenerateSingle}
                />
              ))}
          </div>

          {dashboard.favorites && dashboard.favorites.length > 0 && (
            <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Heart className="w-4 h-4 text-rose-400 fill-rose-400" /> Your Favorite Meals
              </h3>
              <div className="flex flex-wrap gap-2">
                {dashboard.favorites.map((fav) => (
                  <button
                    key={fav.id}
                    onClick={() => setDetailFood(fav)}
                    className="px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-2"
                  >
                    <span>{fav.name}</span>
                    <span className="text-teal-400">{fav.calories} kcal</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'basket' && (
        <BasketPlannerTab
          onLogged={async () => {
            await refreshUser();
            bumpRefresh();
            showToast('Meal basket logged & synced with Nutrition Calculator!');
          }}
        />
      )}

      {activeTab === 'weekly' && (
        <WeeklyPlannerTab
          initialWeekStart={dashboard.week_start_date}
          onToggleComplete={handleToggleComplete}
          onOpenReplace={setReplaceMeal}
          onViewRecipe={setDetailFood}
          onToggleFavorite={handleToggleFavorite}
          onUpdatePortion={handleUpdatePortion}
          refreshSignal={refreshSignal}
        />
      )}

      {activeTab === 'grocery' && (
        <GroceryListTab
          initialWeekStart={dashboard.week_start_date}
          refreshSignal={refreshSignal}
        />
      )}

      {activeTab === 'analytics' && (
        <NutritionAnalyticsTab
          refreshSignal={refreshSignal}
          onWeightLogged={async () => {
            await refreshUser();
            bumpRefresh();
            showToast('Weight logged!');
          }}
        />
      )}

      {activeTab === 'explorer' && (
        <FoodExplorerTab
          favorites={dashboard.favorites || []}
          recentConsumed={dashboard.recent_consumed || []}
          onViewRecipe={setDetailFood}
          onToggleFavorite={handleToggleFavorite}
          onLogCustomFood={handleLogCustomFood}
          onOpenGrocery={() => setActiveTab('grocery')}
          refreshSignal={refreshSignal}
        />
      )}

      {activeTab === 'assistant' && (
        <AINutritionAssistant
          dashboard={dashboard}
          onViewRecipe={setDetailFood}
          onLogCustomFood={handleLogCustomFood}
        />
      )}

      {activeTab === 'admin' && dashboard.user?.is_admin && (
        <AdminFoodManagerTab onCatalogChanged={bumpRefresh} />
      )}

      {/* Modals */}
      <FoodDetailModal
        food={detailFood}
        onClose={() => setDetailFood(null)}
        onToggleFavorite={handleToggleFavorite}
        onLogFood={handleLogCustomFood}
      />

      {replaceMeal && (
        <ReplaceMealModal
          meal={replaceMeal}
          onClose={() => setReplaceMeal(null)}
          onConfirmReplace={handleConfirmReplace}
        />
      )}
    </div>
  );
};
