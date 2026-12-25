import { classifyRepForReplay } from './repErrorAnalyzer.js';

const DEFAULT_CONFIG = {
  preContextMs: 450,
  postContextMs: 400,
  maxBufferMs: 16000,
  sampleIntervalMs: 65, // ~15 fps rolling capture (minimal CPU/RAM overhead)
  captureWidth: 480,
  captureHeight: 270,
  jpegQuality: 0.72,
};

function compactLandmarks(landmarks) {
  if (!Array.isArray(landmarks)) return [];
  return landmarks.map((pt) => [
    Math.round((pt.x || 0) * 10000) / 10000,
    Math.round((pt.y || 0) * 10000) / 10000,
    Math.round((pt.z || 0) * 10000) / 10000,
    Math.round((pt.visibility ?? 1) * 1000) / 1000,
  ]);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Encodes an array of `{ t_ms, dataUrl }` JPEG frames into a seekable `video/webm` Blob
 * via an offscreen canvas + MediaRecorder without touching the live workout stream.
 */
export async function encodeFramesToWebmBlob(frames, width = 480, height = 270) {
  if (
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    !Array.isArray(frames) ||
    frames.length < 2
  ) {
    return null;
  }

  const validFrames = frames.filter((f) => Boolean(f.dataUrl));
  if (validFrames.length < 2) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof canvas.captureStream !== 'function') return null;

  const preferredMimes = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const mimeType = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const stream = canvas.captureStream(16);
  let recorder;
  try {
    recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 650000 })
      : new MediaRecorder(stream);
  } catch {
    return null;
  }

  const chunks = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  // Pre-decode frames into Image elements so draw playback is gap-free
  const decoded = await Promise.all(
    validFrames.map(async (f) => ({
      t_ms: f.t_ms,
      img: await loadImage(f.dataUrl).catch(() => null),
    }))
  );
  const readyFrames = decoded.filter((d) => d.img !== null);
  if (readyFrames.length < 2) return null;

  return new Promise((resolve) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      if (!chunks.length) {
        resolve(null);
        return;
      }
      resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    };
    recorder.onerror = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      resolve(null);
    };

    ctx.drawImage(readyFrames[0].img, 0, 0, width, height);
    recorder.start();

    let idx = 1;
    const stepNext = () => {
      if (idx >= readyFrames.length) {
        setTimeout(() => {
          try {
            if (recorder.state !== 'inactive') recorder.stop();
          } catch {
            resolve(null);
          }
        }, 80);
        return;
      }
      const prevT = readyFrames[idx - 1].t_ms;
      const cur = readyFrames[idx];
      const waitMs = Math.max(25, Math.min(180, cur.t_ms - prevT));
      setTimeout(() => {
        ctx.drawImage(cur.img, 0, 0, width, height);
        idx += 1;
        stepNext();
      }, waitMs);
    };
    stepNext();
  });
}

/**
 * Rolling ring-buffer recorder that captures individual repetitions aligned with
 * MediaPipe landmark timestamps and existing poseAnalyzer rep lifecycle events.
 */
export class RepRollingRecorder {
  constructor(config = {}) {
    this.cfg = { ...DEFAULT_CONFIG, ...config };
    this.buffer = [];
    this.lastSampleMs = -Infinity;
    this.activeRepStartMs = null;
    this.activeRepStartFrameCount = 0;
    this.pendingClips = [];
    this.completedClips = [];
    this.encodingPromises = new Set();
    this.repSeq = 0;
    this._canvas = null;
    this._ctx = null;
  }

  reset() {
    this.buffer = [];
    this.lastSampleMs = -Infinity;
    this.activeRepStartMs = null;
    this.activeRepStartFrameCount = 0;
    this.pendingClips = [];
    this.completedClips = [];
    this.encodingPromises.clear();
    this.repSeq = 0;
  }

  _captureVideoDataUrl(videoEl) {
    if (
      !videoEl ||
      typeof document === 'undefined' ||
      (videoEl.readyState !== undefined && videoEl.readyState < 2)
    ) {
      return null;
    }
    try {
      if (!this._canvas) {
        this._canvas = document.createElement('canvas');
        this._canvas.width = this.cfg.captureWidth;
        this._canvas.height = this.cfg.captureHeight;
        this._ctx = this._canvas.getContext('2d');
      }
      if (!this._ctx) return null;
      this._ctx.drawImage(videoEl, 0, 0, this.cfg.captureWidth, this.cfg.captureHeight);
      return this._canvas.toDataURL('image/jpeg', this.cfg.jpegQuality);
    } catch {
      return null;
    }
  }

