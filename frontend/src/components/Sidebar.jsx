import React from 'react';
import { NavLink } from 'react-router-dom';
import { useLanguage } from '../utils/i18n';
import {
  LayoutDashboard,
  Dumbbell,
  Camera,
  Utensils,
  TrendingUp,
  Droplets,
  Moon,
  Flame,
  Watch,
  Trophy,
  User,
  Settings
} from 'lucide-react';

export const Sidebar = () => {
  const { t } = useLanguage();

  const NAV_ITEMS = [
    { label: t('dashboard'), icon: LayoutDashboard, path: '/dashboard' },
    { label: t('workouts'), icon: Dumbbell, path: '/workouts' },
    { label: t('ai_trainer'), icon: Camera, path: '/ai-trainer', highlight: true },
    { label: t('diet_plan'), icon: Utensils, path: '/diet' },
    { label: t('progress'), icon: TrendingUp, path: '/progress' },
    { label: t('water_tracker'), icon: Droplets, path: '/water' },
    { label: t('sleep_tracker'), icon: Moon, path: '/sleep' },
    { label: t('calorie_counter'), icon: Flame, path: '/calories' },
    { label: t('wearables'), icon: Watch, path: '/wearables' },
    { label: t('achievements'), icon: Trophy, path: '/achievements' },
    { label: t('profile'), icon: User, path: '/profile' },
    { label: t('settings'), icon: Settings, path: '/settings' },
  ];

  return (
    <aside className="w-64 bg-slate-900 border-r border-slate-800 p-4 flex flex-col justify-between hidden md:flex min-h-[calc(100vh-65px)]">
      <div className="space-y-1.5">
        <div className="px-3 py-2 text-xs font-bold text-slate-500 uppercase tracking-wider">
          {t('main_menu')}
        </div>

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                  isActive
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-600/20'
                    : item.highlight
                    ? 'bg-cyan-950/40 text-cyan-400 hover:bg-cyan-900/40 border border-cyan-800/40'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
              {item.highlight && (
                <span className="ml-auto text-[10px] uppercase tracking-wider font-extrabold bg-cyan-500 text-slate-950 px-1.5 py-0.5 rounded">
                  AI
                </span>
              )}
            </NavLink>
          );
        })}
      </div>

      <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-3.5 text-center">
        <p className="text-xs font-semibold text-slate-300">{t('app_version')}</p>
        <p className="text-[11px] text-slate-500 mt-0.5">{t('engine_tagline')}</p>
      </div>
    </aside>
  );
};
