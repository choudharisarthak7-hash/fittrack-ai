import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkoutEventManager, VOICE_PRIORITY } from '../src/utils/workoutEventManager.js';
import { VoiceCoach } from '../src/utils/voiceCoach.js';
import { ALL_SUPPORTED_EXERCISES, analyzePose } from '../src/utils/poseAnalyzer.js';
import { EXERCISE_REGISTRY, LM } from '../src/utils/exerciseRegistry.js';
import { translate } from '../src/utils/translations.js';

function createControlledVoiceEnv({
  voices = [
    { lang: 'en-US', name: 'English US' },
    { lang: 'hi-IN', name: 'Hindi IN' },
    { lang: 'mr-IN', name: 'Marathi IN' },
  ],
  autoFinishMs = 0,
} = {}) {
  const spoken = [];
  let activeUtterance = null;
  let cancelCount = 0;

  const synth = {
    speaking: false,
    pending: false,
    getVoices: () => voices,
    cancel: () => {
      cancelCount += 1;
      const prev = activeUtterance;
      synth.speaking = false;
      synth.pending = false;
      activeUtterance = null;
      if (prev) {
        prev.onerror?.({ error: 'canceled' });
      }
    },
    speak: (utt) => {
      activeUtterance = utt;
      synth.speaking = true;
      spoken.push({ text: utt.text, lang: utt.lang });
      if (autoFinishMs > 0) {
        setTimeout(() => {
          if (activeUtterance === utt) {
            synth.speaking = false;
            activeUtterance = null;
            utt.onend?.();
          }
        }, autoFinishMs);
      }
    },
    finishCurrent: () => {
      const prev = activeUtterance;
      synth.speaking = false;
      activeUtterance = null;
      prev?.onend?.();
    },
    addEventListener: () => {},
  };

  const prevUtt = globalThis.SpeechSynthesisUtterance;
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
      this.lang = '';
    }
  };

  const coach = new VoiceCoach(synth);
  coach.isBrowserSynth = false;

  return {
    coach,
    synth,
    spoken,
    getCancelCount: () => cancelCount,
    restore: () => {
      globalThis.SpeechSynthesisUtterance = prevUtt;
    },
  };
}

