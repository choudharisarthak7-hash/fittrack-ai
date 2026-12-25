import {
  DEVICE_CAPABILITY_REGISTRY,
  detectRuntimePlatform,
  getDeviceCapabilities,
} from './capabilityRegistry.js';
import { computePersonalizedHeartRateZone, HR_BOUNDS } from './types.js';
import { WebBluetoothHRAdapter } from './adapters/WebBluetoothHRAdapter.js';
import { AndroidHealthConnectProvider, AndroidWearOSProvider } from './adapters/AndroidAdapters.js';
import { IOSCoreBluetoothProvider, IOSHealthKitWatchProvider } from './adapters/IOSAdapters.js';
import {
  createBoatCompanionProvider,
  createNoiseCompanionProvider,
  createPixelWatchProvider,
  createSamsungGalaxyWatchProvider,
} from './adapters/ManufacturerAdapters.js';
import { WebCompanionBridgeAdapter } from './adapters/WebCompanionBridgeAdapter.js';

export class WearableManager {
  constructor() {
    this._providers = new Map();
    this._activeProvider = null;
    this._activeUnsub = null;
    this._listeners = new Set();
    this._userAge = null;
    this._restingHr = null;
    this._sessionState = this._emptySessionState();
    this._lastAcceptedHrTsMs = 0;
    this._latestSnapshot = this._emptySnapshot();
    this._pendingUploadQueue = [];
  }

  _emptySnapshot() {
    return {
      status: 'disconnected', // disconnected | connecting | connected | monitoring | paused | permission_denied | error
      error: null,
      device: null,
      capabilities: null,
      latest_packet: null,
      metrics: {
        heart_rate_bpm: null,
        active_calories_kcal: null,
        total_calories_kcal: null,
        steps: null,
        workout_duration_sec: null,
        avg_heart_rate_bpm: null,
        max_heart_rate_bpm: null,
        heart_rate_zone: null,
      },
      metric_meta: {},
      data_quality: 'unavailable',
      rejected_samples_count: 0,
      out_of_order_count: 0,
    };
  }

  _emptySessionState() {
    return {
      sessionId: null,
      exerciseName: null,
      startedAtMs: null,
      hrSamples: [],
      maxHr: null,
      minHr: null,
      latestCalories: null,
      latestTotalCalories: null,
      latestSteps: null,
      history: [],
    };
  }

  registerDefaultProviders() {
    const mapEntries = [
      ['web_ble_hr', () => new WebBluetoothHRAdapter()],
      ['android_health_connect', () => new AndroidHealthConnectProvider()],
      ['android_wearos_health_services', () => new AndroidWearOSProvider()],
      ['ios_healthkit_watch', () => new IOSHealthKitWatchProvider()],
      ['ios_core_bluetooth', () => new IOSCoreBluetoothProvider()],
      ['samsung_galaxy_watch', () => createSamsungGalaxyWatchProvider()],
      ['pixel_watch', () => createPixelWatchProvider()],
      ['noise_companion', () => createNoiseCompanionProvider()],
      ['boat_companion', () => createBoatCompanionProvider()],
      ['web_companion_bridge', () => new WebCompanionBridgeAdapter()],
    ];
    for (const [id, factory] of mapEntries) {
      if (!this._providers.has(id)) {
        this._providers.set(id, factory());
      }
    }
  }

  registerProvider(providerId, providerInstance) {
    this._providers.set(providerId, providerInstance);
  }

  getProvider(providerId) {
    this.registerDefaultProviders();
    return this._providers.get(providerId) || null;
  }

  setUserProfile({ age = null, restingHr = null } = {}) {
    this._userAge = age;
    this._restingHr = restingHr;
    if (this._latestSnapshot.metrics.heart_rate_bpm !== null) {
      this._latestSnapshot.metrics.heart_rate_zone = computePersonalizedHeartRateZone(
        this._latestSnapshot.metrics.heart_rate_bpm,
        this._userAge,
        this._restingHr
      );
      this._notify();
    }
  }

