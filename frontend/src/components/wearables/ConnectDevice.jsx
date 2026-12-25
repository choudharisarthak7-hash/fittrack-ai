import React, { useState } from 'react';
import { X, Bluetooth, Smartphone, Cloud, AlertCircle, CheckCircle2 } from 'lucide-react';
import { isWebBluetoothSupported, requestAndConnectBleDevice } from '../../services/wearable/bluetoothService';

export const ConnectDevice = ({
  isOpen,
  providers = [],
  onClose,
  onRegisterDevice,
  onLiveBleMeasurement,
  onAuthorizeProvider,
}) => {
  const [tab, setTab] = useState('ble'); // ble | mobile | cloud
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  if (!isOpen) return null;

  const bleSupported = isWebBluetoothSupported();

  const handleBlePair = async (broad = false) => {
    setError('');
    setStatusMsg('');
    setConnecting(true);
    try {
      const session = await requestAndConnectBleDevice({
        useBroadDiscovery: broad,
        onHeartRate: (hr) => onLiveBleMeasurement && onLiveBleMeasurement('heart_rate', hr),
        onSpo2: (spo2) => onLiveBleMeasurement && onLiveBleMeasurement('spo2', spo2),
      });

      await onRegisterDevice(
        {
          device_name: session.deviceName,
          manufacturer: session.manufacturer,
          gateway_type: 'web_bluetooth',
          external_device_id: session.externalDeviceId,
          battery_level: session.batteryLevel,
          supported_metrics: session.supportedMetrics,
          capabilities: { services: session.discoveredServices },
          granted_metrics: session.supportedMetrics,
        },
        session
      );
      setStatusMsg(`Connected to ${session.deviceName} (${session.discoveredServices.join(', ')}).`);
      setTimeout(() => onClose(), 800);
    } catch (err) {
      setError(err.message || 'Bluetooth pairing cancelled or failed.');
    } finally {
      setConnecting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md">
      <div className="glass-card w-full max-w-2xl rounded-3xl p-6 border border-slate-800 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-black text-white">Connect Wearable Device</h2>
            <p className="text-xs text-slate-400 mt-1">
              Choose standard Web Bluetooth (browser), Android Health Connect / Apple HealthKit companion, or approved manufacturer APIs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Gateway Tabs */}
        <div className="grid grid-cols-3 gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
          {[
            { id: 'ble', label: 'Web Bluetooth (BLE)', icon: Bluetooth },
            { id: 'mobile', label: 'Android / iOS Gateway', icon: Smartphone },
            { id: 'cloud', label: 'Manufacturer APIs', icon: Cloud },
          ].map((tItem) => {
            const Icon = tItem.icon;
            return (
              <button
                key={tItem.id}
                type="button"
                onClick={() => {
                  setTab(tItem.id);
                  setError('');
                  setStatusMsg('');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                  tab === tItem.id ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="hidden sm:inline">{tItem.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {statusMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* TAB 1: WEB BLUETOOTH */}
        {tab === 'ble' && (
          <div className="space-y-4">
            {!bleSupported ? (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs space-y-1">
                <strong>Browser Web Bluetooth Unavailable</strong>
                <p>
                  Your current browser does not expose <code>navigator.bluetooth</code>. Use Google Chrome or Microsoft Edge over HTTPS / localhost, or sync via the Android Health Connect / Apple HealthKit mobile gateway.
                </p>
              </div>
            ) : (
              <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                <h4 className="text-sm font-extrabold text-white">Pair Standard GATT Wearable</h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Scans directly in the browser for Bluetooth LE devices exposing standard <strong>Heart Rate Service (0x180D / 0x2A37)</strong>, <strong>Pulse Oximeter (0x1822)</strong>, and <strong>Battery (0x180F)</strong>. Proprietary vendor-locked smartwatches (e.g., boAt, Noise, Xiaomi without HR Broadcast enabled) must connect via Android Health Connect or Apple HealthKit.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={() => handleBlePair(false)}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-xs shadow-lg flex items-center gap-2"
                  >
                    <Bluetooth className="w-4 h-4" />
                    <span>{connecting ? 'Waiting for Device Picker...' : 'Scan Health BLE Devices'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={() => handleBlePair(true)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700"
                  >
                    Broad Device Scan
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MOBILE HEALTH GATEWAYS */}
        {tab === 'mobile' && (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
              <h4 className="text-sm font-extrabold text-white">Android Health Connect Companion</h4>
              <p className="text-xs text-slate-400">
                Supports Samsung Health, Xiaomi Mi Fitness, boAt Crest, NoiseFit, and Wear OS watches via Android Health Connect incremental sync (<code>mobile_gateways/android_health_connect</code>). Authenticates with your FitTrack AI Bearer JWT and posts normalized records to <code>/api/v1/wearables/health-data/batch</code>.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await onRegisterDevice({
                    device_name: 'Android Health Connect Gateway',
                    manufacturer: 'Android Health Connect',
                    gateway_type: 'health_connect',
                    external_device_id: 'hc-android-gateway',
                    supported_metrics: ['heart_rate', 'spo2', 'steps', 'active_energy', 'total_energy', 'sleep_session', 'sleep_stage', 'distance', 'workout'],
                    granted_metrics: ['heart_rate', 'spo2', 'steps', 'active_energy', 'sleep_session'],
                  });
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs"
              >
                Register Health Connect Gateway
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
              <h4 className="text-sm font-extrabold text-white">Apple HealthKit iOS Companion (Swift)</h4>
              <p className="text-xs text-slate-400">
                Native Swift companion app (<code>mobile_gateways/ios_healthkit</code>) reading Apple Watch HealthKit HR, SpO2, Sleep Analysis, Steps, Active Energy, and Workouts via background delivery & anchored queries.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await onRegisterDevice({
                    device_name: 'Apple Watch / HealthKit iOS Gateway',
                    manufacturer: 'Apple',
                    gateway_type: 'healthkit',
                    external_device_id: 'hk-ios-gateway',
                    supported_metrics: ['heart_rate', 'spo2', 'steps', 'active_energy', 'total_energy', 'sleep_session', 'distance', 'workout'],
                    granted_metrics: ['heart_rate', 'spo2', 'steps', 'active_energy', 'sleep_session'],
                  });
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-extrabold text-xs"
              >
                Register Apple HealthKit Gateway
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: MANUFACTURER ECOSYSTEMS */}
        {tab === 'cloud' && (
          <div className="space-y-2.5">
            {providers.map((p) => (
              <div
                key={p.provider_key}
                className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <h4 className="text-xs font-extrabold text-white">{p.display_name}</h4>
                  <p className="text-[11px] text-cyan-400 font-semibold">{p.integration_path}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{p.notes}</p>
                </div>
                {p.oauth_supported ? (
                  <button
                    type="button"
                    onClick={() => onAuthorizeProvider(p.provider_key)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 ${
                      p.oauth_configured
                        ? 'bg-cyan-600 hover:bg-cyan-500 text-white'
                        : 'bg-slate-800 text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {p.oauth_configured ? 'Authorize OAuth' : 'Env Setup Required'}
                  </button>
                ) : (
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                    Via Mobile Gateway
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
