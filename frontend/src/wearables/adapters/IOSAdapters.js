import { WearableProvider } from '../WearableProvider.js';
import { buildUnifiedMetricPacket } from '../types.js';

function getIOSCapacitorPlugins() {
  if (typeof window === 'undefined' || !window.Capacitor) return null;
  const plat = window.Capacitor.getPlatform?.();
  if (plat !== 'ios') return null;
  return window.Capacitor.Plugins || {};
}

/**
 * iOS Apple Watch & HealthKit Provider
 * Uses HKWorkoutSession + HKLiveWorkoutBuilder via iOS Capacitor native bridge for genuine
 * live Apple Watch heart rate, active calories, total calories, and steps,
 * plus HealthKit query fallback for synced workouts.
 */
export class IOSHealthKitWatchProvider extends WearableProvider {
  constructor() {
    super('ios_healthkit_watch', {
      brand: 'Apple',
      model: 'Apple Watch (HealthKit + WatchKit)',
      platform: 'ios',
    });
    this._listener = null;
    this._sessionId = null;
  }

  async checkAvailability() {
    const plugins = getIOSCapacitorPlugins();
    if (!plugins) {
      return {
        available: false,
        platform: 'ios',
        reason:
          'Apple HealthKit & HKWorkoutSession require packaging FitTrack AI as a native iOS Capacitor app on macOS/Xcode with Apple Watch WatchKit entitlements.',
      };
    }
    if (!plugins.HealthKitWorkout) {
      return {
        available: false,
        platform: 'ios',
        reason: 'iOS HealthKitWorkout Capacitor plugin bridge is not installed in this iOS build.',
      };
    }
    return plugins.HealthKitWorkout.checkAvailability();
  }

  async requestPermissions() {
    const avail = await this.checkAvailability();
    if (!avail.available) {
      return { granted: false, reason: avail.reason, scopes: [] };
    }
    const plugins = getIOSCapacitorPlugins();
    const res = await plugins.HealthKitWorkout.requestAuthorization({
      read: ['HKQuantityTypeIdentifierHeartRate', 'HKQuantityTypeIdentifierActiveEnergyBurned', 'HKQuantityTypeIdentifierBasalEnergyBurned', 'HKQuantityTypeIdentifierStepCount'],
      write: ['HKWorkoutType'],
    });
    if (!res?.granted) {
      this._status = 'permission_denied';
      this._emitStatus({ reason: 'Apple HealthKit authorization declined.' });
    }
    return {
      granted: Boolean(res?.granted),
      reason: res?.reason || 'Authorized',
      scopes: ['HeartRate', 'ActiveEnergyBurned', 'BasalEnergyBurned', 'StepCount', 'Workouts'],
    };
  }

  async scanDevices() {
    const avail = await this.checkAvailability();
    if (!avail.available) return [];
    const plugins = getIOSCapacitorPlugins();
    if (typeof plugins.HealthKitWorkout.getPairedWatches === 'function') {
      return plugins.HealthKitWorkout.getPairedWatches();
    }
    return [
      {
        id: 'apple-watch-paired',
        brand: 'Apple',
        model: 'Paired Apple Watch (watchOS)',
        platform: 'ios',
        connection_method: 'HKWorkoutSession + HKLiveWorkoutBuilder',
      },
    ];
  }

  async connectDevice(device) {
    const perm = await this.requestPermissions();
    if (!perm.granted) throw new Error(perm.reason);
    this._connectedDevice = {
      id: device?.id || 'apple-watch-paired',
      brand: 'Apple',
      model: device?.model || 'Apple Watch',
      platform: 'ios',
      connection_method: 'HealthKit HKWorkoutSession + HKLiveWorkoutBuilder',
      connection_status: 'connected',
    };
    this._status = 'connected';
    this._emitStatus();
    return this._connectedDevice;
  }

