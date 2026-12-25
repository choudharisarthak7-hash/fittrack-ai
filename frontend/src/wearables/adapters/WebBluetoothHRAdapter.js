import { WearableProvider } from '../WearableProvider.js';
import { buildUnifiedMetricPacket } from '../types.js';

export const BLE_HEART_RATE_SERVICE = 0x180d;
export const BLE_HEART_RATE_CHAR = 0x2a37;
export const BLE_BATTERY_SERVICE = 0x180f;

/**
 * Parse official Bluetooth SIG Heart Rate Measurement characteristic (0x2A37) payload.
 */
export function parseBleHeartRateMeasurement(dataView) {
  if (!dataView || dataView.byteLength < 2) {
    return { heart_rate_bpm: null, energy_expended_kcal: null };
  }
  const flags = dataView.getUint8(0);
  const is16BitHr = (flags & 0x01) !== 0;
  let offset = 1;

  let bpm = null;
  if (is16BitHr && dataView.byteLength >= offset + 2) {
    bpm = dataView.getUint16(offset, true);
    offset += 2;
  } else if (dataView.byteLength >= offset + 1) {
    bpm = dataView.getUint8(offset);
    offset += 1;
  }

  let energyKcal = null;
  const hasEnergyExpended = (flags & 0x08) !== 0;
  if (hasEnergyExpended && dataView.byteLength >= offset + 2) {
    const energyKj = dataView.getUint16(offset, true);
    // 1 kcal = 4.184 kJ
    energyKcal = Math.round((energyKj / 4.184) * 10) / 10;
  }

  return { heart_rate_bpm: bpm, energy_expended_kcal: energyKcal };
}

export class WebBluetoothHRAdapter extends WearableProvider {
  constructor() {
    super('web_ble_hr', {
      brand: 'Bluetooth LE',
      model: 'BLE Heart Rate Monitor (0x180D)',
      platform: 'web',
    });
    this._gattDevice = null;
    this._server = null;
    this._hrChar = null;
    this._sessionId = null;
    this._startMs = null;
    this._boundCharHandler = this._onHeartRateChanged.bind(this);
    this._boundDisconnectHandler = this._onUnexpectedDisconnect.bind(this);
    this._reconnectAttempts = 0;
  }

  async checkAvailability() {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    if (!nav || !nav.bluetooth) {
      return {
        available: false,
        platform: 'web',
        reason:
          'Web Bluetooth API is unavailable in this browser. Use Google Chrome, Microsoft Edge, or Chrome on Android over HTTPS/localhost.',
      };
    }
    return {
      available: true,
      platform: 'web',
      reason: 'Web Bluetooth GATT Heart Rate Service (0x180D) ready.',
    };
  }

  async requestPermissions() {
    const avail = await this.checkAvailability();
    if (!avail.available) {
      return { granted: false, reason: avail.reason, scopes: [] };
    }
    return {
      granted: true,
      reason: 'Bluetooth device chooser permission is requested per device when scanning.',
      scopes: ['bluetooth:heart_rate'],
    };
  }

