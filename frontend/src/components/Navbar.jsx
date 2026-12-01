import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../utils/i18n';
import { LogOut, Activity, Flame, Trophy, Globe } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const Navbar = () => {
  const { user, logout } = useAuth();
  const { language, changeLanguage, t } = useLanguage();
  const navigate = useNavigate();

  if (!user) return null;

  return (
    <header className="sticky top-0 z-40 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 px-4 lg:px-8 py-3.5 flex items-center justify-between">
      {/* Brand Title */}
      <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate('/dashboard')}>
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
          <Activity className="w-6 h-6 text-white" />
        </div>
        <div>
          <span className="text-xl font-extrabold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
            {t('app_title')}
          </span>
          <span className="hidden sm:inline-block ml-2 text-xs font-semibold text-cyan-400 bg-cyan-950/60 border border-cyan-800/60 px-2 py-0.5 rounded-full">
            {t('diploma_edition')}
          </span>
        </div>
      </div>

      {/* Gamification & Language Bar */}
      <div className="hidden md:flex items-center gap-4">
        {/* Language Selector */}
        <div className="flex items-center gap-1.5 bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-700 text-xs font-bold">
          <Globe className="w-4 h-4 text-cyan-400" />
          <select
            value={language}
            onChange={(e) => changeLanguage(e.target.value)}
            className="bg-transparent text-slate-200 focus:outline-none cursor-pointer font-bold"
          >
            <option value="en" className="bg-slate-900 text-white">English</option>
            <option value="mr" className="bg-slate-900 text-white">मराठी</option>
            <option value="hi" className="bg-slate-900 text-white">हिंदी</option>
          </select>
        </div>

        <div className="flex items-center gap-2 bg-slate-800/80 px-3.5 py-1.5 rounded-full border border-slate-700/60">
          <Flame className="w-4 h-4 text-orange-500 animate-pulse" />
          <span className="text-xs font-bold text-slate-200">{user.streak} {t('streak_days')}</span>
        </div>

        <div className="flex items-center gap-2 bg-slate-800/80 px-3.5 py-1.5 rounded-full border border-slate-700/60">
          <Trophy className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-bold text-slate-200">{user.xp} {t('xp_points')}</span>
        </div>
      </div>

      {/* User Actions */}
      <div className="flex items-center gap-3">
        {/* Mobile Language Selector */}
        <div className="md:hidden flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg border border-slate-700 text-xs">
          <Globe className="w-3.5 h-3.5 text-cyan-400" />
          <select
            value={language}
            onChange={(e) => changeLanguage(e.target.value)}
            className="bg-transparent text-slate-200 focus:outline-none cursor-pointer font-bold"
          >
            <option value="en" className="bg-slate-900 text-white">EN</option>
            <option value="mr" className="bg-slate-900 text-white">MR</option>
            <option value="hi" className="bg-slate-900 text-white">HI</option>
          </select>
        </div>

        <button 
          onClick={() => navigate('/profile')} 
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-sm font-medium transition"
        >
          <div className="w-6 h-6 rounded-full bg-cyan-600 flex items-center justify-center text-xs font-bold text-white">
            {user.full_name?.charAt(0) || 'U'}
          </div>
          <span className="hidden sm:inline">{user.full_name}</span>
        </button>

        <button
          onClick={logout}
          className="p-2 rounded-lg bg-slate-800 hover:bg-red-950/60 border border-slate-700 hover:border-red-800/60 text-slate-400 hover:text-red-400 transition"
          title={t('logout')}
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
