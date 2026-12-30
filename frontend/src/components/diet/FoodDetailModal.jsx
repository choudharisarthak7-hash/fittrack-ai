import React from 'react';
import {
  X,
  Clock,
  IndianRupee,
  Heart,
  Flame,
  ShieldAlert,
  Sparkles,
  CheckCircle2,
  PlusCircle,
  Info,
} from 'lucide-react';
import { FoodImage } from './FoodImage';

export const FoodDetailModal = ({ food, onClose, onToggleFavorite, onLogFood }) => {
  if (!food) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="glass-card w-full max-w-2xl rounded-3xl border border-slate-700/80 overflow-hidden shadow-2xl my-auto animate-in fade-in zoom-in-95 duration-200">
        <div className="relative">
          <FoodImage src={food.image_url} alt={food.name} dietType={food.diet_type} className="w-full h-56" />
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-2 rounded-full bg-slate-950/80 hover:bg-slate-800 text-slate-200 border border-slate-700 transition"
            aria-label="Close food details"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                  {food.cuisine} • {food.category}
                </span>
              </div>
              <h2 className="text-xl md:text-2xl font-black text-white drop-shadow">{food.name}</h2>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5 max-h-[68vh] overflow-y-auto">
          {/* Quick stats row */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div className="bg-slate-800/70 rounded-xl p-3 text-center border border-slate-700/60">
              <div className="text-[11px] font-bold text-slate-400">Calories</div>
              <div className="text-lg font-black text-cyan-400">{food.calories} kcal</div>
            </div>
            <div className="bg-slate-800/70 rounded-xl p-3 text-center border border-slate-700/60">
              <div className="text-[11px] font-bold text-slate-400">Protein</div>
              <div className="text-lg font-black text-emerald-400">{food.protein_g}g</div>
            </div>
            <div className="bg-slate-800/70 rounded-xl p-3 text-center border border-slate-700/60">
              <div className="text-[11px] font-bold text-slate-400">Carbs</div>
              <div className="text-lg font-black text-sky-400">{food.carbs_g}g</div>
            </div>
            <div className="bg-slate-800/70 rounded-xl p-3 text-center border border-slate-700/60">
              <div className="text-[11px] font-bold text-slate-400">Fats</div>
              <div className="text-lg font-black text-purple-400">{food.fats_g}g</div>
            </div>
            <div className="bg-slate-800/70 rounded-xl p-3 text-center border border-slate-700/60 col-span-2 sm:col-span-1">
              <div className="text-[11px] font-bold text-slate-400">Fiber</div>
              <div className="text-lg font-black text-amber-400">{food.fiber_g}g</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              Portion: <strong>{food.portion_details?.scaled_serving_label || `${food.serving_size} (${food.serving_grams}g)`}</strong>
            </span>
            {food.portion_details?.cups_display && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-cyan-300 font-bold">
                ~{food.portion_details.cups_display}
              </span>
            )}
            {food.portion_details?.pieces_display && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-emerald-300 font-bold">
                {food.portion_details.pieces_display}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              Prep: <strong>{food.prep_time_min} min</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700">
              <IndianRupee className="w-3.5 h-3.5 text-emerald-400" />
              Est. Cost: <strong>₹{food.estimated_cost_inr}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700">
              Best Time: <strong>{food.best_time}</strong>
            </span>
          </div>

          {food.per_100g && (
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-3.5 py-2 text-[11px] text-slate-300 flex flex-wrap items-center gap-3">
              <span className="font-extrabold text-cyan-400 uppercase tracking-wider text-[10px]">Per 100g Est.:</span>
              <span>{food.per_100g.calories} kcal</span>
              <span>P {food.per_100g.protein_g}g</span>
              <span>C {food.per_100g.carbs_g}g</span>
              <span>F {food.per_100g.fats_g}g</span>
              <span>Fiber {food.per_100g.fiber_g}g</span>
            </div>
          )}

          {food.health_benefits && (
            <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-800/50 text-xs text-emerald-200 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-emerald-300 mb-0.5">Health & Performance Benefits</strong>
                {food.health_benefits}
              </div>
            </div>
          )}

          {/* Allergens */}
          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="inline-flex items-center gap-1 text-slate-400 font-bold">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" /> Allergens:
            </span>
            {food.allergens && food.allergens.length > 0 ? (
              food.allergens.map((a) => (
                <span key={a} className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                  {a}
                </span>
              ))
            ) : (
              <span className="text-emerald-400 font-semibold">No major common allergens</span>
            )}
          </div>

          {/* Ingredients */}
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2">Ingredients</h4>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-200">
              {(food.ingredients || []).map((ing, i) => (
                <li key={i} className="flex items-center gap-2 bg-slate-800/40 px-3 py-1.5 rounded-lg border border-slate-800">
                  <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>{ing}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Instructions */}
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2">Cooking Instructions</h4>
            <ol className="space-y-2 text-xs text-slate-200">
              {(food.cooking_instructions || []).map((step, i) => (
                <li key={i} className="flex items-start gap-2.5 bg-slate-800/40 p-2.5 rounded-xl border border-slate-800">
                  <span className="w-5 h-5 rounded-full bg-cyan-600/30 text-cyan-300 font-extrabold flex items-center justify-center shrink-0">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400 bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
            <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>
              Values shown are <strong>estimated nutritional averages</strong> ({food.nutrition_source || 'IFCT 2017 / USDA Estimate'}) and vary slightly with cooking oil & brand.
            </span>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-900/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => onToggleFavorite?.(food.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-2 ${
              food.is_favorite
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
            }`}
          >
            <Heart className={`w-4 h-4 ${food.is_favorite ? 'fill-rose-400 text-rose-400' : ''}`} />
            <span>{food.is_favorite ? 'Favorited' : 'Add to Favorites'}</span>
          </button>

          <div className="flex items-center gap-2">
            {onLogFood && (
              <button
                onClick={() => {
                  onLogFood(food);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-extrabold text-xs shadow-lg shadow-cyan-500/20 flex items-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Log as Eaten Today</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
