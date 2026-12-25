import React from 'react';
import { Wifi, WifiOff, AlertTriangle, ShieldAlert, RefreshCw, Database } from 'lucide-react';

const STATUS_MAP = {
  connected: { label: 'Connected', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40', icon: Wifi },
  paired: { label: 'Paired', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40', icon: Wifi },
  disconnected: { label: 'Not Connected', cls: 'bg-slate-800 text-slate-400 border-slate-700', icon: WifiOff },
  not_connected: { label: 'Not Connected', cls: 'bg-slate-800 text-slate-400 border-slate-700', icon: WifiOff },
  synchronizing: { label: 'Synchronizing', cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40', icon: RefreshCw },
  sync_failed: { label: 'Sync Failed', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40', icon: AlertTriangle },
  error: { label: 'Sync Failed', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40', icon: AlertTriangle },
  revoked: { label: 'Permission Required', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40', icon: ShieldAlert },
  permission_required: { label: 'Permission Required', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40', icon: ShieldAlert },
  no_data: { label: 'No Data Available', cls: 'bg-slate-800/80 text-slate-300 border-slate-700', icon: Database },
};

export const ConnectionStatus = ({ status = 'disconnected' }) => {
  const cfg = STATUS_MAP[status] || STATUS_MAP.disconnected;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border ${cfg.cls}`}>
      <Icon className="w-3 h-3" />
      <span>{cfg.label}</span>
    </span>
  );
};
