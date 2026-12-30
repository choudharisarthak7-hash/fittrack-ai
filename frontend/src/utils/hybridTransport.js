/**
 * Hybrid Connectivity Manager (Wi-Fi -> USB ADB Reverse -> Optional Bluetooth RFCOMM)
 * Pure ES module so it can be used by React components and unit-tested directly with node --test.
 */

export const TRANSPORT_PRIORITY = ['wifi', 'usb', 'bluetooth'];
export const DEFAULT_USB_API_BASE = 'http://127.0.0.1:8000/';

export const TRANSPORT_LABELS = {
  wifi: 'Wi-Fi / LAN',
  usb: 'USB / ADB Reverse',
  bluetooth: 'Bluetooth RFCOMM',
  ble_gatt: 'BLE GATT',
  http: 'HTTP',
};

export function normalizeBackendUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new Error('Backend URL must not be empty.');
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Enter a valid URL such as http://10.192.23.68:8000/ or http://127.0.0.1:8000/.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Backend URL must start with http:// or https://.');
  }
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

export function formatTransportLabel(method) {
  if (!method) return 'Unknown';
  return TRANSPORT_LABELS[String(method).toLowerCase()] || String(method).toUpperCase();
}

export function buildTransportCandidates({
  wifiBase = null,
  usbBase = DEFAULT_USB_API_BASE,
  bluetoothSupported = false,
  bluetoothRunning = false,
} = {}) {
  let normalizedWifi = null;
  if (wifiBase) {
    try {
      normalizedWifi = normalizeBackendUrl(wifiBase);
    } catch {
      normalizedWifi = null;
    }
  }
  let normalizedUsb = DEFAULT_USB_API_BASE;
  try {
    normalizedUsb = normalizeBackendUrl(usbBase || DEFAULT_USB_API_BASE);
  } catch {
    normalizedUsb = DEFAULT_USB_API_BASE;
  }

  return [
    {
      method: 'wifi',
      priority: 1,
      role: 'preferred',
      label: TRANSPORT_LABELS.wifi,
      apiBase: normalizedWifi,
      configured: Boolean(normalizedWifi),
    },
    {
      method: 'usb',
      priority: 2,
      role: 'fallback',
      label: TRANSPORT_LABELS.usb,
      apiBase: normalizedUsb,
      configured: true,
    },
    {
      method: 'bluetooth',
      priority: 3,
      role: 'optional',
      label: TRANSPORT_LABELS.bluetooth,
      apiBase: null,
      configured: Boolean(bluetoothSupported),
      running: Boolean(bluetoothRunning),
    },
  ];
}

