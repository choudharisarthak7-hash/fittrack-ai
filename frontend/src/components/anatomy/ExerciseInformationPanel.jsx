import React from 'react';
import { AlertTriangle, CheckCircle2, Dumbbell, Info, Target } from 'lucide-react';
import { MUSCLE_COLORS } from '../../utils/anatomy/MuscleMappingRegistry';

/**
 * ExerciseInformationPanel
 *
 * Displays anatomical target breakdown, equipment, instructions, common mistakes,
 * inspected muscle metadata (English + Latin + Left/Right), and honest non-EMG disclaimer.
 */
export function ExerciseInformationPanel({
  exerciseName,
  spec,
  muscleActivation,
  selectedStructure = null,
  instructionsText = '',
  mistakeList = [],
  labels = {},
}) {
  const effectiveInstructions = instructionsText || spec?.instructions || '';
  const effectiveMistakes =
    mistakeList?.length > 0 ? mistakeList : spec?.mistakes || [];

  return (
    <div className="space-y-3.5 text-xs">
      {/* Inspected Individual Muscle Detail Banner */}
      {selectedStructure && (
        <div className="rounded-2xl px-4 py-3 bg-sky-950/35 border border-sky-400/40 flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
              <span className="font-extrabold text-sky-200 text-xs">
                {selectedStructure.names?.en || selectedStructure.en || selectedStructure.id}
              </span>
              {selectedStructure.side && selectedStructure.side !== 'midline' && (
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30">
                  {selectedStructure.side === 'right' || selectedStructure.side === 'r' ? 'Right' : 'Left'}
                </span>
              )}
            </div>
            {(selectedStructure.names?.la || selectedStructure.la) && (
              <p className="text-[11px] italic text-slate-400 pl-4">
                {selectedStructure.names?.la || selectedStructure.la}
              </p>
            )}
          </div>
          <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
            {selectedStructure.group?.replace(/_/g, ' ') || selectedStructure.layer}
          </span>
        </div>
      )}

      {/* Muscle Activation Color Legend & Roles */}
      {spec?.supported && muscleActivation?.supported && (
        <div className="rounded-2xl p-4 bg-zinc-950/90 border border-white/10 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-white font-extrabold text-xs">
              <Target className="w-4 h-4 text-[#FF3038]" />
              <span>{labels.targetMuscles || 'Anatomical Muscle Involvement'}</span>
            </div>
            {muscleActivation.movementPattern && (
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white/5 text-zinc-300 border border-white/10">
                {muscleActivation.movementPattern}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <div className="rounded-xl p-2.5 bg-zinc-900/80 border border-white/10 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-white text-[11px]">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: MUSCLE_COLORS.primary, boxShadow: '0 0 8px #FF3038' }}
                />
                <span>Primary Muscles</span>
              </div>
              <p className="text-[11px] text-zinc-300 leading-snug">
                {muscleActivation.primaryLabels.join(', ') || 'None specified'}
              </p>
            </div>

            <div className="rounded-xl p-2.5 bg-zinc-900/80 border border-white/10 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-zinc-200 text-[11px]">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: MUSCLE_COLORS.secondary }}
                />
                <span>Secondary / Assisting</span>
              </div>
              <p className="text-[11px] text-zinc-300 leading-snug">
                {muscleActivation.secondaryLabels.join(', ') || 'None specified'}
              </p>
            </div>

            <div className="rounded-xl p-2.5 bg-zinc-900/80 border border-white/10 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-zinc-300 text-[11px]">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: MUSCLE_COLORS.stabilizer }}
                />
                <span>Stabilizers</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-snug">
                {muscleActivation.stabilizerLabels.join(', ') || 'Core & postural stabilizers'}
              </p>
            </div>
          </div>

          <p className="text-[10px] text-zinc-500 flex items-center gap-1.5 pt-0.5">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>
              Educational muscle-role illustration (not measured EMG activity). Click any muscle on the 3D body to inspect its anatomical name.
            </span>
          </p>
        </div>
      )}

      {/* Equipment / Form / Mistakes Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-2xl p-3.5 bg-zinc-950/90 border border-white/10 space-y-1.5">
          <div className="flex items-center gap-1.5 text-zinc-200 font-extrabold">
            <Dumbbell className="w-4 h-4 text-teal-400" />
            <span>Equipment</span>
          </div>
          <p className="text-zinc-300 leading-relaxed">
            {spec?.equipmentLabel || 'Bodyweight'}
          </p>
          {!spec?.supported && (
            <p className="text-[11px] text-amber-300 mt-1">
              No animation assigned for “{exerciseName}”.
            </p>
          )}
        </div>

        <div className="rounded-2xl p-3.5 bg-zinc-950/90 border border-white/10 space-y-1.5">
          <div className="flex items-center gap-1.5 text-emerald-300 font-extrabold">
            <CheckCircle2 className="w-4 h-4" />
            <span>{labels.executionCue || 'Execution Cue'}</span>
          </div>
          <p className="text-zinc-300 leading-relaxed">
            {effectiveInstructions || 'Follow controlled posture and joint alignment throughout the movement.'}
          </p>
        </div>

        <div className="rounded-2xl p-3.5 bg-zinc-950/90 border border-rose-500/20 space-y-1.5">
          <div className="flex items-center gap-1.5 text-rose-400 font-extrabold">
            <AlertTriangle className="w-4 h-4" />
            <span>{labels.commonMistakes || 'Common Form Mistakes'}</span>
          </div>
          <ul className="list-disc list-inside text-zinc-300 space-y-0.5">
            {effectiveMistakes.length > 0 ? (
              effectiveMistakes.map((m, idx) => <li key={idx}>{m}</li>)
            ) : (
              <li>Keep joints controlled and avoid momentum.</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
