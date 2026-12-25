import assert from 'node:assert/strict';
import test from 'node:test';
import { RepRollingRecorder } from '../src/utils/repRecorder.js';
import { classifyRepForReplay, describeRepFault } from '../src/utils/repErrorAnalyzer.js';
import { findSyncedFrameAtTime } from '../src/utils/repTimelineSync.js';
import { ALL_SUPPORTED_EXERCISES } from '../src/utils/exerciseRegistry.js';
import { analyzePose } from '../src/utils/poseAnalyzer.js';

function makeLandmarks(yShift = 0, vis = 0.95) {
  return Array.from({ length: 33 }, (_, i) => ({
    x: 0.4 + (i % 3) * 0.05,
    y: 0.3 + yShift + (i % 4) * 0.05,
    z: 0,
    visibility: vis,
  }));
}

test('Stage 1 Push-up rolling rep recorder captures pre/post context and separate valid/invalid/uncertain reps', async () => {
  const rec = new RepRollingRecorder({
    preContextMs: 400,
    postContextMs: 300,
    sampleIntervalMs: 50,
    maxBufferMs: 12000,
  });

  // 500ms pre-rep idle frames before Push-up starts
  for (let t = 0; t < 500; t += 100) {
    rec.recordFrame({
      nowMs: t,
      landmarks: makeLandmarks(0, 0.96),
      analysis: { detected: true, phase: 'START_POSITION', confidence: 96, angles: { main: 170, elbow: 170, hip: 176 } },
    });
  }

  // Push-up active movement (Valid rep #1: t=500..2100)
  for (let t = 500; t <= 2000; t += 100) {
    const progress = 1 - Math.abs((t - 1250) / 750);
    rec.recordFrame({
      nowMs: t,
      landmarks: makeLandmarks(progress * 0.15, 0.94),
      analysis: {
        detected: true,
        phase: progress > 0.7 ? 'PEAK_ROM' : 'ECCENTRIC_PHASE',
        confidence: 94,
        angles: { main: Math.round(170 - progress * 85), elbow: Math.round(170 - progress * 85), hip: 175 },
      },
    });
  }

  const validAnalysis = {
    detected: true,
    repCompleted: true,
    repValid: true,
    repOutcome: 'CORRECT',
    repDurationMs: 1600,
    phase: 'VALID_REP',
    confidence: 95,
    angles: { main: 168, elbow: 168, hip: 176 },
  };
  rec.recordFrame({ nowMs: 2100, landmarks: makeLandmarks(0, 0.95), analysis: validAnalysis });
  rec.onRepEvent({ nowMs: 2100, exerciseName: 'Push-up', analysis: validAnalysis });

  // Post-context frames t=2200..2500
  for (let t = 2200; t <= 2500; t += 100) {
    rec.recordFrame({
      nowMs: t,
      landmarks: makeLandmarks(0, 0.95),
      analysis: { detected: true, phase: 'START_POSITION', confidence: 95, angles: { main: 170, elbow: 170 } },
    });
  }

  // Faulty Push-up rep #2: hips dropping (`warn_pushup_hips`)
  for (let t = 2600; t <= 3900; t += 100) {
    const isPeakFault = t >= 3100 && t <= 3400;
    rec.recordFrame({
      nowMs: t,
      landmarks: makeLandmarks(0.12, 0.9),
      analysis: {
        detected: true,
        phase: isPeakFault ? 'ECCENTRIC_PHASE' : 'CONCENTRIC_PHASE',
        confidence: 90,
        warning: isPeakFault ? 'warn_pushup_hips' : null,
        errorJoints: isPeakFault ? [23, 24] : [],
        angles: { main: 112, elbow: 112, hip: isPeakFault ? 132 : 168 },
      },
    });
  }
  const invalidAnalysis = {
    detected: true,
    repCompleted: true,
    repValid: false,
    repOutcome: 'INCORRECT',
    repDurationMs: 1400,
    repErrors: ['warn_pushup_hips'],
    warning: 'warn_pushup_hips',
    phase: 'INVALID_REP',
    confidence: 90,
    angles: { main: 166, elbow: 166, hip: 168 },
  };
  rec.recordFrame({ nowMs: 4000, landmarks: makeLandmarks(0, 0.9), analysis: invalidAnalysis });
  rec.onRepEvent({ nowMs: 4000, exerciseName: 'Push-up', analysis: invalidAnalysis });

  // Interrupted / occluded attempt #3 -> UNCERTAIN
  for (let t = 4500; t <= 5100; t += 100) {
    rec.recordFrame({
      nowMs: t,
      landmarks: makeLandmarks(0.1, 0.35),
      analysis: { detected: true, phase: 'ECCENTRIC_PHASE', confidence: 40, angles: { main: 140 } },
    });
  }
  rec.onRepEvent({ nowMs: 5200, exerciseName: 'Push-up', analysis: null, interrupted: true });

  const clips = await rec.flushAll(5300);
  assert.equal(clips.length, 3);

  assert.equal(clips[0].status, 'VALID');
  assert.ok(clips[0].movement_range.rom >= 75, `Expected full Push-up ROM >= 75, got ${clips[0].movement_range.rom}`);
  assert.ok(clips[0].start_ts_ms <= 200, 'Clip 1 must include ~400ms pre-rep context');
  assert.ok(clips[0].end_ts_ms >= 2400, 'Clip 1 must include ~300ms post-rep context');

  assert.equal(clips[1].status, 'INVALID');
  assert.equal(clips[1].error_type, 'warn_pushup_hips');
  assert.equal(clips[1].error_phase, 'ECCENTRIC_PHASE');
  assert.ok(clips[1].correction_instruction.toLowerCase().includes('back straight'));

  assert.equal(clips[2].status, 'UNCERTAIN');
  assert.equal(clips[2].error_type, 'camera_interrupted');
});

