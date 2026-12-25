import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLE_SERVICES,
  BLE_CHARACTERISTICS,
  isWebBluetoothSupported,
  decodeSfloat16,
  parseHeartRateMeasurement,
  parsePlxSpotCheckMeasurement,
  parsePlxContinuousMeasurement,
} from './bluetoothService.js';

test('BLE UUID constants match Bluetooth SIG standard services & characteristics', () => {
  assert.equal(BLE_SERVICES.HEART_RATE, 0x180d);
  assert.equal(BLE_CHARACTERISTICS.HEART_RATE_MEASUREMENT, 0x2a37);
  assert.equal(BLE_SERVICES.BATTERY, 0x180f);
  assert.equal(BLE_CHARACTERISTICS.BATTERY_LEVEL, 0x2a19);
  assert.equal(BLE_SERVICES.PULSE_OXIMETER, 0x1822);
  assert.equal(BLE_CHARACTERISTICS.PLX_CONTINUOUS, 0x2a5f);
});

test('isWebBluetoothSupported returns boolean safely in Node/headless environment', () => {
  assert.equal(typeof isWebBluetoothSupported(), 'boolean');
  assert.equal(isWebBluetoothSupported(), false);
});

test('parseHeartRateMeasurement decodes 8-bit BPM with sensor contact flags and energy expended', () => {
  // Flags: 0x0E = binary 0000_1110 -> 8-bit HR, contact supported + detected, energy expended present
  const buf = new ArrayBuffer(4);
  const view = new DataView(buf);
  view.setUint8(0, 0x0e);
  view.setUint8(1, 74); // 74 bpm
  view.setUint16(2, 125, true); // 125 kJ little-endian

  const parsed = parseHeartRateMeasurement(view);
  assert.equal(parsed.bpm, 74);
  assert.equal(parsed.sensorContactSupported, true);
  assert.equal(parsed.sensorContactDetected, true);
  assert.equal(parsed.energyExpendedKj, 125);
  assert.deepEqual(parsed.rrIntervalsMs, []);
});

test('parseHeartRateMeasurement decodes 16-bit BPM and RR-intervals (1/1024s units)', () => {
  // Flags: 0x11 = binary 0001_0001 -> 16-bit HR + RR interval present
  const buf = new ArrayBuffer(7);
  const view = new DataView(buf);
  view.setUint8(0, 0x11);
  view.setUint16(1, 182, true); // 182 bpm
  view.setUint16(3, 512, true); // 512/1024 s = 500 ms
  view.setUint16(5, 1024, true); // 1024/1024 s = 1000 ms

  const parsed = parseHeartRateMeasurement(view);
  assert.equal(parsed.bpm, 182);
  assert.deepEqual(parsed.rrIntervalsMs, [500, 1000]);
});

test('parseHeartRateMeasurement throws on truncated packet', () => {
  const shortView = new DataView(new ArrayBuffer(1));
  assert.throws(() => parseHeartRateMeasurement(shortView), /Invalid Heart Rate Measurement/);
});

test('decodeSfloat16 and parsePlxContinuousMeasurement decode standard IEEE-11073 SpO2 & PR values', () => {
  // SFLOAT for 98.0 -> mantissa 98, exponent 0 => 0x0062
  // SFLOAT for 72.0 -> mantissa 72, exponent 0 => 0x0048
  assert.equal(decodeSfloat16(0x0062), 98);
  const buf = new ArrayBuffer(5);
  const view = new DataView(buf);
  view.setUint8(0, 0x00);
  view.setUint16(1, 0x0062, true);
  view.setUint16(3, 0x0048, true);

  const plx = parsePlxContinuousMeasurement(view);
  assert.equal(plx.spo2, 98);
  assert.equal(plx.pulseRateBpm, 72);
  assert.equal(plx.measurementKind, 'continuous');

  assert.equal(BLE_CHARACTERISTICS.PLX_SPOT_CHECK, 0x2a5e);
  const spot = parsePlxSpotCheckMeasurement(view);
  assert.equal(spot.spo2, 98);
  assert.equal(spot.pulseRateBpm, 72);
  assert.equal(spot.measurementKind, 'spot_check');
});
