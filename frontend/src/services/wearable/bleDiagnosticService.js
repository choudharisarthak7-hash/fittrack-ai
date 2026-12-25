import {
  BLE_SERVICES,
  BLE_CHARACTERISTICS,
  isWebBluetoothSupported,
  parseHeartRateMeasurement,
  parsePlxSpotCheckMeasurement,
  parsePlxContinuousMeasurement,
} from './bluetoothService.js';

export const MEASUREMENT_AVAILABILITY = {
  SUPPORTED_READ: 'Supported and successfully read',
  SUPPORTED_NOTIFY: 'Supported through notifications',
  SERVICE_FOUND_UNAVAILABLE: 'Service found but measurement unavailable',
  NOT_EXPOSED: 'Not exposed by the device',
  REQUIRES_PROPRIETARY: 'Requires proprietary protocol or vendor application',
};

/**
 * Standard Bluetooth SIG 16-bit GATT service UUIDs queried during diagnostics.
 * Intentionally does NOT invent proprietary boAt/Crest UUIDs.
 */
export const STANDARD_SIG_OPTIONAL_SERVICES = [
  0x1800, // Generic Access
  0x1801, // Generic Attribute
  0x180a, // Device Information
  0x180d, // Heart Rate
  0x180f, // Battery Service
  0x1814, // Running Speed and Cadence
  0x1816, // Cycling Speed and Cadence
  0x181b, // Body Composition
  0x181c, // User Data
  0x181d, // Weight Scale
  0x1822, // Pulse Oximeter
  0x1826, // Fitness Machine
];

const SIG_SERVICE_NAMES = {
  '0x1800': 'Generic Access (SIG)',
  '0x1801': 'Generic Attribute (SIG)',
  '0x180A': 'Device Information (SIG)',
  '0x180D': 'Heart Rate Service (SIG)',
  '0x180F': 'Battery Service (SIG)',
  '0x1814': 'Running Speed and Cadence (SIG)',
  '0x1816': 'Cycling Speed and Cadence (SIG)',
  '0x181B': 'Body Composition (SIG)',
  '0x181C': 'User Data (SIG)',
  '0x181D': 'Weight Scale (SIG)',
  '0x1822': 'Pulse Oximeter Service (SIG)',
  '0x1826': 'Fitness Machine (SIG)',
};

const SIG_CHAR_NAMES = {
  '0x2A00': 'Device Name',
  '0x2A01': 'Appearance',
  '0x2A19': 'Battery Level',
  '0x2A24': 'Model Number String',
  '0x2A25': 'Serial Number String',
  '0x2A26': 'Firmware Revision String',
  '0x2A27': 'Hardware Revision String',
  '0x2A28': 'Software Revision String',
  '0x2A29': 'Manufacturer Name String',
  '0x2A37': 'Heart Rate Measurement',
  '0x2A38': 'Body Sensor Location',
  '0x2A5E': 'PLX Spot-Check Measurement',
  '0x2A5F': 'PLX Continuous Measurement',
};

export function normalizeShortUuid(uuid = '') {
  const lower = String(uuid).toLowerCase().trim();
  const match = lower.match(/^0000([0-9a-f]{4})-0000-1000-8000-00805f9b34fb$/);
  if (match) {
    return `0x${match[1].toUpperCase()}`;
  }
  return lower;
}

export function lookupSigServiceLabel(uuid) {
  const norm = normalizeShortUuid(uuid);
  return SIG_SERVICE_NAMES[norm] || 'Non-standard / Vendor-specific Service (not parsed)';
}

export function lookupSigCharacteristicLabel(uuid) {
  const norm = normalizeShortUuid(uuid);
  return SIG_CHAR_NAMES[norm] || 'Non-standard / Vendor-specific Characteristic';
}

