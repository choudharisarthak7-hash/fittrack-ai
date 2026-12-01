import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../utils/i18n';
import { Moon, Save } from 'lucide-react';

export const SleepTracker = () => {
  const { user, refreshUser } = useAuth();
  const { t } = useLanguage();
  const [hours, setHours] = useState(user?.sleep_hrs || 7.5);

  const saveSleep = async () => {
    try {
      await axios.post('/api/progress/sleep', { hours: parseFloat(hours) });
      await refreshUser();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-2xl mx-auto">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 text-center space-y-4">
        <div className="inline-flex p-4 rounded-2xl bg-purple-500/20 text-purple-400 border border-purple-500/30">
          <Moon className="w-10 h-10" />
        </div>
        <h1 className="text-3xl font-extrabold text-white">{t('sleep_and_recovery')}</h1>
        <p className="text-sm text-slate-400">{t('sleep_subtitle')}</p>

        <div className="py-6">
          <input
            type="number"
            step="0.5"
            min="0"
            max="16"
            value={hours}
            onChange={(e) => setHours(e.target.value)}
            className="text-5xl font-black text-center text-white bg-slate-800/80 border border-slate-700 rounded-2xl px-6 py-4 w-48 focus:outline-none focus:border-purple-500"
          />
          <span className="text-lg font-bold text-slate-400 block mt-2">{t('hours_logged')}</span>
        </div>

        <button
          onClick={saveSleep}
          className="px-8 py-3.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs shadow-lg shadow-purple-600/20 transition inline-flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          <span>{t('save_sleep_record')}</span>
        </button>
      </div>
    </div>
  );
};
