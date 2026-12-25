import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTRO_LANG_CODES,
  INTRO_SCRIPTS,
  INTRO_UI,
  IntroSpeechController,
  getVisemeForChar,
  resolveActiveCue,
  sampleWordViseme,
} from '../src/utils/introScripts.js';
import { VoiceCoach } from '../src/utils/voiceCoach.js';

class MockUtterance {
  constructor(text) {
    this.text = text;
    this.lang = '';
    this.voice = null;
    this.rate = 1;
    this.pitch = 1;
    this.volume = 1;
    this.onstart = null;
    this.onboundary = null;
    this.onend = null;
    this.onerror = null;
  }
}

function createMockSynth(voices = []) {
  return {
    voices,
    speaking: false,
    pending: false,
    paused: false,
    spoken: [],
    cancelCalls: 0,
    pauseCalls: 0,
    resumeCalls: 0,
    getVoices() {
      return this.voices;
    },
    speak(utterance) {
      this.spoken.push(utterance);
      this.speaking = true;
      this.paused = false;
    },
    cancel() {
      this.cancelCalls += 1;
      this.speaking = false;
      this.pending = false;
      this.paused = false;
    },
    pause() {
      this.pauseCalls += 1;
      this.paused = true;
    },
    resume() {
      this.resumeCalls += 1;
      this.paused = false;
    },
  };
}

