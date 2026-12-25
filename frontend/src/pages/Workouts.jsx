import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Exercise3DGuideModal } from '../components/Exercise3DGuideModal';
import { AdminWorkoutManager } from '../components/AdminWorkoutManager';
import {
  Dumbbell,
  Layers,
  Sparkles,
  Camera,
  Eye,
  RefreshCw,
  ShieldCheck,
  Info,
  UserCog,
} from 'lucide-react';

const ALL_GOALS = [
  'Weight Loss',
  'Weight Gain',
  'Muscle Building',
  'General Fitness',
  'Yoga',
  'Sports Training',
];

const normalizeGoal = (g) => {
  if (!g) return 'General Fitness';
  const l = g.toLowerCase();
  if (l.includes('gain')) return 'Weight Gain';
  if (l.includes('loss')) return 'Weight Loss';
  if (l.includes('muscle')) return 'Muscle Building';
  if (l.includes('yoga') || l.includes('mobility')) return 'Yoga';
  if (l.includes('sport') || l.includes('athlet')) return 'Sports Training';
  return 'General Fitness';
};

const GOAL_META = {
  'Weight Gain': {
    subtitle: 'Strength & Healthy Mass Exercises',
    accent: 'from-amber-950/40 via-slate-900 to-cyan-950/40',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  'Weight Loss': {
    subtitle: 'Fat-Burn Cardio & Conditioning Exercises',
    accent: 'from-rose-950/35 via-slate-900 to-orange-950/30',
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  },
  'Muscle Building': {
    subtitle: 'Hypertrophy & Strength Exercises',
    accent: 'from-cyan-950/45 via-slate-900 to-blue-950/40',
    badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  },
  'General Fitness': {
    subtitle: 'Balanced Strength, Stamina & Mobility Exercises',
    accent: 'from-emerald-950/40 via-slate-900 to-cyan-950/35',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  },
  Yoga: {
    subtitle: 'Mindful Mobility, Flexibility & Core Flow',
    accent: 'from-purple-950/40 via-slate-900 to-teal-950/40',
    badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
  'Sports Training': {
    subtitle: 'Athletic Agility, Power & Conditioning',
    accent: 'from-teal-950/45 via-slate-900 to-indigo-950/40',
    badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
  },
};

export const Workouts = () => {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const activeCategory = normalizeGoal(user?.fitness_goal);
  const meta = GOAL_META[activeCategory] || GOAL_META['General Fitness'];

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [guideExercise, setGuideExercise] = useState(null);
  const [showAdmin, setShowAdmin] = useState(false);
  const [updatingPref, setUpdatingPref] = useState(false);

  const fetchCategoryExercises = async (goal = activeCategory) => {
    try {
      setLoading(true);
      const progRes = await axios.get('/api/workouts/program/personalized', { params: { goal } });
      setData(progRes.data);
    } catch (err) {
      console.error('Failed to load category exercises', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategoryExercises(activeCategory);
  }, [activeCategory, user?.available_equipment, user?.fitness_experience, user?.workout_duration_min]);

  const updatePref = async (patch) => {
    setUpdatingPref(true);
    try {
      if (patch.fitness_goal) {
        await axios.post('/api/workouts/goal/switch', { fitness_goal: patch.fitness_goal, sync_diet: false });
      } else {
        await axios.put('/api/user/profile', patch);
      }
      await refreshUser?.();
      await fetchCategoryExercises(patch.fitness_goal || activeCategory);
    } catch (err) {
      console.error('Failed to update workout setting', err);
    } finally {
      setUpdatingPref(false);
    }
  };

  const program = data?.program;
  const exercises = program?.exercises || [];
  const firstAiExercise = exercises.find((e) => e.ai_supported);

  return (
    <div className="space-y-6 pb-12">

      {/* Focused Category Header */}
      <div
        className={`glass-card rounded-3xl p-6 md:p-8 border border-slate-800 bg-gradient-to-br ${meta.accent} flex flex-col lg:flex-row lg:items-center justify-between gap-6`}
      >
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full border ${meta.badge}`}>
              {activeCategory}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-300 bg-slate-800/80 px-3 py-1 rounded-full border border-slate-700">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              {meta.subtitle}
            </span>
          </div>

          <h1 className="text-2xl md:text-3xl font-black text-white">
            {activeCategory} Exercises
          </h1>
          <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
            {program?.objective || program?.description || `Exercises tailored exclusively for your ${activeCategory} goal.`}
          </p>

          <button
            onClick={() => navigate('/profile')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300 hover:text-cyan-200 underline underline-offset-4 pt-1"
          >
            <UserCog className="w-3.5 h-3.5" /> Change Category in Profile
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {firstAiExercise && !showAdmin && (
            <button
              onClick={() =>
                navigate(
                  `/ai-trainer?workout=${encodeURIComponent(program.name)}&workoutId=${encodeURIComponent(
                    program.id
                  )}&exercise=${encodeURIComponent(firstAiExercise.ai_exercise_key || firstAiExercise.name)}`
                )
              }
              className="px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-xs shadow-xl shadow-cyan-500/25 flex items-center gap-2 transition"
            >
              <Camera className="w-4 h-4" /> Start AI Camera
            </button>
          )}
          {data?.user_settings?.is_admin && (
            <button
              onClick={() => setShowAdmin((s) => !s)}
              className={`px-4 py-3 rounded-2xl text-xs font-extrabold border flex items-center gap-1.5 transition ${
                showAdmin
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-amber-700/50'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{showAdmin ? 'Back to Exercises' : 'Admin Studio'}</span>
            </button>
          )}
          <button
            onClick={() => fetchCategoryExercises(activeCategory)}
            className="p-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition"
            title="Refresh Exercises"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Goal & Personalization Controls */}
      <div className="ft-card p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {ALL_GOALS.map((g) => (
            <button
              key={g}
              type="button"
              disabled={updatingPref}
              onClick={() => updatePref({ fitness_goal: g })}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                activeCategory === g
                  ? 'bg-navy-900 text-white dark:bg-teal-500 dark:text-navy-950 keep-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
          <label className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
            <span>Experience:</span>
            <select
              value={user?.fitness_experience || 'Intermediate'}
              onChange={(e) => updatePref({ fitness_experience: e.target.value })}
              className="ft-input px-2.5 py-1 text-xs font-bold"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
            <span>Equipment:</span>
            <select
              value={user?.available_equipment || 'Dumbbells'}
              onChange={(e) => updatePref({ available_equipment: e.target.value })}
              className="ft-input px-2.5 py-1 text-xs font-bold"
            >
              <option value="Bodyweight">Bodyweight</option>
              <option value="Dumbbells">Dumbbells</option>
              <option value="Full Gym">Full Gym</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
            <span>Time:</span>
            <select
              value={user?.workout_duration_min || 35}
              onChange={(e) => updatePref({ workout_duration_min: Number(e.target.value) })}
              className="ft-input px-2.5 py-1 text-xs font-bold"
            >
              {[20, 30, 35, 45, 60].map((m) => (
                <option key={m} value={m}>{m} min</option>
              ))}
            </select>
          </label>
          <div className="ml-auto flex flex-wrap gap-2">
            <button type="button" onClick={() => navigate('/weekly-schedule')} className="text-teal-600 dark:text-teal-400 font-bold hover:underline">Weekly Schedule →</button>
            <button type="button" onClick={() => navigate('/exercise-3d')} className="text-purple-600 dark:text-purple-400 font-bold hover:underline">3D Library →</button>
            <button type="button" onClick={() => navigate('/diet')} className="text-amber-600 dark:text-amber-400 font-bold hover:underline">Diet Plan →</button>
          </div>
        </div>
      </div>

      {showAdmin && data?.user_settings?.is_admin ? (
        <AdminWorkoutManager onChanged={() => fetchCategoryExercises(activeCategory)} />
      ) : loading || !program ? (
        <div className="flex items-center justify-center py-16">
          <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Exercises Grid Only */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-cyan-400" />
                <span>{activeCategory} Exercises ({exercises.length})</span>
              </h2>
              <span className="text-[11px] text-slate-400 flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-cyan-400" />
                All displayed exercises include real-time MediaPipe AI detection.
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {exercises.map((ex, idx) => (
                <div
                  key={ex.name}
                  className="glass-card rounded-2xl p-5 border border-slate-800 hover:border-cyan-600/40 transition flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-cyan-950 text-cyan-400 border border-cyan-800 text-xs font-extrabold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <strong className="text-base font-extrabold text-white">{ex.name}</strong>
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                        <Camera className="w-3 h-3" /> AI Detection Ready
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-400 flex items-center gap-2">
                      <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{ex.target_muscles} • {ex.equipment}</span>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs font-bold text-slate-200 pt-1">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">{ex.sets} Sets</span>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">
                        {ex.reps === 1 ? '45-60s Hold' : `${ex.reps} Reps`}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800">Rest {ex.rest}</span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">{ex.instructions}</p>
                  </div>

                  <div className="flex gap-2 pt-2 border-t border-slate-800/80">
                    <button
                      onClick={() => setGuideExercise(ex.name)}
                      className="flex-1 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" /> 3D Guide
                    </button>

                    <button
                      onClick={() =>
                        navigate(
                          `/ai-trainer?workout=${encodeURIComponent(program.name)}&workoutId=${encodeURIComponent(
                            program.id
                          )}&exercise=${encodeURIComponent(ex.ai_exercise_key || ex.name)}`
                        )
                      }
                      className="flex-1 px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5" /> Start AI Camera
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <Exercise3DGuideModal
        exerciseName={guideExercise}
        isOpen={!!guideExercise}
        onClose={() => setGuideExercise(null)}
      />
    </div>
  );
};