  async listPlatformCompatibility() {
    this.registerDefaultProviders();
    const runtime = detectRuntimePlatform();
    const out = [];
    for (const entry of DEVICE_CAPABILITY_REGISTRY) {
      const provider = this._providers.get(entry.provider_id);
      const avail = provider ? await provider.checkAvailability() : { available: false, reason: 'Adapter unavailable' };
      out.push({
        ...entry,
        runtime_platform: runtime,
        currently_available: Boolean(avail.available),
        availability_reason: avail.reason || '',
      });
    }
    return out;
  }

  async selectAndCheckAvailability(providerId) {
    const provider = this.getProvider(providerId);
    if (!provider) {
      throw new Error(`Unknown wearable provider '${providerId}'`);
    }
    return provider.checkAvailability();
  }

  async connectWithProvider(providerId, explicitDevice = null) {
    const provider = this.getProvider(providerId);
    if (!provider) {
      throw new Error(`Wearable provider '${providerId}' is not registered.`);
    }

    if (this._activeProvider && this._activeProvider !== provider) {
      await this.disconnect();
    }

    this._latestSnapshot = {
      ...this._latestSnapshot,
      status: 'connecting',
      error: null,
    };
    this._notify();

    try {
      const perm = await provider.requestPermissions();
      if (!perm.granted) {
        this._latestSnapshot = {
          ...this._latestSnapshot,
          status: 'permission_denied',
          error: perm.reason || 'Health sensor permission was denied.',
        };
        this._notify();
        return { connected: false, permissionDenied: true, reason: perm.reason };
      }

      let targetDevice = explicitDevice;
      if (!targetDevice) {
        const scanned = await provider.scanDevices();
        if (!scanned || scanned.length === 0) {
          this._latestSnapshot = {
            ...this._latestSnapshot,
            status: 'disconnected',
            error: 'No compatible wearable devices found during scan.',
          };
          this._notify();
          return { connected: false, reason: 'No devices found.' };
        }
        targetDevice = scanned[0];
      }

      const connectedDevice = await provider.connectDevice(targetDevice);
      this._bindActiveProvider(provider, connectedDevice);
      return {
        connected: true,
        device: connectedDevice,
        capabilities: provider.getCapabilities(),
        registryInfo: getDeviceCapabilities(connectedDevice.brand),
      };
    } catch (err) {
      const msg = err?.message || 'Failed to connect wearable device.';
      const denied = /denied|cancel|abort|permission/i.test(msg);
      this._latestSnapshot = {
        ...this._latestSnapshot,
        status: denied ? 'permission_denied' : 'error',
        error: msg,
      };
      this._notify();
      return { connected: false, error: msg };
    }
  }

  _bindActiveProvider(provider, device) {
    if (this._activeUnsub) {
      this._activeUnsub();
      this._activeUnsub = null;
    }
    this._activeProvider = provider;
    this._activeUnsub = provider.subscribeToMetrics((evt) => {
      if (evt.type === 'status') {
        const nextStatus = evt.payload?.status || 'disconnected';
        this._latestSnapshot = {
          ...this._latestSnapshot,
          status: nextStatus,
          device: evt.payload?.device || this._latestSnapshot.device,
          error: evt.payload?.reason || null,
        };
        this._notify();
      } else if (evt.type === 'metric') {
        this._handleIncomingPacket(evt.payload);
      }
    });

    this._latestSnapshot = {
      ...this._latestSnapshot,
      status: 'connected',
      error: null,
      device,
      capabilities: provider.getCapabilities(),
    };
    this._notify();
  }

