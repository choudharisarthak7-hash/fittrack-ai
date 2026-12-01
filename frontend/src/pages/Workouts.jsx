import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useLanguage, GOAL_KEY_MAP } from '../utils/i18n';
import { Dumbbell, Flame, Clock, Target, Layers, Play, Sparkles, Filter } from 'lucide-react';

export const Workouts = () => {
  const { user } = useAuth();
  const { t, td } = useLanguage();
  const navigate = useNavigate();

  const [workouts, setWorkouts] = useState([]);
  const [selectedGoal, setSelectedGoal] = useState(user?.fitness_goal || 'All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchWorkouts();
  }, [selectedGoal]);

  const fetchWorkouts = async () => {
    try {
      setLoading(true);
      const url = selectedGoal === 'All' ? '/api/workouts' : `/api/workouts?goal=${encodeURIComponent(selectedGoal)}`;
      const res = await axios.get(url);
      setWorkouts(res.data);
    } catch (err) {
      console.error('Failed to load workouts catalog', err);
    } finally {
      setLoading(false);
    }
  };

  const categories = ['All', 'Weight Gain', 'Weight Loss', 'Muscle Building', 'General Workout'];

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 bg-cyan-950 px-3 py-1 rounded-full border border-cyan-800">
              {t('ai_workout_generator')}
            </span>
            <Sparkles className="w-4 h-4 text-amber-400" />
          </div>
          <h1 className="text-3xl font-extrabold text-white mt-2">{t('generate_custom_workout_title')}</h1>
          <p className="text-sm text-slate-400 mt-1">{t('generate_custom_workout_desc')}</p>
        </div>

        <button
          onClick={fetchWorkouts}
          className="px-5 py-3 rounded-2xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs shadow-lg shadow-cyan-600/20 transition flex items-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          <span>{t('regenerate_recommendations')}</span>
        </button>
      </div>

      {/* Goal Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <Filter className="w-4 h-4 text-slate-500 mr-2 flex-shrink-0" />
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedGoal(cat)}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex-shrink-0 ${
              selectedGoal === cat
                ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/20'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 border border-slate-700'
            }`}
          >
            {t(GOAL_KEY_MAP[cat] || cat)}
          </button>
        ))}
      </div>

      {/* Workouts Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {workouts.map((w) => (
            <div
              key={w.id}
              onClick={() => navigate(`/workouts/${w.id}`)}
              className="glass-card rounded-3xl p-6 border border-slate-800 hover:border-cyan-500/50 transition cursor-pointer flex flex-col justify-between space-y-4 group hover:shadow-xl hover:shadow-cyan-950/30"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold bg-cyan-950 text-cyan-300 border border-cyan-800 px-2.5 py-0.5 rounded-full">
                    {t(GOAL_KEY_MAP[w.goal] || w.goal)}
                  </span>
                  <span className="text-xs font-semibold text-slate-400 bg-slate-800 px-2.5 py-0.5 rounded-full">
                    {td(w.difficulty)}
                  </span>
                </div>

                <h3 className="text-xl font-black text-white group-hover:text-cyan-400 transition">
                  {td(w.name)}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                  {td(w.description)}
                </p>

                <div className="grid grid-cols-2 gap-2 text-xs font-semibold text-slate-300 pt-2 border-t border-slate-800">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-cyan-400" />
                    <span>{td(w.duration)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-orange-400" />
                    <span>{w.estimated_calories} {t('kcal_unit')}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-purple-400" />
                    <span>{w.exercise_count} {t('exercises_count_label')}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Dumbbell className="w-4 h-4 text-emerald-400" />
                    <span className="truncate">{td(w.equipment)}</span>
                  </div>
                </div>

                {/* Target muscles tags */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(w.target_muscles || []).map((m, idx) => (
                    <span key={idx} className="text-[10px] font-bold text-slate-400 bg-slate-800/60 px-2 py-0.5 rounded border border-slate-700/60">
                      {td(m)}
                    </span>
                  ))}
                </div>
              </div>

              <button className="w-full py-3 rounded-xl bg-slate-800 group-hover:bg-gradient-to-r group-hover:from-cyan-500 group-hover:to-blue-600 text-slate-200 group-hover:text-white font-extrabold text-xs transition flex items-center justify-center gap-2">
                <span>{t('view_details_exercises')}</span>
                <Play className="w-3.5 h-3.5 fill-current" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
