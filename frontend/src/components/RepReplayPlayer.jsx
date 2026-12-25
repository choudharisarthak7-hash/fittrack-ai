import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
} from 'lucide-react';
import { LANDMARKS } from '../utils/poseAnalyzer';
import { findSyncedFrameAtTime } from '../utils/repTimelineSync';

const SKELETON_CONNECTIONS = [
  [LANDMARKS.NOSE, LANDMARKS.LEFT_SHOULDER],
  [LANDMARKS.NOSE, LANDMARKS.RIGHT_SHOULDER],
  [LANDMARKS.LEFT_SHOULDER, LANDMARKS.RIGHT_SHOULDER],
  [LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_ELBOW],
  [LANDMARKS.LEFT_ELBOW, LANDMARKS.LEFT_WRIST],
  [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_ELBOW],
  [LANDMARKS.RIGHT_ELBOW, LANDMARKS.RIGHT_WRIST],
  [LANDMARKS.LEFT_SHOULDER, LANDMARKS.LEFT_HIP],
  [LANDMARKS.RIGHT_SHOULDER, LANDMARKS.RIGHT_HIP],
  [LANDMARKS.LEFT_HIP, LANDMARKS.RIGHT_HIP],
  [LANDMARKS.LEFT_HIP, LANDMARKS.LEFT_KNEE],
  [LANDMARKS.LEFT_KNEE, LANDMARKS.LEFT_ANKLE],
  [LANDMARKS.RIGHT_HIP, LANDMARKS.RIGHT_KNEE],
  [LANDMARKS.RIGHT_KNEE, LANDMARKS.RIGHT_ANKLE],
  [LANDMARKS.LEFT_ANKLE, LANDMARKS.LEFT_HEEL],
  [LANDMARKS.RIGHT_ANKLE, LANDMARKS.RIGHT_HEEL],
];

const SPEEDS = [0.25, 0.5, 1, 1.5];

function getContainBox(canvasW, canvasH, videoW, videoH) {
  if (!videoW || !videoH || !canvasW || !canvasH) {
    return { w: canvasW, h: canvasH, ox: 0, oy: 0 };
  }
  const scale = Math.min(canvasW / videoW, canvasH / videoH);
  const w = videoW * scale;
  const h = videoH * scale;
  return {
    w,
    h,
    ox: (canvasW - w) / 2,
    oy: (canvasH - h) / 2,
  };
}

