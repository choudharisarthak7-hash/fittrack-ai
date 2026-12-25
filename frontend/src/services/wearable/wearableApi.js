import axios from 'axios';

export const wearableApi = {
  // Devices
  listDevices: () => axios.get('/api/v1/wearables/devices').then((r) => r.data),
  registerDevice: (payload) => axios.post('/api/v1/wearables/devices', payload).then((r) => r.data),
  getDevice: (id) => axios.get(`/api/v1/wearables/devices/${id}`).then((r) => r.data),
  updateDevice: (id, payload) => axios.patch(`/api/v1/wearables/devices/${id}`, payload).then((r) => r.data),
  deleteDevice: (id) => axios.delete(`/api/v1/wearables/devices/${id}`).then((r) => r.data),

  // Sync & Batch Ingestion
  triggerSync: (payload) => axios.post('/api/v1/wearables/sync', payload).then((r) => r.data),
  ingestBatch: (payload) => axios.post('/api/v1/wearables/health-data/batch', payload).then((r) => r.data),
  getSyncHistory: (deviceId = null, limit = 25) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (deviceId) params.set('device_id', String(deviceId));
    return axios.get(`/api/v1/wearables/sync/history?${params.toString()}`).then((r) => r.data);
  },

  // Providers & Permissions
  listProviders: () => axios.get('/api/v1/wearables/providers').then((r) => r.data),
  authorizeProvider: (providerKey, payload = {}) =>
    axios.post(`/api/v1/wearables/providers/${providerKey}/authorize`, payload).then((r) => r.data),
  disconnectProvider: (providerKey) =>
    axios.delete(`/api/v1/wearables/providers/${providerKey}/disconnect`).then((r) => r.data),
  getPermissions: () => axios.get('/api/v1/wearables/providers/permissions').then((r) => r.data),
  updatePermissions: (payload) =>
    axios.put('/api/v1/wearables/providers/permissions', payload).then((r) => r.data),

  // Normalized Health Endpoints
  getHealthSummary: () => axios.get('/api/v1/health/summary').then((r) => r.data),
  getHeartRate: (limit = 30) => axios.get(`/api/v1/health/heart-rate?limit=${limit}`).then((r) => r.data),
  getSpo2: (limit = 30) => axios.get(`/api/v1/health/spo2?limit=${limit}`).then((r) => r.data),
  getSleep: (limit = 30) => axios.get(`/api/v1/health/sleep?limit=${limit}`).then((r) => r.data),
  getCalories: (limit = 30) => axios.get(`/api/v1/health/calories?limit=${limit}`).then((r) => r.data),
  getSteps: (limit = 30) => axios.get(`/api/v1/health/steps?limit=${limit}`).then((r) => r.data),

  // Google Fit & Health Connect Capability Audit & Export Import
  getHealthConnectDiagnostic: () =>
    axios.get('/api/wearables/health-connect/diagnostic').then((r) => r.data),
  submitHealthConnectDiagnostic: (payload) =>
    axios.post('/api/wearables/health-connect/diagnostic', payload).then((r) => r.data),
  importGoogleFitRecords: (payload) =>
    axios.post('/api/wearables/import/google-fit', payload).then((r) => r.data),
};
