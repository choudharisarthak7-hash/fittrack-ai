import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useWearable } from '../context/WearableContext';
import { HealthVitalsPanel } from '../components/HealthVitalsPanel';
import { AndroidConnectorCard } from '../components/AndroidConnectorCard';
import {
  Watch,
  Bluetooth,
  ShieldCheck,
  Heart,
  Flame,
  Footprints,
  Activity,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Play,
  Pause,
  Square,
  Info,
  Lock,
  Link2,
  Copy,
  ExternalLink,
} from 'lucide-react';

export const Smartwatches = () => {
  const {
    snapshot,
    compatibility,
    latestReport,
    bridgePairInfo,
    connectDevice,
    disconnectDevice,
    startWebBridgePairing,
    revokeAccess,
    startMonitoring,
    pauseMonitoring,
    resumeMonitoring,
    stopMonitoring,
    refreshCompatibility,
  } = useWearable();

  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [permissionModalDevice, setPermissionModalDevice] = useState(null);
  const [actionBanner, setActionBanner] = useState('');
  const [vitalsRefreshTick, setVitalsRefreshTick] = useState(0);

  const fetchBackendAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    try {
      const res = await axios.get('/api/wearables/analytics');
      setAnalytics(res.data);
    } catch (err) {
      // Keep UI clean on initial empty history
    } finally {
      setLoadingAnalytics(false);
    }
  }, []);

  const handleSyncUpdated = useCallback(() => {
    setVitalsRefreshTick((n) => n + 1);
    fetchBackendAnalytics();
  }, [fetchBackendAnalytics]);

  useEffect(() => {
    fetchBackendAnalytics();
  }, [fetchBackendAnalytics]);

  const handleConfirmConnect = async () => {
    if (!permissionModalDevice) return;
    const dev = permissionModalDevice;
    setPermissionModalDevice(null);
    setActionBanner('');
    const res = await connectDevice(dev.provider_id);
    if (res.connected) {
      setActionBanner(`Connected to ${res.device?.brand} ${res.device?.model}`);
    } else if (res.permissionDenied) {
      setActionBanner(`Permission denied: ${res.reason}`);
    } else {
      setActionBanner(res.reason || res.error || 'Could not connect smartwatch.');
    }
  };

  const handleStopAndRefresh = async () => {
    await stopMonitoring({});
    await fetchBackendAnalytics();
  };

  const metrics = snapshot?.metrics || {};
  const meta = snapshot?.metric_meta || {};
  const isConnected = Boolean(snapshot?.device) && snapshot?.status !== 'disconnected';
  const activeReport = latestReport || analytics?.latest_report || null;

  return (
    <div className="space-y-6 pb-12">
      {/* 1. HEADER & LIVE CONNECTION STATUS */}
      <div className="glass-card rounded-3xl p-6 border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/35 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-cyan-300 bg-cyan-950/80 px-3 py-1 rounded-full border border-cyan-800/70">
              <Watch className="w-3.5 h-3.5 text-amber-400" />
              Multi-Brand Smartwatch Hub
            </span>
            <span
              className={`text-[11px] font-extrabold px-3 py-1 rounded-full border uppercase ${
                snapshot.status === 'monitoring'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : snapshot.status === 'connected'
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                  : snapshot.status === 'permission_denied' || snapshot.status === 'error'
                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              Status: {snapshot.status.replace('_', ' ')}
            </span>
          </div>

          <h1 className="text-2xl md:text-3xl font-black text-white">Smartwatch &amp; Wearable Monitoring</h1>
          <p className="text-xs md:text-sm text-slate-400">
            Capability-based integration for Samsung Galaxy Watch, Google Pixel Watch, Apple Watch (iOS), Noise, boAt,
            and standard Bluetooth LE Heart Rate sensors. You can always run AI Camera workouts without a watch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isConnected ? (
            <>
              {snapshot.status === 'connected' && (
                <button
                  onClick={() => startMonitoring({ exerciseName: 'Smartwatch Session' })}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> Start Monitoring
                </button>
              )}
              {snapshot.status === 'monitoring' && (
                <>
                  <button
                    onClick={pauseMonitoring}
                    className="px-3.5 py-2.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Pause className="w-3.5 h-3.5" /> Pause
                  </button>
                  <button
                    onClick={handleStopAndRefresh}
                    className="px-3.5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" /> Stop
                  </button>
                </>
              )}
              {snapshot.status === 'paused' && (
                <button
                  onClick={resumeMonitoring}
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> Resume
                </button>
              )}
              <button
                onClick={disconnectDevice}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold"
              >
                Disconnect
              </button>
              <button
                onClick={revokeAccess}
                className="px-3.5 py-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900 border border-rose-800 text-rose-300 text-xs font-bold flex items-center gap-1"
              >
                <Lock className="w-3.5 h-3.5" /> Revoke Access
              </button>
            </>
          ) : (
            <button
              onClick={refreshCompatibility}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-extrabold flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Refresh Capabilities
            </button>
          )}
        </div>
      </div>

      {(actionBanner || snapshot.error) && (
        <div className="p-3.5 rounded-2xl bg-amber-950/45 border border-amber-700/70 text-xs text-amber-100 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{snapshot.error || actionBanner}</span>
        </div>
      )}

      {/* 1B. NATIVE ANDROID WEARABLE CONNECTOR (QR PAIRING & v1 SYNC) */}
      <AndroidConnectorCard onSyncUpdated={handleSyncUpdated} />

      {/* TWO-SIDE WATCH-TO-WEB CONNECTION METHODS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Method 1: Direct Laptop Browser Bluetooth + boAt Diagnostic */}
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3 bg-slate-900/75">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <Bluetooth className="w-4 h-4 text-cyan-400" />
              <span>Method 1: Direct Watch → Browser (BLE 0x180D)</span>
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 text-[10px] font-extrabold">
              1-Side Direct
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Pairs directly with watches/bands broadcasting standard Bluetooth SIG Heart Rate (<code>0x180D</code>).
            Run the step-by-step <strong className="text-slate-200">boAt / BLE Diagnostic</strong> to verify if your
            watch exposes <code>0x180D</code> / <code>0x2A37</code> and Battery (<code>0x180F</code>) directly to
            Windows Chrome/Edge.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => connectDevice('web_ble_hr')}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
            >
              <Bluetooth className="w-3.5 h-3.5" /> Scan Direct BLE Watch
            </button>
            <Link
              to="/ble-diagnostic"
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-cyan-700/60 text-cyan-300 text-xs font-extrabold flex items-center gap-1.5"
            >
              <span>Open boAt BLE Diagnostic</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Method 2: Two-Side Web Companion Bridge (Watch/Phone <-> Laptop Web) */}
        <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-3 bg-slate-900/75">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-emerald-400" />
              <span>Method 2: Two-Side Web Companion Bridge</span>
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-950 text-emerald-300 border border-emerald-800 text-[10px] font-extrabold">
              Both Sides
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Pair both sides live: generate a 6-character code here on your laptop, then open{' '}
            <strong className="text-slate-200">/watch-companion</strong> on your phone or watch browser to relay BLE HR
            or companion sync metrics into this web session &amp; Camera HUD.
          </p>

          {!bridgePairInfo ? (
            <button
              type="button"
              onClick={() =>
                startWebBridgePairing().catch((err) =>
                  setActionBanner(err?.response?.data?.detail || err?.message || 'Failed to generate Web Pair Code.')
                )
              }
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
            >
              <Link2 className="w-3.5 h-3.5" /> Generate Web Pair Code
            </button>
          ) : (
            <div className="p-3 rounded-2xl bg-slate-950/80 border border-emerald-800/60 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Active Pair Code</span>
                  <span className="text-xl font-black tracking-widest text-emerald-300">
                    {bridgePairInfo.pair_code}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/watch-companion?code=${encodeURIComponent(bridgePairInfo.pair_code)}&token=${encodeURIComponent(
                      bridgePairInfo.bridge_token
                    )}`}
                    target="_blank"
                    className="px-3 py-1.5 rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-600/50 text-[11px] font-extrabold inline-flex items-center gap-1"
                  >
                    <span>Open Companion Side</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}/watch-companion?code=${encodeURIComponent(
                        bridgePairInfo.pair_code
                      )}&token=${encodeURIComponent(bridgePairInfo.bridge_token)}`;
                      navigator.clipboard?.writeText(url);
                      setActionBanner('Copied Watch Companion link with scoped token to clipboard.');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> Copy Link
                  </button>
                </div>
              </div>
              <div className="text-[11px] text-slate-400">
                Laptop side status: <strong className="text-white uppercase">{snapshot.status}</strong>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. LIVE WORKOUT HEALTH DASHBOARD (Independent Real/Measured Display) */}
      <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-white">Live Wearable Health Dashboard</h2>
            <p className="text-xs text-slate-400">
              {isConnected
                ? `Connected to ${snapshot.device?.brand} ${snapshot.device?.model} (${snapshot.device?.connection_method})`
                : 'No compatible wearable connected. Unavailable metrics remain null and are never fabricated.'}
            </p>
          </div>
          {metrics.heart_rate_zone && (
            <span className="px-3 py-1 rounded-full bg-cyan-950 border border-cyan-700 text-xs font-extrabold text-cyan-300">
              {metrics.heart_rate_zone.label} ({metrics.heart_rate_zone.pct_max}% Max HR)
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            {
              label: 'Heart Rate',
              val: metrics.heart_rate_bpm !== null ? `${metrics.heart_rate_bpm} BPM` : 'Not Available',
              meta: meta.heart_rate_bpm,
              icon: Heart,
              color: 'text-rose-400',
            },
            {
              label: 'Avg / Max HR',
              val:
                metrics.avg_heart_rate_bpm !== null
                  ? `${metrics.avg_heart_rate_bpm} / ${metrics.max_heart_rate_bpm} BPM`
                  : 'Not Available',
              meta: meta.heart_rate_bpm,
              icon: Activity,
              color: 'text-cyan-400',
            },
            {
              label: 'Active Calories',
              val: metrics.active_calories_kcal !== null ? `${metrics.active_calories_kcal} kcal` : 'Not Available',
              meta: meta.active_calories_kcal,
              icon: Flame,
              color: 'text-amber-400',
            },
            {
              label: 'Total Calories',
              val: metrics.total_calories_kcal !== null ? `${metrics.total_calories_kcal} kcal` : 'Not Available',
              meta: meta.total_calories_kcal,
              icon: Flame,
              color: 'text-orange-400',
            },
            {
              label: 'Steps',
              val: metrics.steps !== null ? `${metrics.steps}` : 'Not Available',
              meta: meta.steps,
              icon: Footprints,
              color: 'text-emerald-400',
            },
            {
              label: 'Duration',
              val:
                metrics.workout_duration_sec !== null
                  ? `${Math.floor(metrics.workout_duration_sec / 60)}m ${metrics.workout_duration_sec % 60}s`
                  : 'Not Available',
              meta: null,
              icon: Watch,
              color: 'text-indigo-400',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="p-3.5 rounded-2xl bg-slate-950/75 border border-slate-800 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                  <span>{card.label}</span>
                  <Icon className={`w-3.5 h-3.5 ${card.color}`} />
                </div>
                <div className="text-sm font-black text-white">{card.val}</div>
                <div className="text-[10px] text-slate-500">
                  {card.meta?.available
                    ? `${card.meta.measurement_kind} • ${card.meta.freshness}`
                    : 'Unavailable'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. SUPPORTED DEVICE DISCOVERY & CAPABILITY MATRIX */}
      <div className="space-y-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Bluetooth className="w-5 h-5 text-cyan-400" />
            <span>Supported Devices &amp; Honest Platform Compatibility</span>
          </h2>
          <p className="text-xs text-slate-400">
            Select a device family to inspect exact metric support, Android/iOS native requirements, or connect via Web
            Bluetooth LE.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {compatibility.map((dev) => (
            <div
              key={dev.id}
              className="glass-card rounded-3xl p-5 border border-slate-800 bg-slate-900/75 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold uppercase text-cyan-400">{dev.brand}</div>
                    <h3 className="text-base font-black text-white">{dev.model}</h3>
                  </div>
                  {dev.currently_available ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-3 h-3" /> Ready
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                      <XCircle className="w-3 h-3 text-amber-400" /> Bridge Req.
                    </span>
                  )}
                </div>

                <div className="text-[11px] text-slate-300 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800">
                  <strong>Method:</strong> {dev.connection_method}
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                  <div className="p-1.5 rounded-lg bg-slate-950/60 border border-slate-800">
                    <div className="text-slate-400">Live HR</div>
                    <div className="font-bold text-slate-200">
                      {dev.live_heart_rate_supported === true ? 'Direct' : 'Conditional'}
                    </div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-slate-950/60 border border-slate-800">
                    <div className="text-slate-400">Calories</div>
                    <div className="font-bold text-slate-200">
                      {dev.calories_available === true
                        ? 'Yes'
                        : dev.calories_available === false
                        ? 'No'
                        : 'Sync/Opt'}
                    </div>
                  </div>
                  <div className="p-1.5 rounded-lg bg-slate-950/60 border border-slate-800">
                    <div className="text-slate-400">Steps</div>
                    <div className="font-bold text-slate-200">
                      {dev.steps_available === true ? 'Yes' : dev.steps_available === false ? 'No' : 'Sync'}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">{dev.limitations}</p>
                {!dev.currently_available && dev.availability_reason && (
                  <p className="text-[11px] text-amber-300/90">{dev.availability_reason}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setPermissionModalDevice(dev)}
                className={`w-full py-2.5 rounded-xl text-xs font-black transition ${
                  dev.currently_available
                    ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                }`}
              >
                {dev.currently_available ? 'Connect Device' : 'View Permission & Setup'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 4. POST-WORKOUT HEALTH REPORT & AI HEALTH INTELLIGENCE */}
      <div className="glass-card rounded-3xl p-5 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-black text-white">Post-Workout Smartwatch Health Intelligence</h2>
            <p className="text-xs text-slate-400">
              Combines smartwatch cardiovascular trends with your MediaPipe workout repetitions &amp; duration
            </p>
          </div>
          <button
            onClick={fetchBackendAnalytics}
            className="px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-bold text-cyan-300"
          >
            Refresh Reports
          </button>
        </div>

        {loadingAnalytics ? (
          <div className="py-6 text-center text-xs text-slate-400">Loading smartwatch health analytics...</div>
        ) : !activeReport ? (
          <div className="py-8 text-center text-xs text-slate-500 border border-slate-800 rounded-2xl bg-slate-950/40">
            No completed smartwatch workout sessions saved yet. Connect a compatible BLE heart-rate monitor or packaged
            mobile companion session to generate a post-workout health report.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Avg HR</div>
                <div className="text-lg font-black text-rose-300">
                  {activeReport.summary?.avg_heart_rate_bpm ?? 'N/A'}{' '}
                  {activeReport.summary?.avg_heart_rate_bpm ? 'BPM' : ''}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Max HR</div>
                <div className="text-lg font-black text-amber-300">
                  {activeReport.summary?.max_heart_rate_bpm ?? 'N/A'}{' '}
                  {activeReport.summary?.max_heart_rate_bpm ? 'BPM' : ''}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Active Calories</div>
                <div className="text-lg font-black text-cyan-300">
                  {activeReport.summary?.active_calories_kcal ?? 'N/A'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Valid Reps</div>
                <div className="text-lg font-black text-emerald-300">
                  {activeReport.summary?.total_valid_reps ?? 'N/A'}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Data Quality</div>
                <div className="text-sm font-black text-white uppercase">
                  {activeReport.data_quality?.quality_status || 'partial'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="font-extrabold text-cyan-300 uppercase">Intensity &amp; Adaptive Rest</div>
                <p className="text-slate-200">
                  <strong>Intensity:</strong> {activeReport.ai_insights?.intensity_label}
                </p>
                <p className="text-slate-300">{activeReport.ai_insights?.adaptive_rest_recommendation}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="font-extrabold text-emerald-300 uppercase">Performance &amp; Recovery</div>
                <p className="text-slate-200">{activeReport.ai_insights?.performance_correlation}</p>
                <p className="text-slate-300">{activeReport.ai_insights?.recovery_observation}</p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-400 flex items-start gap-2">
              <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                {activeReport.disclaimer} Missing metrics in this session:{' '}
                {(activeReport.data_quality?.missing_metrics || []).join(', ') || 'None'}.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 4B. HEALTH & VITALS TRACKER (HR, SpO2, Sleep, Steps, Water, Calories Burned) */}
      <HealthVitalsPanel refreshTrigger={vitalsRefreshTick} />

      {/* 5. EXPLICIT PERMISSION EXPLANATION MODAL */}
      {permissionModalDevice && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-cyan-500/20 text-cyan-300">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">Wearable Permission Request</h3>
                <p className="text-xs text-slate-400">
                  {permissionModalDevice.brand} • {permissionModalDevice.model}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-300 bg-slate-950/70 p-3.5 rounded-2xl border border-slate-800">
              <p className="font-bold text-white">Why FitTrack AI requests these permissions:</p>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <strong>Heart Rate (BPM):</strong> Displayed live on your AI Camera screen and used to compute your
                  personalized training zone &amp; rest guidance.
                </li>
                <li>
                  <strong>Active Calories &amp; Steps (if supported):</strong> Logged into your FitTrack workout summary.
                </li>
              </ul>
              <p className="text-[11px] text-slate-400 pt-1">
                No health readings are collected without authorization. You can disconnect or revoke access anytime.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPermissionModalDevice(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-bold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmConnect}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black"
              >
                Authorize &amp; Scan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
