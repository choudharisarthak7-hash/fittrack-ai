import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  RefreshCw,
  RotateCcw,
  Ruler,
  Save,
  Sparkles,
  UserCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  TWIN_BODY_TYPES,
  TWIN_CAMERA_VIEWS,
  TWIN_MUSCLE_GROUPS,
  TWIN_OUTFIT_COLORS,
  TWIN_SKIN_TONES,
  normalizeTwinScale,
} from '../utils/digitalTwinConfig';
import { preloadWorkoutModel } from '../utils/modelCache';
import { MuscleDetailsPanel } from '../components/digitalTwin/MuscleDetailsPanel';
import { MeasurementsPanel } from '../components/digitalTwin/MeasurementsPanel';
import { TwinProgressCharts } from '../components/digitalTwin/TwinProgressCharts';

const LazyDigitalTwinScene = React.lazy(() => import('../components/digitalTwin/DigitalTwinScene'));

export const DigitalTwin = () => {
  const [dashboard, setDashboard] = useState(null);
  const [windowDays, setWindowDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Editable preferences state synced with backend
  const [prefs, setPrefs] = useState({
    avatar_gender: 'male',
    body_type: 'athletic',
    skin_tone: '#d8a17d',
    outfit_color: '#1e293b',
    preferred_view: 'front',
    show_muscle_highlights: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [savingMeasurement, setSavingMeasurement] = useState(false);

  // Interactive viewer & panel state
  const [activeView, setActiveView] = useState('front');
  const [cameraCommand, setCameraCommand] = useState(null);
  const cameraSeqRef = useRef(0);
  const [selectedMuscle, setSelectedMuscle] = useState('chest');
  const [hoveredMuscle, setHoveredMuscle] = useState(null);
  const [rightTab, setRightTab] = useState('muscle'); // 'muscle' | 'measurements' | 'overview'
  const [muscleDetail, setMuscleDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const showNotice = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  }, []);

  const issueCameraCommand = useCallback((payload) => {
    cameraSeqRef.current += 1;
    setCameraCommand({ ...payload, seq: cameraSeqRef.current });
  }, []);

  const loadDashboard = useCallback(
    async (days = windowDays, syncPrefs = false) => {
      try {
        setLoading(true);
        setError('');
        const res = await axios.get('/api/digital-twin/dashboard', { params: { days } });
        const data = res.data;
        setDashboard(data);
        if (syncPrefs && data?.preferences) {
          setPrefs({
            avatar_gender: data.preferences.avatar_gender,
            body_type: data.preferences.body_type,
            skin_tone: data.preferences.skin_tone,
            outfit_color: data.preferences.outfit_color ?? '',
            preferred_view: data.preferences.preferred_view,
            show_muscle_highlights: data.preferences.show_muscle_highlights,
          });
          const initView = data.preferences.preferred_view || 'front';
          setActiveView(initView);
          issueCameraCommand({ type: 'view', view: initView });
        }
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load Digital Twin data.');
      } finally {
        setLoading(false);
      }
    },
    [windowDays, issueCameraCommand]
  );

  useEffect(() => {
    loadDashboard(windowDays, true);
    // Warm the opposite gender model quietly in background for instant switching
    preloadWorkoutModel('male').catch(() => {});
    preloadWorkoutModel('female').catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!dashboard) return;
    loadDashboard(windowDays, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [windowDays]);

  useEffect(() => {
    if (!selectedMuscle) return;
    let cancelled = false;
    const fetchMuscle = async () => {
      try {
        setLoadingDetail(true);
        const res = await axios.get(`/api/digital-twin/muscles/${selectedMuscle}`, {
          params: { days: windowDays },
        });
        if (!cancelled) setMuscleDetail(res.data);
      } catch {
        if (!cancelled) setMuscleDetail(null);
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    };
    fetchMuscle();
    return () => {
      cancelled = true;
    };
  }, [selectedMuscle, windowDays, dashboard?.consistency?.monthly?.sessions]);

  const handleSavePrefs = async () => {
    try {
      setSavingPrefs(true);
      await axios.put('/api/digital-twin/preferences', {
        ...prefs,
        preferred_view: activeView,
      });
      await loadDashboard(windowDays, false);
      showNotice('Avatar preferences saved.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSelectView = useCallback(
    (viewId) => {
      setActiveView(viewId);
      setPrefs((prev) => ({ ...prev, preferred_view: viewId }));
      issueCameraCommand({ type: 'view', view: viewId });
    },
    [issueCameraCommand]
  );

  const handleSelectMuscle = useCallback(
    (muscleId, autoFocusView = false) => {
      setSelectedMuscle(muscleId);
      setRightTab('muscle');
      if (autoFocusView) {
        const meta = TWIN_MUSCLE_GROUPS.find((m) => m.id === muscleId);
        if (meta?.cameraView) {
          handleSelectView(meta.cameraView);
        }
      }
    },
    [handleSelectView]
  );

  const handleCreateMeasurement = async (payload) => {
    try {
      setSavingMeasurement(true);
      await axios.post('/api/digital-twin/measurements', payload);
      await loadDashboard(windowDays, false);
      showNotice('Measurement entry saved.');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.response?.data?.detail || 'Failed to save measurement.' };
    } finally {
      setSavingMeasurement(false);
    }
  };

  const handleUpdateMeasurement = async (id, payload) => {
    try {
      setSavingMeasurement(true);
      await axios.put(`/api/digital-twin/measurements/${id}`, payload);
      await loadDashboard(windowDays, false);
      showNotice('Measurement entry updated.');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.response?.data?.detail || 'Failed to update measurement.' };
    } finally {
      setSavingMeasurement(false);
    }
  };

  const handleDeleteMeasurement = async (id) => {
    try {
      setSavingMeasurement(true);
      await axios.delete(`/api/digital-twin/measurements/${id}`);
      await loadDashboard(windowDays, false);
      showNotice('Measurement entry deleted.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to delete measurement.');
    } finally {
      setSavingMeasurement(false);
    }
  };

  const customScale = useMemo(
    () => normalizeTwinScale(dashboard?.proportion_scales),
    [dashboard?.proportion_scales]
  );

  const selectedMuscleSummary = useMemo(() => {
    const fromDash = (dashboard?.muscles || []).find((m) => m.id === selectedMuscle);
    if (fromDash) return fromDash;
    if (muscleDetail?.id === selectedMuscle) return muscleDetail;
    return null;
  }, [dashboard?.muscles, selectedMuscle, muscleDetail]);

  const hoveredLabel = useMemo(() => {
    if (!hoveredMuscle) return null;
    return TWIN_MUSCLE_GROUPS.find((m) => m.id === hoveredMuscle)?.name || null;
  }, [hoveredMuscle]);

  const profileSnap = dashboard?.profile_snapshot || {};
  const bmi = dashboard?.bmi || {};

  return (
    <div className="ft-force-dark space-y-6 pb-8 rounded-3xl p-4 sm:p-5 bg-slate-950/90 border border-slate-800/70">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-cyan-400" />
            Fitness Digital Twin
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Interactive 3D anatomy reference, dated body measurements, and logged workout progress.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-xl bg-slate-900/80 border border-slate-700/80 p-1">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setWindowDays(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  windowDays === d
                    ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {d}D
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => loadDashboard(windowDays, false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 text-xs font-bold text-slate-200 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {error && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      {/* Main 3-Column Studio Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* LEFT: Avatar Customization & Real Body Snapshot */}
        <section className="xl:col-span-3 glass-card rounded-2xl p-5 border border-cyan-500/20 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-200">
                Avatar Studio
              </h2>
            </div>

            {/* Model Gender */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Human Model
              </label>
              <div className="grid grid-cols-2 gap-2">
                {['male', 'female'].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setPrefs((prev) => ({ ...prev, avatar_gender: g }))}
                    className={`py-2 rounded-xl text-xs font-bold border capitalize transition ${
                      prefs.avatar_gender === g
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 shadow shadow-cyan-950'
                        : 'bg-slate-900/60 border-slate-700/70 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Body Type (Conservative XZ bone scaling) */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Body Type
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {TWIN_BODY_TYPES.map((bt) => (
                  <button
                    key={bt.id}
                    type="button"
                    title={bt.desc}
                    onClick={() => setPrefs((prev) => ({ ...prev, body_type: bt.id }))}
                    className={`py-2 px-1 rounded-xl text-[11px] font-bold border transition ${
                      prefs.body_type === bt.id
                        ? 'bg-blue-500/20 border-cyan-400 text-white'
                        : 'bg-slate-900/60 border-slate-700/70 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {bt.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                Conservative bone-axis scaling (no blendshape morph targets in current GLB).
              </p>
            </div>

            {/* Skin Tone */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Skin Tone
              </label>
              <div className="flex flex-wrap gap-2">
                {TWIN_SKIN_TONES.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    title={sw.label}
                    aria-label={`Skin tone ${sw.label}`}
                    onClick={() => setPrefs((prev) => ({ ...prev, skin_tone: sw.hex }))}
                    className={`w-7 h-7 rounded-full border-2 transition ${
                      prefs.skin_tone.toLowerCase() === sw.hex.toLowerCase()
                        ? 'border-cyan-300 scale-110 shadow-lg shadow-cyan-500/30'
                        : 'border-slate-700 hover:border-slate-400'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Athletic Apparel Tint */}
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Athletic Top
              </label>
              <div className="flex flex-wrap gap-2">
                {TWIN_OUTFIT_COLORS.map((oc) => (
                  <button
                    key={oc.id}
                    type="button"
                    onClick={() => setPrefs((prev) => ({ ...prev, outfit_color: oc.hex }))}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                      (prefs.outfit_color || '').toLowerCase() === oc.hex.toLowerCase()
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100'
                        : 'border-slate-700/80 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {oc.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Toggle Highlights */}
            <button
              type="button"
              onClick={() =>
                setPrefs((prev) => ({ ...prev, show_muscle_highlights: !prev.show_muscle_highlights }))
              }
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/65 border border-slate-700/70 text-xs font-semibold text-slate-200 hover:border-cyan-500/40 transition"
            >
              <span>Muscle Highlights</span>
              {prefs.show_muscle_highlights ? (
                <Eye className="w-4 h-4 text-cyan-400" />
              ) : (
                <EyeOff className="w-4 h-4 text-slate-500" />
              )}
            </button>
          </div>

          {/* Body Metrics Snapshot */}
          <div className="space-y-3 pt-4 border-t border-slate-800/80">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-900/65 border border-slate-800 p-2">
                <div className="text-[9px] uppercase font-bold text-slate-400">Height</div>
                <div className="text-xs font-extrabold text-white mt-0.5">
                  {profileSnap.height_cm ? `${profileSnap.height_cm} cm` : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/65 border border-slate-800 p-2">
                <div className="text-[9px] uppercase font-bold text-slate-400">Weight</div>
                <div className="text-xs font-extrabold text-white mt-0.5">
                  {profileSnap.weight_kg ? `${profileSnap.weight_kg} kg` : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/65 border border-slate-800 p-2">
                <div className="text-[9px] uppercase font-bold text-slate-400">BMI</div>
                <div className="text-xs font-extrabold text-cyan-300 mt-0.5">
                  {bmi.value != null ? bmi.value : '—'}
                </div>
              </div>
            </div>
            {bmi.category && (
              <p className="text-[10px] text-center text-slate-400">
                BMI Category: <span className="text-slate-200 font-semibold">{bmi.category}</span>
              </p>
            )}
            <button
              type="button"
              disabled={savingPrefs}
              onClick={handleSavePrefs}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-60 text-white text-xs font-bold shadow-lg shadow-cyan-950/50 transition"
            >
              <Save className="w-3.5 h-3.5" />
              {savingPrefs ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </section>

        {/* CENTER: Hero Realistic 3D Human Viewport */}
        <section className="xl:col-span-5 glass-card rounded-2xl border border-cyan-500/25 overflow-hidden relative flex flex-col min-h-[480px] bg-gradient-to-b from-slate-900/70 via-slate-950/60 to-slate-950/85">
          {/* Top Camera Controls Overlay */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 border-b border-slate-800/70 bg-slate-950/40 z-10">
            <div className="flex items-center gap-1">
              {Object.values(TWIN_CAMERA_VIEWS).map((view) => (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => handleSelectView(view.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                    activeView === view.id
                      ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/60'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  {view.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => issueCameraCommand({ type: 'zoom', direction: 'in' })}
                className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700/70 text-slate-300 hover:text-cyan-300"
                title="Zoom In"
                aria-label="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => issueCameraCommand({ type: 'zoom', direction: 'out' })}
                className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700/70 text-slate-300 hover:text-cyan-300"
                title="Zoom Out"
                aria-label="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleSelectView('front')}
                className="p-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 border border-slate-700/70 text-slate-300 hover:text-cyan-300"
                title="Reset Camera"
                aria-label="Reset Camera"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 3D Canvas Area */}
          <div className="flex-1 relative h-[380px] xl:h-[420px]">
            <Suspense
              fallback={
                <div className="w-full h-full flex flex-col items-center justify-center p-6">
                  <div className="w-12 h-12 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin mb-3" />
                  <p className="text-xs font-semibold text-slate-300">Initializing 3D studio...</p>
                </div>
              }
            >
              <LazyDigitalTwinScene
                gender={prefs.avatar_gender}
                bodyType={prefs.body_type}
                skinTone={prefs.skin_tone}
                outfitColor={prefs.outfit_color}
                customScale={customScale}
                selectedMuscle={selectedMuscle}
                showMuscleHighlights={prefs.show_muscle_highlights}
                cameraCommand={cameraCommand}
                onSelectMuscle={(id) => handleSelectMuscle(id, false)}
                onHoverMuscle={setHoveredMuscle}
                muscles={dashboard?.muscles || TWIN_MUSCLE_GROUPS}
              />
            </Suspense>

            {hoveredLabel && (
              <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/85 border border-cyan-400/40 text-[11px] font-bold text-cyan-200 shadow-lg">
                {hoveredLabel}
              </div>
            )}
            <div className="pointer-events-none absolute bottom-2 right-3 text-[10px] text-slate-500">
              Drag to rotate 360° · Scroll to zoom · Click muscle
            </div>
          </div>

          {/* 12-Muscle Quick Selector Strip */}
          <div className="p-3 border-t border-slate-800/70 bg-slate-950/60">
            <div className="flex flex-wrap gap-1.5 justify-center">
              {TWIN_MUSCLE_GROUPS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectMuscle(m.id, true)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                    selectedMuscle === m.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100 shadow-sm shadow-cyan-500/20'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-cyan-500/40'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT: Contextual Muscle Anatomy / Measurements Panel */}
        <section className="xl:col-span-4 glass-card rounded-2xl p-5 border border-cyan-500/20 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-900/80 border border-slate-800">
            <button
              type="button"
              onClick={() => setRightTab('muscle')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
                rightTab === 'muscle'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Muscle Anatomy
            </button>
            <button
              type="button"
              onClick={() => setRightTab('measurements')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition ${
                rightTab === 'measurements'
                  ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Ruler className="w-3.5 h-3.5" />
              Measurements
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {rightTab === 'muscle' ? (
              <MuscleDetailsPanel
                muscleSummary={selectedMuscleSummary}
                muscleDetail={muscleDetail}
                loadingDetail={loadingDetail}
                windowDays={windowDays}
              />
            ) : (
              <MeasurementsPanel
                latest={dashboard?.latest_measurements}
                deltas={dashboard?.measurement_deltas}
                history={dashboard?.measurement_history || []}
                saving={savingMeasurement}
                onSave={handleCreateMeasurement}
                onUpdate={handleUpdateMeasurement}
                onDelete={handleDeleteMeasurement}
              />
            )}
          </div>
        </section>
      </div>

      {/* Fitness Progress Visualizations */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-cyan-400" />
          <h2 className="text-lg font-extrabold text-white tracking-tight">Fitness Progress & Consistency</h2>
        </div>
        <TwinProgressCharts
          weightHistory={dashboard?.weight_history || []}
          measurementHistory={dashboard?.measurement_history || []}
          consistency={dashboard?.consistency}
          muscles={dashboard?.muscles || []}
          windowDays={windowDays}
        />
      </section>

      {/* Honest Transparency / Non-Medical Disclaimer */}
      <footer className="rounded-2xl bg-slate-950/60 border border-slate-800/80 p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
        <ul className="space-y-1 text-[11px] text-slate-400 leading-relaxed">
          {(dashboard?.disclaimers || [
            'This 3D Digital Twin is a visual fitness reference model, not a medical scan or anatomically exact replica of your body.',
            'Proportion adjustments use conservative skeleton bone-axis scaling (not blendshape morph targets) based only on values you explicitly enter.',
            'Muscle-group statistics reflect logged workout frequency and repetitions, not measured muscle mass, hypertrophy, or activation.',
          ]).map((line, i) => (
            <li key={i}>• {line}</li>
          ))}
        </ul>
      </footer>
    </div>
  );
};
