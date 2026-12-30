import React, { useState } from 'react';
import {
  CheckCircle2,
  ArrowRightLeft,
  BookOpen,
  Heart,
  Clock,
  IndianRupee,
  ChevronDown,
  ChevronUp,
  Sliders,
  RefreshCw,
} from 'lucide-react';
import { FoodImage } from './FoodImage';

export const MealCard = ({
  meal,
  onToggleComplete,
  onOpenReplace,
  onViewRecipe,
  onToggleFavorite,
  onUpdatePortion,
  onRegenerateSingle,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [editingPortion, setEditingPortion] = useState(false);
  const isEaten = meal.status === 'eaten';

  const portions = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];

  return (
    <div
      className={`group rounded-3xl border transition-all duration-300 overflow-hidden flex flex-col ${
        isEaten
          ? 'bg-emerald-950/20 border-emerald-700/60 shadow-lg shadow-emerald-950/20'
          : 'bg-slate-900/75 border-slate-800/90 hover:border-cyan-600/60 shadow-lg'
      }`}
    >
      <div className="relative">
        <FoodImage
          src={meal.image_url}
          alt={meal.name}
          dietType={meal.diet_type}
          className={compact ? 'w-full h-36' : 'w-full h-44'}
        />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/90 to-transparent pointer-events-none" />

        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-slate-950/85 text-cyan-300 border border-slate-700/80 backdrop-blur-sm">
          {meal.meal_slot}
        </span>

        <button
          onClick={() => onToggleFavorite?.(meal.food_id || meal.id)}
          className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-slate-950/75 hover:bg-slate-800 border border-slate-700/70 backdrop-blur-sm transition"
          title="Toggle Favorite"
        >
          <Heart className={`w-3.5 h-3.5 ${meal.is_favorite ? 'fill-rose-500 text-rose-500' : 'text-slate-300'}`} />
        </button>

        <div className="absolute bottom-2.5 inset-x-3 flex items-center justify-between">
          <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-slate-950/80 text-slate-200 border border-slate-700/70">
            {meal.cuisine}
          </span>
          {isEaten ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500 text-slate-950 shadow">
              <CheckCircle2 className="w-3 h-3" /> Eaten
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-slate-950/85 text-amber-300 border border-slate-700/70">
              {meal.calories} kcal
            </span>
          )}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between space-y-3.5">
        <div className="space-y-2.5">
          <h3 className="text-sm md:text-base font-extrabold text-white leading-snug line-clamp-2">
            {meal.name}
          </h3>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <span className="text-slate-300 font-semibold">
              {meal.portion_details?.scaled_serving_label || `${meal.serving_size} (${meal.portion_multiplier}x)`}
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-cyan-400" /> {meal.prep_time_min}m
            </span>
            <span>•</span>
            <span className="inline-flex items-center text-slate-300 font-semibold">
              <IndianRupee className="w-3 h-3 text-amber-400" />
              {meal.estimated_cost_inr}
            </span>
            {meal.is_estimated !== false && (
              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[9px] text-slate-400 font-bold" title={meal.nutrition_source || 'IFCT 2017 / USDA Estimate'}>
                Est.
              </span>
            )}
          </div>

          {/* Clean Macro Strip */}
          <div className="flex items-center justify-between bg-slate-950/60 border border-slate-800/80 rounded-2xl px-3 py-2 text-[11px]">
            <span className="font-bold text-emerald-400">P {meal.protein_g}g</span>
            <span className="text-slate-700">•</span>
            <span className="font-bold text-sky-400">C {meal.carbs_g}g</span>
            <span className="text-slate-700">•</span>
            <span className="font-bold text-purple-400">F {meal.fats_g}g</span>
            <span className="text-slate-700">•</span>
            <span className="font-bold text-amber-300">Fib {meal.fiber_g}g</span>
          </div>

          {/* Edit Portion Selector */}
          {editingPortion && (
            <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-slate-400">Portion Size</div>
              <div className="flex flex-wrap gap-1.5">
                {portions.map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      onUpdatePortion?.(meal.planned_meal_id, p);
                      setEditingPortion(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition ${
                      Math.abs(meal.portion_multiplier - p) < 0.05
                        ? 'bg-cyan-500 text-slate-950'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {p}x
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Expandable Details */}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-400 hover:text-cyan-300"
          >
            <span>{expanded ? 'Hide details' : 'Ingredients & benefits'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          {expanded && (
            <div className="space-y-1.5 text-[11px] text-slate-300 bg-slate-950/60 p-3 rounded-2xl border border-slate-800">
              <div>
                <strong className="text-cyan-300">Best Time:</strong> {meal.best_time}
              </div>
              {meal.health_benefits && (
                <div>
                  <strong className="text-emerald-300">Benefits:</strong> {meal.health_benefits}
                </div>
              )}
              <div>
                <strong className="text-slate-200">Ingredients:</strong> {(meal.ingredients || []).join(', ')}
              </div>
            </div>
          )}
        </div>

        {/* Clean Primary + Secondary Actions */}
        <div className="pt-2 border-t border-slate-800/80 space-y-2">
          <div className="flex gap-2">
            <button
              onClick={() => onToggleComplete?.(meal.planned_meal_id)}
              className={`flex-1 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                isEaten
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{isEaten ? 'Eaten' : 'Mark Eaten'}</span>
            </button>

            <button
              onClick={() => onOpenReplace?.(meal)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold flex items-center justify-center gap-1.5 transition"
              title="Swap Meal"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Swap</span>
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-0.5">
            <button
              onClick={() => onViewRecipe?.(meal)}
              className="hover:text-cyan-300 font-semibold flex items-center gap-1 transition"
            >
              <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
              <span>Recipe</span>
            </button>
            <button
              onClick={() => setEditingPortion((p) => !p)}
              className="hover:text-amber-300 font-semibold flex items-center gap-1 transition"
            >
              <Sliders className="w-3 h-3 text-amber-400" />
              <span>Portion ({meal.portion_multiplier}x)</span>
            </button>
            {onRegenerateSingle && (
              <button
                onClick={() => onRegenerateSingle(meal.planned_meal_id)}
                className="hover:text-cyan-300 font-semibold flex items-center gap-1 transition"
                title="Refresh Alternative"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
