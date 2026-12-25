import React from 'react';
import { X } from 'lucide-react';
import { Exercise3DDemoSection } from './Exercise3DDemoSection';

export const Exercise3DGuideModal = ({ exerciseName, exerciseObj = null, isOpen, onClose }) => {
  if (!isOpen || (!exerciseName && !exerciseObj)) return null;

  const target = exerciseObj || exerciseName;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-6xl bg-[#040918] border border-cyan-500/25 rounded-3xl shadow-2xl overflow-hidden p-4 sm:p-6 my-6">
        <div className="flex items-center justify-between mb-4">
          <span className="text-xs font-bold uppercase tracking-widest text-cyan-400">
            FitTrack AI • 3D Exercise Biomechanics
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 3D Guide"
            className="p-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <Exercise3DDemoSection exercise={target} />

        <div className="mt-5 text-right">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-extrabold text-sm shadow-lg shadow-cyan-500/25 transition"
          >
            Got It, Ready to Work Out
          </button>
        </div>
      </div>
    </div>
  );
};
