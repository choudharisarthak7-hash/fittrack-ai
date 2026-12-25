import { parseBleHeartRateMeasurement } from './adapters/WebBluetoothHRAdapter.js';

export const UUID_HEART_RATE_SERVICE = 0x180d;
export const UUID_HEART_RATE_MEASUREMENT = 0x2a37;
export const UUID_BATTERY_SERVICE = 0x180f;
export const UUID_BATTERY_LEVEL = 0x2a19;
export const UUID_DEVICE_INFO_SERVICE = 0x180a;
export const UUID_MANUFACTURER_NAME = 0x2a29;
export const UUID_MODEL_NUMBER = 0x2a24;

const KNOWN_SERVICE_NAMES = {
  '0000180d-0000-1000-8000-00805f9b34fb': '0x180D — Heart Rate Service (Standard SIG)',
  '0000180f-0000-1000-8000-00805f9b34fb': '0x180F — Battery Service (Standard SIG)',
  '0000180a-0000-1000-8000-00805f9b34fb': '0x180A — Device Information Service (Standard SIG)',
  '00001800-0000-1000-8000-00805f9b34fb': '0x1800 — Generic Access',
  '00001801-0000-1000-8000-00805f9b34fb': '0x1801 — Generic Attribute',
};

export function describeServiceUuid(uuid = '') {
  const low = String(uuid).toLowerCase();
  return KNOWN_SERVICE_NAMES[low] || low;
}

function decodeUtf8(dataView) {
  if (!dataView) return null;
  try {
    return new TextDecoder('utf-8').decode(dataView.buffer).replace(/\0/g, '').trim();
  } catch (err) {
    return null;
  }
}

export async function checkWebBluetoothEnvironment() {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const supported = Boolean(nav && nav.bluetooth && typeof nav.bluetooth.requestDevice === 'function');
  if (!supported) {
    return {
      browser_supported: false,
      bluetooth_available: false,
      reason: 'navigator.bluetooth is not supported in this browser (use Chrome or Edge on Windows/Android over HTTPS or localhost).',
    };
  }

  let available = false;
  let availabilityError = null;
  try {
    if (typeof nav.bluetooth.getAvailability === 'function') {
      available = Boolean(await nav.bluetooth.getAvailability());
    } else {
      available = true;
    }
  } catch (err) {
    availabilityError = err?.message || 'Unable to query Bluetooth adapter availability.';
  }

  return {
    browser_supported: true,
    bluetooth_available: available,
    reason: availabilityError || (available ? 'Web Bluetooth API and Bluetooth adapter detected.' : 'No active Bluetooth adapter reported by OS/browser.'),
  };
}

/**
 * Pure diagnostic controller — never simulates heart rate or battery values,
 * never claims connection or HR support unless GATT & 0x2A37 notifications genuinely succeed.
 */
export class BleWatchDiagnosticSession {
  constructor(onStateChange) {
    this._onStateChange = typeof onStateChange === 'function' ? onStateChange : () => {};
    this._device = null;
    this._hrChar = null;
    this._boundHrHandler = this._handleHrNotification.bind(this);
    this._boundDisconnectHandler = this._handleGattDisconnected.bind(this);
    this.state = this._initialState();
  }

  _initialState() {
    return {
      browser_supported: null,
      bluetooth_available: null,
      environment_reason: '',
      discovery_mode: 'accept_all', // 'heart_rate_service' | 'accept_all'
      connection_status: 'disconnected', // disconnected | requesting_device | connecting_gatt | connected_probing | connected_no_hr | streaming_hr | permission_denied | error
      device_id: null,
      device_name: null,
      manufacturer_name: null,
      model_number: null,
      gatt_connected: false,
      available_services: [],
      heart_rate_service_found: false,
      heart_rate_characteristic_found: false,
      hr_notifications_received: false,
      heart_rate_bpm: null,
      heart_rate_timestamp: null,
      hr_notification_count: 0,
      battery_service_found: false,
      battery_level_pct: null,
      error_message: null,
      logs: [],
    };
  }

