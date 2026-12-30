import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { QRCodeSVG } from 'qrcode.react';
import {
  QrCode,
  Smartphone,
  Watch,
  RefreshCw,
  Copy,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Trash2,
  Unlink,
  Clock,
  Activity,
  Battery,
  Usb,
  Database,
  Wifi,
  Bluetooth,
  Radio,
} from 'lucide-react';
import {
  DEFAULT_USB_API_BASE,
  formatTransportLabel,
  normalizeBackendUrl,
  probeBackendReachability,
} from '../utils/hybridTransport';

const DEFAULT_API_BASE = DEFAULT_USB_API_BASE;

const METRIC_LABELS = {
  heart_rate: 'Heart Rate',
  spo2: 'SpO2',
  steps: 'Steps',
  active_calories: 'Active kcal',
  total_calories: 'Total kcal',
  sleep_session: 'Sleep',
  battery_level: 'Battery',
};

function formatDateTime(iso) {
  if (!iso) return 'Never';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString();
}

function formatCountdown(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const AndroidConnectorCard = ({ onSyncUpdated }) => {
  const [apiBase, setApiBase] = useState(DEFAULT_API_BASE);
  const [qrData, setQrData] = useState(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [generating, setGenerating] = useState(false);

  const [connections, setConnections] = useState([]);
  const [devices, setDevices] = useState([]);
  const [syncStatus, setSyncStatus] = useState(null);
  const [syncHistory, setSyncHistory] = useState([]);
  const [transportStatus, setTransportStatus] = useState(null);
  const [qrMode, setQrMode] = useState('standard'); // 'standard' (v0.6.0 APK) | 'hybrid' (rebuilt APK)
  const [probeState, setProbeState] = useState({ checking: false, result: null });
  const [usbStatus, setUsbStatus] = useState(null);
  const [usbBusy, setUsbBusy] = useState(false);
  const [btBusy, setBtBusy] = useState(false);
  const [bleGattStatus, setBleGattStatus] = useState(null);
  const [bleGattTransfers, setBleGattTransfers] = useState([]);
  const [bleGattBusy, setBleGattBusy] = useState(false);
  const [showBleUuids, setShowBleUuids] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [banner, setBanner] = useState('');
  const prevActiveConnCountRef = useRef(0);
  const prevTotalMetricsRef = useRef(0);
  const qrDataRef = useRef(null);
  const hasLoadedRef = useRef(false);
  qrDataRef.current = qrData;

  const loadAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [connRes, devRes, statRes, histRes, trRes, bleStatRes, bleTxRes] = await Promise.all([
          axios.get('/api/v1/wearables/connections'),
          axios.get('/api/v1/wearables/devices'),
          axios.get('/api/v1/health-sync/status'),
          axios.get('/api/v1/health-sync/history?limit=8&offset=0'),
          axios.get('/api/v1/transport/status').catch(() => ({ data: null })),
          axios.get('/api/v1/transport/ble-gatt/status').catch(() => ({ data: null })),
          axios.get('/api/v1/transport/ble-gatt/transfers?limit=8&offset=0').catch(() => ({ data: null })),
        ]);
        const nextConns = connRes.data?.connections || [];
        const nextDevs = Array.isArray(devRes.data) ? devRes.data : [];
        const nextStat = statRes.data || null;
        const nextHist = histRes.data?.items || [];
        if (trRes?.data) {
          setTransportStatus(trRes.data);
        }
        if (bleStatRes?.data) {
          setBleGattStatus(bleStatRes.data);
        }
        if (bleTxRes?.data?.items) {
          setBleGattTransfers(bleTxRes.data.items);
        }

        const activeCount = nextConns.filter((c) => c.is_active).length;
        const totalMetrics = nextStat?.total_metrics_stored || 0;

        if (qrDataRef.current && activeCount > prevActiveConnCountRef.current) {
          setQrData(null);
          setRemainingSec(0);
          setBanner('Android Wearable Connector linked securely! Ready to sync watch data.');
          onSyncUpdated?.();
        } else if (hasLoadedRef.current && totalMetrics > prevTotalMetricsRef.current && silent) {
          onSyncUpdated?.();
        }

        hasLoadedRef.current = true;
        prevActiveConnCountRef.current = activeCount;
        prevTotalMetricsRef.current = totalMetrics;

        setConnections(nextConns);
        setDevices(nextDevs);
        setSyncStatus(nextStat);
        setSyncHistory(nextHist);
        setErrorMsg('');
      } catch (err) {
        if (!silent) {
          setErrorMsg(err.response?.data?.detail || 'Failed to load Android Connector status.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onSyncUpdated]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Countdown timer for active QR token
  useEffect(() => {
    if (!qrData?.expires_at) return undefined;
    const tick = () => {
      const diff = Math.floor((Date.parse(qrData.expires_at) - Date.now()) / 1000);
      if (diff <= 0) {
        setRemainingSec(0);
        setQrData(null);
        setBanner('QR linking token expired. Generate a new QR code to link your phone.');
      } else {
        setRemainingSec(diff);
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [qrData]);

  // Poll rapidly while QR is displayed so UI updates immediately once phone scans
  useEffect(() => {
    if (!qrData) return undefined;
    const id = setInterval(() => loadAll(true), 3000);
    return () => clearInterval(id);
  }, [qrData, loadAll]);

  // Gentle periodic refresh so incoming Android syncs update status automatically
  useEffect(() => {
    if (qrData) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadAll(true);
      }
    }, 15000);
    return () => clearInterval(id);
  }, [qrData, loadAll]);

  const handleGenerateQr = async () => {
    setGenerating(true);
    setErrorMsg('');
    setBanner('');
    try {
      const res = await axios.post('/api/v1/wearables/link-token', {
        api_base: apiBase.trim() || DEFAULT_API_BASE,
      });
      prevActiveConnCountRef.current = connections.filter((c) => c.is_active).length;
      setQrData(res.data);
      setRemainingSec(res.data.ttl_seconds || 600);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Could not generate pairing QR code.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRevokeConnection = async (connectionId) => {
    setErrorMsg('');
    setBanner('');
    try {
      await axios.post(`/api/v1/wearables/connections/${connectionId}/revoke`);
      setBanner('Android device token revoked. The phone must scan a new QR code to sync again.');
      await loadAll(true);
      onSyncUpdated?.();
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to revoke phone link.');
    }
  };

  const handleDeleteDevice = async (deviceId) => {
    setErrorMsg('');
    setBanner('');
    try {
      await axios.delete(`/api/v1/wearables/devices/${deviceId}`);
      setBanner('Removed registered wearable device.');
      await loadAll(true);
      onSyncUpdated?.();
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to remove wearable device.');
    }
  };

  const copyText = (text, label) => {
    navigator.clipboard?.writeText(text);
    setBanner(`Copied ${label} to clipboard.`);
  };

  const handleCheckUsbStatus = async ({ silentBanner = false } = {}) => {
    setUsbBusy(true);
    if (!silentBanner) {
      setErrorMsg('');
      setBanner('');
    }
    try {
      const res = await axios.get('/api/v1/transport/usb/status');
      setUsbStatus(res.data);
      return res.data;
    } catch (err) {
      const status = err.response?.status;
      const msg =
        status === 404
          ? 'Restart the backend server (run_backend.bat) to activate live USB ADB diagnostics, or run the ADB reverse command manually.'
          : err.response?.data?.detail || 'Could not inspect USB ADB status.';
      setUsbStatus({ state: 'adb_error', ready: false, reverse_active: false, message: msg });
      if (!silentBanner) setErrorMsg(msg);
      return null;
    } finally {
      setUsbBusy(false);
    }
  };

  const handleEnableUsbTunnel = async () => {
    setUsbBusy(true);
    setErrorMsg('');
    setBanner('');
    try {
      const res = await axios.post('/api/v1/transport/usb/enable');
      setUsbStatus(res.data);
      if (res.data?.ready) {
        setBanner(res.data.message || 'USB ADB reverse tunnel enabled! You can now scan/link on your phone.');
        await loadAll(true);
      } else {
        setErrorMsg(res.data?.message || 'USB ADB reverse tunnel could not be enabled.');
      }
    } catch (err) {
      const status = err.response?.status;
      setErrorMsg(
        status === 404
          ? 'Restart the backend server (run_backend.bat) to activate one-click USB ADB setup, or run the ADB reverse command manually.'
          : err.response?.data?.detail || 'Could not enable USB ADB reverse tunnel.'
      );
    } finally {
      setUsbBusy(false);
    }
  };

  const handleCheckReachability = async (targetUrl = apiBase) => {
    setProbeState({ checking: true, result: null });
    let normalized = targetUrl;
    try {
      normalized = normalizeBackendUrl(targetUrl);
    } catch (err) {
      setProbeState({ checking: false, result: { reachable: false, error: err.message, url: targetUrl } });
      return;
    }
    const isLoopback = normalized.includes('127.0.0.1') || normalized.includes('localhost');
    const hint = isLoopback ? 'usb' : 'wifi';
    const [res, adbRes] = await Promise.all([
      probeBackendReachability(normalized, { transportHint: hint, timeoutMs: 2500 }),
      isLoopback ? handleCheckUsbStatus({ silentBanner: true }) : Promise.resolve(null),
    ]);
    setProbeState({ checking: false, result: { ...res, isLoopback, usbStatus: adbRes } });
  };

  const handleToggleBluetooth = async () => {
    const running = Boolean(transportStatus?.bluetooth_receiver?.running);
    setBtBusy(true);
    setErrorMsg('');
    setBanner('');
    try {
      const endpoint = running ? '/api/v1/transport/bluetooth/stop' : '/api/v1/transport/bluetooth/start';
      await axios.post(endpoint);
      setBanner(running ? 'Windows Bluetooth RFCOMM receiver stopped.' : 'Windows Bluetooth RFCOMM receiver started.');
      await loadAll(true);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Could not update Windows Bluetooth receiver.');
    } finally {
      setBtBusy(false);
    }
  };

  const handleToggleBleGatt = async () => {
    const running = Boolean(bleGattStatus?.running || transportStatus?.ble_gatt_receiver?.running);
    setBleGattBusy(true);
    setErrorMsg('');
    setBanner('');
    try {
      const endpoint = running ? '/api/v1/transport/ble-gatt/stop' : '/api/v1/transport/ble-gatt/start';
      const res = await axios.post(endpoint);
      if (res.data?.ble_gatt_receiver) {
        setBleGattStatus((prev) => ({ ...(prev || {}), ...res.data.ble_gatt_receiver }));
      }
      setBanner(
        running
          ? 'Windows BLE GATT receiver stopped.'
          : 'Windows BLE GATT receiver started and advertising for Android FitTrack AI.'
      );
      await loadAll(true);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Could not update Windows BLE GATT receiver.');
    } finally {
      setBleGattBusy(false);
    }
  };

  const activeLinksCount = connections.filter((c) => c.is_active).length;
  const activeTransport = syncStatus?.last_transport || transportStatus?.active_transport || null;
  const lanIps = transportStatus?.lan_ipv4_addresses || [];
  const btReceiver = transportStatus?.bluetooth_receiver || null;
  const bleReceiver = bleGattStatus || transportStatus?.ble_gatt_receiver || null;
  const adbReverseCommand =
    usbStatus?.adb_reverse_command || transportStatus?.adb_reverse_command || 'adb reverse tcp:8000 tcp:8000';
  const usbBadge = (() => {
    if (!usbStatus) {
      if (transportStatus?.adb_available === false) {
        return { label: 'ADB Missing', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' };
      }
      return { label: 'Check USB', cls: 'bg-slate-800 text-slate-300 border-slate-700' };
    }
    switch (usbStatus.state) {
      case 'ready':
        return { label: 'Reverse Active', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };
      case 'unauthorized':
        return { label: 'Unauthorized', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
      case 'no_reverse':
        return { label: 'No Tunnel', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
      case 'no_device':
        return { label: 'No Phone', cls: 'bg-slate-800 text-slate-300 border-slate-700' };
      case 'offline':
        return { label: 'Offline', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
      case 'adb_missing':
        return { label: 'ADB Missing', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' };
      default:
        return { label: 'Error', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' };
    }
  })();
  const activeQrJson =
    qrData && qrMode === 'hybrid' && qrData.hybrid_qr_json ? qrData.hybrid_qr_json : qrData?.qr_json || '';
  const isLanHttp = /^http:\/\/(?!127\.0\.0\.1|localhost)/i.test(apiBase.trim());

  return (
    <div className="glass-card rounded-3xl p-5 md:p-6 border border-cyan-700/50 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/30 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
              <Smartphone className="w-3.5 h-3.5" />
              Android Wearable Connector (v1 API)
            </span>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase border ${
                activeLinksCount > 0
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {activeLinksCount > 0 ? `Linked (${activeLinksCount})` : 'Not Linked'}
            </span>
            {syncStatus?.last_sync_at && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-800 text-slate-200 border border-slate-700">
                <Clock className="w-3 h-3 text-cyan-400" />
                Last Sync: {formatDateTime(syncStatus.last_sync_at)}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase border ${
                activeTransport === 'wifi'
                  ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                  : activeTransport === 'usb'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : activeTransport === 'bluetooth'
                  ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {activeTransport === 'wifi' ? (
                <Wifi className="w-3 h-3" />
              ) : activeTransport === 'bluetooth' ? (
                <Bluetooth className="w-3 h-3" />
              ) : (
                <Usb className="w-3 h-3" />
              )}
              <span>Transport: {activeTransport ? formatTransportLabel(activeTransport) : 'Waiting'}</span>
            </span>
          </div>
          <h2 className="text-lg md:text-xl font-black text-white flex items-center gap-2">
            <QrCode className="w-5 h-5 text-cyan-400" />
            <span>QR-Code Phone Pairing &amp; Health Connect Sync</span>
          </h2>
          <p className="text-xs text-slate-400 max-w-2xl">
            Link your installed Android Wearable Connector APK using a short-lived, single-use pairing QR code. Syncs
            Heart Rate (1–260 BPM), SpO2, Steps, Active &amp; Total Calories, Sleep Sessions, and Battery Level securely
            via revocable device tokens.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAll(false)}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-extrabold inline-flex items-center gap-1.5 self-start lg:self-center shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Status</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {banner && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-700 text-xs text-emerald-200 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>{banner}</span>
        </div>
      )}

      {/* Hybrid Transport Priority & Windows Bluetooth RFCOMM Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="p-3 rounded-2xl bg-slate-950/75 border border-sky-800/50 space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-sky-300">
            <span className="inline-flex items-center gap-1.5">
              <Wifi className="w-3.5 h-3.5" /> 1. Wi-Fi / LAN (Preferred)
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30">
              {lanIps.length > 0 ? 'Detected' : 'Manual'}
            </span>
          </div>
          <div className="text-[10px] text-slate-400 font-mono truncate">
            {transportStatus?.recommended_wifi_base || 'http://<laptop-ipv4>:8000/'}
          </div>
          <div className="text-[10px] text-amber-300/90">
            Installed v0.6.0 APK blocks <code>http://</code> LAN IPs; use HTTPS or rebuild APK for cleartext LAN.
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-slate-950/75 border border-amber-800/50 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-amber-300">
            <span className="inline-flex items-center gap-1.5">
              <Usb className="w-3.5 h-3.5" /> 2. USB / ADB Reverse (Fallback)
            </span>
            <span className={`text-[10px] px-1.5 py-0.5 rounded border ${usbBadge.cls}`}>
              {usbBadge.label}
            </span>
          </div>
          <div className="text-[10px] text-slate-400 font-mono">
            {transportStatus?.usb_base || DEFAULT_API_BASE}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
            <span className="truncate">
              {usbStatus?.device_model
                ? `${usbStatus.device_model} · ${usbStatus.reverse_active ? 'Tunnel OK' : usbStatus.state}`
                : 'Phone USB cable (not watch cable) + USB debugging.'}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={usbBusy}
                onClick={() => handleCheckUsbStatus()}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold disabled:opacity-40"
              >
                {usbBusy ? '...' : 'Check'}
              </button>
              <button
                type="button"
                disabled={usbBusy}
                onClick={handleEnableUsbTunnel}
                className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-bold disabled:opacity-40"
              >
                {usbBusy ? '...' : 'Enable Tunnel'}
              </button>
            </div>
          </div>
          {usbStatus?.message && (
            <div
              className={`text-[10px] leading-snug ${
                usbStatus.ready ? 'text-emerald-300/90' : 'text-amber-300/90'
              }`}
            >
              {usbStatus.message}
            </div>
          )}
        </div>

        <div className="p-3 rounded-2xl bg-slate-950/75 border border-indigo-800/50 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-indigo-300">
            <span className="inline-flex items-center gap-1.5">
              <Bluetooth className="w-3.5 h-3.5" /> 3. Bluetooth RFCOMM (Optional)
            </span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded border ${
                btReceiver?.running
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              {btReceiver?.running ? `Ch ${btReceiver.channel}` : btReceiver?.supported ? 'Stopped' : 'Unavailable'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
            <span className="truncate">
              Android→Windows receiver (separate from watch BLE). Frames: {btReceiver?.frames_ok ?? 0}
            </span>
            <button
              type="button"
              disabled={btBusy || btReceiver?.supported === false}
              onClick={handleToggleBluetooth}
              className="px-2 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-indigo-200 font-bold shrink-0 disabled:opacity-40"
            >
              {btBusy ? '...' : btReceiver?.running ? 'Stop' : 'Start'}
            </button>
          </div>
              <div className="text-[10px] text-amber-300/90">Sending over RFCOMM requires APK rebuild.</div>
        </div>
      </div>

      {/* Dedicated Windows BLE GATT Health Receiver Panel */}
      <div className="p-4 rounded-2xl bg-slate-950/80 border border-cyan-800/60 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-cyan-300">
                <Bluetooth className="w-4 h-4" />
                BLE GATT Health Receiver (Android → Laptop Direct)
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                  bleReceiver?.state === 'advertising'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : bleReceiver?.state === 'reconnecting' || bleReceiver?.state === 'starting'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : bleReceiver?.state === 'radio_off' || bleReceiver?.state === 'error'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {bleReceiver?.state || 'stopped'}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900 border border-slate-700 text-slate-300">
                Protocol v{bleReceiver?.protocol_version || 1}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              No internet or Wi-Fi required. Adapter:{' '}
              <strong className="text-slate-200">
                {bleReceiver?.adapter_available
                  ? `${bleReceiver.peripheral_role_supported ? 'BLE GATT Server Ready' : 'No Peripheral Role'} · Radio ${String(bleReceiver.radio_state || 'unknown').toUpperCase()}`
                  : 'Unavailable'}
              </strong>
              {bleReceiver?.adapter_address_masked ? ` (${bleReceiver.adapter_address_masked})` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowBleUuids((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200"
            >
              {showBleUuids ? 'Hide UUIDs' : 'Show UUIDs'}
            </button>
            <button
              type="button"
              disabled={bleGattBusy || (!bleReceiver?.running && bleReceiver?.supported === false)}
              onClick={handleToggleBleGatt}
              className={`px-3 py-1.5 rounded-lg border text-[11px] font-extrabold disabled:opacity-40 ${
                bleReceiver?.running
                  ? 'bg-rose-950/70 hover:bg-rose-900 border-rose-700 text-rose-200'
                  : 'bg-cyan-500/20 hover:bg-cyan-500/30 border-cyan-500/50 text-cyan-200'
              }`}
            >
              {bleGattBusy ? 'Working...' : bleReceiver?.running ? 'Stop Receiver' : 'Start Receiver'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px]">
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <div className="text-[10px] text-slate-400 font-semibold">Connected Device</div>
            <div className="font-bold text-white truncate mt-0.5">
              {bleReceiver?.connected_device_count > 0
                ? `${bleReceiver.connected_device_count} connected`
                : bleReceiver?.connected_account_device_label || 'None'}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <div className="text-[10px] text-slate-400 font-semibold">Last BLE Sync</div>
            <div className="font-bold text-slate-200 truncate mt-0.5">
              {bleReceiver?.last_successful_sync_at
                ? formatDateTime(bleReceiver.last_successful_sync_at)
                : bleReceiver?.last_sync_at
                ? formatDateTime(bleReceiver.last_sync_at)
                : 'Never'}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <div className="text-[10px] text-slate-400 font-semibold">Total Records</div>
            <div className="font-extrabold text-emerald-300 mt-0.5">
              {bleReceiver?.total_received_records ?? syncStatus?.transport_counts?.ble_gatt ?? 0}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <div className="text-[10px] text-slate-400 font-semibold">Pending</div>
            <div className="font-bold text-amber-300 mt-0.5">
              {bleReceiver?.pending_transfers ?? 0} tx / {bleReceiver?.pending_chunks ?? 0} ch
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <div className="text-[10px] text-slate-400 font-semibold">Transfer Errors</div>
            <div className="font-bold text-rose-300 mt-0.5">
              {(bleReceiver?.user_transfer_error_count ?? 0) > 0
                ? bleReceiver.user_transfer_error_count
                : bleReceiver?.transfers_failed ?? 0}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            <div className="text-[10px] text-slate-400 font-semibold">Reconnect</div>
            <div className="font-bold text-cyan-300 capitalize truncate mt-0.5">
              {String(bleReceiver?.reconnect_status || 'idle').replaceAll('_', ' ')}
              {(bleReceiver?.reconnect_attempts ?? 0) > 0 ? ` (${bleReceiver.reconnect_attempts})` : ''}
            </div>
          </div>
        </div>

        {(bleReceiver?.adapter_reason || bleReceiver?.last_error) && (
          <div className="text-[10px] px-2.5 py-1.5 rounded-lg bg-amber-950/45 border border-amber-700/60 text-amber-200">
            {bleReceiver.last_error || bleReceiver.adapter_reason}
          </div>
        )}

        {showBleUuids && bleReceiver?.service_uuid && (
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-1.5 text-[10px] font-mono text-slate-300">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">Service: <strong className="text-cyan-300">{bleReceiver.service_uuid}</strong></span>
              <button type="button" onClick={() => copyText(bleReceiver.service_uuid, 'BLE service UUID')} className="text-cyan-400 hover:underline shrink-0">Copy</button>
            </div>
            {bleReceiver.characteristics && Object.entries(bleReceiver.characteristics).map(([k, val]) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="truncate">{k}: <span className="text-slate-100">{val}</span></span>
                <button type="button" onClick={() => copyText(val, `${k} UUID`)} className="text-cyan-400 hover:underline shrink-0">Copy</button>
              </div>
            ))}
            <div className="text-slate-400 font-sans pt-1">
              Standalone command: <code>run_ble_receiver.bat</code> (or <code>python -m app.services.ble_gatt_server</code>).
            </div>
          </div>
        )}

        {bleGattTransfers.length > 0 && (
          <div className="overflow-x-auto pt-1">
            <div className="text-[11px] font-bold text-slate-300 mb-1.5">Recent BLE GATT Transfers</div>
            <table className="w-full text-[10px] text-left">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-1 pr-2">Time</th>
                  <th className="py-1 pr-2">TX</th>
                  <th className="py-1 pr-2">Type</th>
                  <th className="py-1 pr-2">Chunks</th>
                  <th className="py-1 pr-2">Status</th>
                  <th className="py-1 pr-2">Acc / Dup / Rej</th>
                  <th className="py-1">Code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {bleGattTransfers.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-1 pr-2 whitespace-nowrap">{formatDateTime(tx.created_at)}</td>
                    <td className="py-1 pr-2 font-mono">#{tx.transfer_id}</td>
                    <td className="py-1 pr-2">{tx.msg_type || '-'}</td>
                    <td className="py-1 pr-2">{tx.received_chunks}/{tx.total_chunks}</td>
                    <td className="py-1 pr-2 uppercase font-bold">
                      <span className={tx.status === 'completed' ? 'text-emerald-300' : tx.status === 'partial' ? 'text-amber-300' : 'text-rose-300'}>
                        {tx.status}
                      </span>
                    </td>
                    <td className="py-1 pr-2">{tx.accepted_count} / {tx.duplicate_count} / {tx.rejected_count}</td>
                    <td className="py-1 font-mono text-slate-300" title={tx.error_summary || ''}>{tx.error_code}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Main Split: QR Generator + Status / Connections */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: QR Code Pairing Panel */}
        <div className="xl:col-span-5 bg-slate-950/70 border border-slate-800 rounded-2xl p-4 space-y-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Backend API Base URL (QR <code>api_base</code>)
            </label>
            <input
              type="text"
              value={apiBase}
              onChange={(e) => setApiBase(e.target.value)}
              placeholder="http://127.0.0.1:8000/"
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-500"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {lanIps.map((ip) => {
                const lanUrl = `http://${ip}:8000/`;
                return (
                  <button
                    key={ip}
                    type="button"
                    onClick={() => setApiBase(lanUrl)}
                    className="px-2 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-[10px] font-bold text-sky-300 inline-flex items-center gap-1"
                  >
                    <Wifi className="w-3 h-3" />
                    <span>{ip}:8000</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setApiBase(DEFAULT_API_BASE)}
                className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-[10px] font-bold text-amber-300 inline-flex items-center gap-1"
              >
                <Usb className="w-3 h-3" />
                <span>USB 127.0.0.1</span>
              </button>
              <button
                type="button"
                disabled={probeState.checking}
                onClick={() => handleCheckReachability(apiBase)}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-bold text-slate-200 inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Radio className={`w-3 h-3 ${probeState.checking ? 'animate-pulse text-cyan-400' : ''}`} />
                <span>{probeState.checking ? 'Checking...' : 'Check Reachability'}</span>
              </button>
            </div>
            {probeState.result && (
              <div
                className={`text-[10px] px-2.5 py-1.5 rounded-lg border space-y-0.5 ${
                  probeState.result.reachable && (!probeState.result.isLoopback || probeState.result.usbStatus?.ready)
                    ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300'
                    : probeState.result.reachable && probeState.result.isLoopback
                    ? 'bg-amber-950/50 border-amber-700/60 text-amber-200'
                    : 'bg-rose-950/50 border-rose-800/60 text-rose-300'
                }`}
              >
                <div>
                  {probeState.result.reachable
                    ? `Laptop backend reachable (${probeState.result.latencyMs}ms · ${formatTransportLabel(probeState.result.transport)})`
                    : `Unreachable: ${probeState.result.error || 'No response'}`}
                </div>
                {probeState.result.isLoopback && probeState.result.usbStatus && (
                  <div>
                    Phone USB tunnel:{' '}
                    <strong>{probeState.result.usbStatus.ready ? 'Active' : 'Not Ready'}</strong> —{' '}
                    {probeState.result.usbStatus.message}
                  </div>
                )}
              </div>
            )}
            {isLanHttp && (
              <div className="text-[10px] px-2.5 py-1.5 rounded-lg bg-amber-950/50 border border-amber-700/60 text-amber-200">
                Note: The currently installed v0.6.0 APK blocks cleartext <code>http://</code> LAN addresses. For Wi-Fi
                without rebuilding, use HTTPS; otherwise switch to <code>USB 127.0.0.1</code>.
              </div>
            )}
            <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-[11px] text-slate-400 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <Usb className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <div className="font-bold text-slate-200">USB ADB Reverse (Phone → Laptop)</div>
                  <code className="text-[10px] text-cyan-300 break-all">{adbReverseCommand}</code>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => copyText(adbReverseCommand, 'ADB reverse command')}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200"
                >
                  Copy
                </button>
                <button
                  type="button"
                  disabled={usbBusy}
                  onClick={handleEnableUsbTunnel}
                  className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-[10px] font-bold text-amber-200 disabled:opacity-40"
                >
                  {usbBusy ? '...' : 'Run'}
                </button>
              </div>
            </div>
          </div>

          {!qrData ? (
            <button
              type="button"
              onClick={handleGenerateQr}
              disabled={generating}
              className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <QrCode className="w-4 h-4" />
              <span>{generating ? 'Generating Token...' : 'Generate Linking QR Code'}</span>
            </button>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setQrMode('standard')}
                  className={`flex-1 py-1 rounded-lg ${
                    qrMode === 'standard' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Standard QR (v0.6.0 APK)
                </button>
                <button
                  type="button"
                  onClick={() => setQrMode('hybrid')}
                  className={`flex-1 py-1 rounded-lg ${
                    qrMode === 'hybrid' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Hybrid QR (Rebuilt APK)
                </button>
              </div>
              <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-white mx-auto w-fit shadow-lg">
                <QRCodeSVG value={activeQrJson} size={184} level="M" includeMargin />
              </div>

              <div className="flex items-center justify-between text-xs px-1">
                <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold">
                  <Clock className="w-3.5 h-3.5" />
                  Expires in {formatCountdown(remainingSec)}
                </span>
                <span className="text-[10px] font-bold uppercase text-slate-400">One-time use • No JWT</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => copyText(activeQrJson, `${qrMode === 'hybrid' ? 'hybrid ' : ''}QR JSON payload`)}
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 inline-flex items-center justify-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy QR JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleGenerateQr}
                  disabled={generating}
                  className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-xs font-bold text-cyan-300"
                >
                  Regenerate
                </button>
              </div>

              <p className="text-[10px] text-slate-400 leading-relaxed">
                Open the Android app → <strong>Settings → Link Account (Scan QR)</strong> and scan this code (or tap{' '}
                <strong>Paste QR Payload</strong> and paste the copied JSON). Waiting for handshake...
              </p>
            </div>
          )}

          <div className="text-[10px] text-slate-500 flex items-start gap-1.5 pt-1 border-t border-slate-800/80">
            <ShieldAlert className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Security: QR payload contains only <code>{`{"v":1,"api_base","link_token"}`}</code> — never passwords,
              JWTs, or long-lived device tokens.
            </span>
          </div>
        </div>

        {/* Right: Sync Summary, Linked Phones, Registered Watches & History */}
        <div className="xl:col-span-7 space-y-4">
          {/* Sync Status Summary Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800">
              <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                <Smartphone className="w-3 h-3 text-cyan-400" /> Phones
              </div>
              <div className="text-lg font-black text-white mt-0.5">{syncStatus?.active_connections ?? 0}</div>
              <div className="text-[10px] text-slate-500">Active links</div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800">
              <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                <Watch className="w-3 h-3 text-amber-400" /> Watches
              </div>
              <div className="text-lg font-black text-white mt-0.5">{syncStatus?.linked_devices ?? 0}</div>
              <div className="text-[10px] text-slate-500">Registered</div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800">
              <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                <Database className="w-3 h-3 text-emerald-400" /> Records
              </div>
              <div className="text-lg font-black text-emerald-300 mt-0.5">
                {syncStatus?.total_metrics_stored ?? 0}
              </div>
              <div className="text-[10px] text-slate-500">Synced total</div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800">
              <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                <Activity className="w-3 h-3 text-purple-400" /> Status
              </div>
              <div className="text-sm font-black text-white uppercase mt-1">
                {syncStatus?.last_sync_status || 'Waiting'}
              </div>
              <div className="text-[10px] text-slate-500 truncate">
                {syncStatus?.sources?.length ? syncStatus.sources.join(', ') : 'No sources yet'}
              </div>
            </div>
          </div>

          {/* Metric breakdown chips */}
          {syncStatus?.metrics_by_type && Object.keys(syncStatus.metrics_by_type).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(syncStatus.metrics_by_type).map(([mtype, count]) => (
                <span
                  key={mtype}
                  className="px-2.5 py-1 rounded-full bg-slate-950 border border-slate-800 text-[11px] font-bold text-slate-200"
                >
                  {METRIC_LABELS[mtype] || mtype}: <span className="text-cyan-300">{count}</span>
                </span>
              ))}
            </div>
          )}

          {/* Linked Android Phones */}
          <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5">
            <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-cyan-400" />
              <span>Linked Android Connector Phones</span>
            </div>
            {connections.length === 0 ? (
              <p className="text-[11px] text-slate-500">No Android phones linked yet. Generate a QR code to pair.</p>
            ) : (
              <div className="space-y-2">
                {connections.map((conn) => (
                  <div
                    key={conn.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white truncate">{conn.device_label}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            conn.is_active
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {conn.is_active ? 'Active' : 'Revoked'}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {conn.app_version ? `v${conn.app_version}` : 'App'} ·{' '}
                        {conn.os_version ? `Android ${conn.os_version}` : 'Android'} · Linked{' '}
                        {formatDateTime(conn.linked_at)} · Last sync {formatDateTime(conn.last_sync_at)}
                        {conn.last_transport ? ` · via ${formatTransportLabel(conn.last_transport)}` : ''}
                      </div>
                    </div>
                    {conn.is_active && (
                      <button
                        type="button"
                        onClick={() => handleRevokeConnection(conn.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-800 text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Unlink className="w-3 h-3" />
                        <span>Revoke</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Registered Wearable Devices */}
          <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5">
            <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <Watch className="w-3.5 h-3.5 text-amber-400" />
              <span>Registered Wearable Watches</span>
            </div>
            {devices.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No BLE watches registered yet. Health Connect records still sync automatically once the phone is linked.
              </p>
            ) : (
              <div className="space-y-2">
                {devices.map((dev) => (
                  <div
                    key={dev.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white truncate">{dev.device_name}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-cyan-950 text-cyan-300 border border-cyan-800">
                          {dev.connection_method}
                        </span>
                        {dev.battery_level_pct != null && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-300">
                            <Battery className="w-3 h-3" /> {dev.battery_level_pct}%
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {dev.manufacturer || 'Wearable'} · ID: {dev.device_identifier} · Last sync:{' '}
                        {formatDateTime(dev.last_synced_at || dev.last_connected_at)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteDevice(dev.id)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-300"
                      title="Remove device"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Sync History */}
          {syncHistory.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
              <div className="text-xs font-extrabold text-white">Recent Sync Batches</div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] text-left">
                  <thead className="text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-2">Time</th>
                      <th className="py-1.5 pr-2">Transport</th>
                      <th className="py-1.5 pr-2">Status</th>
                      <th className="py-1.5 pr-2">Accepted</th>
                      <th className="py-1.5 pr-2">Dup</th>
                      <th className="py-1.5">Rejected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-slate-200">
                    {syncHistory.map((item) => (
                      <tr key={item.idempotency_key}>
                        <td className="py-1.5 pr-2 whitespace-nowrap">{formatDateTime(item.synced_at)}</td>
                        <td className="py-1.5 pr-2 uppercase text-[10px] font-bold text-cyan-300">
                          {item.transport || 'legacy'}
                        </td>
                        <td className="py-1.5 pr-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              item.status === 'completed'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-1.5 pr-2 text-emerald-300 font-bold">{item.accepted_count}</td>
                        <td className="py-1.5 pr-2 text-slate-400">{item.duplicate_count}</td>
                        <td className="py-1.5 text-rose-300 font-bold" title={item.error_summary || ''}>
                          {item.rejected_count}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
