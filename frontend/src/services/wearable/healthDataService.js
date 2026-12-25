import { wearableApi } from './wearableApi';

export const healthDataService = {
  async fetchUnifiedSummary() {
    return wearableApi.getHealthSummary();
  },

  async fetchMetricHistory(metricType, limit = 30) {
    switch (metricType) {
      case 'heart_rate':
        return wearableApi.getHeartRate(limit);
      case 'spo2':
        return wearableApi.getSpo2(limit);
      case 'sleep':
        return wearableApi.getSleep(limit);
      case 'calories':
        return wearableApi.getCalories(limit);
      case 'steps':
        return wearableApi.getSteps(limit);
      default:
        return wearableApi.getHealthSummary();
    }
  },
};
