import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../utils/i18n';
import { Droplets, Plus, Minus, CheckCircle2 } from 'lucide-react';

export const WaterTracker = () => {
  const { user, refreshUser } = useAuth();
  const { t } = useLanguage();
  const [adding, setAdding] = useState(false);

  const addWater = async (amount) => {
    try {
      setAdding(true);
      await axios.post('/api/progress/water', { amount_ml: amount });
      await refreshUser();
    } catch (err) {
      console.error(err);
    } finally {
      setAdding(false);
    }
  };

  const percentage = Math.min(100, Math.round(((user?.water_ml || 0) / (user?.water_target || 3000)) * 100));

  return (
    <div className="space-y-6 pb-12 max-w-3xl mx-auto">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 text-center space-y-4">
        <div className="inline-flex p-4 rounded-2xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
          <Droplets className="w-10 h-10 animate-bounce" />
        </div>
        <h1 className="text-3xl font-extrabold text-white">{t('hydration_tracker')}</h1>
        <p className="text-sm text-slate-400">{t('hydration_subtitle')}</p>

        <div className="py-6">
          <span className="text-5xl font-black text-white">{user?.water_ml || 0}</span>
          <span className="text-lg font-bold text-slate-400 ml-2">/ {user?.water_target || 3000} {t('ml_unit')}</span>
          <div className="w-full bg-slate-800 rounded-full h-3 overflow-hidden mt-4">
            <div className="bg-blue-500 h-3 rounded-full transition-all duration-500" style={{ width: `${percentage}%` }}></div>
          </div>
          <span className="text-xs font-bold text-blue-400 mt-2 block">{percentage}% {t('goal_reached')}</span>
        </div>

        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            onClick={() => addWater(250)}
            disabled={adding}
            className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-xs shadow-lg shadow-blue-600/20 transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{t('add_250_glass')}</span>
          </button>

          <button
            onClick={() => addWater(500)}
            disabled={adding}
            className="px-6 py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-extrabold text-xs shadow-lg shadow-cyan-600/20 transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{t('add_500_bottle')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
