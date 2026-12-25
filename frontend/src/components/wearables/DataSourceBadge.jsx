import React from 'react';
import { Watch, Edit3, Smartphone } from 'lucide-react';

export const DataSourceBadge = ({ source = 'manual', deviceLabel = null }) => {
  const s = (source || 'manual').toLowerCase();
  const isManual = s === 'manual';
  const isMobile = s.includes('health_connect') || s.includes('healthkit');

  const label = isManual
    ? 'Manual Entry'
    : deviceLabel
    ? deviceLabel
    : s.includes('web_bluetooth')
    ? 'BLE Live Sensor'
    : s.includes('health_connect')
    ? 'Android Health Connect'
    : s.includes('healthkit')
    ? 'Apple HealthKit'
    : `Wearable (${s.replace('wearable:', '')})`;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold px-2.5 py-1 rounded-full border ${
        isManual
          ? 'bg-slate-800/80 text-slate-300 border-slate-700'
          : isMobile
          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
          : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
      }`}
    >
      {isManual ? (
        <Edit3 className="w-3 h-3" />
      ) : isMobile ? (
        <Smartphone className="w-3 h-3" />
      ) : (
        <Watch className="w-3 h-3" />
      )}
      <span>{label}</span>
    </span>
  );
};
