import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Utensils, Flame, CheckCircle2, Clock, Sparkles } from 'lucide-react';

export const Diet = () => {
  const { user } = useAuth();
  const [diet, setDiet] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDiet();
  }, [user?.fitness_goal]);

  const fetchDiet = async () => {
    try {
      setLoading(true);
      const res = await axios.get('/api/ai/recommendations');
      setDiet(res.data.diet_plan);
    } catch (err) {
      console.error('Failed to load diet plan', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading || !diet) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/40 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 bg-cyan-950 px-3 py-1 rounded-full border border-cyan-800">
              Personalized Nutrition AI
            </span>
            <Sparkles className="w-4 h-4 text-amber-400" />
          </div>
          <h1 className="text-3xl font-extrabold text-white mt-2">{diet.goal}</h1>
          <p className="text-sm text-slate-400 mt-1">Custom macro distribution computed for {user.weight} kg bodyweight.</p>
        </div>

        <div className="bg-slate-800/80 px-6 py-4 rounded-2xl border border-slate-700/80 text-center">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Target Daily Calories</span>
          <div className="text-3xl font-black text-cyan-400 mt-1">{diet.daily_calories}</div>
        </div>
      </div>

      {/* Macros breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-5 border border-slate-800 text-center">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Protein Target</span>
          <div className="text-2xl font-black text-emerald-400 mt-2">{diet.macros.protein}</div>
          <p className="text-[11px] text-slate-500 mt-1">Muscle Repair & Building</p>
        </div>

        <div className="glass-card rounded-2xl p-5 border border-slate-800 text-center">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Carbohydrates Target</span>
          <div className="text-2xl font-black text-cyan-400 mt-2">{diet.macros.carbs}</div>
          <p className="text-[11px] text-slate-500 mt-1">Glycogen & Energy Fuel</p>
        </div>

        <div className="glass-card rounded-2xl p-5 border border-slate-800 text-center">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Healthy Fats Target</span>
          <div className="text-2xl font-black text-purple-400 mt-2">{diet.macros.fats}</div>
          <p className="text-[11px] text-slate-500 mt-1">Hormonal Balance</p>
        </div>
      </div>

      {/* Meal Schedule */}
      <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
        <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
          <Utensils className="w-5 h-5 text-cyan-400" />
          <span>Recommended Meal Breakdown</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {diet.meals.map((meal, idx) => (
            <div key={idx} className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/50 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-cyan-400 bg-cyan-950 px-2.5 py-0.5 rounded border border-cyan-800">
                  {meal.time}
                </span>
                <Clock className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <p className="text-sm font-semibold text-slate-100">{meal.item}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
