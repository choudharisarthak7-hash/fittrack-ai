import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useWearable } from '../context/WearableContext';
import { useLanguage } from '../utils/i18n';
import { Flame, Plus, Watch } from 'lucide-react';
import { wearableApi } from '../services/wearable/wearableApi';
import { DataSourceBadge } from '../components/wearables/DataSourceBadge';

export const CalorieTracker = () => {
  const { user, refreshUser } = useAuth();
  const wearable = useWearable();
  const { t } = useLanguage();
  const [cals, setCals] = useState(250);
  const [wearableCals, setWearableCals] = useState(null);

  const loadWearableCalories = async () => {
    try {
      const res = await wearableApi.getCalories(10);
      setWearableCals(res);
    } catch (err) {
      console.error('Wearable calorie lookup failed', err);
    }
  };

  useEffect(() => {
    loadWearableCalories();
  }, []);

  const addCalories = async () => {
    try {
      await axios.post('/api/progress/calories', { calories: parseInt(cals), type: 'burned' });
      await refreshUser();
      await loadWearableCalories();
    } catch (err) {
      console.error(err);
    }
  };

  const trackerState = wearableCals?.tracker_state;
  const connectedLabel = wearable?.connectedDeviceLabel;
  const isBleConnected = wearable?.bleConnectionState === 'connected';
  const hasWearableCals = (trackerState?.wearable_active_calories || 0) > 0 || (wearableCals?.records?.length || 0) > 0;

  return (
    <div className="space-y-6 pb-12 max-w-2xl mx-auto">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 text-center space-y-4">
        <div className="inline-flex p-4 rounded-2xl bg-orange-500/20 text-orange-400 border border-orange-500/30">
          <Flame className="w-10 h-10" />
        </div>
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <h1 className="text-3xl font-extrabold text-white">{t('calorie_counter')}</h1>
          <DataSourceBadge source={trackerState?.source || 'manual'} deviceLabel={hasWearableCals ? connectedLabel : null} />
        </div>
        <p className="text-sm text-slate-400">{t('calorie_subtitle')}</p>
        <p className="text-[11px] text-slate-500">
          Tracks exercise &amp; wearable energy burned separately from food calories consumed (Diet Plan).
        </p>

        {isBleConnected && !hasWearableCals && (
          <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-300 flex items-center justify-center gap-2">
            <Watch className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              <strong>{connectedLabel || 'Connected BLE Device'}</strong> (BLE Connected) — Active Calories:{' '}
              <span className="text-amber-300 font-semibold">Not available from connected device</span> (requires Health Connect / HealthKit sync).
            </span>
          </div>
        )}

        <div className="py-6">
          <span className="text-5xl font-black text-white">{user?.calories_burned || 0}</span>
          <span className="text-lg font-bold text-slate-400 ml-2">/ {user?.calorie_target || 2400} {t('kcal_unit')}</span>
          {(trackerState?.wearable_active_calories > 0 || wearableCals?.total_energy_latest_kcal != null) && (
            <div className="mt-3 flex items-center justify-center gap-4 text-xs">
              {trackerState?.wearable_active_calories > 0 && (
                <span className="text-cyan-300 inline-flex items-center gap-1">
                  <Watch className="w-3.5 h-3.5" />
                  Wearable Active: {trackerState.wearable_active_calories} kcal
                </span>
              )}
              {wearableCals?.total_energy_latest_kcal != null && (
                <span className="text-amber-300">
                  Total Energy: {wearableCals.total_energy_latest_kcal} kcal
                </span>
              )}
            </div>
          )}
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

      {wearableCals?.records?.length > 0 && (
        <div className="glass-card rounded-2xl p-5 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Watch className="w-4 h-4 text-orange-400" />
              Wearable Energy Expenditure (Active vs Total Kept Separate)
            </h2>
            <span className="text-xs text-slate-400">{wearableCals.total} records</span>
          </div>
          <div className="divide-y divide-slate-800">
            {wearableCals.records.slice(0, 5).map((rec) => (
              <div key={rec.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-200 font-semibold capitalize">
                    {rec.metric_type.replace('_', ' ')}
                  </span>
                  <p className="text-slate-500">{new Date(rec.measured_at).toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white">
                    {rec.value} {rec.unit}
                  </span>
                  <DataSourceBadge source={rec.source} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
