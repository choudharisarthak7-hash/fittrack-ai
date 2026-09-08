import React from 'react';
import { X, CheckCircle2, AlertTriangle, Wind, Target, Dumbbell, Sparkles } from 'lucide-react';
import { EXERCISE_GUIDES } from '../utils/exerciseData';
import { Exercise3DGuide } from './3d/Exercise3DGuide';
import { useLanguage } from '../utils/i18n';

export const Exercise3DGuideModal = ({ exerciseName, isOpen, onClose }) => {
  const { t } = useLanguage();

  if (!isOpen || !exerciseName) return null;

  const data = EXERCISE_GUIDES[exerciseName] || EXERCISE_GUIDES["Squat"];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-5xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden p-6 my-8">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-6">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-extrabold text-white">{data.name}</h2>
              <span className="text-xs font-extrabold bg-cyan-950 text-cyan-400 border border-cyan-800 px-3 py-1 rounded-full flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>3D Interactive Anatomical Guide</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">Multi-angle skeletal animation, timeline controls & posture validation</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Interactive R3F 3D Guide Viewport & Controls */}
        <div className="mb-6">
          <Exercise3DGuide exerciseName={exerciseName} />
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
              <span>Correct Posture Checkpoints</span>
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
            Got It, Start Camera Workout
          </button>
        </div>
      </div>
    </div>
  );
};
