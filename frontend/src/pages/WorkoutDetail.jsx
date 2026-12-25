import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Exercise3DGuideModal } from '../components/Exercise3DGuideModal';
import { Exercise3DDemoSection } from '../components/Exercise3DDemoSection';
import {
  ArrowLeft,
  Camera,
  Eye,
  Clock,
  Flame,
  Dumbbell,
  Target,
  AlertTriangle,
  Calendar,
} from 'lucide-react';

export const WorkoutDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [workout, setWorkout] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedExercise, setSelectedExercise] = useState(null);
  const [activeGuideExercise, setActiveGuideExercise] = useState(null);

  useEffect(() => {
    fetchWorkout();
  }, [id]);

  const fetchWorkout = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`/api/workouts/${id}`);
      setWorkout(res.data);
      const firstEx = (res.data?.exercises || [])[0] || null;
      setSelectedExercise(firstEx);
    } catch (err) {
      console.error('Failed to fetch workout details', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading || !workout) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const firstAiExercise = (workout.exercises || []).find((e) => e.ai_supported !== false);

  return (
    <div className="space-y-6 pb-12">
      <button
        onClick={() => navigate('/workouts')}
        className="flex items-center gap-2 text-xs font-extrabold text-slate-400 hover:text-white transition"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Workouts Catalog</span>
      </button>

      {/* Header Banner */}
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/50 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 bg-cyan-950 px-3 py-1 rounded-full border border-cyan-800">
              {workout.goal}
            </span>
            <span className="text-xs font-semibold text-slate-300 bg-slate-800 px-3 py-1 rounded-full">
              {workout.difficulty}
            </span>
          </div>

          <h1 className="text-3xl font-black text-white">{workout.name}</h1>
          <p className="text-sm text-slate-300 max-w-2xl">{workout.description}</p>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-300 pt-2">
            <div className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span>{workout.duration}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-orange-400" />
              <span>{workout.estimated_calories} kcal</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Dumbbell className="w-4 h-4 text-purple-400" />
              <span>{workout.equipment}</span>
            </div>
          </div>
        </div>

        {firstAiExercise && (
          <div className="flex flex-col gap-3 min-w-[200px]">
            <button
              onClick={() =>
                navigate(
                  `/ai-trainer?workout=${encodeURIComponent(workout.name)}&workoutId=${encodeURIComponent(
                    workout.id
                  )}&exercise=${encodeURIComponent(firstAiExercise.name)}`
                )
              }
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-sm shadow-xl shadow-cyan-500/25 transition flex items-center justify-center gap-2.5"
            >
              <Camera className="w-5 h-5" />
              <span>START CAMERA</span>
            </button>
          </div>
        )}
      </div>

      {/* Interactive 3-Box 3D Trainer Demonstration for Selected Exercise */}
      {(selectedExercise || (workout.exercises && workout.exercises[0])) && (
        <Exercise3DDemoSection
          exercise={selectedExercise || workout.exercises[0]}
          category={workout.goal}
          exercises={workout.exercises || []}
          onSelectExercise={(ex) => setSelectedExercise(ex)}
        />
      )}

      {/* Weekly Schedule Strip if present */}
      {workout.weekly_schedule && workout.weekly_schedule.length > 0 && (
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
          <h2 className="text-base font-extrabold text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-cyan-400" /> Weekly Schedule ({workout.goal})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
            {workout.weekly_schedule.map((d) => (
              <div key={d.day} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-xs">
                <strong className="text-white">{d.day}</strong>
                <div className="text-cyan-300 font-bold">{d.focus}</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {d.exercises && d.exercises.length > 0 ? d.exercises.join(', ') : 'Rest / Recovery'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Exercises List */}
      <div className="space-y-4">
        <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
          <Target className="w-5 h-5 text-cyan-400" />
          <span>Exercise Protocol &amp; Instructions ({workout.exercises.length})</span>
        </h2>

        <div className="space-y-4">
          {workout.exercises.map((ex, index) => (
            <div
              key={index}
              className="glass-card rounded-2xl p-5 border border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-6 hover:border-cyan-500/40 transition"
            >
              <div className="space-y-3 flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-8 h-8 rounded-xl bg-cyan-950 text-cyan-400 border border-cyan-800 font-extrabold text-sm flex items-center justify-center">
                    {index + 1}
                  </span>
                  <h3 className="text-lg font-extrabold text-white">{ex.name}</h3>
                  <span className="text-xs font-semibold text-slate-400 bg-slate-800 px-2.5 py-0.5 rounded-full">
                    {ex.target_muscles}
                  </span>
                  {ex.ai_supported !== false ? (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      AI Camera Tracked
                    </span>
                  ) : (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/40">
                      Guided Exercise
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-3 max-w-sm text-xs font-bold text-slate-200">
                  <div className="bg-slate-800/60 p-2 rounded-xl text-center border border-slate-700/60">
                    <span className="text-[10px] text-slate-400 block uppercase">SETS</span>
                    <span>{ex.sets}</span>
                  </div>
                  <div className="bg-slate-800/60 p-2 rounded-xl text-center border border-slate-700/60">
                    <span className="text-[10px] text-slate-400 block uppercase">REPS</span>
                    <span>{ex.reps}</span>
                  </div>
                  <div className="bg-slate-800/60 p-2 rounded-xl text-center border border-slate-700/60">
                    <span className="text-[10px] text-slate-400 block uppercase">REST</span>
                    <span>{ex.rest}</span>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1 text-xs">
                  <p className="text-slate-300">
                    <strong className="text-slate-100">Instructions:</strong> {ex.instructions}
                  </p>
                  <p className="text-rose-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                    <span><strong>Mistakes to avoid:</strong> {ex.mistakes}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-row lg:flex-col gap-2.5">
                <button
                  onClick={() => {
                    setSelectedExercise(ex);
                    setActiveGuideExercise(ex);
                  }}
                  className="flex-1 lg:flex-none px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-400 font-extrabold text-xs transition flex items-center justify-center gap-2"
                >
                  <Eye className="w-4 h-4" />
                  <span>View 3D Guide</span>
                </button>

                {Boolean(ex.ai_supported) && (
                  <button
                    onClick={() =>
                      navigate(
                        `/ai-trainer?workout=${encodeURIComponent(workout.name)}&workoutId=${encodeURIComponent(
                          workout.id
                        )}&exercise=${encodeURIComponent(ex.ai_exercise_key || ex.name)}&reps=${ex.reps || 12}&sets=${ex.sets || 3}`
                      )
                    }
                    className="flex-1 lg:flex-none px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 font-extrabold text-xs transition flex items-center justify-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Start Camera</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <Exercise3DGuideModal
        exerciseName={typeof activeGuideExercise === 'string' ? activeGuideExercise : activeGuideExercise?.name}
        exerciseObj={typeof activeGuideExercise === 'object' ? activeGuideExercise : null}
        isOpen={!!activeGuideExercise}
        onClose={() => setActiveGuideExercise(null)}
      />
    </div>
  );
};
