import React, { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { useLanguage } from '../utils/i18n';
import { ThemeSwitcher } from './ThemeSwitcher';
import {
  LayoutDashboard,
  Dumbbell,
  Calendar,
  Camera,
  Utensils,
  TrendingUp,
  User,
  Settings,
  AlarmClock,
  Film,
  Watch,
  Calculator,
  ScanLine,
  Box,
  Sparkles,
  X,
} from 'lucide-react';

export const Sidebar = ({ desktopOpen = true, onToggleDesktop, mobileOpen = false, onCloseMobile }) => {
  const { t, tc } = useLanguage();

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCloseMobile?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const GROUPS = [
    {
      title: tc('nav_overview'),
      items: [
        { label: t('dashboard'), icon: LayoutDashboard, path: '/dashboard' },
        { label: t('digital_twin') || 'Digital Twin', icon: Sparkles, path: '/digital-twin', badge: '3D' },
        { label: t('progress'), icon: TrendingUp, path: '/progress' },
      ],
    },
    {
      title: tc('nav_training'),
      items: [
        { label: t('workouts'), icon: Dumbbell, path: '/workouts' },
        { label: tc('nav_weekly_schedule'), icon: Calendar, path: '/weekly-schedule' },
        { label: tc('nav_exercise_3d'), icon: Box, path: '/exercise-3d' },
        { label: t('ai_trainer'), icon: Camera, path: '/ai-trainer', badge: tc('btn_ai') },
        { label: tc('nav_rep_replay'), icon: Film, path: '/rep-replay' },
      ],
    },
    {
      title: tc('nav_nutrition'),
      items: [
        { label: t('diet_plan'), icon: Utensils, path: '/diet' },
        { label: tc('nav_food_camera'), icon: ScanLine, path: '/food-camera', badge: tc('btn_ai') },
        { label: tc('nav_nutrition_calc'), icon: Calculator, path: '/nutrition-calculator' },
      ],
    },
    {
      title: tc('nav_wellness'),
      items: [
        { label: t('workout_alarms'), icon: AlarmClock, path: '/reminders' },
        { label: tc('nav_health_wearables'), icon: Watch, path: '/smartwatches' },
      ],
    },
    {
      title: tc('nav_account'),
      items: [
        { label: t('profile'), icon: User, path: '/profile' },
        { label: t('settings'), icon: Settings, path: '/settings' },
      ],
    },
  ];

  const renderContent = (isDrawer = false) => (
    <div className="ft-sidebar-inner flex flex-col h-full justify-between p-3.5 overflow-y-auto">
      <div className="space-y-4">
        {isDrawer && (
          <div className="flex items-center justify-between px-2 pb-2 border-b border-slate-200 dark:border-slate-800">
            <span className="text-sm font-extrabold text-navy-900 dark:text-white">{tc('nav_menu_title')}</span>
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label={tc('nav_close_menu')}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">
              {group.title}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => isDrawer && onCloseMobile?.()}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold transition-all ${
                      isActive
                        ? 'bg-navy-900 text-white dark:bg-teal-500 dark:text-navy-950 shadow-sm keep-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-navy-900 dark:hover:text-white'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? 'text-teal-400 dark:text-navy-950'
                            : 'text-slate-400 dark:text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                      {item.badge && (
                        <span
                          className={`ml-auto text-[10px] uppercase tracking-wider font-extrabold px-1.5 py-0.5 rounded-md ${
                            isActive
                              ? 'bg-teal-500/20 text-teal-300 dark:bg-navy-950/20 dark:text-navy-950'
                              : 'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        ))}
      </div>

      <div className="mt-5 space-y-3">
        {isDrawer && (
          <div className="px-2 sm:hidden">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              {tc('nav_theme_label')}
            </p>
            <ThemeSwitcher variant="compact" />
          </div>
        )}
        <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60 rounded-xl p-3 text-center">
          <p className="text-xs font-bold text-navy-900 dark:text-slate-200">{t('app_title')} v2.0</p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
            {tc('nav_footer_tagline')}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Sticky Sidebar */}
      <aside
        aria-label="Primary navigation"
        aria-hidden={!desktopOpen}
        className={`shrink-0 bg-white dark:bg-navy-900 border-r border-slate-200 dark:border-slate-800/80 hidden md:flex flex-col sticky top-16 h-[calc(100vh-4rem)] overflow-hidden transition-all duration-200 ease-out ${
          desktopOpen ? 'w-60 opacity-100' : 'w-0 opacity-0 border-r-0 pointer-events-none'
        }`}
      >
        <div className="w-60 h-full">{renderContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-navy-900 border-r border-slate-200 dark:border-slate-800 h-full shadow-2xl z-10 ft-fade-in">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
