import React from 'react';
import { DeviceCard } from './DeviceCard';
import { Watch } from 'lucide-react';

export const DeviceList = ({
  devices,
  syncingDeviceId,
  onSync,
  onDisconnect,
  onReconnect,
  onManagePermissions,
  onInspectDetails,
  onDelete,
  onOpenConnect,
}) => {
  if (!devices || devices.length === 0) {
    return (
      <div className="glass-card rounded-3xl p-8 border border-dashed border-slate-700 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-slate-800 text-cyan-400 flex items-center justify-center mx-auto">
          <Watch className="w-6 h-6" />
        </div>
        <h3 className="text-base font-extrabold text-white">No Wearable Devices Connected</h3>
        <p className="text-xs text-slate-400 max-w-md mx-auto">
          Pair a standard Web Bluetooth (BLE 0x180D / 0x1822) wearable directly in Chrome/Edge or link Android Health Connect, Apple HealthKit, or Fitbit/Garmin.
        </p>
        <button
          type="button"
          onClick={onOpenConnect}
          className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-extrabold text-xs shadow-lg"
        >
          Connect Your First Device
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {devices.map((dev) => (
        <DeviceCard
          key={dev.id}
          device={dev}
          syncing={syncingDeviceId === dev.id}
          onSync={onSync}
          onDisconnect={onDisconnect}
          onReconnect={onReconnect}
          onManagePermissions={onManagePermissions}
          onInspectDetails={onInspectDetails}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
};
