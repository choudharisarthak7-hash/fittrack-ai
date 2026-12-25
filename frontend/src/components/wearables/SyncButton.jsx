import React from 'react';
import { RefreshCw } from 'lucide-react';

export const SyncButton = ({ syncing = false, onClick, label = 'Sync Now', disabled = false }) => {
  return (
    <button
      type="button"
      disabled={syncing || disabled}
      onClick={onClick}
      className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-extrabold text-xs shadow-lg shadow-cyan-600/20 transition flex items-center gap-1.5"
    >
      <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
      <span>{syncing ? 'Syncing...' : label}</span>
    </button>
  );
};