export async function checkBluetoothEnvironment() {
  const webBluetoothSupported = isWebBluetoothSupported();
  const isSecureContext =
    typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false;

  let bluetoothAvailable = null;
  let availabilityError = null;
  if (webBluetoothSupported && typeof navigator.bluetooth.getAvailability === 'function') {
    try {
      bluetoothAvailable = await navigator.bluetooth.getAvailability();
    } catch (err) {
      availabilityError = err?.message || 'getAvailability() check failed';
    }
  }

  return {
    webBluetoothSupported,
    isSecureContext,
    bluetoothAvailable,
    availabilityError,
    origin: typeof window !== 'undefined' ? window.location.origin : 'non-browser',
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'node',
  };
}

export const DIAGNOSTIC_OUTCOMES = {
  A: {
    code: 'A',
    title: 'Standard BLE health services available',
    severity: 'success',
    summary:
      'GATT connection succeeded and at least one verified Bluetooth SIG health service (0x180D Heart Rate or 0x1822 Pulse Oximeter) is exposed cleanly.',
  },
  B: {
    code: 'B',
    title: 'BLE connection available, but no standard health service found',
    severity: 'warning',
    summary:
      'The watch connected over BLE GATT, but neither standard Heart Rate (0x180D / 0x2A37) nor Pulse Oximeter (0x1822 / 0x2A5F) was accessible.',
  },
  C: {
    code: 'C',
    title: 'Device discovered but GATT connection failed',
    severity: 'error',
    summary:
      'The watch appeared in the browser picker, but device.gatt.connect() failed (common when dual-mode Classic BT audio holds the link or OS pairing conflicts exist).',
  },
  D: {
    code: 'D',
    title: 'Device not discovered',
    severity: 'error',
    summary:
      'No matching BLE advertisement was selected or returned by the browser scan.',
  },
  E: {
    code: 'E',
    title: 'Proprietary protocol or vendor application integration appears necessary',
    severity: 'warning',
    summary:
      'The watch requires the vendor companion app (boAt Crest) rather than direct browser Web Bluetooth GATT health telemetry, synced outward via Health Connect / Apple HealthKit.',
  },
};

/**
 * Classify diagnostic result strictly from observed browser & GATT facts.
 */
export function classifyDiagnosticResult({
  deviceDiscovered,
  gattConnected,
  services = [],
  standardHeartRateVerified = false,
  standardSpo2Verified = false,
}) {
  if (!deviceDiscovered) {
    return {
      primary: DIAGNOSTIC_OUTCOMES.D,
      secondary: DIAGNOSTIC_OUTCOMES.E,
    };
  }
  if (!gattConnected) {
    return {
      primary: DIAGNOSTIC_OUTCOMES.C,
      secondary: DIAGNOSTIC_OUTCOMES.E,
    };
  }
  const hasStandardHealth =
    standardHeartRateVerified ||
    standardSpo2Verified ||
    services.some((s) => ['0x180D', '0x1822'].includes(s.shortUuid));

  if (hasStandardHealth) {
    return {
      primary: DIAGNOSTIC_OUTCOMES.A,
      secondary: null,
    };
  }
  return {
    primary: DIAGNOSTIC_OUTCOMES.B,
    secondary: DIAGNOSTIC_OUTCOMES.E,
  };
}

function extractCharacteristicProps(propsObj) {
  return {
    broadcast: Boolean(propsObj?.broadcast),
    read: Boolean(propsObj?.read),
    writeWithoutResponse: Boolean(propsObj?.writeWithoutResponse),
    write: Boolean(propsObj?.write),
    notify: Boolean(propsObj?.notify),
    indicate: Boolean(propsObj?.indicate),
    authenticatedSignedWrites: Boolean(propsObj?.authenticatedSignedWrites),
    reliableWrite: Boolean(propsObj?.reliableWrite),
  };
}

/**
 * Inspect an already-selected/connected BluetoothDevice without disconnecting an active GATT link.
 */
