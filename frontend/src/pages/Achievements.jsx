import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../utils/i18n';
import { Trophy, Award, Flame, Star, ShieldCheck, Zap } from 'lucide-react';

export const Achievements = () => {
  const { user } = useAuth();
  const { t } = useLanguage();

  const achievementsList = [
    { title: t('ach_first_rep_title'), desc: t('ach_first_rep_desc'), icon: Award, unlocked: true },
    { title: t('ach_3day_streak_title'), desc: t('ach_3day_streak_desc'), icon: Flame, unlocked: (user?.streak || 0) >= 3 },
    { title: t('ach_form_spec_title'), desc: t('ach_form_spec_desc'), icon: ShieldCheck, unlocked: true },
    { title: t('ach_hydration_title'), desc: t('ach_hydration_desc'), icon: Zap, unlocked: (user?.water_ml || 0) >= 3000 },
    { title: t('ach_500xp_title'), desc: t('ach_500xp_desc'), icon: Star, unlocked: (user?.xp || 0) >= 500 },
    { title: t('ach_veteran_title'), desc: t('ach_veteran_desc'), icon: Trophy, unlocked: false },
  ];

  return (
    <div className="space-y-6 pb-12">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold text-white">{t('gamification_badges')}</h1>
          <p className="text-sm text-slate-400 mt-1">{t('achievements_subtitle')}</p>
        </div>
        <div className="flex items-center gap-3 bg-amber-500/10 border border-amber-500/30 px-5 py-3 rounded-2xl">
          <Trophy className="w-8 h-8 text-amber-400" />
          <div>
            <span className="text-xs font-bold text-slate-400 block uppercase">{t('total_xp')}</span>
            <span className="text-2xl font-black text-amber-400">{user?.xp || 0} {t('xp_points')}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {achievementsList.map((item, index) => {
          const Icon = item.icon;
          return (
            <div
              key={index}
              className={`glass-card rounded-3xl p-6 border transition flex items-center gap-4 ${
                item.unlocked ? 'border-amber-500/40 bg-gradient-to-r from-slate-900 to-amber-950/20' : 'border-slate-800 opacity-60'
              }`}
            >
              <div className={`p-4 rounded-2xl ${item.unlocked ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-600'}`}>
                <Icon className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white">{item.title}</h3>
                <p className="text-xs text-slate-400 mt-0.5">{item.desc}</p>
                <span className={`inline-block mt-2 text-[10px] font-extrabold px-2 py-0.5 rounded-full ${item.unlocked ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-500'}`}>
                  {item.unlocked ? t('unlocked') : t('locked')}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
