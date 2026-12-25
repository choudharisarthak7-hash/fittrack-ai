import React from 'react';
import { Watch, Battery, Clock, Shield, Trash2, PlugZap, Unplug, Info } from 'lucide-react';
import { ConnectionStatus } from './ConnectionStatus';
import { SyncButton } from './SyncButton';

export const DeviceCard = ({
  device,
  syncing,
  onSync,
  onDisconnect,
  onReconnect,
  onManagePermissions,
  onInspectDetails,
  onDelete,
}) => {
  const isConnected = device.connection_status === 'connected';
  const lastSyncStr = device.last_synced_at
    ? new Date(device.last_synced_at).toLocaleString()
    : 'Never synced';

  return (
    <div className="glass-card rounded-3xl p-5 border border-slate-800 hover:border-cyan-500/40 transition flex flex-col justify-between space-y-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
              <Watch className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-white truncate">{device.device_name}</h3>
              <p className="text-[11px] text-slate-400 truncate">
                {device.manufacturer} • {device.gateway_type}
              </p>
            </div>
          </div>
          <ConnectionStatus status={device.connection_status} />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(device.supported_metrics || []).map((m) => (
            <span
              key={m}
              className="text-[10px] font-bold bg-slate-800/80 text-slate-300 border border-slate-700 px-2 py-0.5 rounded-full"
            >
              {m}
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800/80">
          <span className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>{lastSyncStr}</span>
          </span>
          {device.battery_level !== null && device.battery_level !== undefined && (
            <span className="flex items-center gap-1 text-emerald-400 font-bold">
              <Battery className="w-3.5 h-3.5" />
              <span>{device.battery_level}%</span>
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
        <div className="flex items-center gap-1.5">
          <SyncButton
            syncing={syncing}
            onClick={() => onSync(device)}
            label="Sync Now"
          />

          {isConnected ? (
            <button
              type="button"
              onClick={() => onDisconnect(device)}
              className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold border border-slate-700 flex items-center gap-1"
              title="Disconnect device"
            >
              <Unplug className="w-3.5 h-3.5" />
              <span>Disconnect</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onReconnect(device)}
              className="px-2.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs font-bold border border-emerald-500/40 flex items-center gap-1"
              title="Reconnect device"
            >
              <PlugZap className="w-3.5 h-3.5" />
              <span>Reconnect</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onManagePermissions(device)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700"
            title="Manage Permissions"
          >
            <Shield className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onInspectDetails(device)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
            title="Device Details"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(device.id)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 border border-slate-700"
            title="Remove Device"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