test('Multilingual 10-chapter intro scripts cover all required points and recalculated durations', () => {
  assert.deepEqual(INTRO_LANG_CODES, { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' });

  for (const lang of ['en', 'hi', 'mr']) {
    const segments = INTRO_SCRIPTS[lang];
    assert.equal(segments.length, 10, `${lang} must have 10 chapters`);
    const totalMs = segments.reduce((sum, s) => sum + s.approxDurationMs, 0);
    assert.ok(totalMs >= 45000 && totalMs <= 65000, `${lang} duration ${totalMs}ms out of expected ~45-65s`);
    assert.ok(INTRO_UI[lang].playIntro && INTRO_UI[lang].mute && INTRO_UI[lang].skipIntro);
  }

  const enMs = INTRO_SCRIPTS.en.reduce((sum, s) => sum + s.approxDurationMs, 0);
  const hiMs = INTRO_SCRIPTS.hi.reduce((sum, s) => sum + s.approxDurationMs, 0);
  const mrMs = INTRO_SCRIPTS.mr.reduce((sum, s) => sum + s.approxDurationMs, 0);
  assert.ok(hiMs > enMs && mrMs > enMs, 'Hindi and Marathi durations must be recalculated longer than English');

  const enAll = INTRO_SCRIPTS.en.map((s) => s.text).join(' ');
  for (const keyword of [
    'Hello everyone!',
    'FitTrack AI',
    'Weight Gain',
    'Weight Loss',
    'Muscle Building',
    'General Fitness',
    'workout plans',
    'exercise detection',
    'posture correction',
    'repetition counting',
    'diet plans',
    'multilingual voice assistance',
    'progress charts',
    'Thank you',
  ]) {
    assert.ok(enAll.includes(keyword), `English script missing ${keyword}`);
  }
});

test('Play, boundary lip-sync, Pause, Resume, Mute, End, and Replay stay strictly synchronized', () => {
  const synth = createMockSynth([
    { lang: 'en-IN', name: 'Microsoft Neerja Online' },
    { lang: 'hi-IN', name: 'Microsoft Swara Online' },
    { lang: 'mr-IN', name: 'Microsoft Aarohi Online' },
  ]);
  const voiceCoach = new VoiceCoach(synth);
  const frameTicks = [];
  const stateChanges = [];
  const controller = new IntroSpeechController({
    synth,
    UtteranceCtor: MockUtterance,
    voiceProvider: voiceCoach,
    onStateChange: (s) => stateChanges.push(s.status),
    onFrameTick: (f) => frameTicks.push(f),
  });

  try {
    controller.play({ fromIndex: 0 });
    assert.equal(synth.spoken.length, 1);
    assert.equal(synth.spoken[0].lang, 'en-IN');

    // Speech start + word boundary drives viseme mouth openness > 0 via onFrameTick
    synth.spoken[0].onstart?.();
    synth.spoken[0].onboundary?.({ charIndex: 1 }); // 'e' in Hello -> open/spread viseme
    assert.equal(controller.getState().status, 'playing');
    assert.ok(controller.getFrameState().mouthOpenness > 0.35);
    assert.ok(frameTicks.length > 0);

    // Pause resets mouth openness to rest
    controller.pause();
    assert.equal(controller.getState().status, 'paused');
    assert.equal(controller.getFrameState().mouthOpenness, 0);

    // Resume puts state back in playing
    controller.resume();
    assert.equal(controller.getState().status, 'playing');

    // Mute stops spoken audio and holds mouth at 0 while keeping silent subtitles playing
    controller.toggleMute();
    assert.equal(controller.getState().isMuted, true);
    assert.equal(controller.getState().silentCaptionMode, true);
    assert.equal(controller.getFrameState().mouthOpenness, 0);

    // Unmute restores live TTS playback
    controller.toggleMute();
    assert.equal(controller.getState().isMuted, false);

    // Ending segment 0 advances to segment 1 cleanly
    synth.spoken[1].onstart?.();
    synth.spoken[1].onend?.({ elapsedTime: 4.5 });
    assert.equal(controller.getState().segmentIndex, 1);

    // Replay resets back to segment 0 & timeline 0
    const cancelsBefore = synth.cancelCalls;
    controller.replay();
    assert.ok(synth.cancelCalls > cancelsBefore);
    assert.equal(controller.getState().segmentIndex, 0);
    assert.equal(controller.getFrameState().segmentProgress, 0);
  } finally {
    controller.destroy();
  }
});

test('Hindi or Marathi without device TTS voice never silently speaks English', () => {
  const synth = createMockSynth([{ lang: 'en-US', name: 'English Only' }]);
  const voiceCoach = new VoiceCoach(synth);
  const controller = new IntroSpeechController({
    synth,
    UtteranceCtor: MockUtterance,
    voiceProvider: voiceCoach,
  });

  try {
    controller.setLanguage('hi');
    controller.play({ fromIndex: 0 });
    const hiState = controller.getState();
    assert.equal(synth.spoken.length, 0);
    assert.equal(hiState.silentCaptionMode, true);
    assert.equal(hiState.voiceStatus.noticeKey, 'voice_unavailable_hi');
    assert.equal(hiState.mouthOpenness, 0);

    controller.setLanguage('mr');
    controller.play({ fromIndex: 0 });
    const mrState = controller.getState();
    assert.equal(synth.spoken.length, 0);
    assert.equal(mrState.silentCaptionMode, true);
    assert.equal(mrState.voiceStatus.noticeKey, 'voice_unavailable_mr');
  } finally {
    controller.destroy();
  }
});

test('Autoplay blocked transitions cleanly to idle with Play CTA hint and mouth at rest', () => {
  const synth = createMockSynth([{ lang: 'en-IN', name: 'Microsoft Neerja' }]);
  const voiceCoach = new VoiceCoach(synth);
  const controller = new IntroSpeechController({
    synth,
    UtteranceCtor: MockUtterance,
    voiceProvider: voiceCoach,
  });

  try {
    controller.play({ fromIndex: 0, isAutoplay: true });
    synth.spoken[0].onerror?.({ error: 'not-allowed' });
    const state = controller.getState();
    assert.equal(state.autoplayBlocked, true);
    assert.equal(state.status, 'idle');
    assert.equal(state.mouthOpenness, 0);
  } finally {
    controller.destroy();
  }
});

test('Switching language mid-intro cancels active voice and restarts current chapter in target language', () => {
  const synth = createMockSynth([
    { lang: 'en-IN', name: 'English India' },
    { lang: 'mr-IN', name: 'Marathi India' },
  ]);
  const voiceCoach = new VoiceCoach(synth);
  const controller = new IntroSpeechController({
    synth,
    UtteranceCtor: MockUtterance,
    voiceProvider: voiceCoach,
  });

  try {
    controller.play({ fromIndex: 2 });
    assert.equal(synth.spoken[0].lang, 'en-IN');
    assert.equal(controller.getState().segmentIndex, 2);

    controller.setLanguage('mr');
    assert.equal(voiceCoach.currentLang, 'mr');
    assert.equal(controller.getState().language, 'mr');
    assert.equal(controller.getState().segmentIndex, 2);
    assert.equal(synth.spoken.length, 2);
    assert.equal(synth.spoken[1].lang, 'mr-IN');
    assert.equal(synth.spoken[1].text, INTRO_SCRIPTS.mr[2].text);
  } finally {
    controller.destroy();
  }
});

test('onend without onstart never skips through all chapters prematurely', () => {
  const synth = createMockSynth([{ lang: 'en-IN', name: 'Headless Silent' }]);
  synth.speak = function (utterance) {
    this.spoken.push(utterance);
    this.speaking = false;
  };
  const voiceCoach = new VoiceCoach(synth);
  const controller = new IntroSpeechController({
    synth,
    UtteranceCtor: MockUtterance,
    voiceProvider: voiceCoach,
  });

  try {
    controller.play({ fromIndex: 0, isAutoplay: true });
    synth.spoken[0].onend?.();
    assert.equal(controller.getState().segmentIndex, 0);
    assert.equal(controller.getState().status, 'idle');
    assert.equal(controller.getState().autoplayBlocked, true);

    controller.play({ fromIndex: 0, isAutoplay: false });
    synth.spoken[1].onend?.();
    assert.equal(controller.getState().segmentIndex, 0);
    assert.equal(controller.getState().silentCaptionMode, true);
    assert.equal(controller.getState().status, 'playing');
  } finally {
    controller.destroy();
  }
});

test('Word boundaries drive phrase-matched gesture cues and viseme syllable shapes across EN/HI/MR', () => {
  const openVowel = getVisemeForChar('a');
  const spreadVowel = getVisemeForChar('i');
  const closedLip = getVisemeForChar('m');
  assert.ok(openVowel.openness > spreadVowel.openness);
  assert.ok(spreadVowel.openness > closedLip.openness);
  assert.ok(spreadVowel.width > openVowel.width);

  // Intra-word syllable sampler varies openness across characters inside a single word
  const wordOpen = sampleWordViseme('Hello everyone!', 0, 0.9); // 'o'
  const wordStart = sampleWordViseme('Hello everyone!', 0, 0.05); // 'H'
  assert.ok(wordOpen.openness > wordStart.openness);

  // Verify Weight Gain -> explain_left, Weight Loss -> explain_right, Muscle Building -> confident_posture
  const goalsSeg = INTRO_SCRIPTS.en[2];
  assert.equal(resolveActiveCue(goalsSeg, goalsSeg.text.indexOf('Weight Gain') / goalsSeg.text.length + 0.02).pose, 'explain_left');
  assert.equal(resolveActiveCue(goalsSeg, goalsSeg.text.indexOf('Weight Loss') / goalsSeg.text.length + 0.02).pose, 'explain_right');
  assert.equal(resolveActiveCue(goalsSeg, goalsSeg.text.indexOf('Muscle Building') / goalsSeg.text.length + 0.02).pose, 'confident_posture');

  // Verify Hindi & Marathi recalculated cues map identically to the target phrases
  const hiGoals = INTRO_SCRIPTS.hi[2];
  const mrGoals = INTRO_SCRIPTS.mr[2];
  assert.equal(resolveActiveCue(hiGoals, hiGoals.text.indexOf('वेट गेन') / hiGoals.text.length + 0.02).pose, 'explain_left');
  assert.equal(resolveActiveCue(mrGoals, mrGoals.text.indexOf('वेट लॉस') / mrGoals.text.length + 0.02).pose, 'explain_right');

  const synth = createMockSynth([{ lang: 'en-IN', name: 'Microsoft Neerja Online' }]);
  const voiceCoach = new VoiceCoach(synth);
  const controller = new IntroSpeechController({
    synth,
    UtteranceCtor: MockUtterance,
    voiceProvider: voiceCoach,
  });

  try {
    controller.play({ fromIndex: 2 });
    synth.spoken[0].onstart?.();
    const lossChar = goalsSeg.text.indexOf('Weight Loss') + 2;
    synth.spoken[0].onboundary?.({ charIndex: lossChar });
    assert.equal(controller.getFrameState().activeCuePose, 'explain_right');

    controller.replay();
    assert.equal(controller.getState().segmentIndex, 0);
    assert.equal(controller.getFrameState().segmentProgress, 0);
  } finally {
    controller.destroy();
  }
});