export async function probeBackendReachability(
  baseUrl,
  { fetchImpl = globalThis.fetch, timeoutMs = 2500, transportHint = null } = {}
) {
  let normalized;
  try {
    normalized = normalizeBackendUrl(baseUrl);
  } catch (err) {
    return { reachable: false, latencyMs: null, transport: null, url: baseUrl, error: err.message };
  }
  if (typeof fetchImpl !== 'function') {
    return { reachable: false, latencyMs: null, transport: null, url: normalized, error: 'Fetch API unavailable.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const headers = { Accept: 'application/json' };
    if (transportHint) headers['X-FitTrack-Transport'] = transportHint;
    const res = await fetchImpl(`${normalized}api/v1/transport/ping`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const latencyMs = Date.now() - started;
    if (!res.ok) {
      return {
        reachable: false,
        latencyMs,
        transport: null,
        url: normalized,
        error: `HTTP ${res.status}`,
      };
    }
    const body = await res.json().catch(() => ({}));
    return {
      reachable: body?.status === 'ok',
      latencyMs,
      transport: body?.transport || transportHint || null,
      url: normalized,
      error: body?.status === 'ok' ? null : 'Unexpected ping payload.',
    };
  } catch (err) {
    return {
      reachable: false,
      latencyMs: null,
      transport: null,
      url: normalized,
      error: err?.name === 'AbortError' ? `Timed out after ${timeoutMs}ms` : err?.message || 'Network unreachable',
    };
  } finally {
    clearTimeout(timer);
  }
}

export class HybridConnectionManager {
  constructor({
    wifiBase = null,
    usbBase = DEFAULT_USB_API_BASE,
    bluetoothSupported = false,
    bluetoothRunning = false,
    probeFn = probeBackendReachability,
  } = {}) {
    this.wifiBase = wifiBase ? normalizeBackendUrl(wifiBase) : null;
    this.usbBase = normalizeBackendUrl(usbBase || DEFAULT_USB_API_BASE);
    this.bluetoothSupported = Boolean(bluetoothSupported);
    this.bluetoothRunning = Boolean(bluetoothRunning);
    this.probeFn = probeFn;

    this.activeTransport = null;
    this.activeBaseUrl = null;
    this.lastSwitchReason = 'initialized';
    this.reconnectAttempts = 0;
    this.history = [];
    this.probeResults = {};
  }

  setWifiBaseUrl(rawUrl) {
    this.wifiBase = rawUrl ? normalizeBackendUrl(rawUrl) : null;
    return this.wifiBase;
  }

  setBluetoothStatus({ supported, running }) {
    if (typeof supported === 'boolean') this.bluetoothSupported = supported;
    if (typeof running === 'boolean') this.bluetoothRunning = running;
  }

  _recordTransition(nextTransport, nextUrl, reason) {
    const prev = this.activeTransport;
    this.activeTransport = nextTransport;
    this.activeBaseUrl = nextUrl;
    this.lastSwitchReason = reason;
    if (prev !== nextTransport) {
      this.history.push({
        from: prev || 'none',
        to: nextTransport || 'none',
        reason,
        at: new Date().toISOString(),
      });
      if (this.history.length > 20) this.history = this.history.slice(-20);
    }
  }

  /**
   * Probe transports in strict priority order: Wi-Fi -> USB -> optional Bluetooth.
   */
  async selectBestTransport({ reason = 'auto_select' } = {}) {
    this.probeResults = {};

    if (this.wifiBase) {
      const wifiProbe = await this.probeFn(this.wifiBase, { transportHint: 'wifi' });
      this.probeResults.wifi = wifiProbe;
      if (wifiProbe.reachable) {
        this.reconnectAttempts = 0;
        const switchReason = this.activeTransport && this.activeTransport !== 'wifi' ? 'wifi_recovered' : reason;
        this._recordTransition('wifi', this.wifiBase, switchReason);
        return this.getState();
      }
    }

    const usbProbe = await this.probeFn(this.usbBase, { transportHint: 'usb' });
    this.probeResults.usb = usbProbe;
    if (usbProbe.reachable) {
      this.reconnectAttempts = 0;
      const switchReason = this.wifiBase ? 'wifi_unavailable_fallback_usb' : reason;
      this._recordTransition('usb', this.usbBase, switchReason);
      return this.getState();
    }

    if (this.bluetoothSupported && this.bluetoothRunning) {
      this.reconnectAttempts = 0;
      this._recordTransition('bluetooth', null, 'http_unavailable_optional_bluetooth');
      return this.getState();
    }

    this.reconnectAttempts += 1;
    this._recordTransition(null, null, 'no_transport_reachable');
    return this.getState();
  }

  /**
   * Re-evaluate and reconnect safely when Wi-Fi/USB/Bluetooth availability changes.
   */
  async handleNetworkChange({ wifiBase = undefined, bluetoothSupported, bluetoothRunning } = {}) {
    if (wifiBase !== undefined) this.setWifiBaseUrl(wifiBase);
    if (typeof bluetoothSupported === 'boolean' || typeof bluetoothRunning === 'boolean') {
      this.setBluetoothStatus({ supported: bluetoothSupported, running: bluetoothRunning });
    }
    return this.selectBestTransport({ reason: 'network_change' });
  }

  getState() {
    return {
      priorityOrder: [...TRANSPORT_PRIORITY],
      activeTransport: this.activeTransport,
      activeBaseUrl: this.activeBaseUrl,
      wifiBase: this.wifiBase,
      usbBase: this.usbBase,
      bluetoothSupported: this.bluetoothSupported,
      bluetoothRunning: this.bluetoothRunning,
      lastSwitchReason: this.lastSwitchReason,
      reconnectAttempts: this.reconnectAttempts,
      probeResults: { ...this.probeResults },
      candidates: buildTransportCandidates({
        wifiBase: this.wifiBase,
        usbBase: this.usbBase,
        bluetoothSupported: this.bluetoothSupported,
        bluetoothRunning: this.bluetoothRunning,
      }),
      history: [...this.history],
    };
  }
}