export async function inspectConnectedGattDevice(
  device,
  { scanMode = 'active', namePrefix = 'STORMCALL3', env = null, onLog, onLiveHeartRate, onLiveSpo2 } = {}
) {
  const log = (msg) => {
    const entry = `[${new Date().toLocaleTimeString()}] ${msg}`;
    if (onLog) onLog(entry);
    return entry;
  };

  const resolvedEnv = env || (await checkBluetoothEnvironment());
  if (!device || !device.gatt) {
    throw new Error('No active BluetoothDevice handle available to inspect.');
  }

  let server = device.gatt;
  try {
    if (!device.gatt.connected) {
      log(`Connecting to GATT server on "${device.name || device.id}"...`);
      server = await device.gatt.connect();
    } else {
      log(`Using active GATT session on "${device.name || device.id}" without disconnecting.`);
    }
    log(`GATT connected=${server.connected}`);
  } catch (err) {
    log(`GATT connection error: ${err.message}`);
    return {
      env: resolvedEnv,
      scanMode,
      namePrefix,
      deviceDiscovered: true,
      gattConnected: false,
      deviceInfo: { id: device.id, name: device.name || '(unnamed)' },
      services: [],
      heartRateTest: { serviceFound: false, characteristicFound: false, parsedSample: null, error: err.message },
      spo2Test: { serviceFound: false, spotCheckFound: false, continuousFound: false, parsedSample: null, error: null },
      measurementSupport: {
        heart_rate: MEASUREMENT_AVAILABILITY.NOT_EXPOSED,
        spo2_spot_check: MEASUREMENT_AVAILABILITY.NOT_EXPOSED,
        spo2_continuous: MEASUREMENT_AVAILABILITY.NOT_EXPOSED,
        sleep: MEASUREMENT_AVAILABILITY.REQUIRES_PROPRIETARY,
        calories: MEASUREMENT_AVAILABILITY.REQUIRES_PROPRIETARY,
        steps: MEASUREMENT_AVAILABILITY.REQUIRES_PROPRIETARY,
      },
      classification: classifyDiagnosticResult({ deviceDiscovered: true, gattConnected: false }),
      error: `GATT connection failed: ${err.message}`,
    };
  }

  const discoveredServices = [];
  const hrTestResult = {
    serviceFound: false,
    characteristicFound: false,
    properties: null,
    parsedSample: null,
    status: MEASUREMENT_AVAILABILITY.NOT_EXPOSED,
    error: null,
    stopNotifications: null,
  };
  const spo2TestResult = {
    serviceFound: false,
    spotCheckFound: false,
    continuousFound: false,
    spotStatus: MEASUREMENT_AVAILABILITY.NOT_EXPOSED,
    continuousStatus: MEASUREMENT_AVAILABILITY.NOT_EXPOSED,
    parsedSample: null,
    error: null,
    stopNotifications: null,
  };

  let primaryServices = [];
  try {
    primaryServices = await server.getPrimaryServices();
    log(`getPrimaryServices() returned ${primaryServices.length} accessible service(s).`);
  } catch (err) {
    log(`getPrimaryServices() note: ${err.message}`);
  }

  for (const svc of primaryServices) {
    const shortUuid = normalizeShortUuid(svc.uuid);
    const svcEntry = {
      uuid: svc.uuid,
      shortUuid,
      label: lookupSigServiceLabel(svc.uuid),
      characteristics: [],
    };

    try {
      const chars = await svc.getCharacteristics();
      log(`Service ${shortUuid}: enumerated ${chars.length} characteristic(s).`);

      for (const ch of chars) {
        const chShort = normalizeShortUuid(ch.uuid);
        const props = extractCharacteristicProps(ch.properties);
        const charEntry = {
          uuid: ch.uuid,
          shortUuid: chShort,
          label: lookupSigCharacteristicLabel(ch.uuid),
          properties: props,
          sampleDisplay: null,
        };

        if (props.read && shortUuid === '0x180A') {
          try {
            const val = await ch.readValue();
            charEntry.sampleDisplay = new TextDecoder().decode(val).replace(/\0/g, '').trim();
          } catch (readErr) {
            charEntry.sampleDisplay = `Read error: ${readErr.message}`;
          }
        } else if (props.read && chShort === '0x2A19') {
          try {
            const val = await ch.readValue();
            charEntry.sampleDisplay = `${val.getUint8(0)}%`;
          } catch (readErr) {
            charEntry.sampleDisplay = `Read error: ${readErr.message}`;
          }
        }

        // Standard Heart Rate (0x180D / 0x2A37)
        if (shortUuid === '0x180D') {
          hrTestResult.serviceFound = true;
          if (chShort === '0x2A37') {
            hrTestResult.characteristicFound = true;
            hrTestResult.properties = props;

            if (props.notify || props.indicate) {
              try {
                const handler = (ev) => {
                  try {
                    const parsed = parseHeartRateMeasurement(ev.target.value);
                    hrTestResult.parsedSample = parsed;
                    if (onLiveHeartRate) onLiveHeartRate(parsed);
                  } catch (pErr) {
                    log(`0x2A37 parse error: ${pErr.message}`);
                  }
                };
                ch.addEventListener('characteristicvaluechanged', handler);
                await ch.startNotifications();
                hrTestResult.stopNotifications = async () => {
                  ch.removeEventListener('characteristicvaluechanged', handler);
                  await ch.stopNotifications().catch(() => {});
                };
                hrTestResult.status = MEASUREMENT_AVAILABILITY.SUPPORTED_NOTIFY;
                charEntry.sampleDisplay = 'Subscribed to 0x2A37 notifications';
                log('Subscribed safely to standard 0x180D / 0x2A37 notifications.');
              } catch (nErr) {
                hrTestResult.error = nErr.message;
                hrTestResult.status = MEASUREMENT_AVAILABILITY.SERVICE_FOUND_UNAVAILABLE;
                charEntry.sampleDisplay = `Notify failed: ${nErr.message}`;
                log(`0x2A37 notify error: ${nErr.message}`);
              }
            } else if (props.read) {
              try {
                const raw = await ch.readValue();
                const parsed = parseHeartRateMeasurement(raw);
                hrTestResult.parsedSample = parsed;
                hrTestResult.status = MEASUREMENT_AVAILABILITY.SUPPORTED_READ;
                charEntry.sampleDisplay = `${parsed.bpm} bpm (read)`;
                if (onLiveHeartRate) onLiveHeartRate(parsed);
                log(`Read 0x2A37 HR packet: ${parsed.bpm} bpm`);
              } catch (rErr) {
                hrTestResult.error = rErr.message;
                hrTestResult.status = MEASUREMENT_AVAILABILITY.SERVICE_FOUND_UNAVAILABLE;
                log(`0x2A37 read error: ${rErr.message}`);
              }
            } else {
              hrTestResult.status = MEASUREMENT_AVAILABILITY.SERVICE_FOUND_UNAVAILABLE;
            }
          }
        }

        // Standard Pulse Oximeter (0x1822 / 0x2A5E Spot-Check & 0x2A5F Continuous)
        if (shortUuid === '0x1822') {
          spo2TestResult.serviceFound = true;
          if (chShort === '0x2A5E' || chShort === '0x2A5F') {
            const isSpot = chShort === '0x2A5E';
            if (isSpot) spo2TestResult.spotCheckFound = true;
            else spo2TestResult.continuousFound = true;

            const parserFn = isSpot ? parsePlxSpotCheckMeasurement : parsePlxContinuousMeasurement;
            if (props.notify || props.indicate) {
              try {
                const handler = (ev) => {
                  try {
                    const parsed = parserFn(ev.target.value);
                    spo2TestResult.parsedSample = parsed;
                    if (onLiveSpo2) onLiveSpo2(parsed);
                  } catch (pErr) {
                    log(`${chShort} parse error: ${pErr.message}`);
                  }
                };
                ch.addEventListener('characteristicvaluechanged', handler);
                await ch.startNotifications();
                if (isSpot) spo2TestResult.spotStatus = MEASUREMENT_AVAILABILITY.SUPPORTED_NOTIFY;
                else spo2TestResult.continuousStatus = MEASUREMENT_AVAILABILITY.SUPPORTED_NOTIFY;
                charEntry.sampleDisplay = `Subscribed to ${chShort} notifications`;
              } catch (nErr) {
                if (isSpot) spo2TestResult.spotStatus = MEASUREMENT_AVAILABILITY.SERVICE_FOUND_UNAVAILABLE;
                else spo2TestResult.continuousStatus = MEASUREMENT_AVAILABILITY.SERVICE_FOUND_UNAVAILABLE;
                spo2TestResult.error = nErr.message;
              }
            } else if (props.read) {
              try {
                const raw = await ch.readValue();
                const parsed = parserFn(raw);
                spo2TestResult.parsedSample = parsed;
                if (isSpot) spo2TestResult.spotStatus = MEASUREMENT_AVAILABILITY.SUPPORTED_READ;
                else spo2TestResult.continuousStatus = MEASUREMENT_AVAILABILITY.SUPPORTED_READ;
                charEntry.sampleDisplay = `${parsed.spo2}% (read)`;
                if (onLiveSpo2) onLiveSpo2(parsed);
              } catch (rErr) {
                if (isSpot) spo2TestResult.spotStatus = MEASUREMENT_AVAILABILITY.SERVICE_FOUND_UNAVAILABLE;
                else spo2TestResult.continuousStatus = MEASUREMENT_AVAILABILITY.SERVICE_FOUND_UNAVAILABLE;
                spo2TestResult.error = rErr.message;
              }
            }
          }
        }

        svcEntry.characteristics.push(charEntry);
      }
    } catch (chErr) {
      log(`Failed to enumerate characteristics for ${shortUuid}: ${chErr.message}`);
    }

    discoveredServices.push(svcEntry);
  }

  if (!hrTestResult.serviceFound) {
    try {
      await server.getPrimaryService(BLE_SERVICES.HEART_RATE);
      hrTestResult.serviceFound = true;
      hrTestResult.status = MEASUREMENT_AVAILABILITY.SERVICE_FOUND_UNAVAILABLE;
    } catch {
      hrTestResult.status = MEASUREMENT_AVAILABILITY.NOT_EXPOSED;
      log('Standard Heart Rate Service (0x180D) is NOT exposed on this GATT server.');
    }
  }
  if (!spo2TestResult.serviceFound) {
    try {
      await server.getPrimaryService(BLE_SERVICES.PULSE_OXIMETER);
      spo2TestResult.serviceFound = true;
    } catch {
      log('Standard Pulse Oximeter Service (0x1822) is NOT exposed on this GATT server.');
    }
  }

  const measurementSupport = {
    heart_rate: hrTestResult.status,
    spo2_spot_check: spo2TestResult.spotStatus,
    spo2_continuous: spo2TestResult.continuousStatus,
    sleep: MEASUREMENT_AVAILABILITY.REQUIRES_PROPRIETARY,
    calories: MEASUREMENT_AVAILABILITY.REQUIRES_PROPRIETARY,
    steps: MEASUREMENT_AVAILABILITY.REQUIRES_PROPRIETARY,
  };

  const classification = classifyDiagnosticResult({
    deviceDiscovered: true,
    gattConnected: Boolean(server.connected),
    services: discoveredServices,
    standardHeartRateVerified: hrTestResult.characteristicFound,
    standardSpo2Verified: spo2TestResult.spotCheckFound || spo2TestResult.continuousFound,
  });

  log(`Diagnostic classification: Outcome ${classification.primary.code} — ${classification.primary.title}`);

  return {
    env: resolvedEnv,
    scanMode,
    namePrefix,
    deviceDiscovered: true,
    gattConnected: Boolean(server.connected),
    deviceInfo: {
      id: device.id,
      name: device.name || '(unnamed)',
    },
    services: discoveredServices,
    heartRateTest: hrTestResult,
    spo2Test: spo2TestResult,
    measurementSupport,
    classification,
    error: null,
    stopTestNotifications: async () => {
      if (hrTestResult.stopNotifications) {
        await hrTestResult.stopNotifications();
      }
    },
    disconnect: async () => {
      if (hrTestResult.stopNotifications) {
        await hrTestResult.stopNotifications();
      }
      if (device?.gatt?.connected) {
        device.gatt.disconnect();
      }
    },
  };
}

