import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bluetooth,
  Heart,
  Battery,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Terminal,
  RefreshCw,
  ArrowLeft,
  Info,
  Wifi,
} from 'lucide-react';
import { BleWatchDiagnosticSession } from '../wearables/bleDiagnostic';

export const BleDiagnostic = () => {
  const sessionRef = useRef(null);
  const [diag, setDiag] = useState(null);
  const [discoveryMode, setDiscoveryMode] = useState('accept_all');

  useEffect(() => {
    const sess = new BleWatchDiagnosticSession((nextState) => setDiag(nextState));
    sessionRef.current = sess;
    setDiag(sess.state);
    sess.inspectEnvironment();

    return () => {
      sess.disconnect(true).catch(() => {});
    };
  }, []);

  if (!diag) return null;

  const report = sessionRef.current?.buildDiagnosticReport();

  const statusBadge =
    diag.connection_status === 'streaming_hr'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : diag.connection_status === 'connected_no_hr' || diag.connection_status === 'waiting_for_hr_packet'
      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      : diag.connection_status === 'permission_denied' || diag.connection_status === 'error'
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
      : 'bg-slate-800 text-slate-300 border-slate-700';

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="glass-card rounded-3xl p-6 border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/35 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/smartwatches"
              className="inline-flex items-center gap-1 text-xs font-bold text-cyan-300 hover:text-cyan-200 bg-slate-900 px-3 py-1 rounded-full border border-slate-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Smartwatches Hub
            </Link>
            <span className={`text-[11px] font-extrabold uppercase px-3 py-1 rounded-full border ${statusBadge}`}>
              {diag.connection_status.replaceAll('_', ' ')}
            </span>
          </div>

          <h1 className="text-2xl md:text-3xl font-black text-white flex items-center gap-2.5">
            <Bluetooth className="w-7 h-7 text-cyan-400" />
            <span>Direct boAt / BLE Smartwatch Diagnostic</span>
          </h1>
          <p className="text-xs md:text-sm text-slate-400">
            Tests whether your boAt watch exposes standard Bluetooth SIG GATT Heart Rate (<code>0x180D</code> /{' '}
            <code>0x2A37</code>), Battery (<code>0x180F</code>), and Device Information (<code>0x180A</code>) directly
            to this Windows laptop browser. Never fabricates readings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => sessionRef.current?.inspectEnvironment()}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Re-check Bluetooth
          </button>
          {diag.gatt_connected && (
            <button
              type="button"
              onClick={() => sessionRef.current?.disconnect(false)}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold"
            >
              Disconnect Watch
            </button>
          )}
        </div>
      </div>

      {/* Compatibility & Availability Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-1.5">
          <div className="text-[11px] font-bold uppercase text-slate-400">Browser Compatibility</div>
          <div className="flex items-center gap-2 text-sm font-black text-white">
            {diag.browser_supported ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-400" />
            )}
            <span>{diag.browser_supported ? 'Web Bluetooth Supported' : 'Unsupported Browser'}</span>
          </div>
          <div className="text-[11px] text-slate-400">
            Checks <code>navigator.bluetooth</code>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-1.5">
          <div className="text-[11px] font-bold uppercase text-slate-400">Laptop Bluetooth Adapter</div>
          <div className="flex items-center gap-2 text-sm font-black text-white">
            {diag.bluetooth_available ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            )}
            <span>{diag.bluetooth_available ? 'Bluetooth Available' : 'Unavailable / Off'}</span>
          </div>
          <div className="text-[11px] text-slate-400">{diag.environment_reason}</div>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-1.5">
          <div className="text-[11px] font-bold uppercase text-slate-400">Connected Device</div>
          <div className="text-sm font-black text-cyan-300 truncate">{diag.device_name || 'No Device Connected'}</div>
          <div className="text-[11px] text-slate-400">
            {diag.gatt_connected
              ? `GATT Connected ${diag.manufacturer_name ? `• ${diag.manufacturer_name}` : ''}`
              : 'GATT Disconnected'}
          </div>
        </div>
      </div>

      {/* Discovery Mode + Connect Controls */}
      <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-black text-white">Step 1: Choose BLE Discovery Filter &amp; Connect</h2>
            <p className="text-xs text-slate-400">
              Start with Standard Heart Rate Service (<code>0x180D</code>). If your boAt watch doesn&apos;t appear in
              that list, switch to <strong>All Nearby Devices</strong> (<code>acceptAllDevices: true</code>) to test
              whether GATT connects and inspect exposed standard services.
            </p>
          </div>

          <button
            type="button"
            onClick={() => sessionRef.current?.connectAndDiagnose(discoveryMode)}
            className="px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-black flex items-center justify-center gap-2 shrink-0 shadow-lg shadow-cyan-500/20"
          >
            <Bluetooth className="w-4 h-4" />
            <span>Connect Smartwatch</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setDiscoveryMode('heart_rate_service')}
            className={`p-3.5 rounded-2xl border text-left transition ${
              discoveryMode === 'heart_rate_service'
                ? 'bg-cyan-950/50 border-cyan-500 text-white'
                : 'bg-slate-950/60 border-slate-800 text-slate-300'
            }`}
          >
            <div className="text-xs font-extrabold">Mode A: Filter by Heart Rate Service (0x180D)</div>
            <div className="text-[11px] text-slate-400 mt-1">
              Only lists watches advertising standard SIG <code>0x180D</code> + requests optional{' '}
              <code>0x180F</code> &amp; <code>0x180A</code>.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDiscoveryMode('accept_all')}
            className={`p-3.5 rounded-2xl border text-left transition ${
              discoveryMode === 'accept_all'
                ? 'bg-cyan-950/50 border-cyan-500 text-white'
                : 'bg-slate-950/60 border-slate-800 text-slate-300'
            }`}
          >
            <div className="text-xs font-extrabold">Mode B: Diagnostic Discovery (acceptAllDevices: true)</div>
            <div className="text-[11px] text-slate-400 mt-1">
              Finds any nearby BLE watch (including boAt) to verify GATT connectivity &amp; check{' '}
              <code>0x180D</code>/<code>0x180F</code>/<code>0x180A</code>. Does not expose proprietary vendor UUIDs.
            </div>
          </button>
        </div>

        {diag.error_message && (
          <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-800 text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{diag.error_message}</span>
          </div>
        )}
      </div>

      {/* Live Heart Rate, Battery, & GATT Services */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="glass-card rounded-2xl p-5 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                <span>Heart Rate (0x2A37)</span>
                <Heart className="w-4 h-4 text-rose-400" />
              </div>
              <div className="text-3xl font-black text-rose-300">
                {diag.heart_rate_bpm !== null ? `${diag.heart_rate_bpm} BPM` : '—'}
              </div>
              <div className="text-[10px] text-slate-400">
                {diag.heart_rate_timestamp
                  ? `Received: ${new Date(diag.heart_rate_timestamp).toLocaleTimeString()} (#${diag.hr_notification_count})`
                  : diag.heart_rate_characteristic_found
                  ? 'Subscribed — waiting for watch packet...'
                  : 'No 0x2A37 notifications received'}
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                <span>Battery (0x180F)</span>
                <Battery className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-3xl font-black text-emerald-300">
                {diag.battery_level_pct !== null ? `${diag.battery_level_pct}%` : 'N/A'}
              </div>
              <div className="text-[10px] text-slate-400">
                {diag.battery_service_found ? '0x180F exposed' : 'Battery Service unavailable'}
              </div>
            </div>
          </div>

          <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
            <h3 className="text-sm font-black text-white">Available Authorized GATT Services</h3>
            {diag.available_services.length === 0 ? (
              <p className="text-xs text-slate-500">
                No standard GATT services discovered yet. Connect your watch above to inspect exposed services.
              </p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {diag.available_services.map((svc, idx) => (
                  <li key={idx} className="p-2 rounded-xl bg-slate-950/70 border border-slate-800 text-cyan-200 font-mono text-[11px]">
                    {svc}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Logs & Live 7-Point Report */}
        <div className="lg:col-span-7 space-y-4">
          <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-cyan-400" />
              <span>Diagnostic Logs</span>
            </h3>
            <div className="bg-slate-950 rounded-2xl border border-slate-800 p-3 max-h-56 overflow-y-auto space-y-1.5 font-mono text-[11px]">
              {diag.logs.length === 0 ? (
                <div className="text-slate-500">Waiting for diagnostic events...</div>
              ) : (
                diag.logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={
                      entry.level === 'ERROR'
                        ? 'text-rose-300'
                        : entry.level === 'WARNING'
                        ? 'text-amber-300'
                        : entry.level === 'SUCCESS'
                        ? 'text-emerald-300'
                        : 'text-slate-300'
                    }
                  >
                    <span className="text-slate-500">[{new Date(entry.timestamp).toLocaleTimeString()}]</span>{' '}
                    <strong>{entry.level}:</strong> {entry.message}
                  </div>
                ))
              )}
            </div>
          </div>

          {report && (
            <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3">
              <h3 className="text-sm font-black text-white flex items-center gap-2">
                <Wifi className="w-4 h-4 text-emerald-400" />
                <span>Live Hardware Diagnostic Report (Ground Truth)</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {Object.entries(report).map(([k, v]) => (
                  <div key={k} className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-[10px] font-bold uppercase text-slate-400">{k.replaceAll('_', ' ')}</div>
                    <div className="text-slate-100 font-semibold mt-0.5">{v}</div>
                  </div>
                ))}
              </div>
              <div className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 text-[11px] text-slate-400 flex items-start gap-2">
                <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span>
                  Remember: even if Bluetooth pairing discovers the watch name, standard heart-rate streaming only works
                  when GATT connects AND 0x180D / 0x2A37 notifications are received. Otherwise use the{' '}
                  <Link to="/watch-companion" className="text-cyan-300 underline font-bold">
                    Two-Side Companion Bridge
                  </Link>
                  .
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
