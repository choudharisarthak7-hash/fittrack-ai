import React, { useMemo, useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Box, Search, Camera, Calendar, Sparkles, Dumbbell } from 'lucide-react';
import { Exercise3DDemoSection } from '../components/Exercise3DDemoSection';
import {
  ALL_ANATOMY_EXERCISES,
  EXERCISE_MOTION_CATALOG,
  resolveAnatomyExercise,
} from '../utils/anatomy/exerciseMotionCatalog';
import { getExerciseMuscleActivation } from '../utils/anatomy/MuscleMappingRegistry';
import { ALL_SUPPORTED_EXERCISES } from '../utils/exerciseRegistry';
import { useLanguage, getLocalizedExerciseName } from '../utils/i18n';
import { ex3dText, ex3dCategory } from '../utils/exercise3dI18n';

const AI_SUPPORTED_SET = new Set(ALL_SUPPORTED_EXERCISES);
const isSupportedExercise = (name) => AI_SUPPORTED_SET.has(name);

export const Exercise3DLibrary = () => {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('exercise') || 'Bicep Curl';

  const allExercises = useMemo(() => {
    return ALL_ANATOMY_EXERCISES.map((id) => {
      const spec = EXERCISE_MOTION_CATALOG[id];
      const act = getExerciseMuscleActivation(id);
      return {
        ...spec,
        name: id,
        primaryLabels: act.primaryLabels || [],
      };
    });
  }, []);

  const categories = useMemo(() => {
    const set = new Set(allExercises.map((e) => e.category).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [allExercises]);

  const resolveInitialId = (raw) => {
    const resolved = resolveAnatomyExercise(raw);
    return resolved.supported ? resolved.id : 'Bicep Curl';
  };

  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(() => resolveInitialId(requested));

  useEffect(() => {
    if (requested) {
      const resolved = resolveAnatomyExercise(requested);
      if (resolved.supported) {
        setSelectedId(resolved.id);
      }
    }
  }, [requested]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allExercises.filter((ex) => {
      if (category !== 'All' && ex.category !== category) return false;
      if (!q) return true;
      const locName = String(getLocalizedExerciseName(ex.id, language) || '').toLowerCase();
      return (
        ex.name.toLowerCase().includes(q) ||
        locName.includes(q) ||
        (ex.aliases || []).some((a) => a.toLowerCase().includes(q)) ||
        String(ex.targetMuscles || '').toLowerCase().includes(q) ||
        String(ex.equipmentLabel || '').toLowerCase().includes(q) ||
        String(ex.category || '').toLowerCase().includes(q)
      );
    });
  }, [allExercises, category, search, language]);

  const selected = EXERCISE_MOTION_CATALOG[selectedId] || EXERCISE_MOTION_CATALOG['Bicep Curl'];
  const localizedSelected = getLocalizedExerciseName(selectedId, language) || selectedId;
  const aiTrackable = isSupportedExercise(selectedId);

  const handleSelect = (id) => {
    setSelectedId(id);
    setSearchParams({ exercise: id }, { replace: true });
  };

  return (
    <div className="space-y-6 pb-12 ft-fade-in">
      {/* Header */}
      <div className="ft-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-500/10 text-red-500 dark:text-red-300 border border-red-500/25 mb-2">
            <Box className="w-3.5 h-3.5" />
            <span>{ex3dText(language, 'badge')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900 dark:text-white tracking-tight">
            {ex3dText(language, 'studio_title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Explore {allExercises.length} interactive 3D anatomical exercise animations with bright red primary and muted red secondary muscle highlights.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {aiTrackable && (
            <button
              type="button"
              onClick={() => navigate(`/ai-trainer?exercise=${encodeURIComponent(selectedId)}`)}
              className="ft-btn-primary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
            >
              <Camera className="w-4 h-4" />
              <span>{ex3dText(language, 'track_ai', { name: localizedSelected })}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/weekly-schedule')}
            className="ft-btn-secondary px-3.5 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
          >
            <Calendar className="w-4 h-4 text-purple-500" />
            <span>{ex3dText(language, 'workout_schedule')}</span>
          </button>
        </div>
      </div>

      {/* Category & Search */}
      <div className="ft-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                category === cat
                  ? 'bg-navy-900 text-white dark:bg-[#FF3038] dark:text-white keep-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {ex3dCategory(language, cat)}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={ex3dText(language, 'search_placeholder')}
            className="ft-input w-full pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      {/* Interactive 3D Anatomical Stage */}
      <Exercise3DDemoSection
        exercise={{
          name: selectedId,
          target_muscles: selected.targetMuscles,
          equipment: selected.equipmentLabel,
          instructions: selected.instructions,
          mistakes: selected.mistakes,
        }}
        category={selected.category}
        defaultViewMode="continuous"
      />

      {/* Library Grid */}
      <div className="space-y-3">
        <h2 className="text-sm font-extrabold text-navy-900 dark:text-white flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#FF3038]" />
          <span>{ex3dText(language, 'catalog_title', { count: filtered.length })}</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {filtered.map((ex) => {
            const active = ex.id === selectedId;
            const supportedAi = isSupportedExercise(ex.id);
            const locName = getLocalizedExerciseName(ex.id, language) || ex.name;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => handleSelect(ex.id)}
                className={`ft-card p-3.5 text-left transition ${
                  active
                    ? 'ring-2 ring-[#FF3038] border-[#FF3038]/60'
                    : 'hover:border-[#FF3038]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-rose-500 dark:text-rose-400">
                    {ex3dCategory(language, ex.category)}
                  </span>
                  <div className="flex items-center gap-1">
                    {ex.equipmentType !== 'none' && ex.equipmentType !== 'mat' && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 inline-flex items-center gap-0.5">
                        <Dumbbell className="w-2.5 h-2.5" />
                        {ex.equipmentType === 'dumbbells_bench' ? 'DB/Bench' : ex.equipmentType}
                      </span>
                    )}
                    {supportedAi && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300">
                        {ex3dText(language, 'ai_track_chip')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-sm font-extrabold text-navy-900 dark:text-white">{locName}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                  {ex.primaryLabels.join(', ') || ex.targetMuscles}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
