import React from 'react';
import { EXERCISE_3D_CONFIG } from '../../utils/exercise3DConfig';
import { useLanguage } from '../../utils/i18n';

export const ExerciseAngleOverlay = ({ exerciseName, showAngles }) => {
  const { t } = useLanguage();
  if (!showAngles) return null;

  const config = EXERCISE_3D_CONFIG[exerciseName] || EXERCISE_3D_CONFIG["Squat"];
  const anglesList = config.importantAngles || [];

  return (
    <div className="absolute top-4 left-4 z-20 bg-slate-950/85 backdrop-blur-md border border-cyan-500/40 rounded-xl p-3 text-xs font-mono text-cyan-300 shadow-xl space-y-1.5 max-w-[220px]">
      <div className="flex items-center justify-between border-b border-cyan-500/30 pb-1 mb-1 font-bold text-cyan-400">
        <span>📐 {t('joint_angles_title')}</span>
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
      </div>
      {anglesList.map((item, idx) => (
        <div key={idx} className="flex flex-col text-[11px]">
          <div className="flex justify-between font-extrabold text-white">
            <span>{item.name}:</span>
            <span className="text-cyan-400">{item.target}</span>
          </div>
        </div>
      ))}
    </div>
  );
};
