/**
 * Device Capability Registry
 * Honestly documents which metrics and integration methods are genuinely supported
 * per watch family & runtime environment (Web Browser vs Android Capacitor vs iOS Capacitor).
 * Never claims universal live streaming without the required platform bridge or watch broadcast.
 */

export const DEVICE_CAPABILITY_REGISTRY = [
  {
    id: 'ble-hr-generic',
    brand: 'Bluetooth LE',
    model: 'Standard BLE Heart Rate Monitor / Broadcast Watch',
    platforms: ['web', 'android', 'ios'],
    connection_method: 'Bluetooth LE Heart Rate Service (0x180D / 0x2A37)',
    provider_id: 'web_ble_hr',
    available_metrics: ['heart_rate_bpm', 'energy_expended_optional'],
    live_heart_rate_supported: true,
    calories_available: 'optional_from_sensor',
    steps_available: false,
    limitations:
      'Streams genuine live BPM in Web Bluetooth browsers (Chrome/Edge/Android Chrome) or native CoreBluetooth/Android BLE. Does not report steps unless paired with a platform health store.',
  },
  {
    id: 'samsung-galaxy-watch',
    brand: 'Samsung',
    model: 'Galaxy Watch (Wear OS 3/4/5 / One UI Watch)',
    platforms: ['android', 'web'],
    connection_method: 'Wear OS Health Services (live) + Android Health Connect (sync) or BLE HR Broadcast',
    provider_id: 'samsung_galaxy_watch',
    available_metrics: ['heart_rate_bpm', 'active_calories_kcal', 'total_calories_kcal', 'steps'],
    live_heart_rate_supported: 'requires_wearos_companion_or_ble_broadcast',
    calories_available: 'synchronized_via_health_connect_or_wearos',
    steps_available: 'synchronized_via_health_connect',
    limitations:
      'Health Connect provides periodic/post-workout records rather than continuous second-by-second streaming. Live BPM requires either a Wear OS Health Services watch companion app or third-party HR BLE broadcast on the watch.',
  },
  {
    id: 'google-pixel-watch',
    brand: 'Google',
    model: 'Pixel Watch (Wear OS)',
    platforms: ['android', 'web'],
    connection_method: 'Wear OS Health Services (live) + Android Health Connect / Fitbit Sync',
    provider_id: 'pixel_watch',
    available_metrics: ['heart_rate_bpm', 'active_calories_kcal', 'total_calories_kcal', 'steps'],
    live_heart_rate_supported: 'requires_wearos_companion_or_ble_broadcast',
    calories_available: 'synchronized_via_health_connect',
    steps_available: 'synchronized_via_health_connect',
    limitations:
      'Continuous live BPM on Android requires a Wear OS Health Services companion module or BLE HR broadcast; Health Connect syncs workout calories & steps periodically.',
  },
  {
    id: 'apple-watch',
    brand: 'Apple',
    model: 'Apple Watch (watchOS)',
    platforms: ['ios'],
    connection_method: 'iOS HealthKit + WatchKit (HKWorkoutSession + HKLiveWorkoutBuilder)',
    provider_id: 'ios_healthkit_watch',
    available_metrics: ['heart_rate_bpm', 'active_calories_kcal', 'total_calories_kcal', 'steps'],
    live_heart_rate_supported: 'requires_ios_native_capacitor_and_watch_companion',
    calories_available: true,
    steps_available: true,
    limitations:
      'Requires packaging FitTrack AI via Capacitor for iOS with HealthKit entitlements and an Apple Watch workout companion (HKWorkoutSession / HKLiveWorkoutBuilder). Unavailable in desktop or Android browsers.',
  },
  {
    id: 'noise-smartwatch',
    brand: 'Noise',
    model: 'Noise ColorFit / Pro Series',
    platforms: ['android', 'ios', 'web'],
    connection_method: 'Health Connect / Apple Health Sync (via NoiseFit) or BLE HR Broadcast (select models)',
    provider_id: 'noise_companion',
    available_metrics: ['heart_rate_bpm', 'active_calories_kcal', 'steps'],
    live_heart_rate_supported: 'limited_model_dependent',
    calories_available: 'post_workout_sync_only',
    steps_available: 'post_workout_sync_only',
    limitations:
      'Most Noise RTOS watches use proprietary Bluetooth protocols managed by the NoiseFit app and do not expose direct third-party live BLE HR streaming. Connect NoiseFit to Health Connect (Android) or Apple Health (iOS) for synced data.',
  },
  {
    id: 'boat-smartwatch',
    brand: 'boAt',
    model: 'boAt Wave / Xtend / Lunar Series',
    platforms: ['android', 'ios', 'web'],
    connection_method: 'Health Connect / Apple Health Sync (via boAt Crest) or BLE HR Broadcast (select models)',
    provider_id: 'boat_companion',
    available_metrics: ['heart_rate_bpm', 'active_calories_kcal', 'steps'],
    live_heart_rate_supported: 'limited_model_dependent',
    calories_available: 'post_workout_sync_only',
    steps_available: 'post_workout_sync_only',
    limitations:
      'Many boAt watches only expose workout/step records after syncing through the boAt Crest companion app into Health Connect or HealthKit, unless your watch firmware supports standard BLE Heart Rate Service (0x180D).',
  },
];

export function detectRuntimePlatform() {
  if (typeof window !== 'undefined' && window.Capacitor && typeof window.Capacitor.getPlatform === 'function') {
    const plat = window.Capacitor.getPlatform();
    if (plat === 'android' || plat === 'ios') {
      return { runtime: 'capacitor', platform: plat };
    }
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  return {
    runtime: 'web_browser',
    platform: isAndroid ? 'android_browser' : isIOS ? 'ios_browser' : 'desktop_browser',
  };
}

export function getDeviceCapabilities(brandOrId) {
  const q = String(brandOrId || '').toLowerCase();
  return (
    DEVICE_CAPABILITY_REGISTRY.find(
      (d) => d.id.toLowerCase() === q || d.brand.toLowerCase() === q || d.model.toLowerCase().includes(q)
    ) || DEVICE_CAPABILITY_REGISTRY[0]
  );
}
