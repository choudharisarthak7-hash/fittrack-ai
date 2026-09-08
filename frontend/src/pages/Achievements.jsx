import React from 'react';
import { useAuth } from '../context/AuthContext';
import { Trophy, Award, Flame, Star, ShieldCheck, Zap } from 'lucide-react';

export const Achievements = () => {
  const { user } = useAuth();

  const achievementsList = [
    { title: 'First Rep Master', desc: 'Completed your first AI Camera exercise rep.', icon: Award, unlocked: true },
    { title: '3-Day Streak', desc: 'Maintained active workouts 3 days in a row.', icon: Flame, unlocked: (user?.streak || 0) >= 3 },
    { title: 'Form Specialist', desc: 'Achieved a Form Score above 90% in Squats.', icon: ShieldCheck, unlocked: true },
    { title: 'Hydration Hero', desc: 'Reached 100% of daily 3,000ml water intake.', icon: Zap, unlocked: (user?.water_ml || 0) >= 3000 },
    { title: '500 XP Milestone', desc: 'Earned 500 total XP points across workouts.', icon: Star, unlocked: (user?.xp || 0) >= 500 },
    { title: 'AI Trainer Veteran', desc: 'Completed 10 full AI pose camera sessions.', icon: Trophy, unlocked: false },
  ];

  return (
    <div className="space-y-6 pb-12">
      <div className="glass-card rounded-3xl p-6 md:p-8 border border-slate-800 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold text-white">Gamification & Badges</h1>
          <p className="text-sm text-slate-400 mt-1">Earn badges and level up as you complete flawless camera workout reps.</p>
        </div>
        <div className="flex items-center gap-3 bg-amber-500/10 border border-amber-500/30 px-5 py-3 rounded-2xl">
          <Trophy className="w-8 h-8 text-amber-400" />
          <div>
            <span className="text-xs font-bold text-slate-400 block uppercase">Total XP</span>
            <span className="text-2xl font-black text-amber-400">{user?.xp || 0} XP</span>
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
                  {item.unlocked ? 'UNLOCKED' : 'LOCKED'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
