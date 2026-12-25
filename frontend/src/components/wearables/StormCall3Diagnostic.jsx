import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bluetooth,
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  HeartPulse,
  Info,
  Search,
  ShieldCheck,
  Smartphone,
  Terminal,
  XCircle,
} from 'lucide-react';
import {
  checkBluetoothEnvironment,
  inspectConnectedGattDevice,
  runStormCall3Diagnostic,
  STANDARD_SIG_OPTIONAL_SERVICES,
} from '../../services/wearable/bleDiagnosticService';
import { getPreviouslyGrantedBleDevices } from '../../services/wearable/bluetoothService';
import { useWearable } from '../../context/WearableContext';

export const StormCall3Diagnostic = () => {
  const navigate = useNavigate();
  const wearable = useWearable();
  const [env, setEnv] = useState(null);
  const [namePrefix, setNamePrefix] = useState('STORMCALL3');
  const [scanning, setScanning] = useState(false);
  const [report, setReport] = useState(null);
  const [logs, setLogs] = useState([]);
  const [liveReadings, setLiveReadings] = useState([]);
  const [fatalError, setFatalError] = useState('');

  const activeSessionRef = useRef(null);

  useEffect(() => {
    checkBluetoothEnvironment().then(setEnv);
    return () => {
      if (activeSessionRef.current?.stopTestNotifications) {
        activeSessionRef.current.stopTestNotifications().catch(() => {});
      }
    };
  }, []);

  const appendLog = (entry) => {
    setLogs((prev) => [...prev, entry]);
  };

  const handleInspectActiveDevice = async () => {
    setFatalError('');
    setLiveReadings([]);
    setLogs([]);
    setScanning(true);

    try {
      let targetDevice = wearable?.activeBleSession?.device || null;
      if (!targetDevice) {
        const granted = await getPreviouslyGrantedBleDevices();
        targetDevice = granted.find((d) => d.gatt?.connected) || granted[0] || null;
      }
      if (!targetDevice) {
        throw new Error(
          'No active connected BluetoothDevice handle found in this tab. Click "Scan Prefix STORMCALL3" or "Diagnostic Scan" below to grant/inspect it.'
        );
      }

      const result = await inspectConnectedGattDevice(targetDevice, {
        scanMode: 'active_connected',
        namePrefix: targetDevice.name || 'STORMCALL3',
        onLog: appendLog,
        onLiveHeartRate: (parsed) => {
          setLiveReadings((prev) => [
            { ...parsed, ts: new Date().toLocaleTimeString() },
            ...prev.slice(0, 14),
          ]);
          if (wearable?.handleLiveBleMeasurement) {
            wearable.handleLiveBleMeasurement(
              wearable?.activeBleSession?.backendDeviceId || null,
              'heart_rate',
              { ...parsed, measuredAt: new Date().toISOString(), deviceId: targetDevice.id },
              wearable?.connectedDeviceLabel || 'boAt Storm Call 3'
            );
          }
        },
        onLiveSpo2: (parsed) => {
          if (wearable?.handleLiveBleMeasurement) {
            wearable.handleLiveBleMeasurement(
              wearable?.activeBleSession?.backendDeviceId || null,
              'spo2',
              { ...parsed, measuredAt: new Date().toISOString(), deviceId: targetDevice.id },
              wearable?.connectedDeviceLabel || 'boAt Storm Call 3'
            );
          }
        },
      });
      activeSessionRef.current = result;
      setReport(result);
    } catch (err) {
      setFatalError(err.message || 'Active GATT inspection failed.');
      appendLog(`[Error] ${err.message}`);
    } finally {
      setScanning(false);
    }
  };

  const handleRunScan = async (scanMode) => {
    setFatalError('');
    setLiveReadings([]);
    setLogs([]);
    setScanning(true);

    if (activeSessionRef.current?.disconnect) {
      await activeSessionRef.current.disconnect().catch(() => {});
      activeSessionRef.current = null;
    }

    try {
      const result = await runStormCall3Diagnostic({
        scanMode,
        namePrefix: namePrefix.trim() || 'STORMCALL3',
        onLog: appendLog,
        onLiveHeartRate: (parsed) => {
          setLiveReadings((prev) => [
            { ...parsed, ts: new Date().toLocaleTimeString() },
            ...prev.slice(0, 14),
          ]);
        },
      });
      activeSessionRef.current = result;
      setReport(result);
    } catch (err) {
      setFatalError(err.message || 'Bluetooth diagnostic failed.');
      appendLog(`[Error] ${err.message}`);
    } finally {
      setScanning(false);
    }
  };

  const handleDisconnect = async () => {
    if (activeSessionRef.current?.disconnect) {
      await activeSessionRef.current.disconnect();
      appendLog(`[${new Date().toLocaleTimeString()}] GATT disconnected manually.`);
      setReport((prev) => (prev ? { ...prev, gattConnected: false } : prev));
    }
  };

  const handleExportReport = () => {
    if (!report) return;
    const exportPayload = {
      tested_at: new Date().toISOString(),
      target_device: 'boAt Storm Call 3 (E995)',
      environment: report.env,
      scan_mode: report.scanMode,
      name_prefix: report.namePrefix,
      device_discovered: report.deviceDiscovered,
      gatt_connected: report.gattConnected,
      device_info: report.deviceInfo,
      classification: report.classification,
      services: report.services,
      heart_rate_test: {
        serviceFound: report.heartRateTest?.serviceFound,
        characteristicFound: report.heartRateTest?.characteristicFound,
        properties: report.heartRateTest?.properties,
        parsedSample: report.heartRateTest?.parsedSample,
        error: report.heartRateTest?.error,
      },
      diagnostic_logs: logs,
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `storm-call-3-ble-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const outcome = report?.classification?.primary;
  const secondary = report?.classification?.secondary;

  return (
    <div className="space-y-6 pb-14 max-w-5xl mx-auto">
      {/* Header */}
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/40 space-y-4">
        <button
          type="button"
          onClick={() => navigate('/wearables')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400 hover:text-cyan-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Wearables Dashboard</span>
        </button>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 inline-flex items-center gap-1.5">
              <Bluetooth className="w-3.5 h-3.5" />
              BLE GATT Diagnostic Tool
            </span>
            <h1 className="text-2xl md:text-3xl font-black text-white mt-2">
              boAt Storm Call 3 (E995) — Bluetooth Inspector
            </h1>
            <p className="text-xs md:text-sm text-slate-400 mt-1">
              Verifies Web Bluetooth capability, GATT discovery (<code>STORMCALL3</code> prefix &amp; broad scan), accessible standard SIG services (including <code>0x180D</code> / <code>0x2A37</code>), and classifies true protocol compatibility. Never fabricates telemetry.
            </p>
          </div>
          {report && (
            <button
              type="button"
              onClick={handleExportReport}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-2 shrink-0"
            >
              <Download className="w-4 h-4 text-cyan-400" />
              <span>Export JSON Report</span>
            </button>
          )}
        </div>
      </div>

      {/* Phase 1 & 2: Environment Readiness Check */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-4 border border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-400">Web Bluetooth API</p>
          <div className="mt-2 flex items-center gap-2">
            {env?.webBluetoothSupported ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <XCircle className="w-4 h-4 text-rose-400" />
            )}
            <span className="text-sm font-extrabold text-white">
              {env?.webBluetoothSupported ? 'Available (navigator.bluetooth)' : 'Unsupported Browser'}
            </span>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-400">Bluetooth Radio</p>
          <div className="mt-2 flex items-center gap-2">
            {env?.bluetoothAvailable === true ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : env?.bluetoothAvailable === false ? (
              <XCircle className="w-4 h-4 text-rose-400" />
            ) : (
              <Info className="w-4 h-4 text-amber-400" />
            )}
            <span className="text-sm font-extrabold text-white">
              {env?.bluetoothAvailable === true
                ? 'Radio Available'
                : env?.bluetoothAvailable === false
                ? 'Disabled / Not Found'
                : 'Check via Scan'}
            </span>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-4 border border-slate-800">
          <p className="text-[11px] font-bold uppercase text-slate-400">Secure Origin (HTTPS/localhost)</p>
          <div className="mt-2 flex items-center gap-2">
            {env?.isSecureContext ? (
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400" />
            )}
            <span className="text-sm font-extrabold text-white truncate" title={env?.origin}>
              {env?.isSecureContext ? `Secure (${env.origin})` : 'Insecure Origin'}
            </span>
          </div>
        </div>
      </div>

      {/* Scan & Connect Controls */}
      <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5 flex-1">
            <label className="text-xs font-bold text-slate-300 block">
              BLE Advertisement Name Prefix Filter
            </label>
            <input
              type="text"
              value={namePrefix}
              onChange={(e) => setNamePrefix(e.target.value)}
              placeholder="STORMCALL3"
              className="w-full sm:w-64 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
            />
            <p className="text-[11px] text-slate-500">
              Inspects {STANDARD_SIG_OPTIONAL_SERVICES.length} official Bluetooth SIG services without inventing vendor UUIDs.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={scanning}
              onClick={handleInspectActiveDevice}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-lg transition flex items-center gap-2 disabled:opacity-60"
            >
              <Activity className="w-4 h-4" />
              <span>Inspect Active Connected Watch</span>
            </button>

            <button
              type="button"
              disabled={scanning}
              onClick={() => handleRunScan('prefix')}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-xs shadow-lg transition flex items-center gap-2 disabled:opacity-60"
            >
              <Bluetooth className="w-4 h-4" />
              <span>{scanning ? 'Scanning...' : `Scan Prefix "${namePrefix || 'STORMCALL3'}"`}</span>
            </button>

            <button
              type="button"
              disabled={scanning}
              onClick={() => handleRunScan('all')}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center gap-2 disabled:opacity-60"
            >
              <Search className="w-4 h-4" />
              <span>Diagnostic Scan (acceptAllDevices)</span>
            </button>

            {report?.gattConnected && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="px-4 py-2.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 font-bold text-xs"
              >
                Disconnect GATT
              </button>
            )}
          </div>
        </div>

        {fatalError && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold">
            {fatalError}
          </div>
        )}
      </div>

      {/* Classification Banner (Outcomes A - E) */}
      {outcome && (
        <div
          className={`glass-card rounded-3xl p-6 border space-y-3 ${
            outcome.severity === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/20'
              : outcome.severity === 'warning'
              ? 'border-amber-500/40 bg-amber-950/20'
              : 'border-rose-500/40 bg-rose-950/20'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-black bg-slate-900 border border-slate-700 text-white">
              Classification Outcome {outcome.code}
            </span>
            {secondary && (
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-900/70 border border-amber-500/40 text-amber-300">
                + Outcome {secondary.code}: {secondary.title}
              </span>
            )}
          </div>
          <h2 className="text-lg font-extrabold text-white">{outcome.title}</h2>
          <p className="text-xs text-slate-300 leading-relaxed">{outcome.summary}</p>
          {report?.error && (
            <p className="text-xs font-mono text-rose-300 bg-slate-950/60 p-2.5 rounded-xl border border-rose-500/30">
              Raw browser error: {report.error}
            </p>
          )}
          {outcome.code !== 'A' && (
            <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-slate-300 space-y-1.5">
              <p className="font-bold text-cyan-300 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                Recommended Official Route for boAt Storm Call 3
              </p>
              <p>
                1. Install &amp; pair the watch inside the official <strong>boAt Crest</strong> mobile app first (do not keep it bound only to OS Classic Audio).
              </p>
              <p>
                2. Connect boAt Crest to <strong>Google Health Connect / Google Fit</strong> (Android) or <strong>Apple HealthKit</strong> (iOS), then sync FitTrack AI via our native mobile gateways (<code>mobile_gateways/android_health_connect</code> or <code>mobile_gateways/ios_healthkit</code>).
              </p>
            </div>
          )}
        </div>
      )}

      {/* Discovered Services & Characteristics Report */}
      {report && (
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              Connected Device &amp; GATT Inspection Summary
            </h3>
            {report.deviceInfo && (
              <span className="text-xs text-slate-400 font-mono">
                {report.deviceInfo.name} ({report.deviceInfo.id})
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <p className="text-[11px] text-slate-400">Device Name</p>
              <p className="font-bold text-white mt-0.5">{report.deviceInfo?.name || wearable?.connectedDeviceLabel || 'Unknown'}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <p className="text-[11px] text-slate-400">Device / GATT Status</p>
              <p className="font-bold text-white mt-0.5">
                {report.gattConnected ? 'GATT Connected' : report.deviceDiscovered ? 'Discovered (GATT Disconnected)' : 'Not Discovered'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <p className="text-[11px] text-slate-400">0x180D / 0x2A37 Notification Status</p>
              <p className="font-bold text-cyan-300 mt-0.5">
                {report.heartRateTest?.status || (report.heartRateTest?.serviceFound ? 'Service Found' : 'Not exposed by the device')}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <p className="text-[11px] text-slate-400">Last Received Measurement</p>
              <p className="font-bold text-emerald-300 mt-0.5">
                {liveReadings[0]
                  ? `${liveReadings[0].bpm} bpm (${liveReadings[0].ts})`
                  : report.heartRateTest?.parsedSample?.bpm != null
                  ? `${report.heartRateTest.parsedSample.bpm} bpm`
                  : 'None received'}
              </p>
            </div>
          </div>

          {(report.error || report.heartRateTest?.error || fatalError) && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-300">
              Exact error: {fatalError || report.error || report.heartRateTest?.error}
            </div>
          )}

          {report.services.length === 0 ? (
            <p className="text-xs text-slate-400">
              0 accessible primary services enumerated via standard Web Bluetooth allowlist. If GATT connected, services outside the standard SIG list require official vendor UUIDs/SDK or mobile Health Connect bridge.
            </p>
          ) : (
            <div className="space-y-3">
              {report.services.map((svc) => (
                <div
                  key={svc.uuid}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-extrabold text-cyan-300 font-mono">
                        {svc.shortUuid}
                      </span>
                      <span className="text-xs font-bold text-white ml-2">{svc.label}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500">{svc.uuid}</span>
                  </div>

                  {svc.characteristics.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No accessible characteristics reported.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="text-[11px] text-slate-400 border-b border-slate-800">
                            <th className="py-1.5 pr-3">Characteristic</th>
                            <th className="py-1.5 pr-3">Name</th>
                            <th className="py-1.5 pr-3">Properties</th>
                            <th className="py-1.5">Read / Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {svc.characteristics.map((ch) => {
                            const activeProps = ['read', 'write', 'writeWithoutResponse', 'notify', 'indicate']
                              .filter((k) => ch.properties[k])
                              .join(', ');
                            return (
                              <tr key={ch.uuid}>
                                <td className="py-2 pr-3 font-mono text-emerald-300">{ch.shortUuid}</td>
                                <td className="py-2 pr-3 text-slate-200">{ch.label}</td>
                                <td className="py-2 pr-3 font-mono text-[11px] text-amber-300">
                                  {activeProps || 'none'}
                                </td>
                                <td className="py-2 text-slate-300">{ch.sampleDisplay || '—'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Task 2: Metric Support Classification */}
          {report.measurementSupport && (
            <div className="rounded-2xl bg-slate-900/70 border border-slate-800 p-4 space-y-2.5">
              <h4 className="text-xs font-extrabold text-white flex items-center gap-2">
                <HeartPulse className="w-4 h-4 text-rose-400" />
                Verified Health Metric Capability Matrix
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { label: 'Heart Rate (0x180D / 0x2A37)', val: report.measurementSupport.heart_rate },
                  { label: 'SpO2 Spot-Check (0x1822 / 0x2A5E)', val: report.measurementSupport.spo2_spot_check },
                  { label: 'SpO2 Continuous (0x1822 / 0x2A5F)', val: report.measurementSupport.spo2_continuous },
                  { label: 'Sleep Sessions / Stages', val: report.measurementSupport.sleep },
                  { label: 'Active / Total Calories', val: report.measurementSupport.calories },
                  { label: 'Steps / Distance', val: report.measurementSupport.steps },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-2"
                  >
                    <span className="text-slate-300 font-semibold">{row.label}</span>
                    <span className="text-[11px] font-bold text-cyan-300 text-right">{row.val}</span>
                  </div>
                ))}
              </div>
              {liveReadings.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {liveReadings.map((r, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs font-bold text-rose-200"
                    >
                      {r.ts}: {r.bpm} bpm ({r.format})
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Diagnostic Console Logs */}
      <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-3">
        <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
          <Terminal className="w-4 h-4 text-cyan-400" />
          Diagnostic Execution Log
        </h3>
        <div className="bg-slate-950 rounded-2xl p-4 border border-slate-800 font-mono text-[11px] text-slate-300 space-y-1 max-h-60 overflow-y-auto">
          {logs.length === 0 ? (
            <p className="text-slate-500">
              Click "Scan Prefix STORMCALL3" or "Diagnostic Scan" above to inspect live BLE packets and GATT services.
            </p>
          ) : (
            logs.map((line, idx) => <div key={idx}>{line}</div>)
          )}
        </div>
      </div>
    </div>
  );
};
