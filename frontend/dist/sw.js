/* FitTrack AI Service Worker - Background & Closed-Browser Workout Alarm Handler */

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { title: 'FitTrack AI Workout Alarm', body: event.data ? event.data.text() : 'Time for your workout!' };
  }

  const isYoga = (payload.workout_category || '').toLowerCase() === 'yoga' || (payload.workout_category || '').toLowerCase() === 'stretching';
  const primaryAction = payload.primary_action || (isYoga ? 'start_yoga' : 'start_workout');
  const primaryTitle = payload.primary_action_label || (isYoga ? 'Start Yoga' : 'Start Workout');

  const options = {
    body: payload.body || 'Time to start your scheduled fitness session!',
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    tag: payload.tag || `fittrack-alarm-${payload.reminder_id || 'general'}`,
    renotify: true,
    requireInteraction: true,
    vibrate: payload.vibration_enabled === false ? undefined : [300, 150, 300, 150, 400],
    data: {
      reminder_id: payload.reminder_id,
      log_id: payload.log_id,
      action_token: payload.action_token,
      target_url: payload.target_url || '/workouts',
      snooze_minutes: payload.snooze_minutes || 10,
      primary_action: primaryAction,
      kind: payload.kind || 'alarm',
    },
    actions: [
      { action: primaryAction, title: primaryTitle },
      { action: 'remind_later', title: `Remind Me Later (${payload.snooze_minutes || 10}m)` },
      { action: 'skip_today', title: 'Skip Today' },
    ],
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(payload.title || 'FitTrack AI Alarm', options);
      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of allClients) {
        client.postMessage({ type: 'FITTRACK_PUSH_ALARM', payload });
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  const action = event.action || data.primary_action || 'start_workout';
  event.notification.close();

  const sendActionToBackend = async (actionName) => {
    if (!data.reminder_id || !data.action_token) return null;
    try {
      const resp = await fetch('/api/reminders/push/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reminder_id: data.reminder_id,
          action: actionName,
          action_token: data.action_token,
          snooze_minutes: data.snooze_minutes || 10,
          log_id: data.log_id || null,
        }),
      });
      if (resp.ok) {
        return await resp.json();
      }
    } catch (err) {
      console.warn('SW action sync error:', err);
    }
    return null;
  };

  if (action === 'remind_later' || action === 'skip_today') {
    event.waitUntil(
      (async () => {
        await sendActionToBackend(action);
        const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of allClients) {
          client.postMessage({
            type: 'FITTRACK_ALARM_ACTION_DONE',
            reminder_id: data.reminder_id,
            action,
          });
        }
      })()
    );
    return;
  }

  // Start Workout / Start Yoga / Notification body click -> open session directly
  const targetUrl = data.target_url || '/workouts';
  event.waitUntil(
    (async () => {
      await sendActionToBackend(action);
      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of allClients) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({
            type: 'FITTRACK_OPEN_WORKOUT',
            target_url: targetUrl,
            reminder_id: data.reminder_id,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_LOCAL_NOTIFICATION') {
    const payload = event.data.payload || {};
    const isYoga = (payload.workout_category || '').toLowerCase() === 'yoga' || (payload.workout_category || '').toLowerCase() === 'stretching';
    const primaryAction = payload.primary_action || (isYoga ? 'start_yoga' : 'start_workout');
    const primaryTitle = payload.primary_action_label || (isYoga ? 'Start Yoga' : 'Start Workout');

    event.waitUntil(
      self.registration.showNotification(payload.title || 'FitTrack AI Alarm', {
        body: payload.body || 'Time for your scheduled workout!',
        icon: '/favicon.svg',
        badge: '/favicon.svg',
        tag: payload.tag || `fittrack-local-${payload.reminder_id || 'test'}`,
        renotify: true,
        requireInteraction: true,
        vibrate: payload.vibration_enabled === false ? undefined : [300, 150, 300, 150, 400],
        data: {
          reminder_id: payload.reminder_id,
          log_id: payload.log_id,
          action_token: payload.action_token,
          target_url: payload.target_url || '/workouts',
          snooze_minutes: payload.snooze_minutes || 10,
          primary_action: primaryAction,
        },
        actions: [
          { action: primaryAction, title: primaryTitle },
          { action: 'remind_later', title: `Remind Me Later (${payload.snooze_minutes || 10}m)` },
          { action: 'skip_today', title: 'Skip Today' },
        ],
      })
    );
  }
});
