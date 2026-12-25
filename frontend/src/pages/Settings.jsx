import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Settings as SettingsIcon, Bell, AlarmClock, ArrowRight, Palette, Globe, ShieldCheck } from 'lucide-react';
import { useAlarms } from '../context/AlarmContext';
import { useLanguage } from '../utils/i18n';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { voiceCoach as voiceCoachEngine } from '../utils/voiceCoach';

export const Settings = () => {
  const navigate = useNavigate();
  const { permissionState, pushSubscribed, enableNotifications } = useAlarms();
  const { language, changeLanguage } = useLanguage();
  const [voiceCoach, setVoiceCoach] = useState(voiceCoachEngine.isEnabled);
  const [skeletonGlow, setSkeletonGlow] = useState(() => {
    try {
      const saved = localStorage.getItem('fittrack_skeleton_glow');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const handleToggleSkeleton = () => {
    const next = !skeletonGlow;
    setSkeletonGlow(next);
    try {
      localStorage.setItem('fittrack_skeleton_glow', String(next));
    } catch {}
  };

  return (
    <div className="space-y-6 pb-12 max-w-3xl mx-auto ft-fade-in">
      <div className="ft-card p-6 md:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center">
            <SettingsIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-navy-900 dark:text-white">Platform Settings</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Appearance, language, coaching voice, and notification preferences.</p>
          </div>
        </div>

        {/* Theme Mode Selection */}
        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-bold text-navy-900 dark:text-white">
            <Palette className="w-4 h-4 text-teal-500" />
            <span>Appearance & Theme</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Changes apply immediately across every page, chart, modal, and input without reloading.
          </p>
          <ThemeSwitcher variant="cards" />
        </div>

        {/* Preferences List */}
        <div className="space-y-4 divide-y divide-slate-200 dark:divide-slate-800">
          <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <strong className="text-sm font-bold text-navy-900 dark:text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-purple-500" />
                <span>Interface & Voice Coach Language</span>
              </strong>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Supports English, Marathi (मराठी), and Hindi (हिंदी).
              </span>
            </div>
            <select
              aria-label="Interface language"
              value={language}
              onChange={(e) => changeLanguage(e.target.value)}
              className="ft-input px-3 py-2 text-xs font-bold min-w-[140px]"
            >
              <option value="en">English</option>
              <option value="mr">मराठी (Marathi)</option>
              <option value="hi">हिंदी (Hindi)</option>
            </select>
          </div>

          <div className="pt-4 flex items-center justify-between gap-4">
            <div>
              <strong className="text-sm font-bold text-navy-900 dark:text-white block">AI Voice Coach Feedback</strong>
              <span className="text-xs text-slate-500 dark:text-slate-400">Spoken rep counts, posture tips, and position alerts during workouts.</span>
            </div>
            <input
              type="checkbox"
              checked={voiceCoach}
              onChange={() => {
                const next = !voiceCoach;
                setVoiceCoach(next);
                voiceCoachEngine.toggleVoice(next);
              }}
              className="w-5 h-5 accent-teal-500 cursor-pointer"
            />
          </div>

          <div className="pt-4 flex items-center justify-between gap-4">
            <div>
              <strong className="text-sm font-bold text-navy-900 dark:text-white block">High-Visibility Skeleton Overlay</strong>
              <span className="text-xs text-slate-500 dark:text-slate-400">Color-code skeletal joints green/amber/red in real time (saved locally).</span>
            </div>
            <input
              type="checkbox"
              checked={skeletonGlow}
              onChange={handleToggleSkeleton}
              className="w-5 h-5 accent-teal-500 cursor-pointer"
            />
          </div>

          <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <strong className="text-sm font-bold text-navy-900 dark:text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-500" />
                Alerts & Web Push Notifications
              </strong>
              <span className="text-xs text-slate-500 dark:text-slate-400 block mt-0.5">
                Status: {permissionState === 'granted' ? (pushSubscribed ? 'Active (Web Push Subscribed)' : 'Browser Permission Granted (Tab-Open Alerts Active)') : permissionState}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500 block mt-1">
                Note: Notifications when the browser is closed require an active Service Worker + server VAPID Web Push subscription.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {permissionState !== 'granted' && (
                <button
                  type="button"
                  onClick={enableNotifications}
                  className="ft-btn-primary px-3.5 py-2 text-xs"
                >
                  Enable Alerts
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/reminders')}
                className="ft-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
              >
                <AlarmClock className="w-3.5 h-3.5 text-teal-500" />
                <span>Alarm Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="pt-4 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
            <span>
              Camera frames for AI Workout Tracking are processed locally in your browser via MediaPipe. Food photos sent to the recognition endpoint are validated in memory and not stored permanently.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