  /**
   * Records a rolling frame snapshot paired with exact MediaPipe landmarks & analysis telemetry.
   * Respects `sampleIntervalMs` so camera pose estimation FPS is preserved.
   */
  recordFrame({ videoEl = null, nowMs, landmarks = null, analysis = null }) {
    if (typeof nowMs !== 'number') return;

    // Detect start of repetition when movement leaves START_POSITION/WAITING
    const phase = analysis?.phase || 'WAITING';
    const isMoving =
      analysis?.detected &&
      phase !== 'WAITING' &&
      phase !== 'START_POSITION' &&
      phase !== 'NO_PERSON' &&
      phase !== 'ADJUST';

    if (isMoving && this.activeRepStartMs === null) {
      this.activeRepStartMs = nowMs;
      this.activeRepStartFrameCount = 1;
    } else if (isMoving && this.activeRepStartMs !== null) {
      this.activeRepStartFrameCount += 1;
    }

    const shouldSample =
      nowMs - this.lastSampleMs >= this.cfg.sampleIntervalMs ||
      Boolean(analysis?.repCompleted);

    if (shouldSample) {
      this.lastSampleMs = nowMs;
      const dataUrl = this._captureVideoDataUrl(videoEl);
      this.buffer.push({
        nowMs,
        dataUrl,
        landmarks: compactLandmarks(landmarks),
        angles: analysis?.angles ? { ...analysis.angles } : {},
        confidence: typeof analysis?.confidence === 'number' ? analysis.confidence : 0,
        phase,
        warning: analysis?.warning || null,
        errorJoints: Array.isArray(analysis?.errorJoints) ? [...analysis.errorJoints] : [],
      });

      const cutoff = nowMs - this.cfg.maxBufferMs;
      while (this.buffer.length > 0 && this.buffer[0].nowMs < cutoff) {
        this.buffer.shift();
      }
    }

    // Finalize any pending clip once its post-context window has arrived
    this._finalizeDuePending(nowMs, false);
  }

  /**
   * Marks completion of a rep (or interrupted tracking attempt) and queues clip extraction
   * including pre-rep and post-rep context windows.
   */
  onRepEvent({ nowMs, exerciseName, analysis, interrupted = false }) {
    if (typeof nowMs !== 'number') return null;

    if (interrupted && (this.activeRepStartMs === null || this.activeRepStartFrameCount < 4)) {
      this.activeRepStartMs = null;
      this.activeRepStartFrameCount = 0;
      return null;
    }

    this.repSeq += 1;
    const estDuration =
      analysis?.repDurationMs && analysis.repDurationMs > 200 ? analysis.repDurationMs : 1800;
    const repStart =
      this.activeRepStartMs !== null ? this.activeRepStartMs : Math.max(0, nowMs - estDuration);
    const clipStartMs = Math.max(0, repStart - this.cfg.preContextMs);
    const clipEndTargetMs = nowMs + (interrupted ? 100 : this.cfg.postContextMs);

    const pending = {
      repNumber: this.repSeq,
      exerciseName: exerciseName || analysis?.exercise || 'Push-up',
      repStartMs: repStart,
      repEndMs: nowMs,
      clipStartMs,
      clipEndTargetMs,
      analysis: analysis ? { ...analysis } : null,
      interrupted,
    };

    this.activeRepStartMs = null;
    this.activeRepStartFrameCount = 0;

    if (interrupted) {
      return this._materializeClip(pending, nowMs);
    }
    this.pendingClips.push(pending);
    return pending;
  }

  _finalizeDuePending(nowMs, force) {
    const stillPending = [];
    for (const item of this.pendingClips) {
      if (force || nowMs >= item.clipEndTargetMs) {
        this._materializeClip(item, force ? nowMs : item.clipEndTargetMs);
      } else {
        stillPending.push(item);
      }
    }
    this.pendingClips = stillPending;
  }

  _materializeClip(pending, actualEndMs) {
    const endBound = Math.max(pending.repEndMs, actualEndMs);
    const slice = this.buffer.filter(
      (f) => f.nowMs >= pending.clipStartMs && f.nowMs <= endBound
    );
    const originMs = slice.length > 0 ? slice[0].nowMs : pending.clipStartMs;

    const normalizedFrames = slice.map((f) => ({
      t_ms: Math.max(0, Math.round(f.nowMs - originMs)),
      dataUrl: f.dataUrl,
      landmarks: f.landmarks,
      angles: f.angles,
      confidence: f.confidence,
      phase: f.phase,
      warning: f.warning,
      error_joints: f.errorJoints,
    }));

    const classification = classifyRepForReplay(pending.analysis, normalizedFrames, {
      interrupted: pending.interrupted,
    });

    const timelineOnly = normalizedFrames.map((f) => ({
      t_ms: f.t_ms,
      landmarks: f.landmarks,
      angles: f.angles,
      confidence: f.confidence,
      phase: f.phase,
      warning: f.warning,
      error_joints: f.error_joints,
    }));

    const clipRecord = {
      rep_number: pending.repNumber,
      exercise_name: pending.exerciseName,
      start_ts_ms: Math.round(originMs),
      end_ts_ms: Math.round(endBound),
      duration_ms: Math.max(200, Math.round(pending.repEndMs - pending.repStartMs)),
      ...classification,
      landmark_timeline: timelineOnly,
      videoBlob: null,
      videoReadyPromise: null,
    };

    const encPromise = encodeFramesToWebmBlob(
      normalizedFrames,
      this.cfg.captureWidth,
      this.cfg.captureHeight
    ).then((blob) => {
      clipRecord.videoBlob = blob;
      this.encodingPromises.delete(encPromise);
      return clipRecord;
    });
    clipRecord.videoReadyPromise = encPromise;
    this.encodingPromises.add(encPromise);
    this.completedClips.push(clipRecord);
    return clipRecord;
  }

  /**
   * Flushes any pending post-rep context clips and awaits in-flight WebM encoders
   * before saving session uploads to the backend.
   */
  async flushAll(nowMs) {
    this._finalizeDuePending(nowMs, true);
    if (this.encodingPromises.size > 0) {
      await Promise.all(Array.from(this.encodingPromises));
    }
    return [...this.completedClips];
  }
}
