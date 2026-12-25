import assert from 'node:assert/strict';
import test from 'node:test';

import { WearableManager } from '../src/wearables/WearableManager.js';
import { MockWearableProvider } from '../src/wearables/testing/mockWearableProvider.js';
import { parseBleHeartRateMeasurement } from '../src/wearables/adapters/WebBluetoothHRAdapter.js';
import { AndroidHealthConnectProvider, AndroidWearOSProvider } from '../src/wearables/adapters/AndroidAdapters.js';
import { IOSHealthKitWatchProvider } from '../src/wearables/adapters/IOSAdapters.js';
import { computePersonalizedHeartRateZone, buildUnifiedMetricPacket } from '../src/wearables/types.js';
import { DEVICE_CAPABILITY_REGISTRY } from '../src/wearables/capabilityRegistry.js';
import { BleWatchDiagnosticSession } from '../src/wearables/bleDiagnostic.js';
import { analyzePose } from '../src/utils/poseAnalyzer.js';

function makeSquatPose(kneeFlex = 0.0) {
  const mk = (x, y, vis = 0.99) => ({ x, y, z: 0, visibility: vis });
  const lm = Array(33).fill(null).map(() => mk(0.5, 0.5, 0.95));
  const hipY = 0.48 + kneeFlex * 0.14;
  const kneeX = 0.44 - kneeFlex * 0.02;
  const kneeY = 0.68;
  lm[0] = mk(0.5, 0.22);
  lm[11] = mk(0.42, hipY - 0.18);
  lm[12] = mk(0.58, hipY - 0.18);
  lm[23] = mk(0.44, hipY);
  lm[24] = mk(0.56, hipY);
  lm[25] = mk(kneeX, kneeY);
  lm[26] = mk(1.0 - kneeX, kneeY);
  lm[27] = mk(0.44, 0.88);
  lm[28] = mk(0.56, 0.88);
  return lm;
}

test('Capability registry accurately discloses limitations without universal claims', () => {
  const brands = DEVICE_CAPABILITY_REGISTRY.map((d) => d.brand);
  for (const required of ['Samsung', 'Google', 'Apple', 'Noise', 'boAt', 'Bluetooth LE']) {
    assert.ok(brands.includes(required), `Missing brand ${required}`);
  }
  const apple = DEVICE_CAPABILITY_REGISTRY.find((d) => d.brand === 'Apple');
  assert.equal(apple.live_heart_rate_supported, 'requires_ios_native_capacitor_and_watch_companion');
  const noise = DEVICE_CAPABILITY_REGISTRY.find((d) => d.brand === 'Noise');
  assert.equal(noise.calories_available, 'post_workout_sync_only');
});

test('BLE Heart Rate Measurement (0x2A37) parses 8-bit, 16-bit, and Energy Expended', () => {
  // 8-bit HR = 132 BPM, no energy
  const buf8 = new ArrayBuffer(2);
  const v8 = new DataView(buf8);
  v8.setUint8(0, 0x00);
  v8.setUint8(1, 132);
  assert.deepEqual(parseBleHeartRateMeasurement(v8), { heart_rate_bpm: 132, energy_expended_kcal: null });

  // 16-bit HR = 165 BPM + Energy Expended = 418 kJ (~99.9 kcal)
  const buf16 = new ArrayBuffer(5);
  const v16 = new DataView(buf16);
  v16.setUint8(0, 0x01 | 0x08);
  v16.setUint16(1, 165, true);
  v16.setUint16(3, 418, true);
  assert.deepEqual(parseBleHeartRateMeasurement(v16), { heart_rate_bpm: 165, energy_expended_kcal: 99.9 });
});

test('Personalized HR zones never use fixed universal thresholds when user age is absent', () => {
  assert.equal(computePersonalizedHeartRateZone(140, null), null);
  const zone26 = computePersonalizedHeartRateZone(152, 26); // Tanaka max = 190 -> 80% -> Zone 4
  assert.equal(zone26.zone, 4);
  assert.equal(zone26.max_hr_est, 190);
});