  async scanDevices() {
    const avail = await this.checkAvailability();
    if (!avail.available) {
      throw new Error(avail.reason);
    }
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [BLE_HEART_RATE_SERVICE] }],
      optionalServices: [BLE_BATTERY_SERVICE],
    });
    return [
      {
        id: device.id,
        name: device.name || 'BLE Heart Rate Monitor',
        brand: this._inferBrand(device.name),
        model: device.name || 'BLE HR Sensor',
        platform: 'web',
        connection_method: 'Bluetooth LE Heart Rate Service (0x180D)',
        _rawDevice: device,
      },
    ];
  }

  _inferBrand(name = '') {
    const low = name.toLowerCase();
    if (low.includes('samsung') || low.includes('galaxy')) return 'Samsung';
    if (low.includes('pixel')) return 'Google';
    if (low.includes('noise')) return 'Noise';
    if (low.includes('boat')) return 'boAt';
    if (low.includes('polar') || low.includes('garmin') || low.includes('wahoo')) return name.split(' ')[0];
    return 'Bluetooth LE';
  }

  async connectDevice(deviceEntry) {
    const raw = deviceEntry?._rawDevice;
    if (!raw || !raw.gatt) {
      throw new Error('No Bluetooth GATT device handle provided.');
    }
    this._status = 'connecting';
    this._emitStatus();

    raw.removeEventListener('gattserverdisconnected', this._boundDisconnectHandler);
    raw.addEventListener('gattserverdisconnected', this._boundDisconnectHandler);

    const server = await raw.gatt.connect();
    const service = await server.getPrimaryService(BLE_HEART_RATE_SERVICE);
    const characteristic = await service.getCharacteristic(BLE_HEART_RATE_CHAR);

    this._gattDevice = raw;
    this._server = server;
    this._hrChar = characteristic;
    this._reconnectAttempts = 0;

    this._connectedDevice = {
      id: raw.id,
      brand: deviceEntry.brand || this._inferBrand(raw.name),
      model: deviceEntry.model || raw.name || 'BLE Heart Rate Monitor',
      platform: 'web',
      connection_method: 'Bluetooth LE (0x180D / 0x2A37)',
      connection_status: 'connected',
    };
    this._status = 'connected';
    this._emitStatus();
    return this._connectedDevice;
  }

  async disconnectDevice() {
    await this.stopWorkoutMonitoring();
    if (this._gattDevice) {
      this._gattDevice.removeEventListener('gattserverdisconnected', this._boundDisconnectHandler);
      if (this._gattDevice.gatt?.connected) {
        this._gattDevice.gatt.disconnect();
      }
    }
    this._gattDevice = null;
    this._server = null;
    this._hrChar = null;
    return super.disconnectDevice();
  }

  async startWorkoutMonitoring(sessionContext = {}) {
    if (!this._hrChar) {
      throw new Error('Connect a compatible BLE heart-rate monitor before starting workout monitoring.');
    }
    this._sessionId = sessionContext.sessionId || null;
    this._startMs = Date.now();
    this._hrChar.removeEventListener('characteristicvaluechanged', this._boundCharHandler);
    this._hrChar.addEventListener('characteristicvaluechanged', this._boundCharHandler);
    await this._hrChar.startNotifications();
    this._status = 'monitoring';
    this._emitStatus();
    return { status: 'monitoring' };
  }

  async stopWorkoutMonitoring() {
    if (this._hrChar) {
      try {
        this._hrChar.removeEventListener('characteristicvaluechanged', this._boundCharHandler);
        if (this._gattDevice?.gatt?.connected) {
          await this._hrChar.stopNotifications();
        }
      } catch (err) {
        // Ignore stopNotifications errors if device already disconnected
      }
    }
    return super.stopWorkoutMonitoring();
  }

  _onHeartRateChanged(event) {
    if (this._status !== 'monitoring') return;
    const view = event?.target?.value;
    const parsed = parseBleHeartRateMeasurement(view);
    const elapsedSec = this._startMs ? Math.round((Date.now() - this._startMs) / 1000) : null;

    const packet = buildUnifiedMetricPacket({
      sessionId: this._sessionId,
      device: { ...this._connectedDevice, connection_status: 'connected' },
      rawMetrics: {
        heart_rate_bpm: parsed.heart_rate_bpm,
        active_calories_kcal: parsed.energy_expended_kcal,
        total_calories_kcal: null,
        steps: null,
        workout_duration_sec: elapsedSec,
      },
      source: 'ble_heart_rate_service',
      measurementKinds: {
        heart_rate_bpm: 'measured',
        active_calories_kcal: parsed.energy_expended_kcal !== null ? 'measured' : 'unavailable',
      },
    });
    this._emitMetric(packet);
  }

  async _onUnexpectedDisconnect() {
    const wasMonitoring = this._status === 'monitoring';
    this._status = 'disconnected';
    if (this._connectedDevice) {
      this._connectedDevice = { ...this._connectedDevice, connection_status: 'disconnected' };
    }
    this._emitStatus({ reason: 'bluetooth_link_lost' });

    if (this._gattDevice?.gatt && this._reconnectAttempts < 3) {
      this._reconnectAttempts += 1;
      setTimeout(async () => {
        try {
          await this.connectDevice({
            ...this._connectedDevice,
            _rawDevice: this._gattDevice,
          });
          if (wasMonitoring) {
            await this.startWorkoutMonitoring({ sessionId: this._sessionId });
          }
        } catch (err) {
          this._status = 'disconnected';
          this._emitStatus({ reason: 'reconnect_failed' });
        }
      }, 1500 * this._reconnectAttempts);
    }
  }

  getCapabilities() {
    return {
      provider_id: this.id,
      live_heart_rate: true,
      calories: false, // optional from 0x2A37 Energy Expended only
      steps: false,
      historical_sync: false,
      battery_level: true,
    };
  }
}
