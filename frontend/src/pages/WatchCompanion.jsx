import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  Watch,
  Bluetooth,
  Send,
  CheckCircle2,
  AlertTriangle,
  Wifi,
  Heart,
  Flame,
  Footprints,
  Link2,
} from 'lucide-react';
import { WebBluetoothHRAdapter } from '../wearables/adapters/WebBluetoothHRAdapter';

const BRANDS = ['Samsung', 'Google', 'Apple', 'Noise', 'boAt', 'Bluetooth LE', 'Other'];

/**
 * Side 2: Watch / Phone Companion Streamer Page (`/watch-companion`)
 * Open this page on your phone browser (connected to your watch via BLE/Companion) or smartwatch browser,
 * enter the 6-character Pair Code shown on your FitTrack Web screen, and stream metrics directly to the laptop.
 */
export const WatchCompanion = () => {
  const [searchParams] = useSearchParams();

  const [pairCode, setPairCode] = useState((searchParams.get('code') || '').toUpperCase());
  const [bridgeToken, setBridgeToken] = useState(searchParams.get('token') || '');
  const [brand, setBrand] = useState('Samsung');
  const [model, setModel] = useState('Galaxy Watch / Companion');
  const [joined, setJoined] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // BLE phone-side live capture state
  const bleAdapterRef = useRef(null);
  const [bleStatus, setBleStatus] = useState('disconnected');
  const [lastSentPacket, setLastSentPacket] = useState(null);

  // Explicit manual reading sync inputs (only sent when user explicitly taps Send Sync Reading)
  const [manualHr, setManualHr] = useState('');
  const [manualCal, setManualCal] = useState('');
  const [manualSteps, setManualSteps] = useState('');
  const [sending, setSending] = useState(false);

  const wsRef = useRef(null);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch (err) {}
      }
      if (bleAdapterRef.current) {
        bleAdapterRef.current.disconnectDevice().catch(() => {});
      }
    };
  }, []);

  const authHeaders = () => {
    const jwt = localStorage.getItem('fittrack_token');
    return jwt ? { Authorization: `Bearer ${jwt}` } : {};
  };

  const openCompanionSocket = (code) => {
    if (typeof WebSocket === 'undefined') return;
    const jwt = localStorage.getItem('fittrack_token') || '';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = new URLSearchParams({ role: 'companion' });
    if (bridgeToken) qs.set('bridge_token', bridgeToken);
    if (jwt) qs.set('token', jwt);

    try {
      const ws = new WebSocket(`${proto}//${window.location.host}/api/wearables/bridge/ws/${encodeURIComponent(code)}?${qs.toString()}`);
      wsRef.current = ws;
    } catch (err) {
      wsRef.current = null;
    }
  };

  const handleJoinLaptopSession = async (e) => {
    e?.preventDefault();
    const cleanCode = pairCode.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMsg('Enter the 6-character Pair Code displayed on your laptop FitTrack Web screen.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    try {
      await axios.post(
        `/api/wearables/bridge/${encodeURIComponent(cleanCode)}/join`,
        {
          bridge_token: bridgeToken || undefined,
          device_brand: brand,
          device_model: model,
          connection_method: 'Watch / Phone Browser Companion Bridge',
        },
        { headers: authHeaders() }
      );
      setJoined(true);
      setStatusMsg(`Paired with laptop session ${cleanCode}! Ready to stream from your watch/phone.`);
      openCompanionSocket(cleanCode);
    } catch (err) {
      setErrorMsg(
        err.response?.data?.detail ||
          'Failed to join session. Check the Pair Code and ensure you opened the full pairing link with token or are logged in.'
      );
    }
  };

  const pushMetricToLaptop = async (payloadObj) => {
    const cleanCode = pairCode.trim().toUpperCase();
    if (!cleanCode) return;
    const timestamp = new Date().toISOString();
    const fullPayload = {
      ...payloadObj,
      bridge_token: bridgeToken || undefined,
      timestamp,
    };
    // Use REST push when available (server relays to WS listeners); only fallback to direct WS if REST fails
    try {
      await axios.post(`/api/wearables/bridge/${encodeURIComponent(cleanCode)}/push`, fullPayload, {
        headers: authHeaders(),
      });
    } catch (err) {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'metric', payload: fullPayload }));
      } else {
        throw err;
      }
    }
    setLastSentPacket(fullPayload);
  };

  const handleStartPhoneBle = async () => {
    setErrorMsg('');
    try {
      const adapter = new WebBluetoothHRAdapter();
      bleAdapterRef.current = adapter;
      const avail = await adapter.checkAvailability();
      if (!avail.available) {
        setErrorMsg(avail.reason);
        return;
      }
      adapter.subscribeToMetrics((evt) => {
        if (evt.type === 'status') {
          setBleStatus(evt.payload.status);
        } else if (evt.type === 'metric') {
          const m = evt.payload.metrics;
          pushMetricToLaptop({
            heart_rate_bpm: m.heart_rate_bpm,
            active_calories_kcal: m.active_calories_kcal,
            steps: m.steps,
            source: 'companion_phone_ble',
            measurement_kind: 'measured',
          }).catch(() => {});
        }
      });
      const devices = await adapter.scanDevices();
      if (devices.length > 0) {
        await adapter.connectDevice(devices[0]);
        await adapter.startWorkoutMonitoring({ sessionId: `bridge-${pairCode}` });
        setBleStatus('monitoring');
        setStatusMsg(`Streaming live BLE Heart Rate from ${devices[0].name} -> Laptop Web!`);
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Phone Web Bluetooth scan failed or cancelled.');
    }
  };

  const handleSendManualSync = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const hr = manualHr !== '' ? Number(manualHr) : null;
    const cal = manualCal !== '' ? Number(manualCal) : null;
    const steps = manualSteps !== '' ? Number(manualSteps) : null;
    if (hr === null && cal === null && steps === null) {
      setErrorMsg('Enter at least one observed metric (Heart Rate BPM, Calories, or Steps).');
      return;
    }
    if (hr !== null && (hr < 30 || hr > 240)) {
      setErrorMsg('Heart Rate BPM must be between 30 and 240.');
      return;
    }
    setSending(true);
    try {
      await pushMetricToLaptop({
        heart_rate_bpm: hr,
        active_calories_kcal: cal,
        steps,
        source: 'companion_manual_sync',
        measurement_kind: 'synchronized',
      });
      setStatusMsg('Synced watch reading to your Laptop FitTrack Web HUD!');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to sync reading.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8 flex items-center justify-center">
      <div className="max-w-lg w-full glass-card rounded-3xl p-6 border border-slate-800 space-y-5 bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/30">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-cyan-300 bg-cyan-950/80 px-3 py-1 rounded-full border border-cyan-800/70">
            <Watch className="w-3.5 h-3.5 text-amber-400" />
            Watch / Phone Companion Side
          </div>
          <h1 className="text-xl font-black text-white">Link Wearable to FitTrack Web</h1>
          <p className="text-xs text-slate-400">
            Side 2 of Two-Side Connection: enter the Pair Code from your laptop&apos;s Smartwatches page, then stream
            via Bluetooth LE on this device or push an observed watch reading.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-700 text-xs text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* Step A: Enter Pair Code & Device Info */}
        <form onSubmit={handleJoinLaptopSession} className="space-y-3 bg-slate-950/60 p-4 rounded-2xl border border-slate-800">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Pair Code</label>
              <input
                type="text"
                value={pairCode}
                onChange={(e) => setPairCode(e.target.value.toUpperCase())}
                placeholder="e.g. K8M4P2"
                maxLength={10}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm font-black tracking-widest text-cyan-300 uppercase"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Watch Brand</label>
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-semibold"
              >
                {BRANDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Watch Model</label>
            <input
              type="text"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. Galaxy Watch 6 / Apple Watch / boAt Wave"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>

          {!bridgeToken && (
            <div>
              <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                Scoped Bridge Token (auto-filled from pairing link)
              </label>
              <input
                type="text"
                value={bridgeToken}
                onChange={(e) => setBridgeToken(e.target.value)}
                placeholder="Optional if logged in on this browser"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300"
              />
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2"
          >
            <Link2 className="w-4 h-4" />
            <span>{joined ? 'Re-Sync Laptop Connection' : 'Join Laptop Session'}</span>
          </button>
        </form>

        {/* Step B: Stream Live via Phone BLE OR Sync Observed Watch Metric */}
        {joined && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold text-white">
                <span className="flex items-center gap-1.5">
                  <Bluetooth className="w-4 h-4 text-cyan-400" />
                  Phone-to-Watch BLE Stream
                </span>
                <span className="text-[10px] uppercase text-cyan-300">{bleStatus}</span>
              </div>
              <p className="text-[11px] text-slate-400">
                Using Chrome on Android: enable HR Broadcast on your watch and tap below to relay live BPM straight to your laptop.
              </p>
              <button
                type="button"
                onClick={handleStartPhoneBle}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-cyan-700/60 text-cyan-300 text-xs font-extrabold flex items-center justify-center gap-2"
              >
                <Wifi className="w-4 h-4" />
                <span>Connect BLE Watch &amp; Stream Live</span>
              </button>
            </div>

            <form
              onSubmit={handleSendManualSync}
              className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-3"
            >
              <div className="text-xs font-extrabold text-white">Push Watch Sync Reading (Synchronized)</div>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-[10px] text-slate-400 block">
                  <span className="flex items-center gap-1 mb-1">
                    <Heart className="w-3 h-3 text-rose-400" /> BPM
                  </span>
                  <input
                    type="number"
                    min="30"
                    max="240"
                    value={manualHr}
                    onChange={(e) => setManualHr(e.target.value)}
                    placeholder="128"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  />
                </label>
                <label className="text-[10px] text-slate-400 block">
                  <span className="flex items-center gap-1 mb-1">
                    <Flame className="w-3 h-3 text-amber-400" /> Kcal
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="10000"
                    value={manualCal}
                    onChange={(e) => setManualCal(e.target.value)}
                    placeholder="145"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  />
                </label>
                <label className="text-[10px] text-slate-400 block">
                  <span className="flex items-center gap-1 mb-1">
                    <Footprints className="w-3 h-3 text-emerald-400" /> Steps
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="200000"
                    value={manualSteps}
                    onChange={(e) => setManualSteps(e.target.value)}
                    placeholder="1250"
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={sending}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? 'Sending...' : 'Sync Reading to Laptop HUD'}</span>
              </button>
            </form>

            {lastSentPacket && (
              <div className="text-[11px] text-slate-400 text-center">
                Last streamed: HR {lastSentPacket.heart_rate_bpm ?? 'N/A'} BPM • Cal{' '}
                {lastSentPacket.active_calories_kcal ?? 'N/A'} • Steps {lastSentPacket.steps ?? 'N/A'}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