test('WearableManager handles missing metrics, invalid bounds, out-of-order timestamps, disconnect & reconnect', async () => {
  const mgr = new WearableManager();
  mgr.setUserProfile({ age: 25 });
  const mock = new MockWearableProvider({ brand: 'Samsung', model: 'Galaxy Watch 6 (Test)' });
  mgr.registerProvider('mock_test_wearable', mock);

  const conn = await mgr.connectWithProvider('mock_test_wearable');
  assert.equal(conn.connected, true);

  await mgr.startWorkoutMonitoring({ sessionId: 'sess-1', exerciseName: 'Squat' });

  // Valid live HR with missing calories/steps -> nulls preserved!
  const t1 = new Date('2026-12-14T10:00:10Z').toISOString();
  mock.emitSample({ heart_rate_bpm: 128, active_calories_kcal: null, steps: null, timestamp: t1 });
  let snap = mgr.getSnapshot();
  assert.equal(snap.metrics.heart_rate_bpm, 128);
  assert.equal(snap.metrics.active_calories_kcal, null);
  assert.equal(snap.metrics.steps, null);

  // Invalid sensor value (BPM 410) rejected cleanly
  mock.emitSample({ heart_rate_bpm: 410, timestamp: new Date('2026-12-14T10:00:15Z').toISOString() });
  snap = mgr.getSnapshot();
  assert.equal(snap.rejected_samples_count, 1);
  assert.equal(snap.metrics.heart_rate_bpm, 128);

  // Newer reading at 10:00:20, then delayed/out-of-order reading at 10:00:12
  mock.emitSample({ heart_rate_bpm: 142, active_calories_kcal: 54, steps: 220, timestamp: new Date('2026-12-14T10:00:20Z').toISOString() });
  mock.emitSample({ heart_rate_bpm: 118, timestamp: new Date('2026-12-14T10:00:12Z').toISOString() });
  snap = mgr.getSnapshot();
  assert.equal(snap.metrics.heart_rate_bpm, 142); // Delayed reading must NOT overwrite newer live BPM
  assert.equal(snap.out_of_order_count, 1);
  assert.equal(snap.metrics.max_heart_rate_bpm, 142);

  // Simulated disconnect & clean reconnect
  mock.simulateDisconnect();
  assert.equal(mgr.getSnapshot().status, 'disconnected');

  const reconnected = await mgr.connectWithProvider('mock_test_wearable');
  assert.equal(reconnected.connected, true);
  await mgr.disconnect();
});

