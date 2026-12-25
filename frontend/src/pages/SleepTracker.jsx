import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useWearable } from '../context/WearableContext';
import { useLanguage } from '../utils/i18n';
import { Moon, Save, Watch } from 'lucide-react';
import { wearableApi } from '../services/wearable/wearableApi';
import { DataSourceBadge } from '../components/wearables/DataSourceBadge';

export const SleepTracker = () => {
  const { user, refreshUser } = useAuth();
  const wearable = useWearable();
  const { t } = useLanguage();
  const [hours, setHours] = useState(user?.sleep_hrs || 7.5);
  const [wearableSleep, setWearableSleep] = useState(null);

  const loadWearableSleep = async () => {
    try {
      const res = await wearableApi.getSleep(10);
      setWearableSleep(res);
    } catch (err) {
      console.error('Wearable sleep lookup failed', err);
    }
  };

  useEffect(() => {
    loadWearableSleep();
  }, []);

  const saveSleep = async () => {
    try {
      await axios.post('/api/progress/sleep', { hours: parseFloat(hours) });
      await refreshUser();
      await loadWearableSleep();
    } catch (err) {
      console.error(err);
    }
  };

  const trackerState = wearableSleep?.tracker_state;
  const activeSource = trackerState?.source || 'manual';
  const connectedLabel = wearable?.connectedDeviceLabel;
  const isBleConnected = wearable?.bleConnectionState === 'connected';
  const hasWearableSleep = (trackerState?.wearable_sleep_hrs || 0) > 0 || (wearableSleep?.records?.length || 0) > 0;

  return (
    <div className="space-y-6 pb-12 max-w-2xl mx-auto">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 text-center space-y-4">
        <div className="inline-flex p-4 rounded-2xl bg-purple-500/20 text-purple-400 border border-purple-500/30">
          <Moon className="w-10 h-10" />
        </div>
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <h1 className="text-3xl font-extrabold text-white">{t('sleep_and_recovery')}</h1>
          <DataSourceBadge source={activeSource} deviceLabel={hasWearableSleep ? connectedLabel : null} />
        </div>
        <p className="text-sm text-slate-400">{t('sleep_subtitle')}</p>

        {isBleConnected && !hasWearableSleep && (
          <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 text-xs text-slate-300 flex items-center justify-center gap-2">
            <Watch className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              <strong>{connectedLabel || 'Connected BLE Device'}</strong> (BLE Connected) — Sleep:{' '}
              <span className="text-amber-300 font-semibold">Not available from connected device</span> (requires Health Connect / HealthKit sync).
            </span>
          </div>
        )}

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
          {trackerState?.wearable_sleep_hrs > 0 && (
            <p className="text-xs text-cyan-300 mt-2 inline-flex items-center gap-1.5">
              <Watch className="w-3.5 h-3.5" />
              Wearable synced today: {trackerState.wearable_sleep_hrs} hrs
            </p>
          )}
        </div>

        <button
          onClick={saveSleep}
          className="px-8 py-3.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs shadow-lg shadow-purple-600/20 transition inline-flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          <span>{t('save_sleep_record')}</span>
        </button>
      </div>

      {wearableSleep?.records?.length > 0 && (
        <div className="glass-card rounded-2xl p-5 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Watch className="w-4 h-4 text-purple-400" />
              Wearable Sleep Sessions &amp; Stages
            </h2>
            <span className="text-xs text-slate-400">{wearableSleep.total} total</span>
          </div>
          <div className="divide-y divide-slate-800">
            {wearableSleep.records.slice(0, 5).map((rec) => (
              <div key={rec.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-200 font-semibold capitalize">
                    {rec.metric_type.replace('_', ' ')}
                  </span>
                  {rec.metadata?.stage && (
                    <span className="ml-2 text-purple-300">({rec.metadata.stage})</span>
                  )}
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
