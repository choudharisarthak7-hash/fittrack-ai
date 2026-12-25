import axios from 'axios';
import { WearableProvider } from '../WearableProvider.js';
import { buildUnifiedMetricPacket } from '../types.js';

/**
 * WebCompanionBridgeAdapter (Side 1 — Laptop / Desktop FitTrack Web Receiver)
 * Receives real-time authenticated wearable packets pushed from Side 2 (Phone/Watch browser
 * or native companion via /watch-companion) over WebSocket with HTTP /poll fallback.
 */
export class WebCompanionBridgeAdapter extends WearableProvider {
  constructor() {
    super('web_companion_bridge', {
      brand: 'Two-Side Web Bridge',
      model: 'Watch / Phone Companion Bridge',
      platform: 'web',
    });
    this._pairCode = null;
    this._bridgeToken = null;
    this._ws = null;
    this._pollTimer = null;
    this._lastSeq = 0;
    this._sessionId = null;
  }

  async checkAvailability() {
    return {
      available: true,
      platform: 'web',
      reason: 'Two-Side Web Companion Bridge ready (WebSocket + HTTPS sync fallback).',
    };
  }

  async requestPermissions() {
    return {
      granted: true,
      reason: 'Pairing uses an explicit 6-character session code and scoped 15-minute bridge token.',
      scopes: ['bridge:pair', 'bridge:metrics'],
    };
  }

  async createPairSession() {
    const res = await axios.post('/api/wearables/bridge/pair');
    this._pairCode = res.data.pair_code;
    this._bridgeToken = res.data.bridge_token;
    this._lastSeq = 0;
    return res.data;
  }

  async scanDevices() {
    if (!this._pairCode) {
      await this.createPairSession();
    }
    return [
      {
        id: `bridge-${this._pairCode}`,
        brand: 'Companion Bridge',
        model: `Pair Code ${this._pairCode}`,
        platform: 'web',
        connection_method: 'Two-Side Web Companion Bridge',
        pair_code: this._pairCode,
        bridge_token: this._bridgeToken,
      },
    ];
  }

  async connectDevice(device) {
    const pairCode = device?.pair_code || this._pairCode;
    if (!pairCode) {
      throw new Error('Missing pair code for Web Companion Bridge.');
    }
    this._pairCode = pairCode;
    this._connectedDevice = {
      id: `bridge-${pairCode}`,
      brand: device?.brand || 'Companion Watch',
      model: device?.model || `Bridge (${pairCode})`,
      platform: 'web',
      connection_method: 'Two-Side Web Companion Bridge',
      connection_status: 'waiting',
      pair_code: pairCode,
    };
    this._status = 'connecting';
    this._emitStatus({ reason: `Waiting for Watch / Phone side to join code ${pairCode}` });

    this._openWebSocket(pairCode);
    this._startPollFallback(pairCode);
    return this._connectedDevice;
  }

  _openWebSocket(pairCode) {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    const jwt = localStorage.getItem('fittrack_token') || '';
    if (!jwt) return;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/api/wearables/bridge/ws/${encodeURIComponent(
      pairCode
    )}?role=web&token=${encodeURIComponent(jwt)}`;

    try {
      const ws = new WebSocket(wsUrl);
      this._ws = ws;
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          this._handleBridgeMessage(msg);
        } catch (err) {}
      };
      ws.onclose = () => {
        if (this._ws === ws) this._ws = null;
      };
    } catch (err) {
      this._ws = null;
    }
  }

  _startPollFallback(pairCode) {
    if (this._pollTimer) clearInterval(this._pollTimer);
    this._pollTimer = setInterval(async () => {
      try {
        const res = await axios.get(`/api/wearables/bridge/${encodeURIComponent(pairCode)}/poll`, {
          params: { since_seq: this._lastSeq },
        });
        const data = res.data;
        if (data.status === 'closed') {
          await this.disconnectDevice();
          return;
        }
        if (data.companion_connected && this._status === 'connecting') {
          this._connectedDevice = {
            ...this._connectedDevice,
            brand: data.device?.brand || this._connectedDevice.brand,
            model: data.device?.model || this._connectedDevice.model,
            connection_status: 'connected',
          };
          this._status = 'connected';
          this._emitStatus();
        }
        if (data.latest_packet && data.packet_seq > this._lastSeq) {
          this._lastSeq = data.packet_seq;
          this._emitMetricFromBridge(data.latest_packet);
        }
      } catch (err) {
        // Keep waiting until closed or expired
      }
    }, 1800);
  }

  _handleBridgeMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'status') {
      if (msg.status === 'connected' && msg.device) {
        this._connectedDevice = {
          ...this._connectedDevice,
          brand: msg.device.brand || this._connectedDevice.brand,
          model: msg.device.model || this._connectedDevice.model,
          connection_method: msg.device.connection_method || this._connectedDevice.connection_method,
          connection_status: 'connected',
        };
        if (this._status === 'connecting' || this._status === 'disconnected') {
          this._status = 'connected';
        }
        this._emitStatus();
      } else if (msg.status === 'disconnected') {
        this._status = 'disconnected';
        this._emitStatus({ reason: msg.reason || 'companion_disconnected' });
      }
    } else if (msg.type === 'metric' && msg.payload) {
      if (typeof msg.seq === 'number' && msg.seq > this._lastSeq) {
        this._lastSeq = msg.seq;
      }
      this._emitMetricFromBridge(msg.payload);
    }
  }

  _emitMetricFromBridge(raw) {
    // Allow incoming metrics while monitoring (or auto-promote connected bridge on first packet if monitoring started)
    if (this._status === 'connecting' || this._status === 'connected') {
      this._status = 'monitoring';
      this._emitStatus();
    }
    if (this._status !== 'monitoring') return;

    const dev = raw.device || this._connectedDevice;
    const kind = raw.measurement_kind || 'synchronized';
    const packet = buildUnifiedMetricPacket({
      sessionId: this._sessionId,
      device: { ...dev, connection_status: 'connected' },
      rawMetrics: {
        heart_rate_bpm: raw.heart_rate_bpm ?? null,
        active_calories_kcal: raw.active_calories_kcal ?? null,
        total_calories_kcal: raw.total_calories_kcal ?? null,
        steps: raw.steps ?? null,
        workout_duration_sec: raw.workout_duration_sec ?? null,
        timestamp: raw.timestamp,
      },
      source: raw.source || 'web_companion_bridge',
      measurementKinds: {
        heart_rate_bpm: kind,
        active_calories_kcal: kind,
        total_calories_kcal: kind,
        steps: kind,
      },
    });
    this._emitMetric(packet);
  }

  async startWorkoutMonitoring(sessionContext = {}) {
    this._sessionId = sessionContext.sessionId || null;
    this._status = 'monitoring';
    this._emitStatus();
    return { status: 'monitoring' };
  }

  async disconnectDevice() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
    if (this._ws) {
      try {
        this._ws.close();
      } catch (err) {}
      this._ws = null;
    }
    if (this._pairCode) {
      const code = this._pairCode;
      this._pairCode = null;
      this._bridgeToken = null;
      try {
        await axios.delete(`/api/wearables/bridge/${encodeURIComponent(code)}`);
      } catch (err) {}
    }
    return super.disconnectDevice();
  }

  getCapabilities() {
    return {
      provider_id: this.id,
      live_heart_rate: true,
      calories: true,
      steps: true,
      historical_sync: true,
      battery_level: false,
    };
  }
}
