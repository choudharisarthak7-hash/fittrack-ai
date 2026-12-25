import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../utils/i18n';

export const ThemeSwitcher = ({ variant = 'compact', className = '' }) => {
  const { theme, setTheme } = useTheme();
  const { tc } = useLanguage();

  const options = [
    { id: 'light', label: tc('theme_light'), description: tc('theme_light_desc'), Icon: Sun },
    { id: 'dark', label: tc('theme_dark'), description: tc('theme_dark_desc'), Icon: Moon },
    { id: 'system', label: tc('theme_system'), description: tc('theme_system_desc'), Icon: Monitor },
  ];

  if (variant === 'cards') {
    return (
      <div
        role="radiogroup"
        aria-label={tc('theme_mode_aria')}
        className={`grid grid-cols-1 sm:grid-cols-3 gap-3 ${className}`}
      >
        {options.map(({ id, label, description, Icon }) => {
          const active = theme === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(id)}
              className={`flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all ${
                active
                  ? 'border-teal-500 bg-teal-500/10 text-teal-700 dark:text-teal-300 shadow-sm'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:border-teal-400/60'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  active
                    ? 'bg-teal-500 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold leading-tight">{tc('theme_mode_suffix', { label })}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {description}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={tc('theme_switch_aria')}
      className={`inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/80 ${className}`}
    >
      {options.map(({ id, label, Icon }) => {
        const active = theme === id;
        return (
          <button
            key={id}
            type="button"
            aria-label={tc('theme_aria_item', { label })}
            aria-pressed={active}
            title={tc('theme_mode_suffix', { label })}
            onClick={() => setTheme(id)}
            className={`p-1.5 rounded-lg transition-all ${
              active
                ? 'bg-white dark:bg-navy-900 text-teal-600 dark:text-teal-400 shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        );
      })}
    </div>
  );
};
