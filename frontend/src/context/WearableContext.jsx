import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useAuth } from './AuthContext';
import { wearableManager } from '../wearables/WearableManager';

const WearableContext = createContext(null);

export const WearableProviderWrapper = ({ children }) => {
  const { user } = useAuth();
  const [snapshot, setSnapshot] = useState(() => wearableManager.getSnapshot());
  const [compatibility, setCompatibility] = useState([]);
  const [backendConnectionId, setBackendConnectionId] = useState(null);
  const [activeSessionUuid, setActiveSessionUuid] = useState(null);
  const [latestReport, setLatestReport] = useState(null);
  const [bridgePairInfo, setBridgePairInfo] = useState(null);
  const [androidSyncStatus, setAndroidSyncStatus] = useState(null);

  const sessionUuidRef = useRef(null);
  sessionUuidRef.current = activeSessionUuid;

  const refreshAndroidSyncStatus = useCallback(async () => {
    if (!user) {
      setAndroidSyncStatus(null);
      return null;
    }
    try {
      const res = await axios.get('/api/v1/health-sync/status');
      setAndroidSyncStatus(res.data);
      return res.data;
    } catch {
      return null;
    }
  }, [user]);

  useEffect(() => {
    refreshAndroidSyncStatus();
  }, [refreshAndroidSyncStatus]);

  useEffect(() => {
    const unsub = wearableManager.subscribe(setSnapshot);
    wearableManager.listPlatformCompatibility().then(setCompatibility).catch(() => {});
    return unsub;
  }, []);

  useEffect(() => {
    wearableManager.setUserProfile({ age: user?.age || null });
  }, [user?.age]);

  // Background / foreground visibility handling
  useEffect(() => {
    const onVisibilityChange = async () => {
      if (!user) return;
      if (document.visibilityState === 'visible' && sessionUuidRef.current) {
        const batch = wearableManager.consumePendingMetrics();
        if (batch.length > 0) {
          try {
            await axios.post(`/api/wearables/sessions/${sessionUuidRef.current}/metrics`, {
              samples: batch.map((p) => ({
                heart_rate_bpm: p.metrics.heart_rate_bpm,
                active_calories_kcal: p.metrics.active_calories_kcal,
                total_calories_kcal: p.metrics.total_calories_kcal,
                steps: p.metrics.steps,
                timestamp: p.timestamp,
                source: p.source,
                measurement_kind: p.metric_meta?.heart_rate_bpm?.measurement_kind || 'measured',
                freshness: p.metric_meta?.heart_rate_bpm?.freshness || 'live',
                data_quality: p.data_quality,
              })),
            });
          } catch (err) {
            // Keep UI responsive offline
          }
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [user]);

  // Throttled metric batch sync to FastAPI (only when monitoring actively)
  useEffect(() => {
    if (snapshot.status !== 'monitoring' || !activeSessionUuid) return;
    const timer = setInterval(async () => {
      const batch = wearableManager.consumePendingMetrics();
      if (!batch.length || !sessionUuidRef.current) return;
      try {
        await axios.post(`/api/wearables/sessions/${sessionUuidRef.current}/metrics`, {
          samples: batch.map((p) => ({
            heart_rate_bpm: p.metrics.heart_rate_bpm,
            active_calories_kcal: p.metrics.active_calories_kcal,
            total_calories_kcal: p.metrics.total_calories_kcal,
            steps: p.metrics.steps,
            timestamp: p.timestamp,
            source: p.source,
            measurement_kind: p.metric_meta?.heart_rate_bpm?.measurement_kind || 'measured',
            freshness: p.metric_meta?.heart_rate_bpm?.freshness || 'live',
            data_quality: p.data_quality,
          })),
        });
      } catch (err) {
        // Resilient local state even if backend temporarily unreachable
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [snapshot.status, activeSessionUuid]);

  const connectDevice = useCallback(async (providerId, explicitDevice = null) => {
    const result = await wearableManager.connectWithProvider(providerId, explicitDevice);
    if (result.connected && result.device) {
      try {
        const res = await axios.post('/api/wearables/connections', {
          device_id: result.device.id || providerId,
          brand: result.device.brand,
          model: result.device.model,
          platform: result.device.platform || 'web',
          connection_method: result.device.connection_method || 'unknown',
          capabilities: result.capabilities || {},
          permissions_granted: true,
        });
        setBackendConnectionId(res.data?.id || null);
      } catch (err) {
        // Do not block local connection if metadata sync fails
      }
    }
    return result;
  }, []);

  const disconnectDevice = useCallback(async () => {
    await wearableManager.disconnect();
    if (backendConnectionId) {
      try {
        await axios.post(`/api/wearables/connections/${backendConnectionId}/disconnect`);
      } catch (err) {}
    }
    setActiveSessionUuid(null);
    setBridgePairInfo(null);
  }, [backendConnectionId]);

  const startWebBridgePairing = useCallback(async () => {
    const provider = wearableManager.getProvider('web_companion_bridge');
    const pairData = await provider.createPairSession();
    setBridgePairInfo(pairData);
    const res = await wearableManager.connectWithProvider('web_companion_bridge', {
      id: `bridge-${pairData.pair_code}`,
      brand: 'Companion Watch',
      model: `Bridge (${pairData.pair_code})`,
      platform: 'web',
      connection_method: 'Two-Side Web Companion Bridge',
      pair_code: pairData.pair_code,
      bridge_token: pairData.bridge_token,
    });
    try {
      const regRes = await axios.post('/api/wearables/connections', {
        device_id: `bridge-${pairData.pair_code}`,
        brand: 'Companion Watch',
        model: `Bridge (${pairData.pair_code})`,
        platform: 'web',
        connection_method: 'Two-Side Web Companion Bridge',
        capabilities: { liveHeartRate: true, spo2: false, sleep: false, steps: true },
        permissions_granted: true,
      });
      if (regRes.data?.id) setBackendConnectionId(regRes.data.id);
    } catch {}
    return { pairData, connection: res };
  }, []);

  const revokeAccess = useCallback(async () => {
    await wearableManager.revokePermissions();
    if (backendConnectionId) {
      try {
        await axios.post(`/api/wearables/connections/${backendConnectionId}/revoke`);
      } catch (err) {}
      setBackendConnectionId(null);
    }
    setActiveSessionUuid(null);
    setBridgePairInfo(null);
  }, [backendConnectionId]);

  const startMonitoring = useCallback(
    async ({ exerciseName = 'Workout' } = {}) => {
      if (!wearableManager.getSnapshot().device) {
        return { started: false, reason: 'No wearable connected.' };
      }
      const sessUuid = `wear-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
      const res = await wearableManager.startWorkoutMonitoring({ sessionId: sessUuid, exerciseName });
      if (res.started) {
        setActiveSessionUuid(sessUuid);
        const snap = wearableManager.getSnapshot();
        try {
          await axios.post('/api/wearables/sessions', {
            session_uuid: sessUuid,
            wearable_connection_id: backendConnectionId,
            exercise_name: exerciseName,
            device_brand: snap.device?.brand || 'Unknown',
            device_model: snap.device?.model || 'Wearable',
            connection_method: snap.device?.connection_method || 'unknown',
          });
        } catch (err) {}
      }
      return res;
    },
    [backendConnectionId]
  );

  const pauseMonitoring = useCallback(async () => {
    await wearableManager.pauseWorkoutMonitoring();
  }, []);

  const resumeMonitoring = useCallback(async () => {
    await wearableManager.resumeWorkoutMonitoring();
  }, []);

  const stopMonitoring = useCallback(async ({ workoutHistoryId = null, durationSeconds = null } = {}) => {
    const summary = await wearableManager.stopWorkoutMonitoring();
    const curUuid = sessionUuidRef.current;
    if (curUuid) {
      const remaining = wearableManager.consumePendingMetrics();
      try {
        if (remaining.length > 0) {
          await axios.post(`/api/wearables/sessions/${curUuid}/metrics`, {
            samples: remaining.map((p) => ({
              heart_rate_bpm: p.metrics.heart_rate_bpm,
              active_calories_kcal: p.metrics.active_calories_kcal,
              total_calories_kcal: p.metrics.total_calories_kcal,
              steps: p.metrics.steps,
              timestamp: p.timestamp,
              source: p.source,
              measurement_kind: p.metric_meta?.heart_rate_bpm?.measurement_kind || 'measured',
              freshness: p.metric_meta?.heart_rate_bpm?.freshness || 'live',
              data_quality: p.data_quality,
            })),
          });
        }
        const compRes = await axios.post(`/api/wearables/sessions/${curUuid}/complete`, {
          workout_history_id: workoutHistoryId,
          duration_seconds: durationSeconds ?? summary.workout_duration_sec,
        });
        setLatestReport(compRes.data);
        setActiveSessionUuid(null);
        return compRes.data;
      } catch (err) {}
    }
    setActiveSessionUuid(null);
    return summary;
  }, []);

  return (
    <WearableContext.Provider
      value={{
        snapshot,
        compatibility,
        activeSessionUuid,
        latestReport,
        bridgePairInfo,
        androidSyncStatus,
        refreshAndroidSyncStatus,
        connectDevice,
        disconnectDevice,
        startWebBridgePairing,
        revokeAccess,
        startMonitoring,
        pauseMonitoring,
        resumeMonitoring,
        stopMonitoring,
        refreshCompatibility: () => wearableManager.listPlatformCompatibility().then(setCompatibility),
      }}
    >
      {children}
    </WearableContext.Provider>
  );
};

export const useWearable = () => useContext(WearableContext);