test('TEST A: 10 correct repetitions keep visual counter and spoken count synchronized 1-to-1', () => {
  const env = createControlledVoiceEnv();
  const mgr = createWorkoutEventManager();
  mgr.resetSession('Bicep Curl', 'en');

  try {
    const visualSnapshots = [];
    for (let i = 1; i <= 10; i++) {
      const committed = mgr.commitRepetition(
        { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Bicep Curl', formScore: 96 },
        { language: 'en', targetReps: 12 }
      );
      visualSnapshots.push(committed.snapshot.correctReps);
      env.coach.handleWorkoutEvent(committed.event);
      env.synth.finishCurrent();
    }

    assert.deepEqual(visualSnapshots, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.deepEqual(
      env.spoken.map((s) => s.text),
      ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']
    );
  } finally {
    env.restore();
  }
});

test('TEST B: 5 correct repetitions followed by 1 incorrect repetition preserves count=5 and speaks exact correction', () => {
  const env = createControlledVoiceEnv();
  const mgr = createWorkoutEventManager();
  mgr.resetSession('Squat', 'en');

  try {
    let lastSnap = null;
    for (let i = 1; i <= 5; i++) {
      const res = mgr.commitRepetition(
        { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Squat', formScore: 95 },
        { language: 'en', targetReps: 12 }
      );
      lastSnap = res.snapshot;
      env.coach.handleWorkoutEvent(res.event);
      env.synth.finishCurrent();
    }

    const bad = mgr.commitRepetition(
      {
        repCompleted: true,
        repValid: false,
        repOutcome: 'INCORRECT',
        exercise: 'Squat',
        warning: 'warn_squat_go_deeper',
        formScore: 62,
      },
      {
        language: 'en',
        warningMsg: translate('en', 'warn_squat_go_deeper'),
        instructionMsg: translate('en', 'warn_squat_go_deeper_inst'),
      }
    );
    lastSnap = bad.snapshot;
    env.coach.handleWorkoutEvent(bad.event);

    assert.equal(lastSnap.correctReps, 5);
    assert.equal(lastSnap.incorrectReps, 1);
    assert.equal(env.spoken[env.spoken.length - 1].text, translate('en', 'warn_squat_go_deeper'));
  } finally {
    env.restore();
  }
});

test('TEST C: Alternating correct and incorrect repetitions never speak outdated numbers or mismatched feedback', () => {
  const env = createControlledVoiceEnv();
  const mgr = createWorkoutEventManager();
  mgr.resetSession('Push-up', 'en');

  try {
    const seq = [
      { ok: true },
      { ok: false, key: 'warn_pushup_spine' },
      { ok: true },
      { ok: false, key: 'warn_pushup_depth' },
      { ok: true },
    ];

    for (const item of seq) {
      const committed = item.ok
        ? mgr.commitRepetition(
            { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Push-up', formScore: 96 },
            { language: 'en', targetReps: 10 }
          )
        : mgr.commitRepetition(
            { repCompleted: true, repValid: false, repOutcome: 'INCORRECT', exercise: 'Push-up', warning: item.key, formScore: 60 },
            { language: 'en', warningMsg: translate('en', item.key), targetReps: 10 }
          );
      env.coach.handleWorkoutEvent(committed.event);
      env.synth.finishCurrent();
    }

    const snap = mgr.getSnapshot();
    assert.equal(snap.correctReps, 3);
    assert.equal(snap.incorrectReps, 2);
    assert.deepEqual(
      env.spoken.map((s) => s.text),
      [
        'One',
        translate('en', 'warn_pushup_spine'),
        'Two',
        translate('en', 'warn_pushup_depth'),
        'Three',
      ]
    );
  } finally {
    env.restore();
  }
});

test('TEST D: Rapid repetitions preempt stale counts and Priority 2 correction preempts Priority 3 & 4 without queue buildup', () => {
  const env = createControlledVoiceEnv();
  const mgr = createWorkoutEventManager();
  mgr.resetSession('Squat', 'en');

  try {
    // 1. Rep 1..4 trigger rapidly WITHOUT finishing speech cleanly
    for (let i = 1; i <= 4; i++) {
      const c = mgr.commitRepetition(
        { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Squat', formScore: 95 },
        { language: 'en', targetReps: 12 }
      );
      env.coach.handleWorkoutEvent(c.event);
      // Duplicate delivery of the EXACT same eventId must be skipped cleanly
      const dup = env.coach.handleWorkoutEvent(c.event);
      assert.equal(dup, false);
    }

    // Queue must not accumulate stale outdated rep numbers
    assert.equal(env.coach.getAudioTelemetry().queueLength, 0);
    assert.equal(env.spoken[env.spoken.length - 1].text, 'Four');
    // Stale canceled utterance error fires late -> must NOT wipe active token or break state
    assert.equal(mgr.getSnapshot().correctReps, 4);

    // 2. While "Four" is active, Priority 2 incorrect form event preempts immediately
    const bad = mgr.commitRepetition(
      {
        repCompleted: true,
        repValid: false,
        repOutcome: 'INCORRECT',
        exercise: 'Squat',
        warning: 'warn_squat_valgus',
        formScore: 60,
      },
      { language: 'en', warningMsg: translate('en', 'warn_squat_valgus'), targetReps: 12 }
    );
    env.coach.handleWorkoutEvent(bad.event);
    assert.equal(env.spoken[env.spoken.length - 1].text, translate('en', 'warn_squat_valgus'));

    // 3. While Priority 2 correction is speaking, Priority 3 rep #5 arrives, THEN rep #6 arrives before correction ends
    // -> Queue must hold ONLY rep #6 (dropping outdated #5!)
    const rep5 = mgr.commitRepetition(
      { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Squat', formScore: 95 },
      { language: 'en', targetReps: 12 }
    );
    env.coach.handleWorkoutEvent(rep5.event);
    const rep6 = mgr.commitRepetition(
      { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Squat', formScore: 95 },
      { language: 'en', targetReps: 12 }
    );
    env.coach.handleWorkoutEvent(rep6.event);
    // Queue holds at most 1 Priority 3 (Six), Five was evicted!
    assert.equal(env.coach.getAudioTelemetry().queueLength, 1);

    // Finish the Priority 2 warning -> Six plays, Five is NEVER spoken!
    env.synth.finishCurrent();
    assert.equal(env.spoken[env.spoken.length - 1].text, 'Six');
    assert.ok(!env.spoken.some((s) => s.text === 'Five'));
  } finally {
    env.restore();
  }
});

test('TEST E: Changing language to Marathi or Hindi mid-workout speaks subsequent reps and corrections in target language', () => {
  const env = createControlledVoiceEnv();
  const mgr = createWorkoutEventManager();
  mgr.resetSession('Squat', 'en');

  try {
    const r1 = mgr.commitRepetition(
      { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Squat', formScore: 95 },
      { language: 'en' }
    );
    env.coach.handleWorkoutEvent(r1.event);
    env.synth.finishCurrent();

    // Switch to Marathi mid-workout
    mgr.setLanguage('mr');
    env.coach.setLanguage('mr');

    const r2 = mgr.commitRepetition(
      { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Squat', formScore: 95 },
      { language: 'mr' }
    );
    env.coach.handleWorkoutEvent(r2.event);
    env.synth.finishCurrent();

    const badMr = mgr.commitRepetition(
      { repCompleted: true, repValid: false, repOutcome: 'INCORRECT', exercise: 'Squat', warning: 'warn_squat_back', formScore: 55 },
      { language: 'mr', warningMsg: translate('mr', 'warn_squat_back') }
    );
    env.coach.handleWorkoutEvent(badMr.event);
    env.synth.finishCurrent();

    assert.equal(env.spoken[0].text, 'One');
    assert.equal(env.spoken[1].text, 'दोन');
    assert.ok(env.spoken[1].lang.startsWith('mr'));
    assert.equal(env.spoken[2].text, translate('mr', 'warn_squat_back'));
    assert.ok(env.spoken[2].lang.startsWith('mr'));
  } finally {
    env.restore();
  }
});

test('TEST F: Disabling audio or missing Marathi voice preserves visual counter accuracy and reports clear audio warning', () => {
  // 1. Audio muted
  const env1 = createControlledVoiceEnv();
  const mgr1 = createWorkoutEventManager();
  mgr1.resetSession('Bicep Curl', 'en');
  try {
    env1.coach.toggleVoice(false);
    for (let i = 0; i < 4; i++) {
      const c = mgr1.commitRepetition(
        { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Bicep Curl', formScore: 95 },
        { language: 'en' }
      );
      const ok = env1.coach.handleWorkoutEvent(c.event);
      assert.equal(ok, false);
    }
    assert.equal(mgr1.getSnapshot().correctReps, 4);
    assert.equal(env1.spoken.length, 0);
    assert.equal(env1.coach.getAudioTelemetry().lastVoiceStatus, 'MUTED');
  } finally {
    env1.restore();
  }

  // 2. Marathi voice unavailable -> never silently falls back to English
  const env2 = createControlledVoiceEnv({ voices: [{ lang: 'en-US', name: 'English Only' }] });
  const mgr2 = createWorkoutEventManager();
  mgr2.resetSession('Squat', 'mr');
  try {
    env2.coach.setLanguage('mr');
    const c = mgr2.commitRepetition(
      { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Squat', formScore: 95 },
      { language: 'mr' }
    );
    const spoke = env2.coach.handleWorkoutEvent(c.event);
    assert.equal(spoke, false);
    assert.equal(mgr2.getSnapshot().correctReps, 1);
    assert.equal(env2.spoken.length, 0);
    const status = env2.coach.getVoiceStatus('mr');
    assert.equal(status.available, false);
    assert.equal(status.noticeKey, 'voice_unavailable_mr');
  } finally {
    env2.restore();
  }
});

test('TEST G: Event synchronization pipeline handles all 26 supported exercises cleanly without double-counting', () => {
  const env = createControlledVoiceEnv();
  const mgr = createWorkoutEventManager();

  try {
    assert.equal(ALL_SUPPORTED_EXERCISES.length, 26);
    for (const exercise of ALL_SUPPORTED_EXERCISES) {
      mgr.resetSession(exercise, 'en');
      const spec = EXERCISE_REGISTRY[exercise];
      const committed = mgr.commitRepetition(
        { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: spec.id, formScore: 95 },
        { language: 'en' }
      );
      assert.equal(committed.event.exerciseName, spec.id);
      assert.equal(committed.event.repNumber, 1);
      assert.equal(committed.snapshot.correctReps, 1);
      assert.equal(env.coach.handleWorkoutEvent(committed.event), true);
      env.synth.finishCurrent();
    }
    assert.equal(env.spoken.length, 26);
  } finally {
    env.restore();
  }
});

test('TEST H: Frame/object duplicate commitRepetition blocked & synchronous REP_CORRECT+ENCOURAGEMENT preserves rep speech', async () => {
  const env = createControlledVoiceEnv();
  const mgr = createWorkoutEventManager();
  mgr.resetSession('Squat', 'en');

  try {
    // 1. Frame/object deduplication prevents double counting identical rep objects or frame timestamps
    const sharedAnalysis = { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Squat', formScore: 95 };
    const c1 = mgr.commitRepetition(sharedAnalysis, { language: 'en', frameTimestampMs: 1234 });
    const dupObj = mgr.commitRepetition(sharedAnalysis, { language: 'en', frameTimestampMs: 1250 });
    const dupTs = mgr.commitRepetition({ ...sharedAnalysis }, { language: 'en', frameTimestampMs: 1234 });
    assert.ok(c1);
    assert.equal(dupObj, null);
    assert.equal(dupTs, null);
    assert.equal(mgr.getSnapshot().correctReps, 1);

    // 2. While speaking an earlier message, commit half-way milestone (rep 6 of 12) which emits REP_CORRECT + ENCOURAGEMENT
    env.coach.speak('Get ready', true, 'en', false);
    for (let r = 2; r <= 6; r++) {
      const committed = mgr.commitRepetition(
        { repCompleted: true, repValid: true, repOutcome: 'CORRECT', exercise: 'Squat', formScore: 96 },
        { language: 'en', targetReps: 12, frameTimestampMs: 2000 + r * 800 }
      );
      if (r < 6) {
        env.coach.handleWorkoutEvent(committed.event);
        env.synth.finishCurrent();
      } else {
        // Trigger cancel + microtask dispatch by simulating active browser synth transition
        env.coach.isBrowserSynth = true;
        env.coach.handleWorkoutEvent(committed.event);
        if (committed.encouragementEvent) {
          env.coach.handleWorkoutEvent(committed.encouragementEvent);
        }
        await Promise.resolve();
        env.coach.isBrowserSynth = false;
      }
    }

    assert.ok(env.spoken.some((s) => s.text === 'Six'), 'Rep 6 must not be cancelled by synchronous follow-up encouragement');
    env.synth.finishCurrent();
  } finally {
    env.coach.toggleVoice(false);
    env.restore();
  }
});
