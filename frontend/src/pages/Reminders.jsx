import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  AlarmClock,
  Bell,
  BellOff,
  BellRing,
  Plus,
  Play,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  Calendar,
  Volume2,
  Globe,
  Smartphone,
  Edit3,
  Trash2,
  Power,
  SkipForward,
  CalendarClock,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { useAlarms } from '../context/AlarmContext';
import { useLanguage, makeT } from '../utils/i18n';
import { REMINDERS_TEXT } from '../utils/locales/reminders';
import { localizeCategory, localizeDay } from '../utils/locales/common';
import { ReminderFormModal } from '../components/ReminderFormModal';
import { isNativeAndroid } from '../utils/nativeAlarmBridge';

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const CATEGORY_COLORS = {
  'Weight Gain': 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'Weight Loss': 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  'Muscle Building': 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  'General Workout': 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  'General Fitness': 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  Yoga: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  'Sports Training': 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  Cardio: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  Stretching: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  Meal: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Water: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  Sleep: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  Activity: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
};

const STATUS_BADGE = {
  completed: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  missed: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  skipped: 'bg-slate-700/60 text-slate-300 border-slate-600',
  snoozed: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  triggered: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
  pending: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  rest_day: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  disabled: 'bg-slate-800 text-slate-500 border-slate-700',
};

function formatCountdown(seconds, tr) {
  if (seconds == null || seconds <= 0) return tr('due_now');
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    return `${days}d ${hrs % 24}h ${mins}m`;
  }
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

function getSoundLabel(tr, soundPref) {
  const key = `sound_${soundPref}`;
  return REMINDERS_TEXT.en[key] ? tr(key) : String(soundPref || '').replace(/_/g, ' ');
}

function getStatusLabel(tr, status) {
  const key = `status_${status}`;
  return REMINDERS_TEXT.en[key] ? tr(key) : String(status || '').replace(/_/g, ' ');
}

