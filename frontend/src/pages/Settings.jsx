import React, { useState } from 'react';
import { Settings as SettingsIcon, Volume2, Shield, Bell } from 'lucide-react';
import { useLanguage } from '../utils/i18n';

export const Settings = () => {
  const { t } = useLanguage();
  const [voiceCoach, setVoiceCoach] = useState(true);
  const [skeletonGlow, setSkeletonGlow] = useState(true);

  return (
    <div className="space-y-6 pb-12 max-w-3xl mx-auto">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 space-y-6">
        <div className="flex items-center gap-3">
          <SettingsIcon className="w-6 h-6 text-cyan-400" />
          <h1 className="text-2xl font-extrabold text-white">{t('platform_settings')}</h1>
        </div>

        <div className="space-y-4 divide-y divide-slate-800">
          <div className="pt-4 flex items-center justify-between">
            <div>
              <strong className="text-sm font-bold text-white block">{t('voice_coach_setting_title')}</strong>
              <span className="text-xs text-slate-400">{t('voice_coach_setting_desc')}</span>
            </div>
            <input
              type="checkbox"
              checked={voiceCoach}
              onChange={() => setVoiceCoach(!voiceCoach)}
              className="w-5 h-5 accent-cyan-500 cursor-pointer"
            />
          </div>

          <div className="pt-4 flex items-center justify-between">
            <div>
              <strong className="text-sm font-bold text-white block">{t('skeleton_glow_setting_title')}</strong>
              <span className="text-xs text-slate-400">{t('skeleton_glow_setting_desc')}</span>
            </div>
            <input
              type="checkbox"
              checked={skeletonGlow}
              onChange={() => setSkeletonGlow(!skeletonGlow)}
              className="w-5 h-5 accent-cyan-500 cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
