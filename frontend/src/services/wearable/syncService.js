import { wearableApi } from './wearableApi';

async function withRetry(fn, maxRetries = 2, baseDelayMs = 400) {
  let lastErr;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = err?.response?.status;
      // Do not retry 4xx validation or permission errors
      if (status && status >= 400 && status < 500) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((res) => setTimeout(res, baseDelayMs * Math.pow(2, attempt)));
      }
    }
  }
  throw lastErr;
}

export const syncService = {
  async syncNow({ deviceId = null, source = null, rawRecords = null, syncMode = 'manual' }) {
    return withRetry(() =>
      wearableApi.triggerSync({
        device_id: deviceId,
        source,
        sync_mode: syncMode,
        raw_records: rawRecords,
      })
    );
  },

  async pushRealtimeBatch({ deviceId, source = 'web_bluetooth', records }) {
    if (!records || records.length === 0) return null;
    return withRetry(() =>
      wearableApi.ingestBatch({
        device_id: deviceId,
        source,
        sync_mode: 'realtime',
        records,
      })
    );
  },
};