  _handleIncomingPacket(packet) {
    if (!packet || packet.data_quality === 'invalid' || (packet.validation_errors && packet.validation_errors.length > 0)) {
      this._latestSnapshot = {
        ...this._latestSnapshot,
        rejected_samples_count: this._latestSnapshot.rejected_samples_count + 1,
      };
      this._notify();
      return;
    }

    const packetTsMs = Date.parse(packet.timestamp);
    const hr = packet.metrics?.heart_rate_bpm;
    const isOutOfOrder = Number.isFinite(packetTsMs) && packetTsMs < this._lastAcceptedHrTsMs;

    if (hr !== null && hr >= HR_BOUNDS.min && hr <= HR_BOUNDS.max) {
      this._sessionState.hrSamples.push({ bpm: hr, tsMs: packetTsMs });
      this._sessionState.maxHr = this._sessionState.maxHr === null ? hr : Math.max(this._sessionState.maxHr, hr);
      this._sessionState.minHr = this._sessionState.minHr === null ? hr : Math.min(this._sessionState.minHr, hr);
    }

    if (packet.metrics?.active_calories_kcal !== null && packet.metrics?.active_calories_kcal !== undefined) {
      this._sessionState.latestCalories = packet.metrics.active_calories_kcal;
    }
    if (packet.metrics?.total_calories_kcal !== null && packet.metrics?.total_calories_kcal !== undefined) {
      this._sessionState.latestTotalCalories = packet.metrics.total_calories_kcal;
    }
    if (packet.metrics?.steps !== null && packet.metrics?.steps !== undefined) {
      this._sessionState.latestSteps = packet.metrics.steps;
    }

    this._sessionState.history.push(packet);
    if (this._sessionState.history.length > 600) {
      this._sessionState.history.shift();
    }
    this._pendingUploadQueue.push(packet);

    if (isOutOfOrder) {
      // Store delayed reading cleanly in session history without overwriting newer live BPM
      this._latestSnapshot = {
        ...this._latestSnapshot,
        out_of_order_count: this._latestSnapshot.out_of_order_count + 1,
      };
      this._notify();
      return;
    }

    if (Number.isFinite(packetTsMs)) {
      this._lastAcceptedHrTsMs = packetTsMs;
    }

    const avgHr =
      this._sessionState.hrSamples.length > 0
        ? Math.round(
            this._sessionState.hrSamples.reduce((acc, s) => acc + s.bpm, 0) / this._sessionState.hrSamples.length
          )
        : null;

    const effectiveHr = hr !== null ? hr : this._latestSnapshot.metrics.heart_rate_bpm;
    const zone =
      effectiveHr !== null
        ? computePersonalizedHeartRateZone(effectiveHr, this._userAge, this._restingHr)
        : null;

    const elapsedSec =
      packet.metrics?.workout_duration_sec !== null
        ? packet.metrics.workout_duration_sec
        : this._sessionState.startedAtMs
        ? Math.round((Date.now() - this._sessionState.startedAtMs) / 1000)
        : null;

    this._latestSnapshot = {
      ...this._latestSnapshot,
      latest_packet: packet,
      data_quality: packet.data_quality,
      metric_meta: {
        ...this._latestSnapshot.metric_meta,
        ...packet.metric_meta,
      },
      metrics: {
        heart_rate_bpm: effectiveHr,
        active_calories_kcal: this._sessionState.latestCalories,
        total_calories_kcal: this._sessionState.latestTotalCalories,
        steps: this._sessionState.latestSteps,
        workout_duration_sec: elapsedSec,
        avg_heart_rate_bpm: avgHr,
        max_heart_rate_bpm: this._sessionState.maxHr,
        heart_rate_zone: zone,
      },
    };
    this._notify();
  }

  async startWorkoutMonitoring({ sessionId, exerciseName } = {}) {
    if (!this._activeProvider) {
      return { started: false, reason: 'No wearable connected.' };
    }
    this._sessionState = this._emptySessionState();
    this._sessionState.sessionId = sessionId || `wear-${Date.now()}`;
    this._sessionState.exerciseName = exerciseName || 'Workout';
    this._sessionState.startedAtMs = Date.now();
    this._lastAcceptedHrTsMs = 0;
    this._pendingUploadQueue = [];

    const res = await this._activeProvider.startWorkoutMonitoring({
      sessionId: this._sessionState.sessionId,
      exerciseName: this._sessionState.exerciseName,
    });
    this._latestSnapshot = {
      ...this._latestSnapshot,
      status: 'monitoring',
      error: null,
    };
    this._notify();
    return { started: true, sessionId: this._sessionState.sessionId, ...res };
  }

