import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  AlarmClock,
  Play,
  Clock,
  SkipForward,
  X,
  Volume2,
  Sparkles,
  CalendarClock,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { useLanguage, makeT } from '../utils/i18n';
import { REMINDERS_TEXT } from '../utils/locales/reminders';
import { localizeCategory } from '../utils/locales/common';
import { alarmAudio } from '../utils/alarmAudio';
import {
  registerServiceWorker,
  requestNotificationPermissionAndSubscribe,
  ensureWebPushSubscription,
  showBrowserNotification,
  syncNativeAndroidAlarms,
  getNotificationSupportInfo,
} from '../utils/nativeAlarmBridge';

const AlarmContext = createContext(null);

export const AlarmProvider = ({ children }) => {
  const { user, token } = useAuth();
  const { language, t } = useLanguage();
  const tr = makeT(REMINDERS_TEXT, language);
  const navigate = useNavigate();

  const [dashboard, setDashboard] = useState(null);
  const [activeAlarm, setActiveAlarm] = useState(null);
  const [permissionState, setPermissionState] = useState(() => getNotificationSupportInfo().permission);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [loadingDashboard, setLoadingDashboard] = useState(false);

  const shownTagsRef = useRef(new Set());
  const lastTimezoneRef = useRef('');
  const broadcastRef = useRef(null);

  const refreshDashboard = useCallback(async () => {
    if (!token || !user) return null;
    try {
      setLoadingDashboard(true);
      const res = await axios.get('/api/reminders/dashboard');
      setDashboard(res.data);
      syncNativeAndroidAlarms(res.data.reminders || [], res.data.global_settings?.all_reminders_enabled);
      return res.data;
    } catch (err) {
      console.error('Failed to load reminders dashboard:', err);
      return null;
    } finally {
      setLoadingDashboard(false);
    }
  }, [token, user]);

  const triggerInAppAlarm = useCallback((payload, options = { showSystemNotification: true }) => {
    if (!payload) return;
    const dedupeTag = payload.is_test
      ? `test-${Date.now()}`
      : payload.tag || `${payload.kind}-${payload.reminder_id}-${payload.log_id || '0'}`;

    if (!payload.is_test && shownTagsRef.current.has(dedupeTag)) {
      return;
    }
    shownTagsRef.current.add(dedupeTag);

    // Notify sibling tabs so only one tab plays audio
    try {
      broadcastRef.current?.postMessage({ type: 'ALARM_ALREADY_SHOWN', tag: dedupeTag });
    } catch (e) {
      // ignore
    }

    setActiveAlarm(payload);
    alarmAudio.playSound(payload.sound_preference || 'energetic_chime');
    alarmAudio.triggerVibration(payload.vibration_enabled !== false);

    if (payload.voice_enabled !== false) {
      alarmAudio.speakMotivationalAlert({
        title: payload.title?.replace(/^FitTrack Alarm:\s*|^Missed Workout:\s*/i, '') || 'Workout',
        category: payload.workout_category || 'General Workout',
        language: payload.language || 'en',
        kind: payload.kind || 'alarm',
        altTime: payload.suggested_alt_time,
        customMessage: payload.is_test ? '' : payload.body,
      });
    }

    if (options.showSystemNotification) {
      showBrowserNotification(payload);
    }
  }, []);

  const syncTimezoneIfNeeded = useCallback(async () => {
    if (!token || !user) return;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    const offsetMinutes = -new Date().getTimezoneOffset();
    const key = `${tz}:${offsetMinutes}`;
    if (lastTimezoneRef.current === key) return;
    lastTimezoneRef.current = key;
    try {
      await axios.post('/api/reminders/sync-timezone', {
        timezone: tz,
        timezone_offset_minutes: offsetMinutes,
      });
    } catch (err) {
      console.warn('Timezone sync warning:', err);
    }
  }, [token, user]);

  const checkDueAlarms = useCallback(async () => {
    if (!token || !user) return;
    try {
      await syncTimezoneIfNeeded();
      const res = await axios.get('/api/reminders/due');
      const events = res.data?.due_events || [];
      if (events.length > 0) {
        triggerInAppAlarm(events[0], { showSystemNotification: document.hidden || !pushSubscribed });
        refreshDashboard();
      }
    } catch (err) {
      console.warn('Due reminder check warning:', err);
    }
  }, [token, user, syncTimezoneIfNeeded, triggerInAppAlarm, pushSubscribed, refreshDashboard]);

  // Initialize SW, BroadcastChannel, Push Subscription, and Backend Sync
  useEffect(() => {
    if (!token || !user) {
      setDashboard(null);
      setActiveAlarm(null);
      return;
    }

    if (typeof BroadcastChannel !== 'undefined') {
      broadcastRef.current = new BroadcastChannel('fittrack_alarm_sync');
      broadcastRef.current.onmessage = (evt) => {
        if (evt.data?.type === 'ALARM_ALREADY_SHOWN' && evt.data?.tag) {
          shownTagsRef.current.add(evt.data.tag);
        }
      };
    }

    registerServiceWorker();
    if (typeof Notification !== 'undefined') {
      setPermissionState(Notification.permission);
      if (Notification.permission === 'granted') {
        ensureWebPushSubscription().then((ok) => setPushSubscribed(ok));
      }
    }

    const onSwMessage = (event) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'FITTRACK_PUSH_ALARM' && msg.payload) {
        triggerInAppAlarm(msg.payload, { showSystemNotification: false });
        refreshDashboard();
      } else if (msg.type === 'FITTRACK_OPEN_WORKOUT' && msg.target_url) {
        setActiveAlarm(null);
        navigate(msg.target_url);
        refreshDashboard();
      } else if (msg.type === 'FITTRACK_ALARM_ACTION_DONE') {
        setActiveAlarm(null);
        refreshDashboard();
      }
    };

    navigator.serviceWorker?.addEventListener?.('message', onSwMessage);

    syncTimezoneIfNeeded().then(() => {
      refreshDashboard();
      checkDueAlarms();
    });

    const intervalId = setInterval(() => {
      checkDueAlarms();
    }, 15000);

    const onVisibilityOrFocus = () => {
      if (!document.hidden) {
        checkDueAlarms();
        refreshDashboard();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    return () => {
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
      navigator.serviceWorker?.removeEventListener?.('message', onSwMessage);
      broadcastRef.current?.close();
    };
  }, [token, user, navigate, refreshDashboard, checkDueAlarms, syncTimezoneIfNeeded, triggerInAppAlarm]);

  const enableNotifications = async () => {
    const res = await requestNotificationPermissionAndSubscribe();
    setPermissionState(res.permission);
    setPushSubscribed(Boolean(res.pushSubscribed));
    return res;
  };

  const performReminderAction = async (reminderId, action, extra = {}) => {
    try {
      const res = await axios.post(`/api/reminders/${reminderId}/action`, {
        action,
        snooze_minutes: extra.snooze_minutes,
        new_time: extra.new_time,
        log_id: extra.log_id,
      });
      setActiveAlarm(null);
      await refreshDashboard();

      if ((action === 'start_workout' || action === 'start_yoga') && res.data?.target_url) {
        navigate(res.data.target_url);
      }
      return res.data;
    } catch (err) {
      console.error('Failed to perform reminder action:', err);
      throw err;
    }
  };

  const testReminder = async (reminderId) => {
    const res = await axios.post(`/api/reminders/${reminderId}/test`);
    triggerInAppAlarm(res.data, { showSystemNotification: true });
    return res.data;
  };

  const isYogaAlarm =
    activeAlarm &&
    ['yoga', 'stretching'].includes((activeAlarm.workout_category || '').toLowerCase());

  return (
    <AlarmContext.Provider
      value={{
        dashboard,
        loadingDashboard,
        refreshDashboard,
        permissionState,
        pushSubscribed,
        enableNotifications,
        performReminderAction,
        testReminder,
        activeAlarm,
        dismissActiveAlarm: () => setActiveAlarm(null),
      }}
    >
      {children}

      {/* Global Active Smart Alarm Overlay Modal (works even if OS notifications are denied) */}
      {activeAlarm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
          <div className="w-full max-w-lg rounded-3xl border border-cyan-500/40 bg-gradient-to-b from-slate-900 via-slate-900 to-cyan-950/50 p-6 md:p-7 shadow-2xl shadow-cyan-500/20 relative animate-[fadeIn_0.2s_ease-out]">
            <button
              onClick={() => setActiveAlarm(null)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition"
              title={tr('overlay_close')}
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/30 pulse-glow">
                <AlarmClock className="w-8 h-8 text-white animate-bounce" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                    {activeAlarm.kind === 'missed' ? tr('overlay_missed') : localizeCategory(language, activeAlarm.workout_category)}
                  </span>
                  {activeAlarm.is_test && (
                    <span className="text-[11px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      {tr('overlay_test')}
                    </span>
                  )}
                </div>
                <h2 className="text-xl font-black text-white mt-1">{activeAlarm.title}</h2>
              </div>
            </div>

            <div className="mt-5 p-4 rounded-2xl bg-slate-800/70 border border-slate-700/70 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-cyan-400">
                <Sparkles className="w-4 h-4" />
                <span>{tr('overlay_ai_alert', { lang: (activeAlarm.language || language || 'en').toUpperCase() })}</span>
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">{activeAlarm.body}</p>
            </div>

            {/* Action Buttons */}
            <div className="mt-6 space-y-3">
              <button
                onClick={() =>
                  performReminderAction(
                    activeAlarm.reminder_id,
                    isYogaAlarm ? 'start_yoga' : 'start_workout',
                    { log_id: activeAlarm.log_id }
                  )
                }
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-sm shadow-lg shadow-cyan-500/25 transition flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>{isYogaAlarm ? t('start_yoga') : t('start_workout')}</span>
              </button>

              {activeAlarm.kind === 'missed' && activeAlarm.suggested_alt_time && (
                <button
                  onClick={() =>
                    performReminderAction(activeAlarm.reminder_id, 'reschedule_missed', {
                      new_time: activeAlarm.suggested_alt_time,
                      log_id: activeAlarm.log_id,
                    })
                  }
                  className="w-full py-3 rounded-2xl bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 font-bold text-xs transition flex items-center justify-center gap-2"
                >
                  <CalendarClock className="w-4 h-4 text-purple-300" />
                  <span>{tr('overlay_reschedule', { time: activeAlarm.suggested_alt_time })}</span>
                </button>
              )}

              <div className="grid grid-cols-3 gap-2">
                {[5, 10, 15].map((mins) => (
                  <button
                    key={mins}
                    onClick={() =>
                      performReminderAction(activeAlarm.reminder_id, 'remind_later', {
                        snooze_minutes: mins,
                        log_id: activeAlarm.log_id,
                      })
                    }
                    className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs transition flex items-center justify-center gap-1.5"
                  >
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>{tr('btn_snooze_short', { mins })}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() =>
                    performReminderAction(activeAlarm.reminder_id, 'complete', {
                      log_id: activeAlarm.log_id,
                    })
                  }
                  className="py-2.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 font-bold text-xs transition flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{tr('overlay_mark_done')}</span>
                </button>
                <button
                  onClick={() =>
                    performReminderAction(activeAlarm.reminder_id, 'skip_today', {
                      log_id: activeAlarm.log_id,
                    })
                  }
                  className="py-2.5 rounded-xl bg-slate-800/70 hover:bg-rose-950/50 border border-slate-700 hover:border-rose-700/50 text-slate-300 hover:text-rose-300 font-bold text-xs transition flex items-center justify-center gap-1.5"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>{t('skip_today')}</span>
                </button>
              </div>

              <button
                onClick={() => alarmAudio.playSound(activeAlarm.sound_preference || 'energetic_chime')}
                className="w-full py-2 text-[11px] font-bold text-slate-400 hover:text-cyan-400 transition flex items-center justify-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{tr('overlay_replay')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </AlarmContext.Provider>
  );
};

export const useAlarms = () => useContext(AlarmContext);
