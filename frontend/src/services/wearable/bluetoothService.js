/**
 * FitTrack AI - Web Bluetooth (BLE GATT) Service
 * Supports standard Heart Rate Service (0x180D / 0x2A37),
 * Battery Service (0x180F / 0x2A19), and Pulse Oximeter Service (0x1822 / 0x2A5F).
 * Never claims support for proprietary vendor-locked BLE protocols.
 */

export const BLE_SERVICES = {
  HEART_RATE: 0x180d,
  BATTERY: 0x180f,
  PULSE_OXIMETER: 0x1822,
  DEVICE_INFO: 0x180a,
};

export const BLE_CHARACTERISTICS = {
  HEART_RATE_MEASUREMENT: 0x2a37,
  BATTERY_LEVEL: 0x2a19,
  PLX_SPOT_CHECK: 0x2a5e,
  PLX_CONTINUOUS: 0x2a5f,
  MANUFACTURER_NAME: 0x2a29,
};

export function isWebBluetoothSupported() {
  return typeof navigator !== 'undefined' && typeof navigator.bluetooth !== 'undefined';
}

/**
 * Decode IEEE-11073 16-bit SFLOAT used by GATT health characteristics (e.g. Pulse Oximeter 0x2A5F).
 */
export function decodeSfloat16(rawUint16) {
  let mantissa = rawUint16 & 0x0fff;
  if (mantissa >= 0x0800) mantissa -= 0x1000;
  let exponent = (rawUint16 >> 12) & 0x0f;
  if (exponent >= 0x08) exponent -= 0x10;
  return mantissa * Math.pow(10, exponent);
}

/**
 * Parse Bluetooth SIG Heart Rate Measurement characteristic (0x2A37) packet.
 */
export function parseHeartRateMeasurement(dataView) {
  if (!dataView || dataView.byteLength < 2) {
    throw new Error('Invalid Heart Rate Measurement GATT packet (length < 2 bytes).');
  }
  const flags = dataView.getUint8(0);
  const is16BitHr = (flags & 0x01) !== 0;
  const sensorContactSupported = (flags & 0x04) !== 0;
  const sensorContactDetected = (flags & 0x02) !== 0;
  const energyPresent = (flags & 0x08) !== 0;
  const rrPresent = (flags & 0x10) !== 0;

  let offset = 1;
  let bpm;
  if (is16BitHr) {
    if (dataView.byteLength < offset + 2) {
      throw new Error('Truncated 16-bit heart rate measurement packet.');
    }
    bpm = dataView.getUint16(offset, true);
    offset += 2;
  } else {
    bpm = dataView.getUint8(offset);
    offset += 1;
  }

  let energyExpendedKj = null;
  if (energyPresent && dataView.byteLength >= offset + 2) {
    energyExpendedKj = dataView.getUint16(offset, true);
    offset += 2;
  }

  const rrIntervalsMs = [];
  if (rrPresent) {
    while (dataView.byteLength >= offset + 2) {
      const rawRr = dataView.getUint16(offset, true);
      rrIntervalsMs.push(Math.round((rawRr / 1024) * 1000));
      offset += 2;
    }
  }

  return {
    bpm,
    format: is16BitHr ? 'uint16' : 'uint8',
    sensorContactSupported,
    sensorContactDetected,
    energyExpendedKj,
    rrIntervalsMs,
  };
}

/**
 * Parse Bluetooth SIG PLX Spot-Check Measurement (0x2A5E) and Continuous (0x2A5F).
 */
export function parsePlxSpotCheckMeasurement(dataView) {
  if (!dataView || dataView.byteLength < 5) {
    throw new Error('Invalid PLX Spot-Check GATT packet.');
  }
  const spo2Raw = dataView.getUint16(1, true);
  const prRaw = dataView.getUint16(3, true);
  return {
    spo2: Math.round(decodeSfloat16(spo2Raw) * 10) / 10,
    pulseRateBpm: Math.round(decodeSfloat16(prRaw)),
    measurementKind: 'spot_check',
  };
}

/**
 * Parse Bluetooth SIG PLX Continuous Measurement (0x2A5F) when exposed by standard oximeters.
 */
export function parsePlxContinuousMeasurement(dataView) {
  if (!dataView || dataView.byteLength < 5) {
    throw new Error('Invalid Pulse Oximeter GATT packet.');
  }
  const spo2Raw = dataView.getUint16(1, true);
  const prRaw = dataView.getUint16(3, true);
  return {
    spo2: Math.round(decodeSfloat16(spo2Raw) * 10) / 10,
    pulseRateBpm: Math.round(decodeSfloat16(prRaw)),
    measurementKind: 'continuous',
  };
}

export async function requestAndConnectBleDevice({
  onHeartRate,
  onSpo2,
  onBattery,
  onDisconnected,
  useBroadDiscovery = false,
} = {}) {
  if (!isWebBluetoothSupported()) {
    throw new Error(
      'Web Bluetooth API is not supported in this browser. Use Chrome or Edge over HTTPS/localhost, or use Android Health Connect / Apple HealthKit.'
    );
  }

  const options = useBroadDiscovery
    ? {
        acceptAllDevices: true,
        optionalServices: [
          BLE_SERVICES.HEART_RATE,
          BLE_SERVICES.BATTERY,
          BLE_SERVICES.PULSE_OXIMETER,
          BLE_SERVICES.DEVICE_INFO,
        ],
      }
    : {
        filters: [{ services: [BLE_SERVICES.HEART_RATE] }, { services: [BLE_SERVICES.PULSE_OXIMETER] }],
        optionalServices: [BLE_SERVICES.BATTERY, BLE_SERVICES.DEVICE_INFO],
      };

  const device = await navigator.bluetooth.requestDevice(options);
  return connectGattServer(device, { onHeartRate, onSpo2, onBattery, onDisconnected });
}

