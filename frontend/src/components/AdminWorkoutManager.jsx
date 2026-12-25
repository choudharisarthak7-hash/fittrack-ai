import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { ShieldCheck, Plus, Edit3, Trash2, Upload, Save, X, Calendar } from 'lucide-react';

const GOALS = ['Weight Gain', 'Weight Loss', 'Muscle Building', 'General Fitness'];

const EMPTY_EX = {
  name: '',
  goal_categories: ['General Fitness'],
  difficulty: 'Beginner',
  equipment: 'Bodyweight',
  target_muscles: 'Full Body',
  default_sets: 3,
  default_reps: 12,
  default_rest: '45s',
  instructions: '',
  mistakes: '',
  image_url: '',
};

export const AdminWorkoutManager = ({ onChanged }) => {
  const [exercises, setExercises] = useState([]);
  const [plans, setPlans] = useState([]);
  const [exForm, setExForm] = useState(EMPTY_EX);
  const [editingExId, setEditingExId] = useState(null);
  const [showExForm, setShowExForm] = useState(false);

  const [editingPlan, setEditingPlan] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');

  const loadAll = async () => {
    try {
      const [exRes, plRes] = await Promise.all([
        axios.get('/api/workouts/admin/exercises'),
        axios.get('/api/workouts/admin/plans'),
      ]);
      setExercises(exRes.data.exercises || []);
      setPlans(plRes.data.plans || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleUploadImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await axios.post('/api/workouts/admin/exercises/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setExForm((p) => ({ ...p, image_url: res.data.image_url }));
      setMsg('Exercise image uploaded!');
    } catch (err) {
      setMsg(err.response?.data?.detail || 'Image upload failed');
    } finally {
      setUploading(false);
    }
  };

  const saveExercise = async (e) => {
    e.preventDefault();
    const payload = {
      ...exForm,
      default_sets: parseInt(exForm.default_sets, 10),
      default_reps: parseInt(exForm.default_reps, 10),
    };
    try {
      if (editingExId) {
        await axios.put(`/api/workouts/admin/exercises/${editingExId}`, payload);
        setMsg(`Updated exercise "${payload.name}"`);
      } else {
        await axios.post('/api/workouts/admin/exercises', payload);
        setMsg(`Added exercise "${payload.name}"`);
      }
      setShowExForm(false);
      setEditingExId(null);
      setExForm(EMPTY_EX);
      await loadAll();
      onChanged?.();
    } catch (err) {
      setMsg(err.response?.data?.detail || 'Save failed');
    }
  };

  const deleteExercise = async (id, name) => {
    await axios.delete(`/api/workouts/admin/exercises/${id}`);
    setMsg(`Deleted "${name}"`);
    await loadAll();
    onChanged?.();
  };

  const savePlan = async (e) => {
    e.preventDefault();
    if (!editingPlan) return;
    await axios.post('/api/workouts/admin/plans', {
      id: editingPlan.id,
      goal: editingPlan.goal,
      name: editingPlan.name,
      difficulty: editingPlan.difficulty,
      duration: editingPlan.duration,
      duration_seconds: editingPlan.duration_seconds || 1800,
      equipment: editingPlan.equipment,
      target_muscles: editingPlan.target_muscles || [],
      description: editingPlan.description,
      objective: editingPlan.objective || editingPlan.description,
      weekly_schedule: editingPlan.weekly_schedule || [],
      exercise_names: editingPlan.exercise_names,
    });
    setMsg(`Saved weekly workout plan "${editingPlan.name}"`);
    setEditingPlan(null);
    await loadAll();
    onChanged?.();
  };

  const toggleExGoal = (g) => {
    setExForm((p) => ({
      ...p,
      goal_categories: p.goal_categories.includes(g)
        ? p.goal_categories.filter((x) => x !== g)
        : [...p.goal_categories, g],
    }));
  };

  return (
    <div className="space-y-6">
      <div className="glass-card rounded-3xl p-5 border border-amber-700/50 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">Admin Workout & Exercise Studio</h2>
            <p className="text-xs text-slate-400">Add/edit exercises, assign categories, configure sets/reps/difficulty, upload images & manage weekly plans.</p>
          </div>
        </div>
        <button
          onClick={() => {
            setEditingExId(null);
            setExForm(EMPTY_EX);
            setShowExForm(true);
          }}
          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Add Exercise
        </button>
      </div>

      {msg && (
        <div className="px-4 py-2.5 rounded-xl bg-cyan-950/60 border border-cyan-800 text-cyan-300 text-xs font-bold">
          {msg}
        </div>
      )}

      {showExForm && (
        <form onSubmit={saveExercise} className="glass-card rounded-3xl p-6 border border-cyan-800/60 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-white">{editingExId ? 'Edit Exercise' : 'New Exercise'}</h3>
            <button type="button" onClick={() => setShowExForm(false)} className="p-1 rounded-lg bg-slate-800 text-slate-300">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Exercise Name"
              value={exForm.name}
              onChange={(e) => setExForm({ ...exForm, name: e.target.value })}
              required
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <select
              value={exForm.difficulty}
              onChange={(e) => setExForm({ ...exForm, difficulty: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            >
              {['Beginner', 'Intermediate', 'Advanced'].map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <input
              type="text"
              placeholder="Equipment"
              value={exForm.equipment}
              onChange={(e) => setExForm({ ...exForm, equipment: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              placeholder="Target Muscles"
              value={exForm.target_muscles}
              onChange={(e) => setExForm({ ...exForm, target_muscles: e.target.value })}
              className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                placeholder="Sets"
                value={exForm.default_sets}
                onChange={(e) => setExForm({ ...exForm, default_sets: e.target.value })}
                className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white"
              />
              <input
                type="number"
                placeholder="Reps"
                value={exForm.default_reps}
                onChange={(e) => setExForm({ ...exForm, default_reps: e.target.value })}
                className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white"
              />
              <input
                type="text"
                placeholder="Rest"
                value={exForm.default_rest}
                onChange={(e) => setExForm({ ...exForm, default_rest: e.target.value })}
                className="bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-xs text-white"
              />
            </div>
            <label className="cursor-pointer bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl px-3 py-2 text-xs text-cyan-300 font-bold flex items-center justify-center gap-2">
              <Upload className="w-4 h-4" />
              <span>{uploading ? 'Uploading...' : 'Upload Exercise Image'}</span>
              <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
            </label>
          </div>

          <div className="flex flex-wrap gap-2 text-xs items-center">
            <span className="text-slate-400 font-bold">Categories:</span>
            {GOALS.map((g) => (
              <button
                type="button"
                key={g}
                onClick={() => toggleExGoal(g)}
                className={`px-2.5 py-1 rounded-lg font-bold border ${
                  exForm.goal_categories.includes(g)
                    ? 'bg-cyan-600 text-white border-cyan-500'
                    : 'bg-slate-900 text-slate-400 border-slate-700'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <input
            type="text"
            placeholder="Instructions"
            value={exForm.instructions}
            onChange={(e) => setExForm({ ...exForm, instructions: e.target.value })}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            placeholder="Common mistakes to avoid"
            value={exForm.mistakes}
            onChange={(e) => setExForm({ ...exForm, mistakes: e.target.value })}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
          />

          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-extrabold text-xs flex items-center gap-1.5">
              <Save className="w-4 h-4" /> Save Exercise
            </button>
          </div>
        </form>
      )}

      {/* Weekly Workout Plans Editor */}
      <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-4">
        <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
          <Calendar className="w-4 h-4 text-cyan-400" /> Manage 4-Goal Weekly Workout Plans
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {plans.map((pl) => (
            <div key={pl.id} className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-extrabold text-cyan-400 uppercase">{pl.goal}</span>
                <div className="text-sm font-extrabold text-white">{pl.name}</div>
                <div className="text-[11px] text-slate-400">{pl.difficulty} • {pl.duration} • {pl.exercises?.length || 0} exercises</div>
              </div>
              <button
                onClick={() =>
                  setEditingPlan({
                    ...pl,
                    exercise_names: (pl.exercises || []).map((e) => e.name),
                  })
                }
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-bold flex items-center gap-1"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit Plan
              </button>
            </div>
          ))}
        </div>

        {editingPlan && (
          <form onSubmit={savePlan} className="p-4 rounded-2xl bg-slate-950/70 border border-cyan-700/50 space-y-3">
            <div className="flex items-center justify-between">
              <strong className="text-xs text-cyan-300">Editing {editingPlan.goal} Weekly Plan</strong>
              <button type="button" onClick={() => setEditingPlan(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input
                type="text"
                value={editingPlan.name}
                onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
              <select
                value={editingPlan.difficulty}
                onChange={(e) => setEditingPlan({ ...editingPlan, difficulty: e.target.value })}
                className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              >
                {['Beginner', 'Intermediate', 'Advanced'].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <input
                type="text"
                value={editingPlan.duration}
                onChange={(e) => setEditingPlan({ ...editingPlan, duration: e.target.value })}
                className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
            <textarea
              rows={2}
              value={editingPlan.description}
              onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <div className="flex justify-end">
              <button type="submit" className="px-4 py-2 rounded-xl bg-cyan-500 text-slate-950 font-extrabold text-xs">
                Save Weekly Plan
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Exercise Catalog List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {exercises.map((ex) => (
          <div key={ex.id} className="glass-card rounded-2xl p-3 border border-slate-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white flex items-center gap-2">
                <span className="truncate">{ex.name}</span>
                {ex.ai_supported && (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">AI</span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {ex.difficulty} • {ex.default_sets}×{ex.default_reps} ({ex.default_rest}) • {(ex.goal_categories || []).join(', ')}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  setEditingExId(ex.id);
                  setExForm(ex);
                  setShowExForm(true);
                }}
                className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => deleteExercise(ex.id, ex.name)}
                className="p-2 rounded-lg bg-slate-800 hover:bg-rose-950 text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
