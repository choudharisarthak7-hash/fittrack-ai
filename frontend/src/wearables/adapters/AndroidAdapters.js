import { WearableProvider } from '../WearableProvider.js';
import { buildUnifiedMetricPacket } from '../types.js';

function getAndroidCapacitorPlugins() {
  if (typeof window === 'undefined' || !window.Capacitor) return null;
  const plat = window.Capacitor.getPlatform?.();
  if (plat !== 'android') return null;
  return window.Capacitor.Plugins || {};
}

/**
 * Android Health Connect Provider
 * Synchronizes historical / periodic workout, calorie, step & HR records from Samsung Health,
 * Google Fit / Pixel Watch, NoiseFit, boAt Crest, etc.
 * Does NOT falsely claim continuous sub-second sensor streaming on Health Connect alone.
 */
export class AndroidHealthConnectProvider extends WearableProvider {
  constructor() {
    super('android_health_connect', {
      brand: 'Android Health Connect',
      model: 'Health Connect Aggregator',
      platform: 'android',
    });
    this._pollHandle = null;
    this._sessionId = null;
    this._startIso = null;
    this._lastRecordIso = null;
  }

  async checkAvailability() {
    const plugins = getAndroidCapacitorPlugins();
    if (!plugins) {
      return {
        available: false,
        platform: 'android',
        reason:
          'Android Health Connect requires packaging FitTrack AI as an Android Capacitor app with androidx.health.connect:connect-client.',
      };
    }
    if (!plugins.HealthConnect) {
      return {
        available: false,
        platform: 'android',
        reason: 'Capacitor HealthConnect native plugin bridge is not installed in this Android build.',
      };
    }
    return plugins.HealthConnect.checkAvailability();
  }

  async requestPermissions() {
    const avail = await this.checkAvailability();
    if (!avail.available) {
      this._status = 'disconnected';
      return { granted: false, reason: avail.reason, scopes: [] };
    }
    const plugins = getAndroidCapacitorPlugins();
    const res = await plugins.HealthConnect.requestPermissions({
      read: ['HeartRate', 'ActiveCaloriesBurned', 'TotalCaloriesBurned', 'Steps', 'ExerciseSession'],
    });
    if (!res?.granted) {
      this._status = 'permission_denied';
      this._emitStatus({ reason: 'Health Connect permission denied by user.' });
    }
    return {
      granted: Boolean(res?.granted),
      reason: res?.reason || (res?.granted ? 'Authorized' : 'Permission denied'),
      scopes: ['HeartRate', 'ActiveCaloriesBurned', 'TotalCaloriesBurned', 'Steps'],
    };
  }

  async scanDevices() {
    const avail = await this.checkAvailability();
    if (!avail.available) return [];
    const plugins = getAndroidCapacitorPlugins();
    if (typeof plugins.HealthConnect.listDataOrigins === 'function') {
      return plugins.HealthConnect.listDataOrigins();
    }
    return [
      {
        id: 'health-connect-default',
        brand: 'Health Connect',
        model: 'Connected Watch Companion App Sync',
        platform: 'android',
        connection_method: 'Android Health Connect (Periodic / Post-Workout Sync)',
      },
    ];
  }

  async connectDevice(device) {
    const perm = await this.requestPermissions();
    if (!perm.granted) {
      throw new Error(perm.reason || 'Health Connect permission not granted.');
    }
    this._connectedDevice = {
      id: device?.id || 'health-connect-default',
      brand: device?.brand || 'Health Connect',
      model: device?.model || 'Synced Watch',
      platform: 'android',
      connection_method: 'Android Health Connect Sync',
      connection_status: 'connected',
    };
    this._status = 'connected';
    this._emitStatus();
    return this._connectedDevice;
  }

  async startWorkoutMonitoring(sessionContext = {}) {
    const plugins = getAndroidCapacitorPlugins();
    if (!plugins?.HealthConnect) {
      throw new Error('Android Health Connect native plugin is unavailable.');
    }
    this._sessionId = sessionContext.sessionId || null;
    this._startIso = new Date().toISOString();
    this._status = 'monitoring';
    this._emitStatus();

    const pollSync = async () => {
      if (this._status !== 'monitoring') return;
      try {
        const synced = await plugins.HealthConnect.readLatestMetrics({
          since: this._lastRecordIso || this._startIso,
        });
        if (synced && synced.timestamp) {
          this._lastRecordIso = synced.timestamp;
          const packet = buildUnifiedMetricPacket({
            sessionId: this._sessionId,
            device: { ...this._connectedDevice, connection_status: 'connected' },
            rawMetrics: synced,
            source: 'android_health_connect',
            measurementKinds: {
              heart_rate_bpm: 'synchronized',
              active_calories_kcal: 'synchronized',
              total_calories_kcal: 'synchronized',
              steps: 'synchronized',
            },
          });
          this._emitMetric(packet);
        }
      } catch (err) {
        // Keep monitoring resilient across transient sync delays
      }
    };

    await pollSync();
    this._pollHandle = setInterval(pollSync, 10000);
    return { status: 'monitoring', note: 'Health Connect sync runs periodically (not guaranteed sub-second live).' };
  }

