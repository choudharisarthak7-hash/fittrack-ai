import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Watch,
  Heart,
  Droplets,
  Moon,
  Flame,
  Footprints,
  Plus,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { wearableApi } from '../../services/wearable/wearableApi';
import { syncService } from '../../services/wearable/syncService';
import { useAuth } from '../../context/AuthContext';
import { useWearable } from '../../context/WearableContext';
import { ConnectDevice } from './ConnectDevice';
import { DeviceList } from './DeviceList';
import { DeviceDetails } from './DeviceDetails';
import { PermissionDialog } from './PermissionDialog';
import { SyncHistory } from './SyncHistory';
import { DataSourceBadge } from './DataSourceBadge';
import { ConnectionStatus } from './ConnectionStatus';

export const WearableDashboard = () => {
  const { refreshUser } = useAuth();
  const wearable = useWearable();
  const navigate = useNavigate();

  const [providers, setProviders] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [syncHistory, setSyncHistory] = useState([]);
  const [hrHistory, setHrHistory] = useState([]);
  const [spo2History, setSpo2History] = useState([]);
  const [loading, setLoading] = useState(true);

  const [connectOpen, setConnectOpen] = useState(false);
  const [inspectDevice, setInspectDevice] = useState(null);
  const [permSource, setPermSource] = useState(null);
  const [syncingDeviceId, setSyncingDeviceId] = useState(null);
  const [toast, setToast] = useState(null);

  const devices = wearable?.devices || [];
  const summary = wearable?.summary || null;

  const notify = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4500);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const loadAll = async () => {
    try {
      setLoading(true);
      const [provs, perms, hist, hrRes, spo2Res] = await Promise.all([
        wearableApi.listProviders(),
        wearableApi.getPermissions(),
        wearableApi.getSyncHistory(null, 20),
        wearableApi.getHeartRate(24).catch(() => ({ records: [] })),
        wearableApi.getSpo2(24).catch(() => ({ records: [] })),
        wearable?.refreshWearables(),
      ]);
      setProviders(provs.providers || []);
      setPermissions(perms.permissions || []);
      setSyncHistory(hist.history || []);
      setHrHistory((hrRes?.records || []).slice().reverse());
      setSpo2History((spo2Res?.records || []).slice().reverse());
    } catch (err) {
      console.error('Failed to load wearable integration dashboard', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterDevice = async (payload, bleSession = null) => {
    try {
      const reg = await wearableApi.registerDevice(payload);
      if (bleSession && wearable?.attachBleSession) {
        await wearable.attachBleSession(bleSession, reg.id);
      }
      await loadAll();
      notify(`Registered "${reg.device_name}" successfully.`);
    } catch (err) {
      notify(err.response?.data?.detail || 'Device registration failed.', 'error');
    }
  };

  const handleSync = async (device) => {
    setSyncingDeviceId(device.id);
    try {
      const bufMap = wearable?.realtimeBufferRef?.current || {};
      const buffered = bufMap[String(device.id)] || [];
      bufMap[String(device.id)] = [];

      const res = await syncService.syncNow({
        deviceId: device.id,
        source: device.gateway_type,
        rawRecords: buffered,
        syncMode: 'manual',
      });
      await loadAll();
      await refreshUser();
      if (res.status === 'permission_revoked') {
        notify(res.error_message || 'Permissions revoked for this device.', 'error');
      } else if (res.status === 'failed') {
        notify(res.error_message || 'Synchronization failed.', 'error');
      } else {
        notify(`Sync ${res.status}: ${res.records_stored} new records synced.`);
      }
    } catch (err) {
      notify(err.response?.data?.detail || 'Sync failed.', 'error');
    } finally {
      setSyncingDeviceId(null);
    }
  };

  const handleDisconnect = async (device) => {
    if (wearable?.disconnectDeviceSession) {
      await wearable.disconnectDeviceSession(device.id);
    }
    await loadAll();
    notify(`Disconnected "${device.device_name}".`);
  };

  const handleReconnect = async (device) => {
    try {
      if (device.gateway_type === 'web_bluetooth') {
        const sess = wearable?.bleSessionsRef?.current?.[device.id];
        if (sess?.device && wearable?.attachBleSession) {
          await wearable.attachBleSession(sess, device.id);
        } else {
          setConnectOpen(true);
          notify('Select your Bluetooth device in the browser picker to re-establish GATT connection.');
          return;
        }
      }
      await wearableApi.updateDevice(device.id, { connection_status: 'connected' });
      await loadAll();
      notify(`Reconnected "${device.device_name}".`);
    } catch (err) {
      notify(err.message || 'Reconnect failed.', 'error');
    }
  };

  const handleDelete = async (deviceId) => {
    await wearableApi.deleteDevice(deviceId);
    await loadAll();
    notify('Wearable device removed.');
  };

  const handleAuthorizeProvider = async (providerKey) => {
    try {
      const res = await wearableApi.authorizeProvider(providerKey, {
        redirect_uri: `${window.location.origin}/wearables`,
      });
      if (res.authorize_url) {
        window.location.href = res.authorize_url;
      } else {
        notify(res.message, 'error');
        await loadAll();
      }
    } catch (err) {
      notify(err.response?.data?.detail || 'Provider authorization failed.', 'error');
    }
  };

  const handleSavePermissions = async (payload) => {
    await wearableApi.updatePermissions(payload);
    await loadAll();
    notify('Health data permissions updated.');
  };

  if (loading && !summary) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-14">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl border shadow-2xl text-xs font-extrabold flex items-center gap-2 ${
            toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
              : 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
          }`}
        >
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header */}
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/40 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-400 bg-cyan-950 px-3 py-1 rounded-full border border-cyan-800 inline-flex items-center gap-1.5">
            <Watch className="w-3.5 h-3.5" />
            <span>Universal Wearable Integration (UWI)</span>
          </span>
          <h1 className="text-3xl font-extrabold text-white mt-2">Wearables & Smart Bands</h1>
          <p className="text-sm text-slate-400 mt-1">
            Connect Bluetooth LE sensors, Android Health Connect, or Apple HealthKit and route synced metrics into your FitTrack AI trackers.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/wearables/diagnostic/health-connect')}
            className="px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-bold text-xs transition flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Health Connect Audit</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/wearables/diagnostic/storm-call-3')}
            className="px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 font-bold text-xs transition flex items-center gap-2"
          >
            <Watch className="w-4 h-4" />
            <span>Storm Call 3 Diagnostic</span>
          </button>
          <button
            type="button"
            onClick={() => setConnectOpen(true)}
            className="px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-xs shadow-xl shadow-cyan-500/25 transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Connect Smartwatch</span>
          </button>
        </div>
      </div>

      {/* Health Connect & Google Fit Integration Status Bar */}
      {(() => {
        const hcDev = devices.find((d) => d.gateway_type === 'health_connect');
        const hasGrantedPerms = permissions.some((p) => p.granted);
        const lastOkSync = syncHistory.find((s) => s.status === 'success' || s.status === 'partial');
        const lastFailSync = syncHistory[0]?.status === 'failed' ? syncHistory[0] : null;
        const overallStatus = syncingDeviceId
          ? 'synchronizing'
          : lastFailSync
          ? 'sync_failed'
          : devices.length > 0 && !hasGrantedPerms && permissions.length > 0
          ? 'permission_required'
          : wearable?.bleConnectionState === 'connected' || devices.some((d) => d.connection_status === 'connected')
          ? 'connected'
          : 'not_connected';

        return (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-slate-400">Integration Status</span>
                <ConnectionStatus status={overallStatus} />
              </div>
              <p className="text-xs text-slate-400">
                {lastOkSync?.completed_at
                  ? `Last successful sync: ${new Date(lastOkSync.completed_at).toLocaleString()}`
                  : 'Last successful sync: No Data Available'}
              </p>
            </div>

            <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-slate-400">Android Health Connect</span>
                <ConnectionStatus status={hcDev ? hcDev.connection_status : 'not_connected'} />
              </div>
              <p className="text-xs text-slate-400">
                Recommended gateway for boAt Crest (STORMCALL3_E995), Samsung &amp; Xiaomi watches.
              </p>
            </div>

            <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase text-slate-400">Google Fit Integration</span>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Deprecated API -&gt; Health Connect
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Enable boAt Crest -&gt; Health Connect write access so records appear in Health Connect &amp; FitTrack AI.
              </p>
            </div>
          </div>
        );
      })()}

      {/* Synced Vitals Summary Cards */}
      {(() => {
        const liveHr = wearable?.liveMetrics?.heart_rate;
        const liveSpo2 = wearable?.liveMetrics?.spo2;
        const isConnected = wearable?.bleConnectionState === 'connected' || devices.some((d) => d.connection_status === 'connected');
        const devLabel = wearable?.connectedDeviceLabel;
        const hrValue = liveHr?.value ?? summary?.heart_rate?.value;
        const spo2Value = liveSpo2?.value ?? summary?.spo2?.value;
        const stepsVal = summary?.steps?.today_steps;
        const sleepVal = summary?.sleep?.wearable_sleep_hrs > 0 ? summary.sleep.wearable_sleep_hrs : null;
        const calVal = summary?.calories?.wearable_active_calories > 0 ? summary.calories.wearable_active_calories : null;

        return (
          <div className="space-y-3">
            {isConnected && (
              <div className="px-4 py-2.5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <strong className="text-white">{devLabel || 'Wearable Connected'}</strong>
                  <span className="text-slate-400">({wearable?.bleConnectionState || 'connected'})</span>
                </div>
                <span className="text-slate-400">
                  {wearable?.lastUpdatedAt
                    ? `Last measurement: ${new Date(wearable.lastUpdatedAt).toLocaleTimeString()}`
                    : 'Connected — awaiting verified measurements'}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                  <span>HEART RATE</span>
                  <Heart className="w-4 h-4 text-rose-400" />
                </div>
                <div className="text-xl font-black text-white">
                  {hrValue != null ? (
                    <>
                      {hrValue} <span className="text-xs font-bold text-slate-400">bpm</span>
                    </>
                  ) : (
                    <span className="text-xs font-semibold text-amber-300">
                      {isConnected ? 'Not available from connected device' : '— bpm'}
                    </span>
                  )}
                </div>
                <DataSourceBadge
                  source={liveHr ? 'web_bluetooth' : summary?.heart_rate?.source || 'manual'}
                  deviceLabel={hrValue != null ? devLabel : null}
                />
              </div>

              <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                  <span>BLOOD OXYGEN</span>
                  <Droplets className="w-4 h-4 text-cyan-400" />
                </div>
                <div className="text-xl font-black text-white">
                  {spo2Value != null ? (
                    <>
                      {spo2Value} <span className="text-xs font-bold text-slate-400">%</span>
                    </>
                  ) : (
                    <span className="text-xs font-semibold text-amber-300">
                      {isConnected ? 'Not available from connected device' : '— %'}
                    </span>
                  )}
                </div>
                <DataSourceBadge
                  source={liveSpo2 ? 'web_bluetooth' : summary?.spo2?.source || 'manual'}
                  deviceLabel={spo2Value != null ? devLabel : null}
                />
              </div>

              <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                  <span>STEPS</span>
                  <Footprints className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-xl font-black text-white">
                  {stepsVal > 0 ? (
                    stepsVal.toLocaleString()
                  ) : (
                    <span className="text-xs font-semibold text-amber-300">
                      {isConnected ? 'Not available from connected device' : 0}
                    </span>
                  )}
                </div>
                <DataSourceBadge
                  source={summary?.steps?.source || 'manual'}
                  deviceLabel={stepsVal > 0 ? devLabel : null}
                />
              </div>

              <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                  <span>SLEEP SYNCED</span>
                  <Moon className="w-4 h-4 text-purple-400" />
                </div>
                <div className="text-xl font-black text-white">
                  {sleepVal != null ? (
                    <>
                      {sleepVal} <span className="text-xs font-bold text-slate-400">hrs</span>
                    </>
                  ) : (
                    <span className="text-xs font-semibold text-amber-300">
                      {isConnected ? 'Not available from connected device' : `${summary?.sleep?.hours ?? 0} hrs`}
                    </span>
                  )}
                </div>
                <DataSourceBadge
                  source={summary?.sleep?.source || 'manual'}
                  deviceLabel={sleepVal != null ? devLabel : null}
                />
              </div>

              <div className="glass-card rounded-2xl p-4 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-400">
                  <span>ACTIVE CALORIES</span>
                  <Flame className="w-4 h-4 text-orange-400" />
                </div>
                <div className="text-xl font-black text-white">
                  {calVal != null ? (
                    <>
                      {calVal} <span className="text-xs font-bold text-slate-400">kcal</span>
                    </>
                  ) : (
                    <span className="text-xs font-semibold text-amber-300">
                      {isConnected ? 'Not available from connected device' : `${summary?.calories?.active_burned_kcal ?? 0} kcal`}
                    </span>
                  )}
                </div>
                <DataSourceBadge
                  source={summary?.calories?.source || 'manual'}
                  deviceLabel={calVal != null ? devLabel : null}
                />
              </div>
            </div>
          </div>
        );
      })()}

      {/* Connected Devices */}
      <div className="space-y-3">
        <h2 className="text-lg font-extrabold text-white">Connected Devices ({devices.length})</h2>
        <DeviceList
          devices={devices}
          syncingDeviceId={syncingDeviceId}
          onSync={handleSync}
          onDisconnect={handleDisconnect}
          onReconnect={handleReconnect}
          onManagePermissions={(dev) => setPermSource(dev.gateway_type)}
          onInspectDetails={setInspectDevice}
          onDelete={handleDelete}
          onOpenConnect={() => setConnectOpen(true)}
        />
      </div>

      {/* Heart Rate (BPM) & Blood Oxygen (SpO2) Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Heart className="w-4 h-4 text-rose-400" />
              <span>Heart Rate (BPM) Trend</span>
            </h3>
            <span className="text-xs text-slate-400">{hrHistory.length} recorded</span>
          </div>
          {hrHistory.length > 0 ? (
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={hrHistory.map((r) => ({
                    time: new Date(r.measured_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    bpm: r.value,
                  }))}
                >
                  <XAxis dataKey="time" stroke="#64748b" fontSize={10} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} domain={['auto', 'auto']} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '10px', color: '#fff' }} />
                  <Area type="monotone" dataKey="bpm" stroke="#fb7185" fill="#fb7185" fillOpacity={0.2} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center rounded-2xl bg-slate-900/60 border border-slate-800 text-xs text-slate-400">
              No Data Available — Waiting for verified wearable BPM measurements
            </div>
          )}
        </div>

        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Droplets className="w-4 h-4 text-cyan-400" />
              <span>Blood Oxygen (SpO2) History</span>
            </h3>
            <span className="text-xs text-slate-400">{spo2History.length} recorded</span>
          </div>
          {spo2History.length > 0 ? (
            <div className="divide-y divide-slate-800 max-h-44 overflow-y-auto">
              {spo2History.slice().reverse().slice(0, 6).map((r) => (
                <div key={r.id} className="py-2 flex items-center justify-between text-xs">
                  <span className="text-slate-400">{new Date(r.measured_at).toLocaleString()}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-cyan-300">{r.value}%</span>
                    <DataSourceBadge source={r.source} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-44 flex items-center justify-center rounded-2xl bg-slate-900/60 border border-slate-800 text-xs text-slate-400">
              No Data Available — No authorized SpO2 readings synced yet
            </div>
          )}
        </div>
      </div>

      {/* Sync History & Non-Medical Notice */}
      <SyncHistory history={syncHistory} />

      <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex items-start gap-2.5 text-xs text-slate-400">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <span>
          Wearable metrics (Heart Rate, SpO2, Sleep, Energy) are synchronized strictly with explicit user consent for general fitness tracking and are not medical diagnoses. Missing dedicated tracker pages (Respiratory Rate, Skin Temperature) remain stored cleanly via <code>/api/v1/health/*</code>.
        </span>
      </div>

      {/* Modals */}
      <ConnectDevice
        isOpen={connectOpen}
        providers={providers}
        onClose={() => setConnectOpen(false)}
        onRegisterDevice={handleRegisterDevice}
        onLiveBleMeasurement={(m, r) => wearable?.handleLiveBleMeasurement(null, m, r, wearable?.connectedDeviceLabel || 'boAt Storm Call 3')}
        onAuthorizeProvider={handleAuthorizeProvider}
      />

      <DeviceDetails device={inspectDevice} onClose={() => setInspectDevice(null)} />

      <PermissionDialog
        isOpen={!!permSource}
        source={permSource}
        existingPermissions={permissions}
        onSavePermissions={handleSavePermissions}
        onClose={() => setPermSource(null)}
      />
    </div>
  );
};