  async pauseWorkoutMonitoring() {
    if (!this._activeProvider) return;
    await this._activeProvider.pauseWorkoutMonitoring();
    this._latestSnapshot = { ...this._latestSnapshot, status: 'paused' };
    this._notify();
  }

  async resumeWorkoutMonitoring() {
    if (!this._activeProvider) return;
    await this._activeProvider.resumeWorkoutMonitoring();
    this._latestSnapshot = { ...this._latestSnapshot, status: 'monitoring' };
    this._notify();
  }

  async stopWorkoutMonitoring() {
    if (this._activeProvider) {
      await this._activeProvider.stopWorkoutMonitoring();
    }
    const summary = this.getSessionSummary();
    this._latestSnapshot = {
      ...this._latestSnapshot,
      status: this._activeProvider && this._latestSnapshot.device ? 'connected' : 'disconnected',
    };
    this._notify();
    return summary;
  }

  async disconnect() {
    if (this._activeUnsub) {
      this._activeUnsub();
      this._activeUnsub = null;
    }
    if (this._activeProvider) {
      try {
        await this._activeProvider.disconnectDevice();
      } catch (err) {
        // Ignore cleanup errors
      }
      this._activeProvider = null;
    }
    this._sessionState = this._emptySessionState();
    this._lastAcceptedHrTsMs = 0;
    this._pendingUploadQueue = [];
    this._latestSnapshot = this._emptySnapshot();
    this._notify();
    return { disconnected: true };
  }

  async revokePermissions() {
    if (this._activeProvider) {
      await this._activeProvider.revokePermissions();
    }
    return this.disconnect();
  }

  consumePendingMetrics() {
    if (!this._pendingUploadQueue.length) return [];
    const batch = this._pendingUploadQueue.slice();
    this._pendingUploadQueue = [];
    return batch;
  }

  getSessionSummary() {
    const samples = this._sessionState.hrSamples;
    const avgHr =
      samples.length > 0 ? Math.round(samples.reduce((s, x) => s + x.bpm, 0) / samples.length) : null;
    const durationSec = this._sessionState.startedAtMs
      ? Math.max(0, Math.round((Date.now() - this._sessionState.startedAtMs) / 1000))
      : null;

    // Early vs final sample HR trend for recovery/drift observation
    let recoveryDropBpm = null;
    if (samples.length >= 4 && this._sessionState.maxHr !== null) {
      const last = samples[samples.length - 1].bpm;
      if (this._sessionState.maxHr > last) {
        recoveryDropBpm = this._sessionState.maxHr - last;
      }
    }

    const missing = [];
    if (avgHr === null) missing.push('heart_rate_bpm');
    if (this._sessionState.latestCalories === null) missing.push('active_calories_kcal');
    if (this._sessionState.latestSteps === null) missing.push('steps');

    return {
      session_id: this._sessionState.sessionId,
      device: this._latestSnapshot.device,
      exercise_name: this._sessionState.exerciseName,
      workout_duration_sec: durationSec,
      avg_heart_rate_bpm: avgHr,
      max_heart_rate_bpm: this._sessionState.maxHr,
      min_heart_rate_bpm: this._sessionState.minHr,
      recovery_drop_bpm: recoveryDropBpm,
      active_calories_kcal: this._sessionState.latestCalories,
      total_calories_kcal: this._sessionState.latestTotalCalories,
      steps: this._sessionState.latestSteps,
      sample_count: samples.length,
      missing_metrics: missing,
    };
  }

  getSnapshot() {
    return this._latestSnapshot;
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    listener(this._latestSnapshot);
    return () => {
      this._listeners.delete(listener);
    };
  }

  _notify() {
    const snap = this._latestSnapshot;
    for (const cb of this._listeners) {
      try {
        cb(snap);
      } catch (err) {
        // Keep subscribers isolated
      }
    }
  }
}

export const wearableManager = new WearableManager();