test('Stage 2 skeleton timeline synchronization interpolates accurately at seek timestamps without inventing absent frames', () => {
  const lm0 = makeLandmarks(0.0, 0.95);
  const lm1 = makeLandmarks(0.2, 0.95);
  const timeline = [
    { t_ms: 0, phase: 'START_POSITION', confidence: 95, angles: { elbow: 170 }, landmarks: lm0.map((p) => [p.x, p.y, p.z, p.visibility]) },
    { t_ms: 200, phase: 'PEAK_ROM', confidence: 93, angles: { elbow: 90 }, landmarks: lm1.map((p) => [p.x, p.y, p.z, p.visibility]) },
  ];

  // Exact midpoint 100ms -> y should interpolate cleanly halfway (+0.1)
  const mid = findSyncedFrameAtTime(timeline, 100);
  assert.ok(Math.abs(mid.landmarks[0].y - (lm0[0].y + 0.1)) < 0.002);

  // Seek beyond end clamps cleanly to final recorded frame without fabricating movement
  const end = findSyncedFrameAtTime(timeline, 999);
  assert.ok(Math.abs(end.landmarks[0].y - lm1[0].y) < 0.002);
});

test('Stage 3 error analyzer & low-confidence UNCERTAIN classification support all 26 exercises cleanly', () => {
  // Low visibility frames -> UNCERTAIN (never invents squat/push-up error)
  const lowFrames = Array.from({ length: 6 }, (_, i) => ({
    t_ms: i * 100,
    phase: 'ECCENTRIC_PHASE',
    confidence: 48,
    landmarks: makeLandmarks(0, 0.35),
    angles: { main: 120 },
  }));
  const unc = classifyRepForReplay({ repCompleted: true, repValid: false, warning: 'wrong_posture' }, lowFrames);
  assert.equal(unc.status, 'UNCERTAIN');

  // Verify every supported exercise resolves cleanly in analyzePose + describeRepFault
  for (const ex of ALL_SUPPORTED_EXERCISES) {
    const info = describeRepFault('warn_full_rom');
    assert.ok(info.explanation && info.correction);
    const res = analyzePose(null, ex, {});
    assert.equal(res.detected, false);
  }
});

test('Squat fault classification and rolling buffer eviction bound memory cleanly', async () => {
  const rec = new RepRollingRecorder({
    preContextMs: 300,
    postContextMs: 200,
    sampleIntervalMs: 50,
    maxBufferMs: 1000, // 1s ring cap
  });

  // Push 40 frames spanning 2000ms -> buffer must stay bounded <= ~21 frames
  for (let t = 0; t <= 2000; t += 50) {
    rec.recordFrame({
      nowMs: t,
      landmarks: makeLandmarks(t > 1200 ? 0.14 : 0, 0.92),
      analysis: {
        detected: true,
        phase: t > 1200 ? 'ECCENTRIC_PHASE' : 'START_POSITION',
        confidence: 92,
        warning: t >= 1500 && t <= 1700 ? 'warn_squat_valgus' : null,
        errorJoints: t >= 1500 && t <= 1700 ? [25, 26] : [],
        angles: { main: t > 1200 ? 105 : 172, knee: t > 1200 ? 105 : 172, trunkLean: 18 },
      },
    });
  }

  assert.ok(rec.buffer.length <= 22, `Rolling buffer exceeded max window: ${rec.buffer.length}`);

  rec.onRepEvent({
    nowMs: 2000,
    exerciseName: 'Squat',
    analysis: {
      detected: true,
      repCompleted: true,
      repValid: false,
      repOutcome: 'INCORRECT',
      repDurationMs: 800,
      repErrors: ['warn_squat_valgus'],
      warning: 'warn_squat_valgus',
      phase: 'INVALID_REP',
      confidence: 91,
      angles: { main: 170, knee: 170 },
    },
  });

  const clips = await rec.flushAll(2250);
  assert.equal(clips.length, 1);
  assert.equal(clips[0].exercise_name, 'Squat');
  assert.equal(clips[0].status, 'INVALID');
  assert.equal(clips[0].error_type, 'warn_squat_valgus');
  assert.ok(clips[0].correction_instruction.toLowerCase().includes('knees outward'));
});
