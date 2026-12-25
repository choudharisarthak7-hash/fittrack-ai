import axios from 'axios';

/**
 * Web Push & Native Android (Capacitor LocalNotifications) Bridge
 * - On Web/Desktop/PWA: Registers Service Worker (/sw.js) and subscribes to VAPID Web Push.
 * - On Android Capacitor build: Uses @capacitor/local-notifications with AlarmManager exact scheduling
 *   (allowWhileIdle + channel actions + boot reschedule).
 */

export function isNativeAndroid() {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.());
}

export function getNotificationSupportInfo() {
  const hasNotificationAPI = typeof window !== 'undefined' && 'Notification' in window;
  const hasServiceWorker = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const hasPushManager = typeof window !== 'undefined' && 'PushManager' in window;
  const hasVibration = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  const permission = hasNotificationAPI ? Notification.permission : 'unsupported';

  return {
    nativeAndroid: isNativeAndroid(),
    hasNotificationAPI,
    hasServiceWorker,
    hasPushManager,
    hasVibration,
    permission,
  };
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    return reg;
  } catch (err) {
    console.warn('Service worker registration failed:', err);
    return null;
  }
}

export async function requestNotificationPermissionAndSubscribe() {
  if (isNativeAndroid()) {
    const LocalNotifications = window.Capacitor?.Plugins?.LocalNotifications;
    if (LocalNotifications) {
      const res = await LocalNotifications.requestPermissions();
      return {
        permission: res.display === 'granted' ? 'granted' : 'denied',
        pushSubscribed: true,
        mode: 'capacitor_android',
      };
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { permission: 'unsupported', pushSubscribed: false, mode: 'in_app' };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return { permission, pushSubscribed: false, mode: 'in_app' };
  }

  const pushSubscribed = await ensureWebPushSubscription();
  return { permission, pushSubscribed, mode: pushSubscribed ? 'web_push' : 'local_notification' };
}

export async function ensureWebPushSubscription() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return false;
    }
    if (Notification.permission !== 'granted') {
      return false;
    }

    const registration = await registerServiceWorker();
    if (!registration) return false;

    const { data: keyData } = await axios.get('/api/reminders/push/vapid-public-key');
    const vapidPublicKey = keyData?.public_key;
    if (!vapidPublicKey) return false;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    const subJson = subscription.toJSON();
    await axios.post('/api/reminders/push/subscribe', {
      endpoint: subJson.endpoint,
      keys: subJson.keys,
      user_agent: navigator.userAgent || '',
    });
    return true;
  } catch (err) {
    console.warn('Web Push subscription warning (falling back to foreground/SW notifications):', err);
    return false;
  }
}

export async function showBrowserNotification(payload) {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  try {
    const reg = await registerServiceWorker();
    if (reg && reg.active) {
      reg.active.postMessage({ type: 'SHOW_LOCAL_NOTIFICATION', payload });
      return true;
    }
    if (reg && reg.showNotification) {
      await reg.showNotification(payload.title || 'FitTrack AI Alarm', {
        body: payload.body,
        icon: '/favicon.svg',
        tag: payload.tag || `fittrack-${payload.reminder_id || 'alarm'}`,
        requireInteraction: true,
      });
      return true;
    }
    new Notification(payload.title || 'FitTrack AI Alarm', {
      body: payload.body,
      icon: '/favicon.svg',
    });
    return true;
  } catch (err) {
    console.warn('Browser notification error:', err);
    return false;
  }
}

/**
 * Syncs enabled reminders to Android Capacitor LocalNotifications when running inside Android APK.
 * Uses Android AlarmManager (allowWhileIdle) and Notification Channels for reliable background wakeups.
 */
export async function syncNativeAndroidAlarms(reminders = [], allEnabled = true) {
  if (!isNativeAndroid()) return;
  const LocalNotifications = window.Capacitor?.Plugins?.LocalNotifications;
  if (!LocalNotifications) return;

  try {
    if (LocalNotifications.createChannel) {
      await LocalNotifications.createChannel({
        id: 'fittrack_alarms',
        name: 'Smart Workout Alarms',
        description: 'Scheduled workout and yoga reminders',
        importance: 5,
        visibility: 1,
        vibration: true,
      });
    }

    if (LocalNotifications.registerActionTypes) {
      await LocalNotifications.registerActionTypes({
        types: [
          {
            id: 'FITTRACK_WORKOUT_ACTIONS',
            actions: [
              { id: 'start_workout', title: 'Start Workout' },
              { id: 'remind_later', title: 'Remind Me Later' },
              { id: 'skip_today', title: 'Skip Today', destructive: true },
            ],
          },
        ],
      });
    }

    const pending = await LocalNotifications.getPending();
    if (pending?.notifications?.length) {
      await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    }

    if (!allEnabled) return;

    const notificationsToSchedule = reminders
      .filter((r) => r.is_enabled && (r.snoozed_until || r.next_trigger_at))
      .map((r) => ({
        id: r.id,
        title: `FitTrack Alarm: ${r.title}`,
        body: r.custom_message || `Time for your ${r.workout_category} session!`,
        channelId: 'fittrack_alarms',
        actionTypeId: 'FITTRACK_WORKOUT_ACTIONS',
        schedule: {
          at: new Date(r.snoozed_until || r.next_trigger_at),
          allowWhileIdle: true,
        },
        extra: {
          reminder_id: r.id,
          target_url: r.target_url,
          workout_category: r.workout_category,
          snooze_minutes: r.snooze_minutes,
        },
      }));

    if (notificationsToSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: notificationsToSchedule });
    }
  } catch (err) {
    console.warn('Capacitor native alarm sync warning:', err);
  }
}
