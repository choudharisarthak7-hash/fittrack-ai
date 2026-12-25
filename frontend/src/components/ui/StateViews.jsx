import React from 'react';
import { AlertCircle, Inbox, Loader2, Radio, RefreshCw, PencilLine, Calculator } from 'lucide-react';
import { useLanguage } from '../../utils/i18n';

export const LoadingState = ({ label = null, className = '' }) => {
  const { tc } = useLanguage();
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center py-14 px-4 text-center ${className}`}
    >
      <Loader2 className="w-8 h-8 text-teal-500 animate-spin mb-3" />
      <p className="text-sm font-medium text-slate-600 dark:text-slate-400">{label || tc('loading')}</p>
    </div>
  );
};

export const EmptyState = ({
  icon: Icon = Inbox,
  title = null,
  description = '',
  action = null,
  className = '',
}) => {
  const { tc } = useLanguage();
  return (
    <div
      className={`flex flex-col items-center justify-center py-10 px-5 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 ${className}`}
    >
      <div className="w-11 h-11 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center mb-3">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title || tc('no_data')}</h3>
      {description && (
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};

export const ErrorBanner = ({ message, onRetry = null, className = '' }) => {
  const { tc } = useLanguage();
  if (!message) return null;
  return (
    <div
      role="alert"
      className={`flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-sm ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span className="break-words">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-500/40 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 transition"
        >
          {tc('retry')}
        </button>
      )}
    </div>
  );
};

const PROVENANCE_MAP = {
  live: {
    labelKey: 'prov_live',
    Icon: Radio,
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/60',
  },
  measured: {
    labelKey: 'prov_live',
    Icon: Radio,
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/60',
  },
  synchronized: {
    labelKey: 'prov_synced',
    Icon: RefreshCw,
    cls: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-700/60',
  },
  synced: {
    labelKey: 'prov_synced',
    Icon: RefreshCw,
    cls: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-700/60',
  },
  manual: {
    labelKey: 'prov_manual',
    Icon: PencilLine,
    cls: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-700/60',
  },
  estimated: {
    labelKey: 'prov_estimated',
    Icon: Calculator,
    cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700/60',
  },
};

export const ProvenanceBadge = ({ kind = 'estimated', label = null, className = '' }) => {
  const { tc } = useLanguage();
  const key = String(kind || 'estimated').toLowerCase();
  const cfg = PROVENANCE_MAP[key] || PROVENANCE_MAP.estimated;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${cfg.cls} ${className}`}
    >
      <Icon className="w-2.5 h-2.5" />
      <span>{label || tc(cfg.labelKey)}</span>
    </span>
  );
};
