import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceCoach } from '../src/utils/voiceCoach.js';

function createSpeechEnv({ voices = [], ctxState = 'running' } = {}) {
  const spoken = [];
  const logs = [];
  let oscStarted = 0;

  const win = {
    speechSynthesis: {
      speaking: false,
      pending: false,
      paused: false,
      getVoices: () => voices,
      cancel: () => {},
      resume: () => {},
      speak: (utt) => {
        spoken.push({ text: utt.text, lang: utt.lang });
        utt.onstart?.();
        setTimeout(() => utt.onend?.(), 5);
      },
      addEventListener: () => {},
    },
    SpeechSynthesisUtterance: class {
      constructor(text) {
        this.text = text;
        this.lang = '';
        this.rate = 1;
        this.pitch = 1;
        this.volume = 1;
      }
    },
    AudioContext: class {
      constructor() {
        this.state = ctxState;
        this.currentTime = 0;
        this.destination = {};
      }
      resume() {
        return Promise.resolve().then(() => {
          this.state = 'running';
        });
      }
      createOscillator() {
        return {
          type: 'sine',
          frequency: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
          connect: () => {},
          start: () => { oscStarted += 1; },
          stop: () => {},
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} },
          connect: () => {},
        };
      }
    },
  };

  return {
    spoken,
    logs,
    getOscStarted: () => oscStarted,
    restore: (() => {
      const prevWindow = globalThis.window;
      const prevUtterance = globalThis.SpeechSynthesisUtterance;
      const prevAudioCtx = globalThis.AudioContext;
      globalThis.window = win;
      globalThis.SpeechSynthesisUtterance = win.SpeechSynthesisUtterance;
      globalThis.AudioContext = win.AudioContext;
      return () => {
        globalThis.window = prevWindow;
        globalThis.SpeechSynthesisUtterance = prevUtterance;
        globalThis.AudioContext = prevAudioCtx;
      };
    })(),
  };
}

test('VoiceCoach setCooldowns, playAlertSound statuses, getAudioTelemetry, and testAudioAndVoice', async () => {
  const env = createSpeechEnv({
    voices: [
      { lang: 'en-US', name: 'English US' },
      { lang: 'hi-IN', name: 'Hindi IN' },
      { lang: 'mr-IN', name: 'Marathi IN' },
    ],
    ctxState: 'running',
  });

  try {
    const coach = new VoiceCoach();
    coach.setLanguage('hi');
    coach.setCooldowns({ sameWarningMs: 1200, diffWarningMs: 600, soundMs: 250 });

    const telemetryInit = coach.getAudioTelemetry('hi');
    assert.equal(telemetryInit.sameWarningCooldownMs, 1200);
    assert.equal(telemetryInit.diffWarningCooldownMs, 600);
    assert.equal(telemetryInit.soundCooldownMs, 250);
    assert.equal(telemetryInit.voiceEnabled, true);

    // Sound plays when enabled and outside cooldown
    const played = coach.playAlertSound();
    assert.equal(played, true);
    assert.equal(env.getOscStarted(), 1);
    assert.equal(coach.getAudioTelemetry().lastSoundStatus, 'PLAYED');

    // Immediate repeat hits configurable sound cooldown
    const skippedCooldown = coach.playAlertSound();
    assert.equal(skippedCooldown, false);
    assert.equal(coach.getAudioTelemetry().lastSoundStatus, 'COOLDOWN_SKIPPED');

    // Muted stops sound playback and marks MUTED
    coach.toggleVoice(false);
    const mutedPlay = coach.playAlertSound();
    assert.equal(mutedPlay, false);
    assert.equal(coach.getAudioTelemetry().lastSoundStatus, 'MUTED');

    // Re-enable and run integrated testAudioAndVoice after cooldown
    coach.toggleVoice(true);
    coach.setCooldowns({ soundMs: 0 });
    const check = coach.testAudioAndVoice('mr');
    assert.equal(check.soundOk, true);
    assert.equal(check.voiceOk, true);

    await new Promise((r) => setTimeout(r, 220));
    assert.ok(env.spoken.some((s) => s.lang.startsWith('mr')));
    const telAfter = coach.getAudioTelemetry('mr');
    assert.equal(telAfter.voiceStatus.available, true);
    assert.equal(telAfter.voiceStatus.exactMatch, true);
    assert.ok(telAfter.lastSpokenText.length > 0);
  } finally {
    env.restore();
  }
});

