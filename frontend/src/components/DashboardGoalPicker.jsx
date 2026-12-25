import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Check,
  TrendingDown,
  TrendingUp,
  Dumbbell,
  HeartPulse,
  Flower2,
  Trophy,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';

const GOAL_META = [
  { id: 'Weight Loss', labelKey: 'goal_weight_loss', descKey: 'goal_weight_loss_desc', Icon: TrendingDown, color: 'text-rose-500 bg-rose-500/12' },
  { id: 'Weight Gain', labelKey: 'goal_weight_gain', descKey: 'goal_weight_gain_desc', Icon: TrendingUp, color: 'text-amber-500 bg-amber-500/12' },
  { id: 'Muscle Building', labelKey: 'goal_muscle_building', descKey: 'goal_muscle_building_desc', Icon: Dumbbell, color: 'text-teal-500 bg-teal-500/12' },
  { id: 'General Fitness', labelKey: 'goal_general_fitness', descKey: 'goal_general_fitness_desc', Icon: HeartPulse, color: 'text-blue-500 bg-blue-500/12' },
  { id: 'Yoga', labelKey: 'goal_yoga', descKey: 'goal_yoga_desc', Icon: Flower2, color: 'text-purple-500 bg-purple-500/12' },
  { id: 'Sports Training', labelKey: 'goal_sports_training', descKey: 'goal_sports_training_desc', Icon: Trophy, color: 'text-emerald-500 bg-emerald-500/12' },
];

export const DashboardGoalPicker = ({ value, onChange, disabled = false }) => {
  const { tc } = useLanguage();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const selected = GOAL_META.find((g) => g.id === value) || GOAL_META[3];
  const SelectedIcon = selected.Icon;

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={tc('active_goal_aria')}
        onClick={() => setOpen((v) => !v)}
        className="w-full sm:w-56 flex items-center justify-between gap-2.5 px-3 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 hover:border-teal-500/60 transition text-left disabled:opacity-60"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${selected.color}`}>
            <SelectedIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 leading-none">
              {tc('active_goal')}
            </div>
            <div className="text-xs font-extrabold text-navy-900 dark:text-white truncate mt-0.5">
              {tc(selected.labelKey)}
            </div>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={tc('choose_goal_aria')}
          className="absolute right-0 mt-2 w-72 max-w-[90vw] z-50 rounded-2xl bg-white dark:bg-navy-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-2 space-y-1 ft-fade-in"
        >
          {GOAL_META.map((opt) => {
            const Icon = opt.Icon;
            const active = opt.id === selected.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setOpen(false);
                  if (opt.id !== selected.id) onChange?.(opt.id);
                }}
                className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-700/60'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${opt.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-extrabold text-navy-900 dark:text-white">{tc(opt.labelKey)}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{tc(opt.descKey)}</div>
                </div>
                {active && <Check className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