export async function connectGattServer(
  device,
  { onHeartRate, onSpo2, onBattery, onDisconnected } = {}
) {
  if (!device || !device.gatt) {
    throw new Error('Invalid Bluetooth device handle.');
  }

  const disconnectHandler = () => {
    if (onDisconnected) onDisconnected(device);
  };
  device.addEventListener('gattserverdisconnected', disconnectHandler);

  const server = await device.gatt.connect();
  const discoveredServices = [];
  const supportedMetrics = [];
  let batteryLevel = null;
  let manufacturer = 'BLE Standard Device';

  // Read Device Manufacturer (0x180A / 0x2A29) if available
  try {
    const infoSvc = await server.getPrimaryService(BLE_SERVICES.DEVICE_INFO);
    const mfgChar = await infoSvc.getCharacteristic(BLE_CHARACTERISTICS.MANUFACTURER_NAME);
    const val = await mfgChar.readValue();
    manufacturer = new TextDecoder().decode(val).trim() || manufacturer;
    discoveredServices.push('0x180A (Device Info)');
  } catch {
    // Optional service absent on device
  }

  // Read Battery Level (0x180F / 0x2A19) if available
  try {
    const battSvc = await server.getPrimaryService(BLE_SERVICES.BATTERY);
    const battChar = await battSvc.getCharacteristic(BLE_CHARACTERISTICS.BATTERY_LEVEL);
    const battVal = await battChar.readValue();
    batteryLevel = battVal.getUint8(0);
    discoveredServices.push('0x180F (Battery)');
    if (onBattery) onBattery(batteryLevel);
  } catch {
    // Optional battery service absent
  }

  // Subscribe to Heart Rate Service (0x180D / 0x2A37)
  let hrChar = null;
  try {
    const hrSvc = await server.getPrimaryService(BLE_SERVICES.HEART_RATE);
    hrChar = await hrSvc.getCharacteristic(BLE_CHARACTERISTICS.HEART_RATE_MEASUREMENT);
    hrChar.addEventListener('characteristicvaluechanged', (event) => {
      try {
        const parsed = parseHeartRateMeasurement(event.target.value);
        if (onHeartRate) {
          onHeartRate({
            ...parsed,
            measuredAt: new Date().toISOString(),
            deviceId: device.id,
          });
        }
      } catch (err) {
        console.warn('HR packet parse warning:', err);
      }
    });
    await hrChar.startNotifications();
    discoveredServices.push('0x180D (Heart Rate)');
    supportedMetrics.push('heart_rate');
  } catch {
    // HR GATT service not exposed
  }

  // Subscribe to Pulse Oximeter Service (0x1822 / 0x2A5F or 0x2A5E) if exposed
  try {
    const plxSvc = await server.getPrimaryService(BLE_SERVICES.PULSE_OXIMETER);
    let subscribedAnyPlx = false;

    try {
      const plxContChar = await plxSvc.getCharacteristic(BLE_CHARACTERISTICS.PLX_CONTINUOUS);
      plxContChar.addEventListener('characteristicvaluechanged', (event) => {
        try {
          const parsed = parsePlxContinuousMeasurement(event.target.value);
          if (onSpo2) {
            onSpo2({
              ...parsed,
              measuredAt: new Date().toISOString(),
              deviceId: device.id,
            });
          }
        } catch (err) {
          console.warn('SpO2 continuous packet parse warning:', err);
        }
      });
      await plxContChar.startNotifications();
      subscribedAnyPlx = true;
    } catch {
      // 0x2A5F continuous absent
    }

    try {
      const plxSpotChar = await plxSvc.getCharacteristic(BLE_CHARACTERISTICS.PLX_SPOT_CHECK);
      if (plxSpotChar.properties.notify || plxSpotChar.properties.indicate) {
        plxSpotChar.addEventListener('characteristicvaluechanged', (event) => {
          try {
            const parsed = parsePlxSpotCheckMeasurement(event.target.value);
            if (onSpo2) {
              onSpo2({
                ...parsed,
                measuredAt: new Date().toISOString(),
                deviceId: device.id,
              });
            }
          } catch (err) {
            console.warn('SpO2 spot-check parse warning:', err);
          }
        });
        await plxSpotChar.startNotifications();
        subscribedAnyPlx = true;
      } else if (plxSpotChar.properties.read) {
        const val = await plxSpotChar.readValue();
        const parsed = parsePlxSpotCheckMeasurement(val);
        if (onSpo2) {
          onSpo2({
            ...parsed,
            measuredAt: new Date().toISOString(),
            deviceId: device.id,
          });
        }
        subscribedAnyPlx = true;
      }
    } catch {
      // 0x2A5E spot-check absent
    }

    if (subscribedAnyPlx) {
      discoveredServices.push('0x1822 (Pulse Oximeter)');
      supportedMetrics.push('spo2');
    }
  } catch {
    // PLX GATT service not exposed
  }

  return {
    device,
    server,
    deviceName: device.name || 'BLE Wearable',
    externalDeviceId: device.id,
    manufacturer,
    batteryLevel,
    discoveredServices,
    supportedMetrics,
    disconnect: () => {
      device.removeEventListener('gattserverdisconnected', disconnectHandler);
      if (device.gatt.connected) device.gatt.disconnect();
    },
  };
}

/**
 * Re-attach to previously permitted Chrome Web Bluetooth devices without forcing a re-scan.
 */
export async function getPreviouslyGrantedBleDevices() {
  if (!isWebBluetoothSupported() || typeof navigator.bluetooth.getDevices !== 'function') {
    return [];
  }
  try {
    return await navigator.bluetooth.getDevices();
  } catch {
    return [];
  }
}