  async stopWorkoutMonitoring() {
    if (this._pollHandle) {
      clearInterval(this._pollHandle);
      this._pollHandle = null;
    }
    return super.stopWorkoutMonitoring();
  }

  getCapabilities() {
    return {
      provider_id: this.id,
      live_heart_rate: false, // Periodic / post-workout synchronization
      calories: true,
      steps: true,
      historical_sync: true,
      battery_level: false,
    };
  }
}

/**
 * Wear OS Health Services Provider (Android + Wear OS Watch Companion App)
 * Streams live ExerciseClient heart rate, calories, and steps over Wear OS DataLayer.
 */
export class AndroidWearOSProvider extends WearableProvider {
  constructor(brandLabel = 'Wear OS') {
    super('android_wearos_health_services', {
      brand: brandLabel,
      model: 'Wear OS Health Services Companion',
      platform: 'android',
    });
    this._subscription = null;
    this._sessionId = null;
  }

  async checkAvailability() {
    const plugins = getAndroidCapacitorPlugins();
    if (!plugins?.WearOSHealthServices) {
      return {
        available: false,
        platform: 'android',
        reason:
          'Wear OS live ExerciseClient requires an Android Capacitor build with the Wear OS Health Services watch companion module installed on the watch.',
      };
    }
    return plugins.WearOSHealthServices.checkWatchCompanion();
  }

  async requestPermissions() {
    const avail = await this.checkAvailability();
    if (!avail.available) {
      return { granted: false, reason: avail.reason, scopes: [] };
    }
    const plugins = getAndroidCapacitorPlugins();
    const res = await plugins.WearOSHealthServices.requestPermissions();
    if (!res?.granted) {
      this._status = 'permission_denied';
      this._emitStatus({ reason: 'BODY_SENSORS / ACTIVITY_RECOGNITION denied on Wear OS.' });
    }
    return {
      granted: Boolean(res?.granted),
      reason: res?.reason || 'Authorized',
      scopes: ['android.permission.BODY_SENSORS', 'android.permission.ACTIVITY_RECOGNITION'],
    };
  }

  async scanDevices() {
    const avail = await this.checkAvailability();
    if (!avail.available) return [];
    const plugins = getAndroidCapacitorPlugins();
    return plugins.WearOSHealthServices.getConnectedNodes();
  }

  async connectDevice(device) {
    const perm = await this.requestPermissions();
    if (!perm.granted) throw new Error(perm.reason);
    this._connectedDevice = {
      id: device?.id || 'wearos-node',
      brand: device?.brand || this.metadata.brand,
      model: device?.model || 'Wear OS Watch',
      platform: 'android',
      connection_method: 'Wear OS Health Services ExerciseClient',
      connection_status: 'connected',
    };
    this._status = 'connected';
    this._emitStatus();
    return this._connectedDevice;
  }

  async startWorkoutMonitoring(sessionContext = {}) {
    const plugins = getAndroidCapacitorPlugins();
    if (!plugins?.WearOSHealthServices) {
      throw new Error('Wear OS Health Services native bridge unavailable.');
    }
    this._sessionId = sessionContext.sessionId || null;
    this._subscription = plugins.WearOSHealthServices.addListener('workoutMetric', (data) => {
      if (this._status !== 'monitoring') return;
      const packet = buildUnifiedMetricPacket({
        sessionId: this._sessionId,
        device: { ...this._connectedDevice, connection_status: 'connected' },
        rawMetrics: data,
        source: 'wear_os_health_services',
        measurementKinds: {
          heart_rate_bpm: 'measured',
          active_calories_kcal: 'measured',
          total_calories_kcal: 'measured',
          steps: 'measured',
        },
      });
      this._emitMetric(packet);
    });
    await plugins.WearOSHealthServices.startExercise({ exerciseType: sessionContext.exerciseName || 'STRENGTH' });
    this._status = 'monitoring';
    this._emitStatus();
    return { status: 'monitoring' };
  }

  async stopWorkoutMonitoring() {
    const plugins = getAndroidCapacitorPlugins();
    if (this._subscription?.remove) {
      await this._subscription.remove();
      this._subscription = null;
    }
    if (plugins?.WearOSHealthServices) {
      try {
        await plugins.WearOSHealthServices.stopExercise();
      } catch (err) {
        // Ignore if already ended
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
      historical_sync: false,
      battery_level: true,
    };
  }
}
