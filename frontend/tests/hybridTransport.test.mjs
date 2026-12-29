import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_USB_API_BASE,
  HybridConnectionManager,
  normalizeBackendUrl,
  probeBackendReachability,
} from '../src/utils/hybridTransport.js';

test('normalizeBackendUrl appends trailing slash and rejects invalid schemes', () => {
  assert.equal(normalizeBackendUrl('http://10.192.23.68:8000'), 'http://10.192.23.68:8000/');
  assert.equal(normalizeBackendUrl('http://127.0.0.1:8000/'), 'http://127.0.0.1:8000/');
  assert.throws(() => normalizeBackendUrl(''));
  assert.throws(() => normalizeBackendUrl('ftp://10.192.23.68:8000'));
  assert.throws(() => normalizeBackendUrl('not-a-url'));
});

test('HybridConnectionManager prefers Wi-Fi, falls back to USB, then optional Bluetooth', async () => {
  const reachability = {
    'http://10.192.23.68:8000/': true,
    'http://127.0.0.1:8000/': true,
  };
  const mgr = new HybridConnectionManager({
    wifiBase: 'http://10.192.23.68:8000/',
    usbBase: DEFAULT_USB_API_BASE,
    bluetoothSupported: true,
    bluetoothRunning: true,
    probeFn: async (url) => ({ reachable: Boolean(reachability[url]), latencyMs: 12, url }),
  });

  // 1. Both available -> Wi-Fi wins
  let state = await mgr.selectBestTransport();
  assert.equal(state.activeTransport, 'wifi');
  assert.equal(state.activeBaseUrl, 'http://10.192.23.68:8000/');

  // 2. Wi-Fi drops -> automatically falls back to USB
  reachability['http://10.192.23.68:8000/'] = false;
  state = await mgr.handleNetworkChange();
  assert.equal(state.activeTransport, 'usb');
  assert.equal(state.activeBaseUrl, 'http://127.0.0.1:8000/');
  assert.equal(state.lastSwitchReason, 'wifi_unavailable_fallback_usb');

  // 3. Both HTTP transports fail -> optional Bluetooth selected when receiver running
  reachability['http://127.0.0.1:8000/'] = false;
  state = await mgr.handleNetworkChange();
  assert.equal(state.activeTransport, 'bluetooth');
  assert.equal(state.lastSwitchReason, 'http_unavailable_optional_bluetooth');

  // 4. Wi-Fi returns -> automatically reconnects to Wi-Fi
  reachability['http://10.192.23.68:8000/'] = true;
  state = await mgr.handleNetworkChange();
  assert.equal(state.activeTransport, 'wifi');
  assert.equal(state.lastSwitchReason, 'wifi_recovered');
  assert.equal(state.history.length, 4);
});

test('HybridConnectionManager supports dynamic Wi-Fi backend address switching and tracks failures', async () => {
  const mgr = new HybridConnectionManager({
    wifiBase: 'http://10.192.23.68:8000/',
    usbBase: DEFAULT_USB_API_BASE,
    bluetoothSupported: true,
    bluetoothRunning: false,
    probeFn: async (url) => ({ reachable: url === 'http://192.168.137.67:8000/', latencyMs: 8, url }),
  });

  // Initial Wi-Fi unreachable, USB unreachable, BT stopped -> no transport & reconnect counter increments
  let state = await mgr.selectBestTransport();
  assert.equal(state.activeTransport, null);
  assert.equal(state.reconnectAttempts, 1);

  // Switch Wi-Fi address dynamically -> connects cleanly and resets reconnect attempts
  state = await mgr.handleNetworkChange({ wifiBase: 'http://192.168.137.67:8000' });
  assert.equal(state.activeTransport, 'wifi');
  assert.equal(state.activeBaseUrl, 'http://192.168.137.67:8000/');
  assert.equal(state.reconnectAttempts, 0);
});

test('probeBackendReachability handles ok response and HTTP/network errors cleanly', async () => {
  const ok = await probeBackendReachability('http://10.192.23.68:8000', {
    fetchImpl: async () => ({ ok: true, json: async () => ({ status: 'ok', transport: 'wifi' }) }),
  });
  assert.equal(ok.reachable, true);
  assert.equal(ok.transport, 'wifi');

  const fail = await probeBackendReachability('http://10.192.23.68:8000', {
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(fail.reachable, false);
  assert.equal(fail.error, 'ECONNREFUSED');
});
