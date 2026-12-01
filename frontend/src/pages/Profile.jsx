import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage, GOAL_KEY_MAP } from '../utils/i18n';
import { User, Save, CheckCircle2, AlertCircle } from 'lucide-react';

export const Profile = () => {
  const { user, updateUserProfile } = useAuth();
  const { t } = useLanguage();

  const [formData, setFormData] = useState({
    full_name: user?.full_name || '',
    age: user?.age || 22,
    height: user?.height || 175,
    weight: user?.weight || 70,
    fitness_goal: user?.fitness_goal || 'Muscle Building'
  });

  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage('');
    const res = await updateUserProfile({
      ...formData,
      age: parseInt(formData.age),
      height: parseFloat(formData.height),
      weight: parseFloat(formData.weight)
    });
    setSubmitting(false);
    if (res.success) {
      setMessage(t('profile_updated_success'));
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-3xl mx-auto">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 space-y-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center text-2xl font-black text-white shadow-xl shadow-cyan-500/25">
            {user?.full_name?.charAt(0) || 'U'}
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-white">{user?.full_name}</h1>
            <p className="text-xs text-slate-400">{user?.email}</p>
          </div>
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
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">{t('full_name')}</label>
              <input
                type="text"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">{t('age')}</label>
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
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">{t('height_cm')}</label>
              <input
                type="number"
                value={formData.height}
                onChange={(e) => setFormData({ ...formData, height: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">{t('weight_kg')}</label>
              <input
                type="number"
                value={formData.weight}
                onChange={(e) => setFormData({ ...formData, weight: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">{t('fitness_goal')}</label>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {['Weight Gain', 'Weight Loss', 'Muscle Building', 'General Workout'].map((g) => (
                <button
                  type="button"
                  key={g}
                  onClick={() => setFormData({ ...formData, fitness_goal: g })}
                  className={`p-3 rounded-xl text-xs font-bold transition border ${
                    formData.fitness_goal === g ? 'bg-cyan-600 text-white border-cyan-500' : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {t(GOAL_KEY_MAP[g] || g)}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-extrabold text-sm shadow-lg shadow-cyan-500/25 transition flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{submitting ? t('updating') : t('save_profile_changes')}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