export const RepReplayPlayer = ({
  rep,
  hasPrev = false,
  hasNext = false,
  onPrevRep,
  onNextRep,
}) => {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const fallbackTimerRef = useRef(null);

  const [videoUrl, setVideoUrl] = useState(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [currentMs, setCurrentMs] = useState(0);
  const [totalMs, setTotalMs] = useState(0);
  const [liveFrameInfo, setLiveFrameInfo] = useState(null);

  const timeline = useMemo(() => rep?.landmark_timeline || [], [rep]);
  const timelineEndMs = useMemo(() => {
    if (timeline.length > 0) return Math.max(400, timeline[timeline.length - 1].t_ms || 0);
    return Math.max(400, rep?.duration_ms || 1500);
  }, [timeline, rep]);

  // Draw synchronized MediaPipe skeleton & joint angle callouts onto overlay canvas
  const drawSyncedSkeleton = useCallback(
    (timeMs) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const cw = canvas.clientWidth || 640;
      const ch = canvas.clientHeight || 360;
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, cw, ch);

      const synced = findSyncedFrameAtTime(timeline, timeMs);
      setLiveFrameInfo(synced);

      if (!showSkeleton || !synced || !synced.landmarks || synced.landmarks.length < 29) {
        return;
      }

      const vid = videoRef.current;
      const vw = vid?.videoWidth || 480;
      const vh = vid?.videoHeight || 270;
      const box = getContainBox(cw, ch, vw, vh);
      const toX = (nx) => box.ox + nx * box.w;
      const toY = (ny) => box.oy + ny * box.h;

      const errSet = new Set(synced.error_joints || []);
      const hasFault = Boolean(synced.warning && synced.warning !== 'correct_form');

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (const [aIdx, bIdx] of SKELETON_CONNECTIONS) {
        const p1 = synced.landmarks[aIdx];
        const p2 = synced.landmarks[bIdx];
        if (!p1 || !p2 || p1.visibility < 0.4 || p2.visibility < 0.4) continue;

        const isErr = errSet.has(aIdx) || errSet.has(bIdx);
        ctx.strokeStyle = isErr ? '#f43f5e' : hasFault && errSet.size === 0 ? '#f59e0b' : '#10b981';
        ctx.lineWidth = isErr ? 5 : 3.5;
        ctx.beginPath();
        ctx.moveTo(toX(p1.x), toY(p1.y));
        ctx.lineTo(toX(p2.x), toY(p2.y));
        ctx.stroke();
      }

      for (let i = 0; i < synced.landmarks.length; i++) {
        const pt = synced.landmarks[i];
        if (!pt || pt.visibility < 0.4) continue;
        const isErr = errSet.has(i);
        ctx.fillStyle = isErr ? '#fb7185' : '#22d3ee';
        ctx.beginPath();
        ctx.arc(toX(pt.x), toY(pt.y), isErr ? 5.5 : 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
    [timeline, showSkeleton]
  );

  // Load authenticated rep clip as local ObjectURL so seeking/speed stay instantaneous & secure
  useEffect(() => {
    let active = true;
    let createdUrl = null;
    setIsPlaying(false);
    setCurrentMs(0);
    setTotalMs(timelineEndMs);
    setVideoUrl(null);

    if (rep?.has_video && rep?.video_url) {
      setVideoLoading(true);
      axios
        .get(rep.video_url, { responseType: 'blob' })
        .then((res) => {
          if (!active) return;
          createdUrl = URL.createObjectURL(res.data);
          setVideoUrl(createdUrl);
        })
        .catch(() => {
          if (active) setVideoUrl(null);
        })
        .finally(() => {
          if (active) setVideoLoading(false);
        });
    }

    drawSyncedSkeleton(0);

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (fallbackTimerRef.current) clearInterval(fallbackTimerRef.current);
    };
  }, [rep, timelineEndMs, drawSyncedSkeleton]);

  // Apply playback speed cleanly to HTML5 video
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed, videoUrl]);

  // Continuous animation loop when playing (either video-driven or timeline-fallback)
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (fallbackTimerRef.current) clearInterval(fallbackTimerRef.current);
      return undefined;
    }

    if (videoUrl && videoRef.current) {
      const tick = () => {
        const vid = videoRef.current;
        if (!vid) return;
        const ms = Math.round(vid.currentTime * 1000);
        setCurrentMs(ms);
        drawSyncedSkeleton(ms);
        if (!vid.paused && !vid.ended) {
          rafRef.current = requestAnimationFrame(tick);
        }
      };
      rafRef.current = requestAnimationFrame(tick);
      return () => {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
      };
    }

    // Skeleton-only fallback timer when clip video file was deleted or unavailable
    let lastPerf = performance.now();
    fallbackTimerRef.current = setInterval(() => {
      const now = performance.now();
      const dt = (now - lastPerf) * speed;
      lastPerf = now;
      setCurrentMs((prev) => {
        const next = prev + dt;
        if (next >= timelineEndMs) {
          setIsPlaying(false);
          drawSyncedSkeleton(timelineEndMs);
          return timelineEndMs;
        }
        drawSyncedSkeleton(next);
        return next;
      });
    }, 33);

    return () => {
      if (fallbackTimerRef.current) clearInterval(fallbackTimerRef.current);
    };
  }, [isPlaying, videoUrl, speed, timelineEndMs, drawSyncedSkeleton]);

  const handleTogglePlay = () => {
    const vid = videoRef.current;
    if (videoUrl && vid) {
      if (vid.paused || vid.ended) {
        if (vid.ended || currentMs >= totalMs - 40) {
          vid.currentTime = 0;
        }
        vid.playbackRate = speed;
        vid.play().then(() => setIsPlaying(true)).catch(() => {});
      } else {
        vid.pause();
        setIsPlaying(false);
      }
      return;
    }

    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (currentMs >= timelineEndMs - 20) setCurrentMs(0);
      setIsPlaying(true);
    }
  };

  const handleReplay = () => {
    const vid = videoRef.current;
    setCurrentMs(0);
    drawSyncedSkeleton(0);
    if (videoUrl && vid) {
      vid.currentTime = 0;
      vid.playbackRate = speed;
      vid.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      setIsPlaying(true);
    }
  };

  const handleSeek = (e) => {
    const nextMs = Number(e.target.value);
    setCurrentMs(nextMs);
    if (videoUrl && videoRef.current) {
      videoRef.current.currentTime = nextMs / 1000;
    }
    drawSyncedSkeleton(nextMs);
  };

  const statusBadge =
    rep?.status === 'VALID'
      ? { cls: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300', icon: CheckCircle2, label: 'VALID REP' }
      : rep?.status === 'INVALID'
      ? { cls: 'bg-rose-500/20 border-rose-500/40 text-rose-300', icon: AlertTriangle, label: 'INVALID REP' }
      : { cls: 'bg-amber-500/20 border-amber-500/40 text-amber-300', icon: HelpCircle, label: 'UNCERTAIN' };

  const StatusIcon = statusBadge.icon;
  const angles = liveFrameInfo?.angles || {};

  return (
    <div className="rounded-3xl bg-slate-900/95 border border-slate-800 overflow-hidden shadow-2xl space-y-4 p-4 sm:p-5">
      {/* Header Status Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="text-base font-extrabold text-white">
            Rep #{rep?.rep_number} — {rep?.exercise_name}
          </span>
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadge.cls}`}>
            <StatusIcon className="w-3.5 h-3.5" />
            {statusBadge.label}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowSkeleton((s) => !s);
            setTimeout(() => drawSyncedSkeleton(currentMs), 0);
          }}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
            showSkeleton
              ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
              : 'bg-slate-800 border-slate-700 text-slate-400'
          }`}
        >
          {showSkeleton ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          {showSkeleton ? 'Skeleton ON' : 'Skeleton OFF'}
        </button>
      </div>

      {/* Synchronized Video + MediaPipe Skeleton Stage */}
      <div className="relative w-full aspect-video max-h-[430px] rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center">
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            playsInline
            muted
            onLoadedMetadata={(e) => {
              const dur = Math.round((e.currentTarget.duration || 0) * 1000);
              if (dur > 0 && Number.isFinite(dur)) setTotalMs(dur);
              drawSyncedSkeleton(0);
            }}
            onEnded={() => setIsPlaying(false)}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-700 text-[10px] font-semibold text-slate-400 pointer-events-none">
            {videoLoading
              ? 'Loading recorded video clip...'
              : 'Skeleton-only replay (no retained video)'}
          </div>
        )}

        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {/* Real-time Joint Angle & Phase HUD synced to timestamp */}
        <div className="absolute top-3 left-3 z-10 bg-slate-950/85 backdrop-blur-md border border-slate-800 rounded-xl px-3 py-2 text-[11px] font-mono space-y-0.5 pointer-events-none">
          <div className="text-cyan-300 font-bold">
            PHASE: {liveFrameInfo?.phase || 'START_POSITION'} ({Math.round(currentMs)}ms)
          </div>
          <div className="flex flex-wrap gap-2.5 text-slate-200">
            {angles.elbow ? <span>Elb: {Math.round(angles.elbow)}°</span> : null}
            {angles.knee ? <span>Knee: {Math.round(angles.knee)}°</span> : null}
            {angles.hip ? <span>Hip: {Math.round(angles.hip)}°</span> : null}
            {angles.shoulder ? <span>Shld: {Math.round(angles.shoulder)}°</span> : null}
            {angles.trunkLean !== undefined ? <span>Lean: {Math.round(angles.trunkLean)}°</span> : null}
          </div>
        </div>
      </div>

      {/* Scrubbing Timeline Seek Bar */}
      <div className="space-y-1.5">
        <input
          type="range"
          min={0}
          max={Math.max(100, totalMs)}
          value={Math.min(currentMs, Math.max(100, totalMs))}
          onChange={handleSeek}
          aria-label="Replay Seek Timeline"
          className="w-full accent-cyan-500 cursor-pointer"
        />
        <div className="flex justify-between text-[11px] font-mono text-slate-400">
          <span>{(currentMs / 1000).toFixed(2)}s</span>
          <span>
            {rep?.error_timestamp_ms != null
              ? `Fault marker: ${(rep.error_timestamp_ms / 1000).toFixed(2)}s`
              : `Confidence: ${Math.round(liveFrameInfo?.confidence ?? rep?.avg_confidence ?? 0)}%`}
          </span>
          <span>{(totalMs / 1000).toFixed(2)}s</span>
        </div>
      </div>

      {/* Transport & Speed Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrevRep}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-200 border border-slate-700"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Replay
          </button>

          <button
            type="button"
            disabled={!hasNext}
            onClick={onNextRep}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-200 border border-slate-700"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Playback Speed */}
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
          <span className="text-[10px] font-bold text-slate-400 px-1.5">SPEED</span>
          {SPEEDS.map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => setSpeed(sp)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                speed === sp ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {sp}x
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
