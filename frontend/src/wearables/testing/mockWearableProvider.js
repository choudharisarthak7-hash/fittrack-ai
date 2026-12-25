/**
 * MockWearableProvider — FOR AUTOMATED TESTS ONLY.
 * Strictly separated from production watch adapters and never registered as real hardware.
 */
import { WearableProvider } from '../WearableProvider.js';
import { buildUnifiedMetricPacket } from '../types.js';

export class MockWearableProvider extends WearableProvider {
  constructor(options = {}) {
    super('mock_test_wearable', {
      brand: options.brand || 'TestWatch',
      model: options.model || 'Simulated Sensor (Unit Test)',
      platform: options.platform || 'test',
      isMock: true,
    });
    this._capabilities = {
      provider_id: 'mock_test_wearable',
      live_heart_rate: options.live_heart_rate ?? true,
      calories: options.calories ?? true,
      steps: options.steps ?? true,
      historical_sync: Boolean(options.historical_sync),
      battery_level: false,
    };
    this._permissionGranted = options.permissionGranted ?? true;
    this._sessionId = null;
  }

  async checkAvailability() {
    return { available: true, platform: this.metadata.platform, reason: 'Test harness provider' };
  }

  async requestPermissions() {
    if (!this._permissionGranted) {
      this._status = 'permission_denied';
      this._emitStatus({ reason: 'Mock permission denied' });
      return { granted: false, reason: 'Permission denied in test scenario', scopes: [] };
    }
    return { granted: true, reason: 'Mock permission granted', scopes: ['heart_rate', 'calories', 'steps'] };
  }

  async scanDevices() {
    return [
      {
        id: 'mock-dev-1',
        brand: this.metadata.brand,
        model: this.metadata.model,
        platform: this.metadata.platform,
        connection_method: 'Mock Test Harness',
      },
    ];
  }

  async connectDevice(device) {
    const perm = await this.requestPermissions();
    if (!perm.granted) throw new Error(perm.reason);
    this._connectedDevice = {
      id: device?.id || 'mock-dev-1',
      brand: device?.brand || this.metadata.brand,
      model: device?.model || this.metadata.model,
      platform: this.metadata.platform,
      connection_method: 'Mock Test Harness',
      connection_status: 'connected',
    };
    this._status = 'connected';
    this._emitStatus();
    return this._connectedDevice;
  }

  async startWorkoutMonitoring(sessionContext = {}) {
    if (!this._connectedDevice) throw new Error('Not connected');
    this._sessionId = sessionContext.sessionId || 'test-session';
    this._status = 'monitoring';
    this._emitStatus();
    return { status: 'monitoring' };
  }

  emitSample(rawMetrics, source = 'mock_wearable') {
    if (this._status !== 'monitoring') return null;
    const packet = buildUnifiedMetricPacket({
      sessionId: this._sessionId,
      device: { ...this._connectedDevice, connection_status: this._status },
      rawMetrics,
      source,
    });
    this._emitMetric(packet);
    return packet;
  }

  simulateDisconnect() {
    this._status = 'disconnected';
    if (this._connectedDevice) {
      this._connectedDevice = { ...this._connectedDevice, connection_status: 'disconnected' };
    }
    this._emitStatus({ reason: 'simulated_disconnect' });
  }

  getCapabilities() {
    return { ...this._capabilities };
  }
}
