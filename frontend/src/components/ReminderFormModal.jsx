import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  X,
  AlarmClock,
  Volume2,
  Bell,
  Smartphone,
  Sparkles,
  Play,
  Clock,
  SkipForward,
  Check,
} from 'lucide-react';
import { ALARM_SOUNDS, alarmAudio } from '../utils/alarmAudio';
import { useLanguage, makeT } from '../utils/i18n';
import { REMINDERS_TEXT } from '../utils/locales/reminders';
import { localizeCategory, localizeDay } from '../utils/locales/common';

const EXERCISE_CATEGORIES = [
  'General Fitness',
  'Muscle Building',
  'Weight Loss',
  'Weight Gain',
  'Yoga',
  'Sports Training',
  'Cardio',
  'Stretching',
];

const HABIT_CATEGORIES = ['Meal', 'Water', 'Sleep', 'Activity'];

const NON_EXERCISE_SET = new Set(HABIT_CATEGORIES.map((c) => c.toLowerCase()));

const ALL_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const FREQUENCY_IDS = [
  { id: 'daily', key: 'freq_daily' },
  { id: 'weekdays', key: 'freq_weekdays' },
  { id: 'weekends', key: 'freq_weekends' },
  { id: 'custom', key: 'freq_custom' },
  { id: 'once', key: 'freq_once' },
];

