import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STANDARD_SIG_OPTIONAL_SERVICES,
  normalizeShortUuid,
  lookupSigServiceLabel,
  classifyDiagnosticResult,
} from './bleDiagnosticService.js';

test('STANDARD_SIG_OPTIONAL_SERVICES uses official Bluetooth SIG UUIDs including 0x180D', () => {
  assert.ok(STANDARD_SIG_OPTIONAL_SERVICES.includes(0x180d));
  assert.ok(STANDARD_SIG_OPTIONAL_SERVICES.includes(0x1822));
  assert.ok(STANDARD_SIG_OPTIONAL_SERVICES.includes(0x180a));
  assert.ok(STANDARD_SIG_OPTIONAL_SERVICES.includes(0x180f));
});

test('normalizeShortUuid normalizes 128-bit Bluetooth SIG Base UUIDs cleanly', () => {
  assert.equal(normalizeShortUuid('0000180d-0000-1000-8000-00805f9b34fb'), '0x180D');
  assert.equal(normalizeShortUuid('00002a37-0000-1000-8000-00805f9b34fb'), '0x2A37');
  const vendorUuid = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  assert.equal(normalizeShortUuid(vendorUuid), vendorUuid);
  assert.match(lookupSigServiceLabel(vendorUuid), /Vendor-specific/);
});

test('classifyDiagnosticResult returns A when standard 0x180D / 0x2A37 heart rate is verified', () => {
  const res = classifyDiagnosticResult({
    deviceDiscovered: true,
    gattConnected: true,
    services: [{ shortUuid: '0x180D', characteristics: [{ shortUuid: '0x2A37' }] }],
    standardHeartRateVerified: true,
  });
  assert.equal(res.primary.code, 'A');
  assert.equal(res.secondary, null);
});

test('classifyDiagnosticResult returns B primary + E secondary when GATT connects without standard health services', () => {
  const res = classifyDiagnosticResult({
    deviceDiscovered: true,
    gattConnected: true,
    services: [{ shortUuid: '0x180A', characteristics: [] }],
    standardHeartRateVerified: false,
    standardSpo2Verified: false,
  });
  assert.equal(res.primary.code, 'B');
  assert.equal(res.secondary.code, 'E');
});

test('classifyDiagnosticResult returns C when discovered device fails GATT connection', () => {
  const res = classifyDiagnosticResult({
    deviceDiscovered: true,
    gattConnected: false,
  });
  assert.equal(res.primary.code, 'C');
  assert.equal(res.secondary.code, 'E');
});

test('classifyDiagnosticResult returns D when device is not discovered', () => {
  const res = classifyDiagnosticResult({
    deviceDiscovered: false,
    gattConnected: false,
  });
  assert.equal(res.primary.code, 'D');
  assert.equal(res.secondary.code, 'E');
});
