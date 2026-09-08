import React from 'react';
import { X, ArrowRight, CheckCircle2, AlertTriangle, Wind, Target, Dumbbell } from 'lucide-react';
import { EXERCISE_GUIDES } from '../utils/exerciseData';
import { HumanoidFigure } from './HumanoidFigure';

export const Exercise3DGuideModal = ({ exerciseName, isOpen, onClose }) => {
  if (!isOpen || !exerciseName) return null;

  const data = EXERCISE_GUIDES[exerciseName] || EXERCISE_GUIDES["Squat"];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden p-6 my-8">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-6">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-extrabold text-white">{data.name}</h2>
              <span className="text-xs font-extrabold bg-cyan-950 text-cyan-400 border border-cyan-800 px-3 py-1 rounded-full">
                3D Anatomical Guide
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">Multi-angle movement breakdown & posture validation</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3D Panel Container (Rounded Light/White panel per spec) */}
        <div className="bg-slate-100 dark:bg-slate-800/90 rounded-2xl p-5 mb-6 text-slate-900 dark:text-slate-100 shadow-inner">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold tracking-wider uppercase text-cyan-600 dark:text-cyan-400">
              Kinematic Posture Sequence
            </h3>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Interactive R3F 3D Render
            </span>
          </div>

          {/* 3 Figures Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Figure 1 - START */}
            <div className="bg-white dark:bg-slate-900/80 rounded-xl p-3.5 border border-slate-200 dark:border-slate-700 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold text-cyan-600 dark:text-cyan-400 uppercase tracking-wide">
                  {data.figures.fig1.label}
                </span>
                <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold px-2 py-0.5 rounded">
                  START
                </span>
              </div>
              <HumanoidFigure exerciseName={exerciseName} poseStep={1} />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-3 text-center">
                {data.figures.fig1.desc}
              </p>
            </div>

            {/* Figure 2 - MIDDLE */}
            <div className="bg-white dark:bg-slate-900/80 rounded-xl p-3.5 border border-cyan-500/50 shadow-md flex flex-col justify-between relative">
              <div className="hidden md:block absolute -left-3 top-1/2 -translate-y-1/2 z-10 bg-cyan-500 text-white rounded-full p-1 shadow">
                <ArrowRight className="w-4 h-4" />
              </div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold text-cyan-500 uppercase tracking-wide">
                  {data.figures.fig2.label}
                </span>
                <span className="text-[10px] bg-cyan-500 text-white font-extrabold px-2 py-0.5 rounded">
                  PEAK ROM
                </span>
              </div>
              <HumanoidFigure exerciseName={exerciseName} poseStep={2} />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-3 text-center">
                {data.figures.fig2.desc}
              </p>
            </div>

            {/* Figure 3 - END */}
            <div className="bg-white dark:bg-slate-900/80 rounded-xl p-3.5 border border-slate-200 dark:border-slate-700 flex flex-col justify-between relative">
              <div className="hidden md:block absolute -left-3 top-1/2 -translate-y-1/2 z-10 bg-cyan-500 text-white rounded-full p-1 shadow">
                <ArrowRight className="w-4 h-4" />
              </div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold text-cyan-600 dark:text-cyan-400 uppercase tracking-wide">
                  {data.figures.fig3.label}
                </span>
                <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold px-2 py-0.5 rounded">
                  RETURN
                </span>
              </div>
              <HumanoidFigure exerciseName={exerciseName} poseStep={3} />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-3 text-center">
                {data.figures.fig3.desc}
              </p>
            </div>
          </div>
        </div>

        {/* Anatomical Details Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-800/60 p-4 rounded-xl border border-slate-700/60 space-y-3">
            <div className="flex items-center gap-2 text-cyan-400 font-bold text-sm">
              <Target className="w-4 h-4" />
              <span>Target Muscles & Equipment</span>
            </div>
            <p className="text-xs text-slate-300">
              <strong className="text-slate-100">Muscles:</strong> {data.targetMuscles}
            </p>
            <p className="text-xs text-slate-300">
              <strong className="text-slate-100">Equipment:</strong> {data.equipment}
            </p>
            <div className="flex items-center gap-2 text-cyan-400 font-bold text-sm pt-2">
              <Wind className="w-4 h-4" />
              <span>Breathing Instruction</span>
            </div>
            <p className="text-xs text-slate-300">{data.breathing}</p>
          </div>

          <div className="bg-slate-800/60 p-4 rounded-xl border border-slate-700/60 space-y-3">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
              <CheckCircle2 className="w-4 h-4" />
              <span>Correct Posture</span>
            </div>
            <p className="text-xs text-slate-300">{data.correctPosture}</p>

            <div className="flex items-center gap-2 text-rose-400 font-bold text-sm pt-2">
              <AlertTriangle className="w-4 h-4" />
              <span>Common Form Mistakes</span>
            </div>
            <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
              {data.commonMistakes.map((mistake, idx) => (
                <li key={idx}>{mistake}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Footer Action */}
        <div className="mt-6 text-right">
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold text-sm shadow-lg shadow-cyan-600/20 transition"
          >
            Got It, Ready to Work Out
          </button>
        </div>
      </div>
    </div>
  );
};