test('VoiceCoach does not interrupt an actively speaking same-text warning but switches immediately when fault changes', async () => {
  let cancelCount = 0;
  const spoken = [];
  const prevWin = globalThis.window;
  const prevUtt = globalThis.SpeechSynthesisUtterance;

  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  globalThis.window = {
    speechSynthesis: {
      speaking: false,
      pending: false,
      getVoices: () => [{ lang: 'en-US', name: 'English US' }],
      cancel: () => {
        cancelCount += 1;
        globalThis.window.speechSynthesis.speaking = false;
      },
      speak: (utt) => {
        spoken.push(utt.text);
        globalThis.window.speechSynthesis.speaking = true;
      },
      addEventListener: () => {},
    },
  };

  try {
    const coach = new VoiceCoach();
    coach.isBrowserSynth = false;
    coach.setLanguage('en');
    coach.setCooldowns({ diffWarningMs: 10 });

    const ok1 = coach.speakFormWarning('Keep your knees aligned!', 'en', 'warn_squat_valgus', false);
    assert.equal(ok1, true);
    assert.equal(coach.getAudioTelemetry().lastVoiceStatus, 'SPEAKING');

    // Repeating exact same warning while still speaking must not cancel mid-sentence
    const sameAgain = coach.speakFormWarning('Keep your knees aligned!', 'en', 'warn_squat_valgus', true);
    assert.equal(sameAgain, false);
    assert.equal(coach.getAudioTelemetry().lastVoiceStatus, 'BUSY_SAME_TEXT');
    assert.equal(cancelCount, 0);

    await new Promise((r) => setTimeout(r, 20));
    // Switching to a new detected fault cancels and speaks the updated instruction immediately
    const changed = coach.speakFormWarning('Keep your back straight!', 'en', 'warn_squat_back', false);
    assert.equal(changed, true);
    assert.equal(cancelCount, 1);
    assert.deepEqual(spoken, ['Keep your knees aligned!', 'Keep your back straight!']);
  } finally {
    globalThis.window = prevWin;
    globalThis.SpeechSynthesisUtterance = prevUtt;
  }
});

test('VoiceCoach playAlertSound reports RESUMING when AudioContext starts suspended and UNSUPPORTED without AudioContext', () => {
  const suspendedEnv = createSpeechEnv({
    voices: [{ lang: 'en-US', name: 'English' }],
    ctxState: 'suspended',
  });
  try {
    const coach = new VoiceCoach();
    coach.setCooldowns({ soundMs: 0 });
    const res = coach.playAlertSound();
    assert.equal(res, true);
    assert.equal(coach.getAudioTelemetry().lastSoundStatus, 'RESUMING');
  } finally {
    suspendedEnv.restore();
  }

  const prevWin = globalThis.window;
  const prevAudio = globalThis.AudioContext;
  try {
    globalThis.window = {};
    globalThis.AudioContext = undefined;
    const coach2 = new VoiceCoach();
    const res2 = coach2.playAlertSound();
    assert.equal(res2, false);
    assert.equal(coach2.getAudioTelemetry().lastSoundStatus, 'UNSUPPORTED');
  } finally {
    globalThis.window = prevWin;
    globalThis.AudioContext = prevAudio;
  }
});

test('VoiceCoach delays corrective speech cleanly right after alert beep to prevent overlap', async () => {
  const env = createSpeechEnv({
    voices: [{ lang: 'en-US', name: 'English US' }],
    ctxState: 'running',
  });
  try {
    const coach = new VoiceCoach();
    coach.setCooldowns({ soundMs: 0 });
    coach.playAlertSound();
    assert.equal(env.getOscStarted(), 1);
    const queued = coach.speak('Keep your back straight!', true, 'en', true);
    assert.equal(queued, true);
    // Immediately after beep, speech is deferred (~150ms) rather than overlapping the 140ms chirp
    assert.equal(env.spoken.length, 0);
    await new Promise((r) => setTimeout(r, 220));
    assert.equal(env.spoken.length, 1);
    assert.equal(env.spoken[0].text, 'Keep your back straight!');
    coach.toggleVoice(false);
  } finally {
    env.restore();
  }
});
