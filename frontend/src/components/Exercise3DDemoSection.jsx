import React, { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import { Exercise3DViewer } from './anatomy/Exercise3DViewer';
import { resolveAnatomyExercise } from '../utils/anatomy/exerciseMotionCatalog';
import { useLanguage, getLocalizedExerciseName } from '../utils/i18n';
import { ex3dText, ex3dCategory, getLocalizedExerciseCue } from '../utils/exercise3dI18n';

/**
 * Exercise3DDemoSection
 *
 * Integrated wrapper mounted inside Exercise3DLibrary, WorkoutDetail, and Exercise3DGuideModal.
 * Preserves all existing FitTrack AI props, localization, exercise switcher pills, and dark styling
 * while rendering the upgraded BodyParts3D anatomical Exercise3DViewer (single WebGL context).
 */
export const Exercise3DDemoSection = ({
  exercise,
  category,
  exercises = [],
  onSelectExercise,
  defaultViewMode = 'continuous',
}) => {
  const { language } = useLanguage();
  const exerciseName = typeof exercise === 'string' ? exercise : exercise?.name || '';
  const localizedName = getLocalizedExerciseName(exerciseName, language) || exerciseName;
  const spec = useMemo(() => resolveAnatomyExercise(exerciseName), [exerciseName]);

  const equipment =
    (typeof exercise === 'object' && exercise?.equipment) ||
    (spec.supported ? spec.equipmentLabel : 'Bodyweight');
  const baseInstructions =
    (typeof exercise === 'object' && exercise?.instructions) ||
    (spec.supported ? spec.instructions : '');
  const mistakesRaw =
    (typeof exercise === 'object' && exercise?.mistakes) ||
    (spec.supported ? spec.mistakes : []);
  const baseMistakeList = Array.isArray(mistakesRaw)
    ? mistakesRaw
    : String(mistakesRaw || '')
        .split('.')
        .map((s) => s.trim())
        .filter(Boolean);

  const localizedCue = getLocalizedExerciseCue(
    language,
    spec.id || exerciseName,
    baseInstructions,
    baseMistakeList,
  );

  return (
    <section
      id="exercise-3d-demonstration"
      className="ft-force-dark glass-card rounded-3xl p-4 sm:p-6 border border-white/10 bg-gradient-to-br from-[#060608] via-[#0a0b0e] to-[#050507] shadow-2xl space-y-4 text-slate-100"
    >
      {/* Top Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#FF3038]/15 text-red-300 border border-[#FF3038]/40">
              <Sparkles className="w-3 h-3" />
              <span>3D Anatomical Exercise System</span>
            </span>
            {(category || spec.category) && (
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/5 text-zinc-300 border border-white/10">
                {ex3dCategory(language, spec.category || category)}
              </span>
            )}
            <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-zinc-900 text-zinc-300 border border-white/10">
              {equipment}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            {localizedName || 'Exercise'}
          </h2>
        </div>

        {/* Quick Legend Chips */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FF3038]/15 text-red-200 border border-[#FF3038]/45">
            <span className="w-2 h-2 rounded-full bg-[#FF3038] shadow-[0_0_8px_#FF3038]" />
            Primary
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#B83F46]/20 text-rose-200 border border-[#B83F46]/45">
            <span className="w-2 h-2 rounded-full bg-[#B83F46]" />
            Secondary
          </span>
        </div>
      </div>

      {/* Quick Exercise Switcher Pills if Multiple Exercises Passed */}
      {exercises.length > 1 && onSelectExercise && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {exercises.map((item) => {
            const itemName = typeof item === 'string' ? item : item.name;
            const isSelected = itemName === exerciseName;
            return (
              <button
                key={itemName}
                type="button"
                onClick={() => onSelectExercise(item)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition border ${
                  isSelected
                    ? 'bg-[#FF3038] text-white border-[#FF3038] shadow-md shadow-red-900/40'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-white/10'
                }`}
              >
                {itemName}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Anatomical 3D Viewer */}
      <Exercise3DViewer
        exerciseName={exerciseName}
        exerciseObj={typeof exercise === 'object' ? exercise : null}
        initialPlaybackMode={defaultViewMode === 'stages' ? 'stage' : 'continuous'}
        instructionsOverride={localizedCue.instructions}
        mistakesOverride={localizedCue.mistakes}
        infoLabels={{
          targetMuscles: ex3dText(language, 'target_muscles'),
          executionCue: ex3dText(language, 'execution_cue'),
          commonMistakes: ex3dText(language, 'common_mistakes'),
        }}
      />
    </section>
  );
};