/**
 * Execute an interactive Web Bluetooth diagnostic session for boAt Storm Call 3.
 * Must be invoked directly from a user click handler.
 */
export async function runStormCall3Diagnostic({
  scanMode = 'prefix', // 'prefix' | 'all'
  namePrefix = 'STORMCALL3',
  onLog,
  onLiveHeartRate,
  onLiveSpo2,
} = {}) {
  const log = (msg) => {
    const entry = `[${new Date().toLocaleTimeString()}] ${msg}`;
    if (onLog) onLog(entry);
    return entry;
  };

  const env = await checkBluetoothEnvironment();
  log(
    `Environment: WebBluetooth=${env.webBluetoothSupported}, SecureContext=${env.isSecureContext}, AdapterAvailable=${env.bluetoothAvailable}`
  );

  if (!env.webBluetoothSupported) {
    throw new Error(
      'Web Bluetooth API is unavailable in this browser/context. Open FitTrack AI in Chrome or Edge over HTTPS or http://localhost.'
    );
  }

  let device = null;
  try {
    const requestOptions =
      scanMode === 'prefix'
        ? {
            filters: [{ namePrefix }],
            optionalServices: STANDARD_SIG_OPTIONAL_SERVICES,
          }
        : {
            acceptAllDevices: true,
            optionalServices: STANDARD_SIG_OPTIONAL_SERVICES,
          };

    log(
      scanMode === 'prefix'
        ? `Requesting BLE device with namePrefix="${namePrefix}" and ${STANDARD_SIG_OPTIONAL_SERVICES.length} SIG optionalServices...`
        : `Requesting BLE device with acceptAllDevices=true and ${STANDARD_SIG_OPTIONAL_SERVICES.length} SIG optionalServices...`
    );

    device = await navigator.bluetooth.requestDevice(requestOptions);
    log(`Discovered & selected device: name="${device.name || '(unnamed)'}", id="${device.id}"`);
  } catch (err) {
    log(`Discovery failed or cancelled: ${err.name || 'Error'} - ${err.message}`);
    return {
      env,
      scanMode,
      namePrefix,
      deviceDiscovered: false,
      gattConnected: false,
      deviceInfo: null,
      services: [],
      heartRateTest: { serviceFound: false, characteristicFound: false, parsedSample: null, error: null },
      spo2Test: { serviceFound: false, spotCheckFound: false, continuousFound: false, parsedSample: null, error: null },
      measurementSupport: {
        heart_rate: MEASUREMENT_AVAILABILITY.NOT_EXPOSED,
        spo2_spot_check: MEASUREMENT_AVAILABILITY.NOT_EXPOSED,
        spo2_continuous: MEASUREMENT_AVAILABILITY.NOT_EXPOSED,
        sleep: MEASUREMENT_AVAILABILITY.REQUIRES_PROPRIETARY,
        calories: MEASUREMENT_AVAILABILITY.REQUIRES_PROPRIETARY,
        steps: MEASUREMENT_AVAILABILITY.REQUIRES_PROPRIETARY,
      },
      classification: classifyDiagnosticResult({ deviceDiscovered: false, gattConnected: false }),
      error: err.message || 'Device not discovered or picker cancelled.',
    };
  }

  return inspectConnectedGattDevice(device, {
    scanMode,
    namePrefix,
    env,
    onLog,
    onLiveHeartRate,
    onLiveSpo2,
  });
}
