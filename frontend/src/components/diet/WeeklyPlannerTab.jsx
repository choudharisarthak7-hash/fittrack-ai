import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Calendar, ChevronLeft, ChevronRight, RefreshCw, CheckCircle2 } from 'lucide-react';
import { MealCard } from './MealCard';

export const WeeklyPlannerTab = ({
  initialWeekStart,
  onToggleComplete,
  onOpenReplace,
  onViewRecipe,
  onToggleFavorite,
  onUpdatePortion,
  refreshSignal,
}) => {
  const [weekData, setWeekData] = useState(null);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);

  const loadWeek = async (startDate, preserveSelection = false) => {
    setLoading(true);
    try {
      const res = await axios.get('/api/diet/week', { params: startDate ? { start_date: startDate } : {} });
      setWeekData(res.data);
      if (!preserveSelection) {
        const todayIdx = (res.data.days || []).findIndex((d) => d.is_today);
        setSelectedDayIdx(todayIdx >= 0 ? todayIdx : 0);
      }
    } catch (err) {
      console.error('Failed to load weekly plan', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWeek(weekData?.week_start_date || initialWeekStart, Boolean(weekData));
  }, [refreshSignal]);

  const handleRegenerateWeek = async () => {
    if (!weekData) return;
    setRegenerating(true);
    try {
      const res = await axios.post('/api/diet/week/generate', {
        week_start_date: weekData.week_start_date,
        force_regenerate: true,
      });
      setWeekData(res.data);
    } finally {
      setRegenerating(false);
    }
  };

  const handleRegenerateSingle = async (plannedMealId) => {
    try {
      await axios.post(`/api/diet/meals/${plannedMealId}/regenerate`);
      await loadWeek(weekData?.week_start_date);
    } catch (err) {
      console.error(err);
    }
  };

  if (loading || !weekData) {
    return (
      <div className="py-12 flex justify-center">
        <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const days = weekData.days || [];
  const activeDay = days[selectedDayIdx] || days[0];
  const weekAvgCalories = days.length
    ? Math.round(days.reduce((acc, d) => acc + d.total_calories, 0) / days.length)
    : 0;
  const totalEaten = days.reduce((acc, d) => acc + d.eaten_count, 0);
  const totalMeals = days.reduce((acc, d) => acc + d.meal_count, 0);

  return (
    <div className="space-y-6">
      {/* Week Header & Navigation */}
      <div className="glass-card rounded-3xl p-5 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-cyan-400" />
            <span>7-Day Personalized Meal Calendar</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Week starting <strong>{weekData.week_start_date}</strong> • Avg {weekAvgCalories} kcal/day •{' '}
            <strong className="text-emerald-400">{totalEaten}/{totalMeals}</strong> meals completed
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => loadWeek(weekData.prev_week_start)}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" /> Prev Week
          </button>
          <button
            onClick={() => loadWeek(weekData.next_week_start)}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
          >
            Next Week <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={handleRegenerateWeek}
            disabled={regenerating}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-cyan-500/20"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
            <span>{regenerating ? 'Generating...' : 'Regenerate Week'}</span>
          </button>
        </div>
      </div>

      {/* Day Pills Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {days.map((day, idx) => {
          const isSel = idx === selectedDayIdx;
          return (
            <button
              key={day.date}
              onClick={() => setSelectedDayIdx(idx)}
              className={`p-3 rounded-2xl border text-left transition ${
                isSel
                  ? 'bg-gradient-to-br from-cyan-950/80 to-slate-900 border-cyan-500 shadow-lg shadow-cyan-500/15'
                  : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-white">{day.day_of_week}</span>
                {day.is_today && (
                  <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-cyan-500 text-slate-950">TODAY</span>
                )}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">{day.date}</div>
              <div className="mt-2 flex items-center justify-between text-[11px] font-bold">
                <span className="text-cyan-300">{day.total_calories} kcal</span>
                <span className="text-emerald-400 inline-flex items-center gap-0.5">
                  <CheckCircle2 className="w-3 h-3" />
                  {day.eaten_count}/{day.meal_count}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Day Meals */}
      {activeDay && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h3 className="text-base font-extrabold text-white">
              {activeDay.day_of_week} ({activeDay.date}) — {activeDay.total_calories} / {weekData.daily_calorie_target} kcal Planned
            </h3>
            <div className="text-xs text-slate-400 flex flex-wrap gap-3">
              <span>Protein: <strong className="text-emerald-400">{activeDay.total_protein_g}g</strong></span>
              <span>Carbs: <strong className="text-cyan-400">{activeDay.total_carbs_g}g</strong></span>
              <span>Fats: <strong className="text-purple-400">{activeDay.total_fats_g}g</strong></span>
              <span>Fiber: <strong className="text-amber-300">{activeDay.total_fiber_g || 0}g</strong></span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {activeDay.meals.map((meal) => (
              <MealCard
                key={meal.planned_meal_id}
                meal={meal}
                compact
                onToggleComplete={async (id) => {
                  await onToggleComplete(id);
                  loadWeek(weekData.week_start_date);
                }}
                onOpenReplace={onOpenReplace}
                onViewRecipe={onViewRecipe}
                onToggleFavorite={async (fid) => {
                  await onToggleFavorite(fid);
                  loadWeek(weekData.week_start_date);
                }}
                onUpdatePortion={async (id, p) => {
                  await onUpdatePortion(id, p);
                  loadWeek(weekData.week_start_date);
                }}
                onRegenerateSingle={handleRegenerateSingle}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