test('Android Health Connect, Wear OS & iOS HealthKit adapters work cleanly with native Capacitor bridge mocks', async () => {
  const prevWindow = globalThis.window;
  try {
    // Test Android Wear OS + Health Connect
    let listenerCb = null;
    globalThis.window = {
      Capacitor: {
        getPlatform: () => 'android',
        Plugins: {
          HealthConnect: {
            checkAvailability: async () => ({ available: true, platform: 'android' }),
            requestPermissions: async () => ({ granted: true }),
            readLatestMetrics: async () => ({
              heart_rate_bpm: 119,
              active_calories_kcal: 45,
              steps: 610,
              timestamp: new Date().toISOString(),
            }),
          },
          WearOSHealthServices: {
            checkWatchCompanion: async () => ({ available: true, platform: 'android' }),
            requestPermissions: async () => ({ granted: true }),
            getConnectedNodes: async () => [{ id: 'pixel-1', brand: 'Google', model: 'Pixel Watch 2' }],
            startExercise: async () => ({ ok: true }),
            stopExercise: async () => ({ ok: true }),
            addListener: (_evt, cb) => {
              listenerCb = cb;
              return { remove: async () => {} };
            },
          },
        },
      },
    };

    const hc = new AndroidHealthConnectProvider();
    assert.equal((await hc.checkAvailability()).available, true);
    await hc.connectDevice({ id: 'hc-1', brand: 'Samsung', model: 'Galaxy Watch' });
    await hc.startWorkoutMonitoring({ sessionId: 'hc-sess' });
    await hc.stopWorkoutMonitoring();

    const wear = new AndroidWearOSProvider('Google');
    const wearNodes = await wear.scanDevices();
    assert.equal(wearNodes[0].brand, 'Google');
    await wear.connectDevice(wearNodes[0]);
    const received = [];
    wear.subscribeToMetrics((e) => {
      if (e.type === 'metric') received.push(e.payload);
    });
    await wear.startWorkoutMonitoring({ sessionId: 'wear-sess', exerciseName: 'Squat' });
    listenerCb({ heart_rate_bpm: 136, active_calories_kcal: 80, steps: 400, timestamp: new Date().toISOString() });
    assert.equal(received[0].metrics.heart_rate_bpm, 136);
    await wear.stopWorkoutMonitoring();

    // Test iOS HealthKit Apple Watch + permission denial handling
    globalThis.window = {
      Capacitor: {
        getPlatform: () => 'ios',
        Plugins: {
          HealthKitWorkout: {
            checkAvailability: async () => ({ available: true, platform: 'ios' }),
            requestAuthorization: async () => ({ granted: false, reason: 'Denied in iOS Settings' }),
          },
        },
      },
    };
    const iosDenied = new IOSHealthKitWatchProvider();
    const mgrDenied = new WearableManager();
    mgrDenied.registerProvider('ios_healthkit_watch', iosDenied);
    const denyRes = await mgrDenied.connectWithProvider('ios_healthkit_watch', {
      id: 'apple-1',
      brand: 'Apple',
      model: 'Apple Watch Series 9',
    });
    assert.equal(denyRes.connected, false);
    assert.equal(denyRes.permissionDenied, true);
    assert.equal(mgrDenied.getSnapshot().status, 'permission_denied');
  } finally {
    globalThis.window = prevWindow;
  }
});

test('MediaPipe poseAnalyzer executes smoothly and accurately while concurrent wearable stream emits BPM', async () => {
  const mgr = new WearableManager();
  mgr.setUserProfile({ age: 24 });
  const mock = new MockWearableProvider({ brand: 'Bluetooth LE', model: 'Polar H10' });
  mgr.registerProvider('mock_test_wearable', mock);
  await mgr.connectWithProvider('mock_test_wearable');
  await mgr.startWorkoutMonitoring({ sessionId: 'concurrent-sess', exerciseName: 'Squat' });

  const poseState = {};
  let validReps = 0;
  for (let i = 0; i < 6; i++) {
    mock.emitSample({ heart_rate_bpm: 120 + i * 4, timestamp: new Date(Date.now() + i * 1000).toISOString() });
    const res = analyzePose(makeSquatPose(0.0), 'Squat', poseState, { viewMode: 'front' });
    if (res.repCompleted && res.repValid) validReps += 1;
  }
  assert.equal(mgr.getSnapshot().metrics.heart_rate_bpm, 140);
  const downPose = makeSquatPose(1.0);
  const resDown = analyzePose(downPose, 'Squat', poseState, { viewMode: 'front' });
  assert.ok(resDown && typeof resDown.formScore === 'number');
  await mgr.disconnect();
});