  async startWorkoutMonitoring(sessionContext = {}) {
    const plugins = getIOSCapacitorPlugins();
    if (!plugins?.HealthKitWorkout) {
      throw new Error('iOS HealthKitWorkout native bridge unavailable.');
    }
    this._sessionId = sessionContext.sessionId || null;
    this._listener = plugins.HealthKitWorkout.addListener('liveWorkoutUpdate', (data) => {
      if (this._status !== 'monitoring') return;
      const packet = buildUnifiedMetricPacket({
        sessionId: this._sessionId,
        device: { ...this._connectedDevice, connection_status: 'connected' },
        rawMetrics: data,
        source: 'apple_healthkit_live',
        measurementKinds: {
          heart_rate_bpm: 'measured',
          active_calories_kcal: 'measured',
          total_calories_kcal: 'measured',
          steps: 'measured',
        },
      });
      this._emitMetric(packet);
    });
    await plugins.HealthKitWorkout.startWatchWorkoutSession({
      activityType: sessionContext.exerciseName || 'traditionalStrengthTraining',
    });
    this._status = 'monitoring';
    this._emitStatus();
    return { status: 'monitoring' };
  }

  async pauseWorkoutMonitoring() {
    const plugins = getIOSCapacitorPlugins();
    if (plugins?.HealthKitWorkout && this._status === 'monitoring') {
      await plugins.HealthKitWorkout.pauseWorkoutSession?.();
    }
    return super.pauseWorkoutMonitoring();
  }

  async resumeWorkoutMonitoring() {
    const plugins = getIOSCapacitorPlugins();
    if (plugins?.HealthKitWorkout && this._status === 'paused') {
      await plugins.HealthKitWorkout.resumeWorkoutSession?.();
    }
    return super.resumeWorkoutMonitoring();
  }

  async stopWorkoutMonitoring() {
    const plugins = getIOSCapacitorPlugins();
    if (this._listener?.remove) {
      await this._listener.remove();
      this._listener = null;
    }
    if (plugins?.HealthKitWorkout) {
      try {
        await plugins.HealthKitWorkout.endWorkoutSession();
      } catch (err) {
        // Ignore if session already ended
      }
    }
    return super.stopWorkoutMonitoring();
  }

  getCapabilities() {
    return {
      provider_id: this.id,
      live_heart_rate: true,
      calories: true,
      steps: true,
      historical_sync: true,
      battery_level: false,
    };
  }
}

/**
 * iOS CoreBluetooth Provider for External BLE Heart-Rate Sensors (0x180D)
 */
export class IOSCoreBluetoothProvider extends WearableProvider {
  constructor() {
    super('ios_core_bluetooth', {
      brand: 'CoreBluetooth BLE',
      model: 'iOS External BLE Heart Rate Monitor',
      platform: 'ios',
    });
  }

  async checkAvailability() {
    const plugins = getIOSCapacitorPlugins();
    if (!plugins?.CoreBluetoothHR) {
      return {
        available: false,
        platform: 'ios',
        reason:
          'iOS Safari does not expose navigator.bluetooth; CoreBluetooth requires a Capacitor iOS native build with CoreBluetoothHR plugin.',
      };
    }
    return plugins.CoreBluetoothHR.checkState();
  }

  async requestPermissions() {
    const avail = await this.checkAvailability();
    if (!avail.available) return { granted: false, reason: avail.reason, scopes: [] };
    return { granted: true, reason: 'NSBluetoothAlwaysUsageDescription prompt handled by iOS.', scopes: ['CoreBluetooth'] };
  }

  async connectDevice(device) {
    const avail = await this.checkAvailability();
    if (!avail.available) throw new Error(avail.reason);
    const plugins = getIOSCapacitorPlugins();
    await plugins.CoreBluetoothHR.connect({ deviceId: device.id });
    this._connectedDevice = { ...device, platform: 'ios', connection_status: 'connected' };
    this._status = 'connected';
    this._emitStatus();
    return this._connectedDevice;
  }

  async startWorkoutMonitoring(sessionContext = {}) {
    const plugins = getIOSCapacitorPlugins();
    if (!plugins?.CoreBluetoothHR) throw new Error('CoreBluetoothHR plugin unavailable.');
    this._status = 'monitoring';
    this._emitStatus();
    return { status: 'monitoring', sessionId: sessionContext.sessionId || null };
  }

  getCapabilities() {
    return {
      provider_id: this.id,
      live_heart_rate: true,
      calories: false,
      steps: false,
      historical_sync: false,
      battery_level: true,
    };
  }
}
