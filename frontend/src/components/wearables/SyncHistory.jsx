import React from 'react';
import { History, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';

export const SyncHistory = ({ history = [] }) => {
  return (
    <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-extrabold text-white flex items-center gap-2">
            <History className="w-5 h-5 text-cyan-400" />
            <span>Synchronization History & Audit Log</span>
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Tracks realtime BLE flushes, mobile HealthKit/Health Connect cursors, manual syncs, and errors.
          </p>
        </div>
      </div>

      {history.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 text-center text-xs text-slate-500">
          No synchronization events recorded yet.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {history.map((item) => {
            const isOk = item.status === 'success';
            const isFail = item.status === 'failed' || item.status === 'permission_revoked';
            return (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  {isOk ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : isFail ? (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <strong className="text-white uppercase text-[11px]">{item.source}</strong>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-bold">
                        {item.sync_mode}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                          isOk
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : isFail
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    {item.error_message && (
                      <p className="text-[11px] text-rose-300 mt-1">{item.error_message}</p>
                    )}
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {new Date(item.started_at).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="text-right font-mono text-[11px] text-slate-300 shrink-0">
                  <span>Stored: <strong className="text-emerald-400">{item.records_stored}</strong></span>
                  <span className="mx-1.5 text-slate-600">|</span>
                  <span>Dup: <strong className="text-slate-400">{item.records_duplicates}</strong></span>
                  <span className="mx-1.5 text-slate-600">|</span>
                  <span>Invalid: <strong className="text-rose-400">{item.records_invalid}</strong></span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
