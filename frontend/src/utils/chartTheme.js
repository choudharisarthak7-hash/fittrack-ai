import { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';

export function useChartTheme() {
  const { isDark } = useTheme();

  return useMemo(
    () => ({
      isDark,
      navy: '#101827',
      teal: '#14B8A6',
      purple: '#8B5CF6',
      amber: '#F59E0B',
      rose: isDark ? '#FB7185' : '#E11D48',
      emerald: isDark ? '#34D399' : '#059669',
      blue: isDark ? '#60A5FA' : '#2563EB',
      grid: isDark ? 'rgba(148, 163, 184, 0.14)' : '#E2E8F0',
      axis: isDark ? '#94A3B8' : '#64748B',
      tick: { fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 },
      tooltipStyle: {
        backgroundColor: isDark ? '#101827' : '#FFFFFF',
        border: `1px solid ${isDark ? 'rgba(148, 163, 184, 0.25)' : '#CBD5E1'}`,
        borderRadius: '12px',
        color: isDark ? '#F8FAFC' : '#101827',
        fontSize: '12px',
        boxShadow: isDark ? '0 10px 28px rgba(0,0,0,0.45)' : '0 8px 24px rgba(16,24,39,0.08)',
      },
      itemStyle: {
        color: isDark ? '#E2E8F0' : '#1E293B',
      },
      labelStyle: {
        color: isDark ? '#F8FAFC' : '#101827',
        fontWeight: 700,
      },
    }),
    [isDark]
  );
}
