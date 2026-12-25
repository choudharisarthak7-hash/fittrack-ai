import { WebBluetoothHRAdapter } from './WebBluetoothHRAdapter.js';
import { AndroidHealthConnectProvider, AndroidWearOSProvider } from './AndroidAdapters.js';
import { IOSHealthKitWatchProvider } from './IOSAdapters.js';
import { detectRuntimePlatform } from '../capabilityRegistry.js';

/**
 * Capability-Based Manufacturer Adapters
 * Delegates strictly to official platform APIs (Wear OS Health Services, Health Connect,
 * Apple HealthKit, or Standard BLE Heart Rate Service 0x180D).
 * Never uses reverse-engineered or invented proprietary protocols.
 */

export function createSamsungGalaxyWatchProvider() {
  const { runtime, platform } = detectRuntimePlatform();
  if (runtime === 'capacitor' && platform === 'android') {
    return new AndroidWearOSProvider('Samsung');
  }
  const ble = new WebBluetoothHRAdapter();
  ble.id = 'samsung_galaxy_watch';
  ble.metadata = {
    brand: 'Samsung',
    model: 'Galaxy Watch (via BLE HR Broadcast or Wear OS)',
    platform: 'web',
  };
  return ble;
}

export function createPixelWatchProvider() {
  const { runtime, platform } = detectRuntimePlatform();
  if (runtime === 'capacitor' && platform === 'android') {
    return new AndroidWearOSProvider('Google');
  }
  const ble = new WebBluetoothHRAdapter();
  ble.id = 'pixel_watch';
  ble.metadata = {
    brand: 'Google',
    model: 'Pixel Watch (via BLE HR Broadcast or Wear OS)',
    platform: 'web',
  };
  return ble;
}

export function createNoiseCompanionProvider() {
  const { runtime, platform } = detectRuntimePlatform();
  if (runtime === 'capacitor' && platform === 'android') {
    const hc = new AndroidHealthConnectProvider();
    hc.id = 'noise_companion';
    hc.metadata = { brand: 'Noise', model: 'Noise ColorFit (Health Connect Sync)', platform: 'android' };
    return hc;
  }
  if (runtime === 'capacitor' && platform === 'ios') {
    const hk = new IOSHealthKitWatchProvider();
    hk.id = 'noise_companion';
    hk.metadata = { brand: 'Noise', model: 'Noise ColorFit (Apple Health Sync)', platform: 'ios' };
    return hk;
  }
  const ble = new WebBluetoothHRAdapter();
  ble.id = 'noise_companion';
  ble.metadata = {
    brand: 'Noise',
    model: 'Noise Watch (Standard BLE 0x180D if supported)',
    platform: 'web',
  };
  return ble;
}

export function createBoatCompanionProvider() {
  const { runtime, platform } = detectRuntimePlatform();
  if (runtime === 'capacitor' && platform === 'android') {
    const hc = new AndroidHealthConnectProvider();
    hc.id = 'boat_companion';
    hc.metadata = { brand: 'boAt', model: 'boAt Watch (Health Connect Sync)', platform: 'android' };
    return hc;
  }
  if (runtime === 'capacitor' && platform === 'ios') {
    const hk = new IOSHealthKitWatchProvider();
    hk.id = 'boat_companion';
    hk.metadata = { brand: 'boAt', model: 'boAt Watch (Apple Health Sync)', platform: 'ios' };
    return hk;
  }
  const ble = new WebBluetoothHRAdapter();
  ble.id = 'boat_companion';
  ble.metadata = {
    brand: 'boAt',
    model: 'boAt Watch (Standard BLE 0x180D if supported)',
    platform: 'web',
  };
  return ble;
}
