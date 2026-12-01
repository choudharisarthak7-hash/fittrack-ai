import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { TrendingUp, Award, Calendar, Flame } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useLanguage } from '../utils/i18n';

export const Progress = () => {
  const { t, td } = useLanguage();
  const [data, setData] = useState(null);

  useEffect(() => {
    axios.get('/api/progress/summary').then(res => setData(res.data)).catch(console.error);
  }, []);

  return (
    <div className="space-y-6 pb-12">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800">
        <h1 className="text-3xl font-extrabold text-white">{t('full_performance_analytics')}</h1>
        <p className="text-sm text-slate-400 mt-1">{t('progress_subtitle')}</p>
      </div>

      <div className="glass-card rounded-3xl p-6 border border-slate-800 space-y-4">
        <h3 className="text-lg font-extrabold text-white flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-cyan-400" />
          <span>{t('weekly_reps_volume')}</span>
        </h3>

        <div className="h-72 w-full pt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data?.weekly_progress || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="day" stroke="#64748b" tickFormatter={(val) => td(val)} />
              <YAxis stroke="#64748b" />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }} />
              <Bar dataKey="reps" fill="#0284c7" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