  _log(level, message) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      level,
      message,
    };
    this.state = {
      ...this.state,
      logs: [entry, ...this.state.logs].slice(0, 100),
    };
    this._emit();
  }

  _patch(updates) {
    this.state = { ...this.state, ...updates };
    this._emit();
  }

  _emit() {
    this._onStateChange({ ...this.state });
  }

  async inspectEnvironment() {
    const env = await checkWebBluetoothEnvironment();
    this._patch({
      browser_supported: env.browser_supported,
      bluetooth_available: env.bluetooth_available,
      environment_reason: env.reason,
    });
    this._log(env.browser_supported && env.bluetooth_available ? 'INFO' : 'WARNING', env.reason);
    return env;
  }

  async connectAndDiagnose(mode = 'accept_all') {
    await this.disconnect(true);
    const env = await this.inspectEnvironment();
    if (!env.browser_supported) {
      this._patch({ connection_status: 'error', error_message: env.reason });
      return this.state;
    }

    this._patch({
      discovery_mode: mode,
      connection_status: 'requesting_device',
      error_message: null,
    });

    const requestOptions =
      mode === 'heart_rate_service'
        ? {
            filters: [{ services: [UUID_HEART_RATE_SERVICE] }],
            optionalServices: [UUID_BATTERY_SERVICE, UUID_DEVICE_INFO_SERVICE],
          }
        : {
            acceptAllDevices: true,
            optionalServices: [UUID_HEART_RATE_SERVICE, UUID_BATTERY_SERVICE, UUID_DEVICE_INFO_SERVICE],
          };

    this._log(
      'INFO',
      mode === 'heart_rate_service'
        ? 'Calling navigator.bluetooth.requestDevice() filtered by Heart Rate Service 0x180D...'
        : 'Calling navigator.bluetooth.requestDevice() with acceptAllDevices: true and optional standard services (0x180D, 0x180F, 0x180A)...'
    );

    let device;
    try {
      device = await navigator.bluetooth.requestDevice(requestOptions);
    } catch (err) {
      const msg = err?.message || 'Bluetooth device request cancelled or denied.';
      const denied = err?.name === 'NotAllowedError' || /cancel|denied|abort/i.test(msg);
      this._patch({
        connection_status: denied ? 'permission_denied' : 'error',
        error_message: msg,
      });
      this._log(denied ? 'WARNING' : 'ERROR', `Device picker failed: ${msg}`);
      return this.state;
    }

    this._device = device;
    device.removeEventListener('gattserverdisconnected', this._boundDisconnectHandler);
    device.addEventListener('gattserverdisconnected', this._boundDisconnectHandler);

    this._patch({
      device_id: device.id,
      device_name: device.name || 'Unnamed BLE Device',
      connection_status: 'connecting_gatt',
    });
    this._log('INFO', `Selected device "${device.name || 'Unnamed BLE Device'}" (${device.id}). Connecting to GATT server...`);

    let server;
    try {
      server = await device.gatt.connect();
    } catch (err) {
      const msg = err?.message || 'Failed to establish GATT connection.';
      this._patch({
        gatt_connected: false,
        connection_status: 'error',
        error_message: msg,
      });
      this._log('ERROR', `GATT connection failed: ${msg}`);
      return this.state;
    }

    this._patch({
      gatt_connected: Boolean(server.connected),
      connection_status: 'connected_probing',
    });
    this._log('SUCCESS', 'GATT connection established. Inspecting authorized services...');

    // Enumerate primary services safely
    const discoveredServices = [];
    try {
      if (typeof server.getPrimaryServices === 'function') {
        const svcs = await server.getPrimaryServices();
        for (const s of svcs) {
          discoveredServices.push(describeServiceUuid(s.uuid));
        }
      }
    } catch (err) {
      this._log('WARNING', `getPrimaryServices() restricted or empty: ${err?.message || 'Security/NotFound'}`);
    }

    // Probe Device Information Service (0x180A)
    let mfg = null;
    let modelNum = null;
    try {
      const infoSvc = await server.getPrimaryService(UUID_DEVICE_INFO_SERVICE);
      if (!discoveredServices.some((x) => x.includes('0x180A'))) {
        discoveredServices.push(describeServiceUuid(infoSvc.uuid));
      }
      try {
        const mChar = await infoSvc.getCharacteristic(UUID_MANUFACTURER_NAME);
        mfg = decodeUtf8(await mChar.readValue());
      } catch (e) {}
      try {
        const modChar = await infoSvc.getCharacteristic(UUID_MODEL_NUMBER);
        modelNum = decodeUtf8(await modChar.readValue());
      } catch (e) {}
      this._log('INFO', `Device Information 0x180A accessible (${mfg || 'Manufacturer N/A'}, ${modelNum || 'Model N/A'}).`);
    } catch (err) {
      this._log('INFO', 'Device Information Service (0x180A) not exposed by device.');
    }

    // Probe Battery Service (0x180F)
    let batteryFound = false;
    let batteryPct = null;
    try {
      const batSvc = await server.getPrimaryService(UUID_BATTERY_SERVICE);
      batteryFound = true;
      if (!discoveredServices.some((x) => x.includes('0x180F'))) {
        discoveredServices.push(describeServiceUuid(batSvc.uuid));
      }
      try {
        const batChar = await batSvc.getCharacteristic(UUID_BATTERY_LEVEL);
        const batVal = await batChar.readValue();
        batteryPct = batVal.getUint8(0);
        this._log('SUCCESS', `Battery Service 0x180F readable: ${batteryPct}%`);
      } catch (err) {
        this._log('WARNING', `Battery Service 0x180F exists, but characteristic 0x2A19 read failed: ${err?.message}`);
      }
    } catch (err) {
      this._log('INFO', 'Battery Service (0x180F) not exposed by device.');
    }

    // Probe Heart Rate Service (0x180D) & Measurement Characteristic (0x2A37)
    let hrServiceFound = false;
    let hrCharFound = false;
    try {
      const hrSvc = await server.getPrimaryService(UUID_HEART_RATE_SERVICE);
      hrServiceFound = true;
      if (!discoveredServices.some((x) => x.includes('0x180D'))) {
        discoveredServices.push(describeServiceUuid(hrSvc.uuid));
      }
      this._log('SUCCESS', 'Standard Heart Rate Service (0x180D) found!');

      const hrChar = await hrSvc.getCharacteristic(UUID_HEART_RATE_MEASUREMENT);
      hrCharFound = true;
      this._hrChar = hrChar;
      this._log('SUCCESS', 'Heart Rate Measurement Characteristic (0x2A37) found! Subscribing to notifications...');

      hrChar.removeEventListener('characteristicvaluechanged', this._boundHrHandler);
      hrChar.addEventListener('characteristicvaluechanged', this._boundHrHandler);
      await hrChar.startNotifications();
      this._log('INFO', 'Subscribed to 0x2A37 notifications — waiting for real heart-rate packets from watch...');
    } catch (err) {
      this._log(
        'WARNING',
        hrServiceFound
          ? `Heart Rate Service 0x180D found, but characteristic 0x2A37 notification setup failed: ${err?.message}`
          : `Standard Heart Rate Service (0x180D) NOT found on this device (${err?.message || 'NotFoundError'}).`
      );
    }

    this._patch({
      available_services: discoveredServices,
      manufacturer_name: mfg,
      model_number: modelNum,
      battery_service_found: batteryFound,
      battery_level_pct: batteryPct,
      heart_rate_service_found: hrServiceFound,
      heart_rate_characteristic_found: hrCharFound,
      connection_status: hrCharFound ? 'waiting_for_hr_packet' : 'connected_no_hr',
    });

    return this.state;
  }

  _handleHrNotification(event) {
    const view = event?.target?.value;
    const parsed = parseBleHeartRateMeasurement(view);
    const ts = new Date().toISOString();

    if (parsed.heart_rate_bpm === null || parsed.heart_rate_bpm < 30 || parsed.heart_rate_bpm > 240) {
      this._log('WARNING', `Received invalid/empty 0x2A37 packet at ${ts} (decoded BPM: ${parsed.heart_rate_bpm}).`);
      return;
    }

    const nextCount = this.state.hr_notification_count + 1;
    this._patch({
      hr_notifications_received: true,
      heart_rate_bpm: parsed.heart_rate_bpm,
      heart_rate_timestamp: ts,
      hr_notification_count: nextCount,
      connection_status: 'streaming_hr',
    });
    this._log('SUCCESS', `Live HR Notification #${nextCount}: ${parsed.heart_rate_bpm} BPM at ${ts}`);
  }

  _handleGattDisconnected() {
    this._patch({
      gatt_connected: false,
      connection_status: 'disconnected',
    });
    this._log('WARNING', 'GATT server disconnected by watch or Bluetooth link loss.');
  }

  async disconnect(silent = false) {
    if (this._hrChar) {
      try {
        this._hrChar.removeEventListener('characteristicvaluechanged', this._boundHrHandler);
        if (this._device?.gatt?.connected) {
          await this._hrChar.stopNotifications();
        }
      } catch (err) {}
      this._hrChar = null;
    }
    if (this._device) {
      this._device.removeEventListener('gattserverdisconnected', this._boundDisconnectHandler);
      if (this._device.gatt?.connected) {
        this._device.gatt.disconnect();
      }
      this._device = null;
    }
    if (!silent) {
      this._patch({
        gatt_connected: false,
        connection_status: 'disconnected',
      });
      this._log('INFO', 'Disconnected from Bluetooth device.');
    } else {
      this.state = {
        ...this._initialState(),
        logs: this.state.logs,
      };
      this._emit();
    }
  }

  buildDiagnosticReport() {
    const s = this.state;
    const pickedDevice = Boolean(s.device_id);
    return {
      '1_browser_supports_web_bluetooth': s.browser_supported ? 'YES (navigator.bluetooth present)' : 'NO',
      '2_device_discoverable': pickedDevice
        ? `YES — "${s.device_name}" selected in Bluetooth picker`
        : 'NOT CONFIRMED (no device selected or picker cancelled)',
      '3_gatt_connection_succeeded': s.gatt_connected
        ? 'YES'
        : pickedDevice
        ? 'NO / DISCONNECTED'
        : 'NOT TESTED',
      '4_standard_heart_rate_service_0x180d': s.heart_rate_service_found ? 'YES (0x180D exposed)' : 'NO / NOT EXPOSED',
      '5_actual_hr_notifications_0x2a37': s.hr_notifications_received
        ? `YES (${s.hr_notification_count} packets; latest ${s.heart_rate_bpm} BPM)`
        : 'NO (no valid 0x2A37 heart-rate notifications received)',
      '6_battery_info_0x180f': s.battery_service_found
        ? s.battery_level_pct !== null
          ? `YES (${s.battery_level_pct}%)`
          : 'SERVICE FOUND, LEVEL UNREADABLE'
        : 'NO / NOT EXPOSED',
      '7_additional_integration_required': s.hr_notifications_received
        ? 'None for live HR BPM — this device supports standard BLE 0x180D streaming directly in the browser.'
        : 'Direct browser BLE HR is unsupported on this firmware/mode. Use the Two-Side Watch/Phone Companion Bridge (/watch-companion) via Android Health Connect / boAt Crest or Apple Health.',
    };
  }
}
