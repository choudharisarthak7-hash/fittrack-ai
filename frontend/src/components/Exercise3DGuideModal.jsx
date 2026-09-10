import React from 'react';
import { X } from 'lucide-react';
import { Exercise3DGuide } from './3d/Exercise3DGuide';

export const Exercise3DGuideModal = ({ exerciseName, isOpen, onClose }) => {
  if (!isOpen || !exerciseName) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/90 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl my-4 shadow-2xl">
        <Exercise3DGuide exerciseName={exerciseName} onBack={onClose} />
      </div>
    </div>
  );
};