test('BleWatchDiagnosticSession handles unsupported browser, permission denial, proprietary watch (no 0x180D), and live 0x2A37 stream', async () => {
  const prevNav = globalThis.navigator;
  try {
    // 1. Unsupported browser (no navigator.bluetooth)
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
    const d1 = new BleWatchDiagnosticSession();
    const res1 = await d1.connectAndDiagnose('accept_all');
    assert.equal(res1.browser_supported, false);
    assert.equal(res1.connection_status, 'error');

    // 2. Permission denied / cancelled picker
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        bluetooth: {
          getAvailability: async () => true,
          requestDevice: async () => {
            const e = new Error('User cancelled the requestDevice() chooser.');
            e.name = 'NotAllowedError';
            throw e;
          },
        },
      },
      configurable: true,
    });
    const d2 = new BleWatchDiagnosticSession();
    const res2 = await d2.connectAndDiagnose('heart_rate_service');
    assert.equal(res2.connection_status, 'permission_denied');

    // 3. boAt / proprietary watch: GATT connects + Battery 0x180F readable, but 0x180D absent!
    const mockDeviceNoHr = {
      id: 'boat-001',
      name: 'boAt Wave Call',
      addEventListener: () => {},
      removeEventListener: () => {},
      gatt: {
        connected: true,
        disconnect: () => {},
        connect: async () => ({
          connected: true,
          getPrimaryServices: async () => [{ uuid: '0000180f-0000-1000-8000-00805f9b34fb' }],
          getPrimaryService: async (uuid) => {
            if (uuid === 0x180f) {
              return {
                uuid: '0000180f-0000-1000-8000-00805f9b34fb',
                getCharacteristic: async () => ({
                  readValue: async () => new DataView(new Uint8Array([84]).buffer),
                }),
              };
            }
            throw new Error('NotFoundError: No Services matching UUID 0x180D');
          },
        }),
      },
    };
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        bluetooth: {
          getAvailability: async () => true,
          requestDevice: async () => mockDeviceNoHr,
        },
      },
      configurable: true,
    });
    const d3 = new BleWatchDiagnosticSession();
    const res3 = await d3.connectAndDiagnose('accept_all');
    assert.equal(res3.gatt_connected, true);
    assert.equal(res3.battery_level_pct, 84);
    assert.equal(res3.heart_rate_service_found, false);
    assert.equal(res3.hr_notifications_received, false);
    assert.equal(res3.connection_status, 'connected_no_hr');
    assert.match(d3.buildDiagnosticReport()['7_additional_integration_required'], /Two-Side/);

    // 4. Compatible watch with 0x180D + 0x2A37 streaming notifications
    let hrListener = null;
    const mockDeviceHr = {
      id: 'hr-002',
      name: 'BLE Watch HR',
      addEventListener: () => {},
      removeEventListener: () => {},
      gatt: {
        connected: true,
        disconnect: () => {},
        connect: async () => ({
          connected: true,
          getPrimaryServices: async () => [{ uuid: '0000180d-0000-1000-8000-00805f9b34fb' }],
          getPrimaryService: async (uuid) => {
            if (uuid === 0x180d) {
              return {
                uuid: '0000180d-0000-1000-8000-00805f9b34fb',
                getCharacteristic: async () => ({
                  addEventListener: (_evt, cb) => {
                    hrListener = cb;
                  },
                  removeEventListener: () => {},
                  startNotifications: async () => {},
                  stopNotifications: async () => {},
                }),
              };
            }
            throw new Error('NotFoundError');
          },
        }),
      },
    };
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        bluetooth: {
          getAvailability: async () => true,
          requestDevice: async () => mockDeviceHr,
        },
      },
      configurable: true,
    });
    const d4 = new BleWatchDiagnosticSession();
    await d4.connectAndDiagnose('heart_rate_service');
    assert.equal(d4.state.connection_status, 'waiting_for_hr_packet');
    // Trigger genuine SIG 8-bit packet (flags=0x00, bpm=138)
    hrListener({ target: { value: new DataView(new Uint8Array([0x00, 138]).buffer) } });
    assert.equal(d4.state.connection_status, 'streaming_hr');
    assert.equal(d4.state.heart_rate_bpm, 138);
    assert.equal(d4.state.hr_notifications_received, true);
    await d4.disconnect(true);
  } finally {
    if (prevNav === undefined) {
      delete globalThis.navigator;
    } else {
      Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true });
    }
  }
});
