import React from 'react';
import { X, Watch, Battery, Cpu } from 'lucide-react';
import { ConnectionStatus } from './ConnectionStatus';

export const DeviceDetails = ({ device, onClose }) => {
  if (!device) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm">
      <div className="glass-card w-full max-w-lg rounded-3xl p-6 border border-slate-800 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
              <Watch className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">{device.device_name}</h3>
              <p className="text-xs text-slate-400">{device.manufacturer} • {device.gateway_type}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-slate-500 block text-[10px] uppercase font-bold">Status</span>
            <div className="mt-1"><ConnectionStatus status={device.connection_status} /></div>
          </div>
          <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-slate-500 block text-[10px] uppercase font-bold">External ID</span>
            <span className="text-slate-200 font-mono text-[11px] break-all mt-1 block">{device.external_device_id}</span>
          </div>
          <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-slate-500 block text-[10px] uppercase font-bold flex items-center gap-1"><Battery className="w-3 h-3" /> Battery</span>
            <span className="text-white font-bold mt-1 block">{device.battery_level != null ? `${device.battery_level}%` : 'Unknown'}</span>
          </div>
          <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800">
            <span className="text-slate-500 block text-[10px] uppercase font-bold flex items-center gap-1"><Cpu className="w-3 h-3" /> Firmware</span>
            <span className="text-white font-bold mt-1 block">{device.firmware_version || 'N/A'}</span>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
          <span className="text-[11px] font-bold uppercase text-slate-400 block">Supported Health Metrics</span>
          <div className="flex flex-wrap gap-1.5">
            {(device.supported_metrics || []).map((m) => (
              <span key={m} className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800">
                {m}
              </span>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
