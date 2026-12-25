import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { wearableApi } from '../services/wearable/wearableApi';
import { syncService } from '../services/wearable/syncService';
import {
  connectGattServer,
  getPreviouslyGrantedBleDevices,
} from '../services/wearable/bluetoothService';

const WearableContext = createContext(null);

export function formatWearableDisplayName(rawName, manufacturer) {
  const n = (rawName || '').trim();
  const lower = n.toLowerCase();
  if (lower.includes('stormcall3') || lower.includes('storm call 3') || lower.includes('e995')) {
    return 'boAt Storm Call 3';
  }
  if (n && manufacturer && manufacturer !== 'BLE Standard Device' && !lower.includes(manufacturer.toLowerCase())) {
    return `${manufacturer} ${n}`;
  }
  return n || 'BLE Wearable';
}

export const WearableProvider = ({ children }) => {
  const [devices, setDevices] = useState([]);
  const [summary, setSummary] = useState(null);
  const [activeBleSession, setActiveBleSession] = useState(null);
  const [bleConnectionState, setBleConnectionState] = useState('disconnected'); // disconnected | connecting | connected | error
  const [liveMetrics, setLiveMetrics] = useState({
    heart_rate: null, // { value, unit, measuredAt, format, deviceName }
    spo2: null,       // { value, unit, measuredAt, measurementKind, deviceName }
  });
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  const bleSessionsRef = useRef({});
  const realtimeBufferRef = useRef({});
  const lastSampleRef = useRef({}); // For duplicate notification suppression

  const refreshWearables = useCallback(async () => {
    try {
      const [devs, sum] = await Promise.all([
        wearableApi.listDevices(),
        wearableApi.getHealthSummary(),
      ]);
      setDevices(devs || []);
      setSummary(sum || null);
      return { devs, sum };
    } catch {
      return null;
    }
  }, []);

  const flushRealtimeBleBuffers = useCallback(async () => {
    const entries = Object.entries(realtimeBufferRef.current);
    let flushedAny = false;
    for (const [devIdStr, records] of entries) {
      if (!records || records.length === 0) continue;
      const batch = [...records];
      realtimeBufferRef.current[devIdStr] = [];
      try {
        const numericId = Number(devIdStr);
        await syncService.pushRealtimeBatch({
          deviceId: Number.isNaN(numericId) ? null : numericId,
          source: 'web_bluetooth',
          records: batch,
        });
        flushedAny = true;
      } catch (err) {
        console.warn('Realtime BLE batch flush failed', err);
      }
    }
    if (flushedAny) {
      await refreshWearables();
    }
  }, [refreshWearables]);

  const handleLiveBleMeasurement = useCallback((backendDeviceId, metricType, reading, deviceDisplayName = 'boAt Storm Call 3') => {
    const rawVal = metricType === 'heart_rate' ? reading.bpm : reading.spo2;
    const measuredAt = reading.measuredAt || new Date().toISOString();

    // Reject invalid measurements outside physiological range before updating state or backend
    if (typeof rawVal !== 'number' || Number.isNaN(rawVal)) return;
    if (metricType === 'heart_rate' && (rawVal < 25 || rawVal > 240)) return;
    if (metricType === 'spo2' && (rawVal < 50 || rawVal > 100)) return;

    // Deduplicate identical burst notifications within 900ms
    const dedupKey = `${backendDeviceId || 'live'}:${metricType}`;
    const prev = lastSampleRef.current[dedupKey];
    const nowMs = Date.parse(measuredAt) || Date.now();
    if (prev && prev.value === rawVal && nowMs - prev.tsMs < 900) {
      return;
    }
    lastSampleRef.current[dedupKey] = { value: rawVal, tsMs: nowMs };

    setLastUpdatedAt(measuredAt);
    setLiveMetrics((curr) => ({
      ...curr,
      [metricType]: {
        value: rawVal,
        unit: metricType === 'heart_rate' ? 'bpm' : '%',
        measuredAt,
        format: reading.format || reading.measurementKind || 'standard',
        deviceName: deviceDisplayName,
      },
    }));

    const key = String(backendDeviceId || 'ble');
    if (!realtimeBufferRef.current[key]) realtimeBufferRef.current[key] = [];
    realtimeBufferRef.current[key].push({
      metric_type: metricType,
      value: rawVal,
      unit: metricType === 'heart_rate' ? 'bpm' : '%',
      measured_at: measuredAt,
      source: 'web_bluetooth',
      external_record_id: `ble:${reading.deviceId || key}:${metricType}:${measuredAt}`,
      metadata: {
        device_label: deviceDisplayName,
        format: reading.format || reading.measurementKind || 'standard',
        sensor_contact: reading.sensorContactDetected ?? null,
        rr_intervals_ms: reading.rrIntervalsMs || [],
      },
    });
  }, []);

  const attachBleSession = useCallback(
    async (session, backendDeviceId = null) => {
      if (!session?.device) return;
      const displayName = formatWearableDisplayName(session.deviceName, session.manufacturer);
      if (backendDeviceId != null) {
        bleSessionsRef.current[backendDeviceId] = session;
      }

      setActiveBleSession({
        ...session,
        backendDeviceId,
        displayName,
      });
      setBleConnectionState(session.device?.gatt?.connected ? 'connected' : 'disconnected');

      // Ensure live notifications bind cleanly onto context handler
      try {
        const rebound = await connectGattServer(session.device, {
          onHeartRate: (hr) => handleLiveBleMeasurement(backendDeviceId, 'heart_rate', hr, displayName),
          onSpo2: (spo2) => handleLiveBleMeasurement(backendDeviceId, 'spo2', spo2, displayName),
          onDisconnected: async () => {
            setBleConnectionState('disconnected');
            if (backendDeviceId != null) {
              await wearableApi
                .updateDevice(backendDeviceId, { connection_status: 'disconnected' })
                .catch(() => {});
              refreshWearables();
            }
          },
        });
        const merged = { ...rebound, backendDeviceId, displayName };
        if (backendDeviceId != null) {
          bleSessionsRef.current[backendDeviceId] = merged;
        }
        setActiveBleSession(merged);
        setBleConnectionState('connected');
      } catch (err) {
        setBleConnectionState('error');
        console.warn('Attach BLE session failed:', err);
      }
    },
    [handleLiveBleMeasurement, refreshWearables]
  );

  const disconnectDeviceSession = useCallback(
    async (deviceId = null) => {
      const target = deviceId != null ? bleSessionsRef.current[deviceId] : activeBleSession;
      if (target?.disconnect) {
        target.disconnect();
      }
      if (deviceId != null) {
        delete bleSessionsRef.current[deviceId];
      }
      setBleConnectionState('disconnected');
      setActiveBleSession((curr) =>
        deviceId == null || curr?.backendDeviceId === deviceId ? null : curr
      );
      if (deviceId != null) {
        await wearableApi.updateDevice(deviceId, { connection_status: 'disconnected' }).catch(() => {});
        await refreshWearables();
      }
    },
    [activeBleSession, refreshWearables]
  );

  useEffect(() => {
    (async () => {
      const loaded = await refreshWearables();
      const granted = await getPreviouslyGrantedBleDevices();
      const connectedWatch = granted.find((d) => d.gatt?.connected);
      if (connectedWatch) {
        const pairedMatch = (loaded?.devs || []).find(
          (d) => d.external_device_id === connectedWatch.id || d.gateway_type === 'web_bluetooth'
        );
        await attachBleSession(
          {
            device: connectedWatch,
            server: connectedWatch.gatt,
            deviceName: connectedWatch.name || 'BLE Wearable',
            manufacturer: pairedMatch?.manufacturer || 'BLE Standard Device',
            externalDeviceId: connectedWatch.id,
          },
          pairedMatch?.id || null
        );
      }
    })();

    const timer = setInterval(flushRealtimeBleBuffers, 8000);
    return () => clearInterval(timer);
  }, [attachBleSession, flushRealtimeBleBuffers, refreshWearables]);

  // Determine the active/paired device label for attribution (defaults to paired Storm Call 3 or active BLE name)
  const pairedWatch = devices.find((d) => d.is_active) || devices[0] || null;
  const connectedDeviceLabel =
    activeBleSession?.displayName ||
    (pairedWatch ? formatWearableDisplayName(pairedWatch.device_name, pairedWatch.manufacturer) : null);

  return (
    <WearableContext.Provider
      value={{
        devices,
        summary,
        activeBleSession,
        bleSessionsRef,
        realtimeBufferRef,
        bleConnectionState,
        liveMetrics,
        lastUpdatedAt,
        connectedDeviceLabel,
        refreshWearables,
        flushRealtimeBleBuffers,
        handleLiveBleMeasurement,
        attachBleSession,
        disconnectDeviceSession,
      }}
    >
      {children}
    </WearableContext.Provider>
  );
};

export const useWearable = () => useContext(WearableContext);
