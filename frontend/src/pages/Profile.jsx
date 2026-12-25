import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { User, Save, CheckCircle2, AlertCircle, PlayCircle } from 'lucide-react';

export const Profile = () => {
  const navigate = useNavigate();
  const { user, updateUserProfile } = useAuth();

  const [formData, setFormData] = useState({
    full_name: user?.full_name || '',
    age: user?.age || 22,
    height: user?.height || 175,
    weight: user?.weight || 70,
    target_weight: user?.target_weight || user?.weight || 70,
    fitness_goal: user?.fitness_goal || 'Muscle Building',
    activity_level: user?.activity_level || 'Moderate',
    diet_preference: user?.diet_preference || 'Both',
    workout_schedule: user?.workout_schedule || 'Morning',
    fitness_experience: user?.fitness_experience || 'Intermediate',
    available_equipment: user?.available_equipment || 'Dumbbells',
    workout_duration_min: user?.workout_duration_min || 35,
    budget_level: user?.budget_level || 'Moderate',
    preferred_cuisine: user?.preferred_cuisine || 'All',
    allergies: user?.allergies || [],
    dietary_restrictions: user?.dietary_restrictions || '',
  });

  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  React.useEffect(() => {
    if (!user) return;
    setFormData({
      full_name: user.full_name || '',
      age: user.age || 22,
      height: user.height || 175,
      weight: user.weight || 70,
      target_weight: user.target_weight || user.weight || 70,
      fitness_goal: user.fitness_goal === 'General Workout' ? 'General Fitness' : (user.fitness_goal || 'Muscle Building'),
      activity_level: user.activity_level || 'Moderate',
      diet_preference: user.diet_preference || 'Both',
      workout_schedule: user.workout_schedule || 'Morning',
      fitness_experience: user.fitness_experience || 'Intermediate',
      available_equipment: user.available_equipment || 'Dumbbells',
      workout_duration_min: user.workout_duration_min || 35,
      budget_level: user.budget_level || 'Moderate',
      preferred_cuisine: user.preferred_cuisine || 'All',
      allergies: user.allergies || [],
      dietary_restrictions: user.dietary_restrictions || '',
    });
  }, [user]);

  const toggleAllergy = (al) => {
    setFormData((prev) => ({
      ...prev,
      allergies: prev.allergies.includes(al)
        ? prev.allergies.filter((x) => x !== al)
        : [...prev.allergies, al],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage('');
    setErrorMsg('');
    const res = await updateUserProfile({
      ...formData,
      age: parseInt(formData.age),
      height: parseFloat(formData.height),
      weight: parseFloat(formData.weight),
      target_weight: parseFloat(formData.target_weight),
      workout_duration_min: parseInt(formData.workout_duration_min, 10),
    });
    setSubmitting(false);
    if (res.success) {
      setMessage('Profile updated successfully!');
    } else {
      setErrorMsg(res.error || 'Failed to save profile changes.');
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-3xl mx-auto">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-2xl font-black text-white shadow-xl shadow-cyan-500/25">
              {user?.full_name?.charAt(0) || 'U'}
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-white">{user?.full_name}</h1>
              <p className="text-xs text-slate-400">{user?.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/welcome')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-700/60 text-cyan-300 text-xs font-extrabold transition shadow-md shadow-cyan-950/30"
          >
            <PlayCircle className="w-4 h-4 text-cyan-400" />
            <span>Replay AI Intro</span>
          </button>
        </div>

        {message && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Full Name</label>
              <input
                type="text"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Age</label>
              <input
                type="number"
                value={formData.age}
                onChange={(e) => setFormData({ ...formData, age: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Height (cm)</label>
              <input
                type="number"
                value={formData.height}
                onChange={(e) => setFormData({ ...formData, height: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Weight (kg)</label>
              <input
                type="number"
                value={formData.weight}
                onChange={(e) => setFormData({ ...formData, weight: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Fitness Goal</label>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {['Weight Gain', 'Weight Loss', 'Muscle Building', 'General Fitness', 'Yoga', 'Sports Training'].map((g) => {
                const isSelected =
                  formData.fitness_goal === g ||
                  (g === 'General Fitness' && formData.fitness_goal === 'General Workout');
                return (
                <button
                  type="button"
                  key={g}
                  onClick={() => setFormData({ ...formData, fitness_goal: g })}
                  className={`p-3 rounded-xl text-xs font-bold transition border ${
                    isSelected ? 'bg-teal-500 text-navy-950 border-teal-400' : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {g}
                </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Target Weight (kg)</label>
              <input
                type="number"
                step="0.5"
                value={formData.target_weight}
                onChange={(e) => setFormData({ ...formData, target_weight: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Activity Level</label>
              <select
                value={formData.activity_level}
                onChange={(e) => setFormData({ ...formData, activity_level: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              >
                {['Sedentary', 'Light', 'Moderate', 'Active', 'Athlete'].map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Diet Preference</label>
              <select
                value={formData.diet_preference}
                onChange={(e) => setFormData({ ...formData, diet_preference: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              >
                {['Veg', 'Non-Veg', 'Eggetarian', 'Vegan', 'Both'].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Experience</label>
              <select
                value={formData.fitness_experience}
                onChange={(e) => setFormData({ ...formData, fitness_experience: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-3 text-white text-sm focus:outline-none"
              >
                {['Beginner', 'Intermediate', 'Advanced'].map((e) => <option key={e} value={e}>{e}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Equipment</label>
              <select
                value={formData.available_equipment}
                onChange={(e) => setFormData({ ...formData, available_equipment: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-3 text-white text-sm focus:outline-none"
              >
                {['Bodyweight', 'Dumbbells', 'Full Gym'].map((eq) => <option key={eq} value={eq}>{eq}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Budget</label>
              <select
                value={formData.budget_level}
                onChange={(e) => setFormData({ ...formData, budget_level: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-3 text-white text-sm focus:outline-none"
              >
                {['Budget', 'Moderate', 'Flexible'].map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Preferred Cuisine</label>
              <select
                value={formData.preferred_cuisine}
                onChange={(e) => setFormData({ ...formData, preferred_cuisine: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-3 text-white text-sm focus:outline-none"
              >
                {['All', 'Maharashtrian', 'Indian', 'Global'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Food Allergies</label>
            <div className="flex flex-wrap gap-2">
              {['Dairy', 'Peanuts', 'Gluten', 'Soy', 'Eggs', 'Tree Nuts', 'Fish/Seafood', 'Sesame'].map((al) => {
                const active = (formData.allergies || []).includes(al);
                return (
                  <button
                    type="button"
                    key={al}
                    onClick={() => toggleAllergy(al)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                      active ? 'bg-rose-500/20 text-rose-300 border-rose-500/50' : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {al}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Preferred Schedule</label>
              <select
                value={formData.workout_schedule}
                onChange={(e) => setFormData({ ...formData, workout_schedule: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              >
                {['Morning', 'Afternoon', 'Evening', 'Rest Day'].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Session Time (min)</label>
              <input
                type="number"
                min={15}
                max={120}
                value={formData.workout_duration_min}
                onChange={(e) => setFormData({ ...formData, workout_duration_min: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">Dietary Restrictions</label>
              <input
                type="text"
                placeholder="e.g., Jain, lactose-free, no onion"
                value={formData.dietary_restrictions}
                onChange={(e) => setFormData({ ...formData, dietary_restrictions: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-300 text-xs font-bold">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-teal-500 to-teal-600 text-white font-extrabold text-sm shadow-lg transition flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{submitting ? 'Updating...' : 'Save Profile Changes'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