export const ReminderFormModal = ({ isOpen, onClose, initialData, onSaved, defaultLanguage = 'en' }) => {
  const { language, t, tc } = useLanguage();
  const tr = makeT(REMINDERS_TEXT, language);

  const [workoutsCatalog, setWorkoutsCatalog] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    workout_category: 'General Fitness',
    target_workout_id: '',
    scheduled_time: '07:00',
    repeat_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    frequency: 'custom',
    sound_preference: 'energetic_chime',
    voice_enabled: true,
    language: defaultLanguage,
    vibration_enabled: true,
    snooze_minutes: 10,
    repeat_interval_minutes: 0,
    max_repeats: 2,
    custom_message: '',
    is_enabled: true,
    respect_rest_days: true,
  });

  useEffect(() => {
    if (!isOpen) return;
    axios
      .get('/api/workouts')
      .then((res) => setWorkoutsCatalog(res.data || []))
      .catch(() => {});

    if (initialData) {
      setForm({
        title: initialData.title || '',
        description: initialData.description || '',
        workout_category: initialData.workout_category || 'General Workout',
        target_workout_id: initialData.target_workout_id || '',
        scheduled_time: initialData.scheduled_time || '07:00',
        repeat_days: initialData.repeat_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        frequency: initialData.frequency || 'custom',
        sound_preference: initialData.sound_preference || 'energetic_chime',
        voice_enabled: initialData.voice_enabled !== false,
        language: initialData.language || defaultLanguage,
        vibration_enabled: initialData.vibration_enabled !== false,
        snooze_minutes: initialData.snooze_minutes || 10,
        repeat_interval_minutes: initialData.repeat_interval_minutes || 0,
        max_repeats: initialData.max_repeats ?? 2,
        custom_message: initialData.custom_message || '',
        is_enabled: initialData.is_enabled !== false,
        respect_rest_days: initialData.respect_rest_days !== false,
      });
    } else {
      setForm({
        title: tr('default_title'),
        description: tr('default_desc'),
        workout_category: 'General Fitness',
        target_workout_id: '',
        scheduled_time: '07:00',
        repeat_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
        frequency: 'custom',
        sound_preference: 'energetic_chime',
        voice_enabled: true,
        language: defaultLanguage,
        vibration_enabled: true,
        snooze_minutes: 10,
        repeat_interval_minutes: 0,
        max_repeats: 2,
        custom_message: '',
        is_enabled: true,
        respect_rest_days: true,
      });
    }
    setError('');
    setVoiceFeedback(null);
  }, [isOpen, initialData, defaultLanguage]);

  if (!isOpen) return null;

  const handleFrequencyChange = (freq) => {
    let nextDays = form.repeat_days;
    if (freq === 'daily') nextDays = [...ALL_DAYS];
    else if (freq === 'weekdays') nextDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    else if (freq === 'weekends') nextDays = ['Sat', 'Sun'];
    setForm((prev) => ({ ...prev, frequency: freq, repeat_days: nextDays }));
  };

  const toggleDay = (day) => {
    const exists = form.repeat_days.includes(day);
    const updated = exists ? form.repeat_days.filter((d) => d !== day) : [...form.repeat_days, day];
    setForm((prev) => ({
      ...prev,
      frequency: 'custom',
      repeat_days: updated.length ? updated : [day],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError(tr('err_title_required'));
      return;
    }
    try {
      setSaving(true);
      setError('');
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
      const offsetMinutes = -new Date().getTimezoneOffset();
      const payload = {
        ...form,
        target_workout_id: form.target_workout_id || null,
        timezone: tz,
        timezone_offset_minutes: offsetMinutes,
      };
      if (initialData?.id) {
        await axios.put(`/api/reminders/${initialData.id}`, payload);
      } else {
        await axios.post('/api/reminders', payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || tr('err_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const categoryWorkouts = workoutsCatalog.filter(
    (w) => w.goal?.toLowerCase() === form.workout_category.toLowerCase()
  );
  const isNonExercise = NON_EXERCISE_SET.has(form.workout_category.toLowerCase());
  const isYogaPreview = ['yoga', 'stretching'].includes(form.workout_category.toLowerCase());
  const localizedCat = localizeCategory(language, form.workout_category);
  const previewBody =
    form.custom_message.trim() ||
    (isNonExercise
      ? tr('preview_body_habit', { cat: localizedCat, title: form.title || localizedCat })
      : tr('preview_body_workout', { cat: localizedCat, title: form.title || localizedCat }));

  const soundLabel = (s) => {
    const key = `sound_${s.id}`;
    return REMINDERS_TEXT.en[key] ? tr(key) : s.label;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-3xl border border-slate-800 bg-slate-900 shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between bg-gradient-to-r from-slate-900 via-slate-900 to-cyan-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              <AlarmClock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">
                {initialData ? tr('modal_edit_title') : tr('modal_create_title')}
              </h2>
              <p className="text-xs text-slate-400">{tr('modal_subtitle')}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label={tc('btn_close')}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 grid grid-cols-1 lg:grid-cols-5 gap-6 max-h-[82vh] overflow-y-auto">
          {/* Left Form Fields (3 cols) */}
          <div className="lg:col-span-3 space-y-5">
            {error && (
              <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/60 text-xs text-rose-300 font-semibold">
                {error}
              </div>
            )}

            {/* Title & Time */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-slate-300 block mb-1.5">{tr('lbl_title')}</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={tr('ph_title')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5">{tr('lbl_time')}</label>
                <input
                  type="time"
                  value={form.scheduled_time}
                  onChange={(e) => setForm({ ...form, scheduled_time: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-sm font-bold text-cyan-300 focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
            </div>

            {/* Category & Linked Routine */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1.5">{tr('lbl_category')}</label>
                <select
                  value={form.workout_category}
                  onChange={(e) => setForm({ ...form, workout_category: e.target.value, target_workout_id: '' })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
                >
                  <optgroup label={tr('grp_exercise')}>
                    {EXERCISE_CATEGORIES.map((type) => (
                      <option key={type} value={type} className="bg-slate-900">
                        {localizeCategory(language, type)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={tr('grp_habits')}>
                    {HABIT_CATEGORIES.map((type) => (
                      <option key={type} value={type} className="bg-slate-900">
                        {tr('habit_suffix', { type: localizeCategory(language, type) })}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              {!isNonExercise && (
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1.5">{tr('lbl_direct_link')}</label>
                  <select
                    value={form.target_workout_id}
                    onChange={(e) => setForm({ ...form, target_workout_id: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
                  >
                    <option value="" className="bg-slate-900">
                      {tr('opt_auto_open', { cat: localizedCat })}
                    </option>
                    {categoryWorkouts.map((w) => (
                      <option key={w.id} value={w.id} className="bg-slate-900">
                        {w.name} ({w.duration})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Description */}
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1.5">{tr('lbl_notes')}</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder={tr('ph_notes')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            {/* Frequency & Days */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-300">{tr('lbl_frequency')}</label>
                <select
                  value={form.frequency}
                  onChange={(e) => handleFrequencyChange(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-cyan-300 focus:outline-none"
                >
                  {FREQUENCY_IDS.map((f) => (
                    <option key={f.id} value={f.id} className="bg-slate-900">
                      {tr(f.key)}
                    </option>
                  ))}
                </select>
              </div>

              {form.frequency !== 'once' && (
                <div className="grid grid-cols-7 gap-1.5">
                  {ALL_DAYS.map((day) => {
                    const active = form.repeat_days.includes(day);
                    return (
                      <button
                        type="button"
                        key={day}
                        onClick={() => toggleDay(day)}
                        className={`py-2 rounded-xl text-xs font-extrabold transition border ${
                          active
                            ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md shadow-cyan-500/20'
                            : 'bg-slate-800/70 text-slate-400 border-slate-700 hover:text-white'
                        }`}
                      >
                        {localizeDay(language, day)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Advanced Alarm Settings */}
            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-800 space-y-4">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-cyan-400">
                {tr('lbl_advanced')}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">{tr('lbl_sound')}</label>
                  <div className="flex gap-2">
                    <select
                      value={form.sound_preference}
                      onChange={(e) => setForm({ ...form, sound_preference: e.target.value })}
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                    >
                      {ALARM_SOUNDS.map((s) => (
                        <option key={s.id} value={s.id} className="bg-slate-900">
                          {soundLabel(s)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => alarmAudio.playSound(form.sound_preference)}
                      className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/30 text-cyan-300 text-xs font-bold flex items-center gap-1"
                      title={tr('title_preview_sound')}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">{tr('lbl_voice_lang')}</label>
                  <div className="flex gap-2">
                    <select
                      value={form.language}
                      onChange={(e) => setForm({ ...form, language: e.target.value })}
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                    >
                      <option value="en" className="bg-slate-900">English</option>
                      <option value="hi" className="bg-slate-900">हिंदी (Hindi)</option>
                      <option value="mr" className="bg-slate-900">मराठी (Marathi)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const res = alarmAudio.speakMotivationalAlert({
                          title: form.title || localizedCat,
                          category: form.workout_category,
                          language: form.language,
                          customMessage: form.custom_message,
                        });
                        setVoiceFeedback(res || null);
                      }}
                      className="px-3 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/30 text-purple-300 text-xs font-bold"
                      title={tr('title_test_voice')}
                    >
                      {tr('btn_test_voice')}
                    </button>
                  </div>
                  {voiceFeedback && (
                    <p
                      className={`mt-1.5 text-[11px] font-semibold ${
                        voiceFeedback.status === 'UNAVAILABLE'
                          ? 'text-amber-400'
                          : voiceFeedback.status === 'FALLBACK_HI'
                          ? 'text-teal-300'
                          : voiceFeedback.spoken
                          ? 'text-emerald-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {voiceFeedback.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">{tr('lbl_snooze')}</label>
                  <select
                    value={form.snooze_minutes}
                    onChange={(e) => setForm({ ...form, snooze_minutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                  >
                    <option value={5} className="bg-slate-900">{tr('opt_mins', { mins: 5 })}</option>
                    <option value={10} className="bg-slate-900">{tr('opt_mins', { mins: 10 })}</option>
                    <option value={15} className="bg-slate-900">{tr('opt_mins', { mins: 15 })}</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">{tr('lbl_repeat')}</label>
                  <select
                    value={form.repeat_interval_minutes}
                    onChange={(e) => setForm({ ...form, repeat_interval_minutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                  >
                    <option value={0} className="bg-slate-900">{tr('opt_repeat_off')}</option>
                    <option value={5} className="bg-slate-900">{tr('opt_repeat_every', { mins: 5 })}</option>
                    <option value={10} className="bg-slate-900">{tr('opt_repeat_every', { mins: 10 })}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-300 block mb-1">{tr('lbl_custom_msg')}</label>
                <input
                  type="text"
                  value={form.custom_message}
                  onChange={(e) => setForm({ ...form, custom_message: e.target.value })}
                  placeholder={tr('ph_custom_msg')}
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {[
                  { key: 'voice_enabled', label: tr('opt_voice_coach') },
                  { key: 'vibration_enabled', label: tr('opt_vibration') },
                  { key: 'respect_rest_days', label: tr('opt_skip_rest') },
                  { key: 'is_enabled', label: tr('opt_enabled') },
                ].map((opt) => (
                  <button
                    type="button"
                    key={opt.key}
                    onClick={() => setForm((p) => ({ ...p, [opt.key]: !p[opt.key] }))}
                    className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                      form[opt.key]
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    <Check className={`w-3 h-3 ${form[opt.key] ? 'opacity-100' : 'opacity-20'}`} />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Live Notification Preview (2 cols) */}
          <div className="lg:col-span-2 flex flex-col justify-between space-y-4">
            <div className="p-5 rounded-3xl bg-gradient-to-b from-slate-950 to-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4" />
                  {tr('preview_header')}
                </span>
                <span className="text-[11px] font-bold text-slate-400">{form.scheduled_time}</span>
              </div>

              {/* Simulated Push Card */}
              <div className="p-4 rounded-2xl bg-slate-800/90 border border-cyan-500/30 shadow-xl space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center flex-shrink-0">
                    <Bell className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-cyan-400 uppercase">{tr('preview_app')}</span>
                      <span className="text-[10px] font-bold text-slate-400 uppercase">{form.language}</span>
                    </div>
                    <h4 className="text-sm font-extrabold text-white truncate mt-0.5">
                      {tr('preview_alarm_prefix', { title: form.title || localizedCat })}
                    </h4>
                    <p className="text-xs text-slate-300 mt-1 leading-relaxed">{previewBody}</p>
                  </div>
                </div>

                {/* Action Pills Preview */}
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-700/70">
                  <span className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 text-[10px] font-extrabold flex items-center gap-1">
                    <Play className="w-2.5 h-2.5 fill-current" />
                    {isYogaPreview ? t('start_yoga') : t('start_workout')}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-700/70 text-slate-200 text-[10px] font-bold flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5 text-amber-400" />
                    {tr('preview_btn_later', { mins: form.snooze_minutes })}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-700/70 text-slate-300 text-[10px] font-bold flex items-center gap-1">
                    <SkipForward className="w-2.5 h-2.5" />
                    {t('skip_today')}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-cyan-950/30 border border-cyan-800/40 text-[11px] text-slate-300 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-cyan-300">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{tr('preview_ai_title')}</span>
                </div>
                <p>{tr('preview_ai_1')}</p>
                <p>{tr('preview_ai_2')}</p>
                <p>{tr('preview_ai_3')}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition"
              >
                {tc('btn_cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-[2] py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-xs shadow-lg shadow-cyan-500/25 transition disabled:opacity-60"
              >
                {saving ? tr('btn_saving') : initialData ? tr('btn_update') : tr('btn_save_alarm')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
