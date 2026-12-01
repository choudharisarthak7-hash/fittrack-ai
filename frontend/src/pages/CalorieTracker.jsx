import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../utils/i18n';
import { Flame, Plus } from 'lucide-react';

export const CalorieTracker = () => {
  const { user, refreshUser } = useAuth();
  const { t } = useLanguage();
  const [cals, setCals] = useState(250);

  const addCalories = async () => {
    try {
      await axios.post('/api/progress/calories', { calories: parseInt(cals), type: 'burned' });
      await refreshUser();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-2xl mx-auto">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 text-center space-y-4">
        <div className="inline-flex p-4 rounded-2xl bg-orange-500/20 text-orange-400 border border-orange-500/30">
          <Flame className="w-10 h-10" />
        </div>
        <h1 className="text-3xl font-extrabold text-white">{t('calorie_counter')}</h1>
        <p className="text-sm text-slate-400">{t('calorie_subtitle')}</p>

        <div className="py-6">
          <span className="text-5xl font-black text-white">{user?.calories_burned || 0}</span>
          <span className="text-lg font-bold text-slate-400 ml-2">/ {user?.calorie_target || 2400} {t('kcal_unit')}</span>
        </div>

        <div className="flex items-center justify-center gap-3">
          <input
            type="number"
            value={cals}
            onChange={(e) => setCals(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm text-center w-36 focus:outline-none"
          />
          <button
            onClick={addCalories}
            className="px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-extrabold text-xs shadow-lg transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{t('add_calories')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