export const Reminders = () => {
  const navigate = useNavigate();
  const { language, t, tc } = useLanguage();
  const tr = makeT(REMINDERS_TEXT, language);
  const {
    dashboard,
    loadingDashboard,
    refreshDashboard,
    permissionState,
    pushSubscribed,
    enableNotifications,
    performReminderAction,
    testReminder,
  } = useAlarms();

  const [activeTab, setActiveTab] = useState('today');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState(null);
  const [countdown, setCountdown] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    refreshDashboard();
  }, [refreshDashboard]);

  useEffect(() => {
    if (dashboard?.next_scheduled?.countdown_seconds != null) {
      setCountdown(dashboard.next_scheduled.countdown_seconds);
    } else {
      setCountdown(null);
    }
  }, [dashboard?.next_scheduled?.countdown_seconds]);

  useEffect(() => {
    if (countdown == null || countdown <= 0) return undefined;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev != null && prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown != null && countdown > 0]);

  const showToast = (msg, type = 'info') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const handleToggleAll = async () => {
    const current = dashboard?.global_settings?.all_reminders_enabled ?? true;
    await axios.patch('/api/reminders/global-settings', {
      all_reminders_enabled: !current,
    });
    await refreshDashboard();
    showToast(!current ? tr('toast_all_on') : tr('toast_all_paused'));
  };

  const handleToggleRestDay = async (day) => {
    const current = dashboard?.global_settings?.rest_days || [];
    const updated = current.includes(day) ? current.filter((d) => d !== day) : [...current, day];
    await axios.patch('/api/reminders/global-settings', { rest_days: updated });
    await refreshDashboard();
  };

  const handleToggleReminder = async (id) => {
    setBusyId(id);
    try {
      await axios.patch(`/api/reminders/${id}/toggle`);
      await refreshDashboard();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteReminder = async (id) => {
    setBusyId(id);
    try {
      await axios.delete(`/api/reminders/${id}`);
      await refreshDashboard();
      showToast(tr('toast_deleted'));
    } finally {
      setBusyId(null);
    }
  };

  const handleTest = async (id) => {
    setBusyId(id);
    try {
      const res = await testReminder(id);
      showToast(res.push_sent_count > 0 ? tr('toast_test_push') : tr('toast_test_preview'));
    } finally {
      setBusyId(null);
    }
  };

  const handleEnableNotifications = async () => {
    const res = await enableNotifications();
    if (res.permission === 'granted') {
      showToast(tr('toast_notif_enabled'));
    } else if (res.permission === 'denied') {
      showToast(tr('toast_notif_denied'), 'warn');
    }
  };

  if (loadingDashboard && !dashboard) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const gs = dashboard?.global_settings || { all_reminders_enabled: true, rest_days: ['Sun'], timezone: 'Asia/Kolkata' };
  const stats = dashboard?.stats || {
    total_reminders: 0,
    enabled_count: 0,
    completed_count: 0,
    missed_count: 0,
    skipped_count: 0,
    snoozed_count: 0,
    completion_percentage: 0,
    motivational_message: '',
  };
  const nextScheduled = dashboard?.next_scheduled;
  const todayInfo = dashboard?.today_info || { day: '', is_rest_day: false };
  const reminders = dashboard?.reminders || [];
  const todaySchedule = dashboard?.today_schedule || [];
  const upcoming = dashboard?.upcoming || [];
  const history = dashboard?.history || [];
  const missedTodayOrRecent = (dashboard?.missed_logs || []).slice(0, 2);

  // Localize AI habit coach message dynamically based on live stats
  const localizedCoachMessage =
    stats.missed_count > 0
      ? tr('coach_missed')
      : stats.completion_percentage >= 80
      ? tr('coach_high')
      : stats.total_reminders > 0
      ? tr('coach_medium')
      : tr('coach_default');

  return (
    <div className="space-y-6 pb-12">
      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-2xl border shadow-xl text-xs font-bold flex items-center gap-2 ${
            toast.type === 'warn'
              ? 'bg-amber-950/95 border-amber-500/40 text-amber-200'
              : 'bg-slate-900/95 border-cyan-500/40 text-cyan-200'
          }`}
        >
          <BellRing className="w-4 h-4 text-cyan-400" />
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Hero Header Card */}
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/50 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/25 flex-shrink-0 pulse-glow">
              <AlarmClock className="w-8 h-8 text-white" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-400 bg-cyan-950/80 border border-cyan-800 px-3 py-0.5 rounded-full">
                  {tr('badge')}
                </span>
                <span className="text-[11px] font-bold text-slate-400 bg-slate-800/80 border border-slate-700 px-2.5 py-0.5 rounded-full">
                  {tr('tz_prefix', { tz: gs.timezone })}
                </span>
                {todayInfo.is_rest_day && (
                  <span className="text-[11px] font-bold text-purple-300 bg-purple-500/20 border border-purple-500/30 px-2.5 py-0.5 rounded-full">
                    {tr('rest_day_today', { day: localizeDay(language, todayInfo.day) })}
                  </span>
                )}
              </div>
              <h1 className="text-2xl md:text-3xl font-black text-white mt-2">
                {t('smart_alarm_title')}
              </h1>
              <p className="text-sm text-slate-400 mt-1">
                {tr('subtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Master Enable/Disable All Reminders */}
            <button
              onClick={handleToggleAll}
              className={`px-4 py-3 rounded-2xl border font-extrabold text-xs transition flex items-center gap-2 ${
                gs.all_reminders_enabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>{gs.all_reminders_enabled ? tr('all_alarms_on') : tr('all_alarms_paused')}</span>
            </button>

            <button
              onClick={() => {
                setEditingReminder(null);
                setModalOpen(true);
              }}
              className="px-5 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-xs shadow-xl shadow-cyan-500/25 transition flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{t('create_reminder')}</span>
            </button>
          </div>
        </div>

        {/* Permission & Background Push Status Strip */}
        <div className="mt-6 pt-5 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {permissionState === 'granted' ? (
            <div className="flex items-center gap-2.5 text-xs text-emerald-300 font-semibold">
              <BellRing className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              <span>
                {isNativeAndroid()
                  ? tr('perm_android')
                  : pushSubscribed
                  ? tr('perm_push_active')
                  : tr('perm_granted_registering')}
              </span>
            </div>
          ) : permissionState === 'denied' ? (
            <div className="flex items-center gap-2.5 text-xs text-amber-300 font-semibold">
              <ShieldAlert className="w-4 h-4 text-amber-400 flex-shrink-0" />
              <span>{tr('perm_denied')}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 text-xs text-slate-300 font-semibold">
              <Bell className="w-4 h-4 text-cyan-400 flex-shrink-0" />
              <span>{tr('perm_default')}</span>
            </div>
          )}

          {permissionState !== 'granted' && permissionState !== 'unsupported' && (
            <button
              onClick={handleEnableNotifications}
              className="px-4 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 font-extrabold text-xs transition flex items-center gap-1.5 self-start sm:self-auto"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{permissionState === 'denied' ? tr('btn_retry_perm') : tr('btn_enable_notif')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Top Grid: Next Scheduled Workout + AI Completion & Motivation */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Next Scheduled Workout */}
        <div className="glass-card rounded-3xl p-6 border border-slate-800 bg-gradient-to-br from-slate-900 to-blue-950/30 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              {tr('next_workout')}
            </span>
            {nextScheduled && (
              <span className="text-xs font-black text-cyan-300 bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-0.5 rounded-full">
                {formatCountdown(countdown, tr)}
              </span>
            )}
          </div>

          {nextScheduled ? (
            <div className="space-y-3">
              <div>
                <span
                  className={`inline-block text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                    CATEGORY_COLORS[nextScheduled.workout_category] || CATEGORY_COLORS['General Workout']
                  }`}
                >
                  {localizeCategory(language, nextScheduled.workout_category)}
                </span>
                <h3 className="text-xl font-black text-white mt-2">{nextScheduled.title}</h3>
                <p className="text-xs text-slate-400 mt-1">
                  {tr('scheduled_at')} <strong className="text-slate-200">{nextScheduled.scheduled_time}</strong> •{' '}
                  {(nextScheduled.repeat_days || []).map((d) => localizeDay(language, d)).join(', ')}
                </p>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() =>
                    performReminderAction(
                      nextScheduled.id,
                      ['yoga', 'stretching'].includes(nextScheduled.workout_category.toLowerCase())
                        ? 'start_yoga'
                        : 'start_workout'
                    )
                  }
                  className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs transition flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {['yoga', 'stretching'].includes(nextScheduled.workout_category.toLowerCase())
                      ? t('start_yoga')
                      : t('start_workout')}
                  </span>
                </button>
                <button
                  onClick={() => handleTest(nextScheduled.id)}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs transition"
                >
                  {tr('btn_test_alarm')}
                </button>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center space-y-2">
              <BellOff className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">{tr('no_upcoming_next')}</p>
            </div>
          )}
        </div>

        {/* Completion Rate & Stats */}
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" />
              {tr('completion_rate')}
            </span>
            <span className="text-2xl font-black text-white">{stats.completion_percentage}%</span>
          </div>

          <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
            <div
              className="bg-gradient-to-r from-cyan-500 to-emerald-400 h-2.5 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, stats.completion_percentage)}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-center">
              <span className="text-lg font-black text-emerald-400 block">{stats.completed_count}</span>
              <span className="text-[10px] font-bold text-slate-400 uppercase">{tr('stat_completed')}</span>
            </div>
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-center">
              <span className="text-lg font-black text-rose-400 block">{stats.missed_count}</span>
              <span className="text-[10px] font-bold text-slate-400 uppercase">{tr('stat_missed')}</span>
            </div>
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center">
              <span className="text-lg font-black text-amber-400 block">{stats.snoozed_count}</span>
              <span className="text-[10px] font-bold text-slate-400 uppercase">{tr('stat_snoozes')}</span>
            </div>
          </div>
        </div>

        {/* AI Motivation & Rest Days */}
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4 bg-gradient-to-b from-slate-900 to-purple-950/20">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-purple-300">
            <Sparkles className="w-4 h-4 text-purple-400" />
            <span>{tr('coach_title')}</span>
          </div>

          <p className="text-xs text-slate-200 leading-relaxed bg-slate-800/60 border border-slate-700/60 p-3.5 rounded-2xl">
            {localizedCoachMessage}
          </p>

          <div>
            <span className="text-[11px] font-bold text-slate-400 block mb-2">
              {tr('rest_days_label')}
            </span>
            <div className="grid grid-cols-7 gap-1">
              {ALL_DAYS.map((day) => {
                const isRest = (gs.rest_days || []).includes(day);
                return (
                  <button
                    key={day}
                    onClick={() => handleToggleRestDay(day)}
                    className={`py-1.5 rounded-lg text-[10px] font-extrabold border transition ${
                      isRest
                        ? 'bg-purple-500/30 border-purple-400 text-purple-200'
                        : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {localizeDay(language, day)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Missed Workout Smart Recovery Banner */}
      {missedTodayOrRecent.length > 0 && (
        <div className="glass-card rounded-3xl p-5 border border-rose-500/40 bg-gradient-to-r from-rose-950/40 via-slate-900 to-slate-900 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 border border-rose-500/30">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-white">
                {tr('missed_detected', {
                  title: missedTodayOrRecent[0].reminder_title,
                  time: missedTodayOrRecent[0].scheduled_time,
                })}
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                {tr('missed_suggest', { time: missedTodayOrRecent[0].suggested_alt_time || '18:30' })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                performReminderAction(missedTodayOrRecent[0].reminder_id, 'reschedule_missed', {
                  new_time: missedTodayOrRecent[0].suggested_alt_time || '18:30',
                  log_id: missedTodayOrRecent[0].id,
                }).then(() => showToast(tr('toast_rescheduled')))
              }
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs transition flex items-center gap-1.5"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>{tr('btn_reschedule', { time: missedTodayOrRecent[0].suggested_alt_time || '18:30' })}</span>
            </button>
            <button
              onClick={() =>
                performReminderAction(
                  missedTodayOrRecent[0].reminder_id,
                  ['yoga', 'stretching'].includes(missedTodayOrRecent[0].workout_category.toLowerCase())
                    ? 'start_yoga'
                    : 'start_workout',
                  { log_id: missedTodayOrRecent[0].id }
                )
              }
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs transition"
            >
              {tr('btn_start_now')}
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: 'today', label: tr('tab_today') },
          { id: 'all', label: tr('tab_all', { count: reminders.length }) },
          { id: 'history', label: tr('tab_history', { count: history.length }) },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-extrabold transition flex-shrink-0 ${
              activeTab === tab.id
                ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/20'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700 border border-slate-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Today's Schedule & Upcoming Timeline */}
      {activeTab === 'today' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Today's Workout Schedule */}
          <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                <Calendar className="w-5 h-5 text-cyan-400" />
                <span>{tr('today_title', { day: localizeDay(language, todayInfo.day) })}</span>
              </h2>
              <span className="text-xs font-bold text-slate-400">
                {tr('today_count', { count: todaySchedule.length })}
              </span>
            </div>

            {todaySchedule.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-800/40 border border-slate-800 text-center space-y-3">
                <AlarmClock className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-xs text-slate-400">{tr('today_empty')}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {todaySchedule.map((item) => {
                  const isYoga = ['yoga', 'stretching'].includes(item.workout_category.toLowerCase());
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/60 hover:border-cyan-500/40 transition space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-base font-black text-cyan-300">{item.scheduled_time}</span>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                                CATEGORY_COLORS[item.workout_category] || CATEGORY_COLORS['General Workout']
                              }`}
                            >
                              {localizeCategory(language, item.workout_category)}
                            </span>
                            <span
                              className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                                STATUS_BADGE[item.today_status] || STATUS_BADGE.pending
                              }`}
                            >
                              {getStatusLabel(tr, item.today_status)}
                            </span>
                          </div>
                          <h3 className="text-sm font-extrabold text-white mt-1">{item.title}</h3>
                          {item.description && <p className="text-xs text-slate-400 mt-0.5">{item.description}</p>}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          onClick={() =>
                            performReminderAction(item.id, isYoga ? 'start_yoga' : 'start_workout', {
                              log_id: item.today_log_id,
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-[11px] transition flex items-center gap-1"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>{isYoga ? t('start_yoga') : t('start_workout')}</span>
                        </button>
                        <button
                          onClick={() =>
                            performReminderAction(item.id, 'remind_later', {
                              snooze_minutes: item.snooze_minutes || 10,
                              log_id: item.today_log_id,
                            }).then(() => showToast(tr('toast_snoozed', { mins: item.snooze_minutes || 10 })))
                          }
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-[11px] transition flex items-center gap-1"
                        >
                          <Clock className="w-3 h-3" />
                          <span>{tr('btn_snooze_short', { mins: item.snooze_minutes || 10 })}</span>
                        </button>
                        <button
                          onClick={() =>
                            performReminderAction(item.id, 'skip_today', {
                              log_id: item.today_log_id,
                            }).then(() => showToast(tr('toast_skipped')))
                          }
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold text-[11px] transition flex items-center gap-1"
                        >
                          <SkipForward className="w-3 h-3" />
                          <span>{t('skip_today')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Upcoming Reminder Timeline */}
          <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <AlarmClock className="w-5 h-5 text-purple-400" />
              <span>{tr('timeline_title')}</span>
            </h2>

            {upcoming.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-800/40 border border-slate-800 text-center text-xs text-slate-400">
                {tr('timeline_empty')}
              </div>
            ) : (
              <div className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-800">
                {upcoming.map((u) => (
                  <div key={u.id} className="relative pl-4">
                    <span className="absolute -left-[15px] top-2 w-3 h-3 rounded-full bg-cyan-400 ring-4 ring-slate-900" />
                    <div className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/60 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] font-bold text-cyan-400 block">
                          {u.local_trigger_label || u.scheduled_time}
                        </span>
                        <h4 className="text-sm font-extrabold text-white mt-0.5">{u.title}</h4>
                        <span className="text-[11px] text-slate-400">
                          {localizeCategory(language, u.workout_category)} • {tr('sound_prefix', { sound: getSoundLabel(tr, u.sound_preference) })} • {u.language.toUpperCase()}
                        </span>
                      </div>
                      <button
                        onClick={() => navigate(u.target_url || '/workouts')}
                        className="px-3 py-2 rounded-xl bg-slate-700/70 hover:bg-cyan-500 hover:text-slate-950 text-slate-200 font-bold text-xs transition"
                      >
                        {tc('btn_open')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: All Reminders Manager */}
      {activeTab === 'all' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {reminders.length === 0 ? (
            <div className="md:col-span-2 glass-card rounded-3xl p-10 border border-slate-800 text-center space-y-4">
              <AlarmClock className="w-12 h-12 text-cyan-500/60 mx-auto" />
              <h3 className="text-lg font-extrabold text-white">{tr('all_empty_title')}</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {tr('all_empty_desc')}
              </p>
              <button
                onClick={() => {
                  setEditingReminder(null);
                  setModalOpen(true);
                }}
                className="px-5 py-3 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs transition inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>{tr('all_empty_cta')}</span>
              </button>
            </div>
          ) : (
            reminders.map((r) => (
              <div
                key={r.id}
                className={`glass-card rounded-3xl p-6 border transition space-y-4 ${
                  r.is_enabled ? 'border-slate-800 hover:border-cyan-500/40' : 'border-slate-800/60 opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-2xl font-black text-white">{r.scheduled_time}</span>
                      <span
                        className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                          CATEGORY_COLORS[r.workout_category] || CATEGORY_COLORS['General Workout']
                        }`}
                      >
                        {localizeCategory(language, r.workout_category)}
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-white mt-1">{r.title}</h3>
                    {r.description && <p className="text-xs text-slate-400 mt-0.5">{r.description}</p>}
                  </div>

                  {/* Individual Enable/Disable Toggle */}
                  <button
                    onClick={() => handleToggleReminder(r.id)}
                    disabled={busyId === r.id}
                    className={`w-12 h-7 rounded-full p-1 transition flex items-center ${
                      r.is_enabled ? 'bg-cyan-500 justify-end' : 'bg-slate-700 justify-start'
                    }`}
                    title={r.is_enabled ? tr('title_disable') : tr('title_enable')}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow" />
                  </button>
                </div>

                {/* Days Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {ALL_DAYS.map((day) => {
                    const active = (r.repeat_days || []).includes(day);
                    return (
                      <span
                        key={day}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          active
                            ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                            : 'bg-slate-800/40 border-slate-800 text-slate-500'
                        }`}
                      >
                        {localizeDay(language, day)}
                      </span>
                    );
                  })}
                </div>

                {/* Settings Metadata */}
                <div className="flex flex-wrap gap-2 text-[11px] text-slate-400 pt-1 border-t border-slate-800">
                  <span className="flex items-center gap-1 bg-slate-800/70 px-2 py-1 rounded-lg">
                    <Volume2 className="w-3 h-3 text-cyan-400" />
                    {getSoundLabel(tr, r.sound_preference)}
                  </span>
                  <span className="flex items-center gap-1 bg-slate-800/70 px-2 py-1 rounded-lg">
                    <Globe className="w-3 h-3 text-purple-400" />
                    {r.language.toUpperCase()} {r.voice_enabled ? `• ${tr('meta_voice')}` : ''}
                  </span>
                  <span className="flex items-center gap-1 bg-slate-800/70 px-2 py-1 rounded-lg">
                    <Clock className="w-3 h-3 text-amber-400" />
                    {tr('btn_snooze_short', { mins: r.snooze_minutes })}
                  </span>
                  {r.vibration_enabled && (
                    <span className="flex items-center gap-1 bg-slate-800/70 px-2 py-1 rounded-lg">
                      <Smartphone className="w-3 h-3 text-emerald-400" />
                      {tr('meta_vibrate')}
                    </span>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => handleTest(r.id)}
                    disabled={busyId === r.id}
                    className="flex-1 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 font-bold text-xs transition flex items-center justify-center gap-1.5"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>{tr('btn_test_notif')}</span>
                  </button>
                  <button
                    onClick={() => {
                      setEditingReminder(r);
                      setModalOpen(true);
                    }}
                    className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition"
                    title={tr('title_edit')}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteReminder(r.id)}
                    disabled={busyId === r.id}
                    className="p-2.5 rounded-xl bg-slate-800 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-700/60 text-slate-400 hover:text-rose-400 transition"
                    title={tr('title_delete')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: Completed, Missed & Snooze History */}
      {activeTab === 'history' && (
        <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
          <h2 className="text-lg font-extrabold text-white">{tr('history_title')}</h2>

          {history.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-800/40 text-center text-xs text-slate-400">
              {tr('history_empty')}
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((log) => (
                <div
                  key={log.id}
                  className="p-4 rounded-2xl bg-slate-800/50 border border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    {log.status === 'completed' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 mt-0.5" />
                    ) : log.status === 'missed' ? (
                      <XCircle className="w-5 h-5 text-rose-400 mt-0.5" />
                    ) : (
                      <Clock className="w-5 h-5 text-amber-400 mt-0.5" />
                    )}
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <strong className="text-sm font-extrabold text-white">{log.reminder_title}</strong>
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${
                            STATUS_BADGE[log.status] || STATUS_BADGE.pending
                          }`}
                        >
                          {getStatusLabel(tr, log.status)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {tr('history_at', {
                          date: log.scheduled_date_local,
                          time: log.scheduled_time,
                          cat: localizeCategory(language, log.workout_category),
                        })}
                        {log.snooze_count > 0 && tr('history_snoozed', { count: log.snooze_count, mins: log.snooze_minutes || 10 })}
                        {log.suggested_alt_time && tr('history_alt', { time: log.suggested_alt_time })}
                      </p>
                    </div>
                  </div>

                  {log.status === 'missed' && (
                    <button
                      onClick={() =>
                        performReminderAction(log.reminder_id, 'reschedule_missed', {
                          new_time: log.suggested_alt_time || '18:30',
                          log_id: log.id,
                        }).then(() => showToast(tr('toast_rescheduled_missed')))
                      }
                      className="px-3.5 py-2 rounded-xl bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 font-bold text-xs transition self-start sm:self-auto"
                    >
                      {tr('btn_reschedule', { time: log.suggested_alt_time || '18:30' })}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Modal */}
      <ReminderFormModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingReminder(null);
        }}
        initialData={editingReminder}
        defaultLanguage={language}
        onSaved={() => {
          refreshDashboard();
          showToast(editingReminder ? tr('toast_updated') : tr('toast_created'));
        }}
      />
    </div>
  );
};
