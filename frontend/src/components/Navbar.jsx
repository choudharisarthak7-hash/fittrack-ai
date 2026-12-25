import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useAlarms } from '../context/AlarmContext';
import { useLanguage } from '../utils/i18n';
import { ThemeSwitcher } from './ThemeSwitcher';
import {
  LogOut,
  Activity,
  Flame,
  Trophy,
  Globe,
  AlarmClock,
  PlayCircle,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const Navbar = ({ mobileMenuOpen = false, onToggleMobileMenu, sidebarOpen = true, onToggleSidebar }) => {
  const { user, logout } = useAuth();
  const { language, changeLanguage, t, tc } = useLanguage();
  const alarmCtx = useAlarms();
  const navigate = useNavigate();

  if (!user) return null;

  const upcomingCount = alarmCtx?.dashboard?.upcoming?.length || 0;

  return (
    <header className="ft-topbar sticky top-0 z-40 h-16 bg-white/90 dark:bg-navy-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80 px-3 sm:px-5 lg:px-7 flex items-center justify-between gap-2 transition-colors">
      {/* Left: Mobile drawer button + Brand */}
      <div className="flex items-center gap-2.5 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label={mobileMenuOpen ? tc('nav_close_menu') : tc('nav_open_menu')}
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-teal-500/50 transition"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        )}

        {onToggleSidebar && (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarOpen ? tc('nav_hide_sidebar') : tc('nav_show_sidebar')}
            title={sidebarOpen ? tc('nav_hide_sidebar') : tc('nav_show_sidebar')}
            aria-expanded={sidebarOpen}
            className="hidden md:inline-flex p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-teal-500/50 transition"
          >
            {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
          </button>
        )}

        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className="flex items-center gap-2.5 text-left focus:outline-none rounded-xl"
        >
          <div className="w-9 h-9 rounded-xl bg-navy-900 dark:bg-teal-500 flex items-center justify-center shadow-sm shrink-0">
            <Activity className="w-5 h-5 text-teal-400 dark:text-navy-950" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-navy-900 dark:text-white truncate">
                {t('app_title')}
              </span>
              <span className="hidden lg:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-700/50">
                {tc('nav_health_os')}
              </span>
            </div>
          </div>
        </button>
      </div>

      {/* Center: Status pills & Language (Desktop) */}
      <div className="hidden lg:flex items-center gap-2.5">
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700/70">
          <Flame className="w-3.5 h-3.5 text-amber-500" />
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            {user.streak ?? 0} {t('streak_days')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700/70">
          <Trophy className="w-3.5 h-3.5 text-purple-500" />
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            {user.xp ?? 0} {t('xp_points')}
          </span>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/80 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700/70 text-xs font-bold">
          <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <select
            aria-label={tc('nav_language')}
            value={language}
            onChange={(e) => changeLanguage(e.target.value)}
            className="bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer font-bold"
          >
            <option value="en">English</option>
            <option value="mr">मराठी</option>
            <option value="hi">हिंदी</option>
          </select>
        </div>
      </div>

      {/* Right: Theme switcher, Alarms, Intro, Profile, Logout */}
      <div className="flex items-center gap-2">
        <ThemeSwitcher variant="compact" className="hidden sm:inline-flex" />

        {/* Mobile language switcher */}
        <div className="lg:hidden hidden sm:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
          <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <select
            aria-label={tc('nav_language')}
            value={language}
            onChange={(e) => changeLanguage(e.target.value)}
            className="bg-transparent text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer font-bold"
          >
            <option value="en">EN</option>
            <option value="mr">MR</option>
            <option value="hi">HI</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => navigate('/welcome')}
          className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/50 border border-teal-200 dark:border-teal-800/60 text-teal-700 dark:text-teal-300 text-xs font-bold transition"
          title={tc('nav_intro_title')}
        >
          <PlayCircle className="w-3.5 h-3.5" />
          <span>{tc('nav_intro')}</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('/reminders')}
          className="relative p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 border border-slate-200 dark:border-slate-700 hover:border-teal-400/50 text-teal-600 dark:text-teal-400 transition"
          title={t('workout_alarms')}
          aria-label={tc('nav_alerts_aria')}
        >
          <AlarmClock className="w-4 h-4" />
          {upcomingCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center leading-none">
              {upcomingCount > 9 ? '9+' : upcomingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => navigate('/profile')}
          className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold transition"
          aria-label={tc('nav_profile_aria')}
        >
          <div className="w-7 h-7 rounded-lg bg-purple-600 text-white flex items-center justify-center text-xs font-extrabold shrink-0 keep-white">
            {user.full_name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <span className="hidden sm:inline max-w-[120px] truncate">{user.full_name}</span>
        </button>

        <button
          type="button"
          onClick={logout}
          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-800/60 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition"
          title={t('logout')}
          aria-label={tc('nav_logout_aria')}
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
