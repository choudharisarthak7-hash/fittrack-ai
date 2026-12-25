/**
 * Unified WearableProvider Contract
 * Every platform adapter (Android Health Connect, Wear OS, iOS HealthKit, Web BLE, Manufacturer wrappers)
 * implements this exact async contract.
 */

export class WearableProvider {
  constructor(id, metadata = {}) {
    this.id = id;
    this.metadata = metadata;
    this._listeners = new Set();
    this._status = 'disconnected'; // disconnected | connecting | connected | monitoring | paused | permission_denied | error
    this._connectedDevice = null;
  }

  async checkAvailability() {
    return {
      available: false,
      reason: 'Not implemented in base provider',
      platform: 'unknown',
    };
  }

  async requestPermissions() {
    return {
      granted: false,
      reason: 'Not implemented in base provider',
      scopes: [],
    };
  }

  async revokePermissions() {
    await this.disconnectDevice();
    return { revoked: true };
  }

  async scanDevices() {
    return [];
  }

  async connectDevice(_device) {
    throw new Error('connectDevice() must be implemented by provider');
  }

  async disconnectDevice() {
    this._status = 'disconnected';
    this._connectedDevice = null;
    this._emitStatus();
    return { disconnected: true };
  }

  async startWorkoutMonitoring(_sessionContext = {}) {
    throw new Error('startWorkoutMonitoring() must be implemented by provider');
  }

  async pauseWorkoutMonitoring() {
    if (this._status === 'monitoring') {
      this._status = 'paused';
      this._emitStatus();
    }
    return { status: this._status };
  }

  async resumeWorkoutMonitoring() {
    if (this._status === 'paused') {
      this._status = 'monitoring';
      this._emitStatus();
    }
    return { status: this._status };
  }

  async stopWorkoutMonitoring() {
    if (this._status === 'monitoring' || this._status === 'paused') {
      this._status = this._connectedDevice ? 'connected' : 'disconnected';
      this._emitStatus();
    }
    return { status: this._status };
  }

  getCapabilities() {
    return {
      provider_id: this.id,
      live_heart_rate: false,
      calories: false,
      steps: false,
      historical_sync: false,
      battery_level: false,
    };
  }

  getConnectionStatus() {
    return {
      status: this._status,
      device: this._connectedDevice,
    };
  }

  subscribeToMetrics(listener) {
    if (typeof listener !== 'function') return () => {};
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  _emitMetric(packet) {
    for (const cb of this._listeners) {
      try {
        cb({ type: 'metric', payload: packet });
      } catch (err) {
        // Isolate subscriber exceptions so sensor stream stays stable
      }
    }
  }

  _emitStatus(extra = {}) {
    for (const cb of this._listeners) {
      try {
        cb({
          type: 'status',
          payload: {
            status: this._status,
            device: this._connectedDevice,
            ...extra,
          },
        });
      } catch (err) {
        // Ignore subscriber errors
      }
    }
  }
}
