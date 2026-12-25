import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useNavigate, useParams } from 'react-router-dom';
import { RepReplayPlayer } from '../components/RepReplayPlayer';
import {
  Film,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Clock,
  Activity,
  Trash2,
  Shield,
  Camera,
  RefreshCw,
} from 'lucide-react';

const RETENTION_OPTIONS = [
  { label: '7 Days', value: 7 },
  { label: '14 Days', value: 14 },
  { label: '30 Days', value: 30 },
  { label: '90 Days', value: 90 },
  { label: 'Keep Until Deleted', value: 0 },
];

function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (b <= 0) return '0 KB';
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export const RepReplayPage = () => {
  const { workoutId: routeWorkoutId } = useParams();
  const navigate = useNavigate();

  const [sessions, setSessions] = useState([]);
  const [selectedWorkoutId, setSelectedWorkoutId] = useState(
    routeWorkoutId ? Number(routeWorkoutId) : null
  );
  const [sessionData, setSessionData] = useState(null);
  const [selectedRepIdx, setSelectedRepIdx] = useState(0);
  const [retentionDays, setRetentionDays] = useState(30);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const loadSessions = useCallback(async () => {
    try {
      setLoadingSessions(true);
      setError('');
      const res = await axios.get('/api/rep-replay/sessions');
      const list = res.data?.sessions || [];
      setSessions(list);
      if (typeof res.data?.retention_days === 'number') {
        setRetentionDays(res.data.retention_days);
      }

      if (routeWorkoutId) {
        setSelectedWorkoutId(Number(routeWorkoutId));
      } else if (list.length > 0) {
        // Prefer most recent session that has recorded replay reps, fallback to latest workout
        const withClips = list.find((s) => s.recorded_rep_count > 0) || list[0];
        setSelectedWorkoutId((prev) => prev || withClips.workout_id);
      }
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to load workout sessions.');
    } finally {
      setLoadingSessions(false);
    }
  }, [routeWorkoutId]);

  const loadSessionDetail = useCallback(async (wId) => {
    if (!wId) {
      setSessionData(null);
      return;
    }
    try {
      setLoadingDetail(true);
      setError('');
      const res = await axios.get(`/api/rep-replay/sessions/${wId}`);
      setSessionData(res.data);
      setSelectedRepIdx(0);
    } catch (err) {
      setError(err?.response?.data?.detail || 'Could not load rep analysis for this workout.');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    if (selectedWorkoutId) {
      loadSessionDetail(selectedWorkoutId);
    }
  }, [selectedWorkoutId, loadSessionDetail]);

  const reps = useMemo(() => sessionData?.reps || [], [sessionData]);
  const activeRep = reps[selectedRepIdx] || null;
  const summary = sessionData?.summary || {};
  const workout = sessionData?.workout || {};

  const handleRetentionChange = async (nextDays) => {
    try {
      setError('');
      const res = await axios.put('/api/rep-replay/retention', {
        retention_days: Number(nextDays),
      });
      setRetentionDays(res.data.retention_days);
      setStatusMsg(
        res.data.cleaned_up_clips > 0
          ? `Retention updated (${nextDays === 0 ? 'Keep' : `${nextDays}d`}); ${res.data.cleaned_up_clips} expired clip(s) removed.`
          : `Retention policy saved (${nextDays === 0 ? 'Keep until deleted' : `${nextDays} days`}).`
      );
      if (selectedWorkoutId) loadSessionDetail(selectedWorkoutId);
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to update retention policy.');
    }
  };

  const handleDeleteClip = async (repId, videoOnly = false) => {
    try {
      setError('');
      await axios.delete(`/api/rep-replay/clips/${repId}?video_only=${videoOnly}`);
      setStatusMsg(videoOnly ? 'Rep video file deleted; skeleton telemetry retained.' : 'Rep replay record deleted.');
      await loadSessionDetail(selectedWorkoutId);
      await loadSessions();
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to delete rep clip.');
    }
  };

  const handleDeleteSessionVideos = async () => {
    if (!selectedWorkoutId) return;
    try {
      setError('');
      const res = await axios.delete(`/api/rep-replay/sessions/${selectedWorkoutId}/videos`);
      setStatusMsg(`Deleted ${res.data?.deleted_count || 0} video clip(s) from this session.`);
      await loadSessionDetail(selectedWorkoutId);
      await loadSessions();
    } catch (err) {
      setError(err?.response?.data?.detail || 'Failed to delete session videos.');
    }
  };

  if (loadingSessions && !sessions.length) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-400 font-semibold">Loading Rep Replay & Analysis...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 text-slate-100">
      {/* Header & Session / Retention Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 rounded-3xl p-5 sm:p-6">
        <div>
          <div className="inline-flex items-center gap-2 text-cyan-400 text-xs font-extrabold uppercase tracking-wider mb-1">
            <Film className="w-4 h-4" />
            Rep Replay &amp; Biomechanical Analysis
          </div>
          <h1 className="text-2xl font-black text-white">
            {workout.workout_name || 'Workout Rep Replay'}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Inspect every recorded repetition with synchronized MediaPipe skeleton angles and posture feedback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select Workout Session"
            value={selectedWorkoutId || ''}
            onChange={(e) => {
              const id = Number(e.target.value);
              setSelectedWorkoutId(id);
              navigate(`/rep-replay/${id}`, { replace: true });
            }}
            className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white max-w-xs"
          >
            {sessions.map((s) => (
              <option key={s.workout_id} value={s.workout_id}>
                {s.workout_name} ({s.valid_count} valid / {s.invalid_count} invalid
                {s.recorded_rep_count > 0 ? ` • ${s.recorded_rep_count} clips` : ''})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs">
            <Shield className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-slate-400">Retention:</span>
            <select
              aria-label="Clip Retention Policy"
              value={retentionDays}
              onChange={(e) => handleRetentionChange(e.target.value)}
              className="bg-transparent text-cyan-300 font-bold focus:outline-none cursor-pointer"
            >
              {RETENTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-slate-900">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => selectedWorkoutId && loadSessionDetail(selectedWorkoutId)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300"
            title="Refresh session"
          >
            <RefreshCw className={`w-4 h-4 ${loadingDetail ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => navigate('/ai-trainer')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold"
          >
            <Camera className="w-3.5 h-3.5" />
            New AI Workout
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-500/40 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/40 px-4 py-3 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* Session Quality KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
          <span className="text-[11px] text-slate-400">Total Attempts</span>
          <p className="text-2xl font-black text-white mt-1">{summary.total_attempts ?? 0}</p>
        </div>
        <div className="rounded-2xl bg-emerald-950/40 border border-emerald-500/30 p-4">
          <span className="text-[11px] text-emerald-300">Valid Reps</span>
          <p className="text-2xl font-black text-emerald-400 mt-1">{summary.valid_count ?? 0}</p>
        </div>
        <div className="rounded-2xl bg-rose-950/40 border border-rose-500/30 p-4">
          <span className="text-[11px] text-rose-300">Invalid Reps</span>
          <p className="text-2xl font-black text-rose-400 mt-1">{summary.invalid_count ?? 0}</p>
        </div>
        <div className="rounded-2xl bg-amber-950/40 border border-amber-500/30 p-4">
          <span className="text-[11px] text-amber-300">Uncertain</span>
          <p className="text-2xl font-black text-amber-300 mt-1">{summary.uncertain_count ?? 0}</p>
        </div>
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
          <span className="text-[11px] text-slate-400">Avg Duration</span>
          <p className="text-2xl font-black text-cyan-300 mt-1">
            {summary.avg_duration_ms ? `${(summary.avg_duration_ms / 1000).toFixed(1)}s` : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4">
          <span className="text-[11px] text-slate-400">Avg Movement ROM</span>
          <p className="text-2xl font-black text-sky-300 mt-1">
            {summary.avg_rom_deg ? `${summary.avg_rom_deg}°` : '—'}
          </p>
        </div>
      </div>

      {/* Recurring Problems Highlight Banner */}
      {(summary.recurring_problems || []).length > 0 && (
        <div className="rounded-2xl bg-rose-950/35 border border-rose-500/40 p-4 space-y-2">
          <h2 className="text-sm font-extrabold text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            Detected &amp; Recurring Posture Issues in This Session
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {summary.recurring_problems.map((prob) => (
              <div
                key={prob.error_type}
                className="rounded-xl bg-slate-950/80 border border-rose-500/30 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-rose-300">
                    {prob.count > 1 ? `Recurring (${prob.count} reps): ` : ''}
                    {prob.error_type.replace(/^warn_/, '').replace(/_/g, ' ')}
                  </strong>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-200">
                    Reps: {prob.rep_numbers.join(', ')}
                  </span>
                </div>
                <p className="text-slate-300">{prob.correction_instruction || prob.explanation}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Player + Rep Analysis & Selector */}
      {reps.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-700 bg-slate-900/60 p-10 text-center space-y-3">
          <Film className="w-10 h-10 text-slate-500 mx-auto" />
          <h3 className="text-base font-bold text-white">No Individual Rep Clips Recorded for This Session</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Start an AI Camera workout (such as Push-ups, Squats, or Lunges) to automatically record each repetition with synchronized MediaPipe skeleton analysis.
          </p>
          <button
            type="button"
            onClick={() => navigate('/ai-trainer')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs"
          >
            <Camera className="w-4 h-4" />
            Launch AI Camera Workout
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Synchronized Video + Skeleton Replay */}
          <div className="lg:col-span-7">
            <RepReplayPlayer
              rep={activeRep}
              hasPrev={selectedRepIdx > 0}
              hasNext={selectedRepIdx < reps.length - 1}
              onPrevRep={() => setSelectedRepIdx((i) => Math.max(0, i - 1))}
              onNextRep={() => setSelectedRepIdx((i) => Math.min(reps.length - 1, i + 1))}
            />
          </div>

          {/* Right Column: Active Rep Error Breakdown + Individual Rep List */}
          <div className="lg:col-span-5 space-y-4">
            {activeRep && (
              <div className="rounded-3xl bg-slate-900/95 border border-slate-800 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                    <Activity className="w-4 h-4" />
                    Rep #{activeRep.rep_number} Breakdown
                  </h2>
                  <div className="flex items-center gap-1.5">
                    {activeRep.has_video && (
                      <button
                        type="button"
                        onClick={() => handleDeleteClip(activeRep.id, true)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 border border-slate-700"
                        title="Delete video file while keeping skeleton timeline"
                      >
                        Delete Video ({formatBytes(activeRep.video_size_bytes)})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteClip(activeRep.id, false)}
                      className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30"
                      title="Delete entire rep replay entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Posture Feedback & Corrective Instruction */}
                <div
                  className={`rounded-2xl p-4 border space-y-1.5 ${
                    activeRep.status === 'VALID'
                      ? 'bg-emerald-950/40 border-emerald-500/30'
                      : activeRep.status === 'INVALID'
                      ? 'bg-rose-950/50 border-rose-500/40'
                      : 'bg-amber-950/40 border-amber-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span
                      className={
                        activeRep.status === 'VALID'
                          ? 'text-emerald-300'
                          : activeRep.status === 'INVALID'
                          ? 'text-rose-300'
                          : 'text-amber-300'
                      }
                    >
                      {activeRep.error_type
                        ? `Issue: ${activeRep.error_type.replace(/^warn_/, '').replace(/_/g, ' ')}`
                        : 'Valid Repetition'}
                    </span>
                    {activeRep.error_phase && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-950/70 text-slate-300">
                        {activeRep.error_phase}
                        {activeRep.error_timestamp_ms != null
                          ? ` @ ${(activeRep.error_timestamp_ms / 1000).toFixed(2)}s`
                          : ''}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-200">{activeRep.explanation}</p>
                  <p className="text-xs font-semibold text-cyan-200 pt-1">
                    Correction: {activeRep.correction_instruction}
                  </p>
                </div>

                {/* Measured Joint Angles & Range */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5">
                    <span className="text-[10px] text-slate-400 block">Duration</span>
                    <strong className="text-white">{(activeRep.duration_ms / 1000).toFixed(2)}s</strong>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5">
                    <span className="text-[10px] text-slate-400 block">Range (ROM)</span>
                    <strong className="text-cyan-300">
                      {activeRep.movement_range?.min_angle ?? 0}° → {activeRep.movement_range?.max_angle ?? 0}° ({activeRep.movement_range?.rom ?? 0}°)
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-2.5">
                    <span className="text-[10px] text-slate-400 block">Detection Conf.</span>
                    <strong className="text-emerald-300">{Math.round(activeRep.avg_confidence || 0)}%</strong>
                  </div>
                </div>
              </div>
            )}

            {/* Individual Rep History Selector List */}
            <div className="rounded-3xl bg-slate-900/95 border border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Individual Repetition History</h3>
                {summary.video_clips_count > 0 && (
                  <button
                    type="button"
                    onClick={handleDeleteSessionVideos}
                    className="text-[11px] font-semibold text-rose-300 hover:text-rose-200"
                  >
                    Clear All Videos ({formatBytes(summary.total_video_bytes)})
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {reps.map((r, idx) => {
                  const selected = idx === selectedRepIdx;
                  const StatusIcon =
                    r.status === 'VALID'
                      ? CheckCircle2
                      : r.status === 'INVALID'
                      ? AlertTriangle
                      : HelpCircle;
                  const badgeCls =
                    r.status === 'VALID'
                      ? 'text-emerald-400'
                      : r.status === 'INVALID'
                      ? 'text-rose-400'
                      : 'text-amber-300';

                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRepIdx(idx)}
                      className={`w-full text-left rounded-xl px-3.5 py-2.5 border transition flex items-center justify-between gap-2 ${
                        selected
                          ? 'bg-cyan-500/15 border-cyan-400/60'
                          : 'bg-slate-950/75 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StatusIcon className={`w-4 h-4 shrink-0 ${badgeCls}`} />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            Rep #{r.rep_number} — {r.status}
                          </p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {r.error_type
                              ? r.error_type.replace(/^warn_/, '').replace(/_/g, ' ')
                              : `ROM ${r.movement_range?.rom ?? 0}°`}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {(r.duration_ms / 1000).toFixed(1)}s
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
