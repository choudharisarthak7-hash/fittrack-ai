import assert from 'node:assert/strict';

// Minimal mock for SpeechSynthesisUtterance in Node
class MockUtterance {
  constructor(text) {
    this.text = text;
    this.lang = '';
    this.voice = null;
    this.rate = 1;
    this.pitch = 1;
    this.volume = 1;
    this.onend = null;
    this.onerror = null;
  }
}
globalThis.SpeechSynthesisUtterance = MockUtterance;

function createMockSynth(availableVoices = []) {
  return {
    voices: availableVoices,
    spoken: [],
    speaking: false,
    pending: false,
    cancelCount: 0,
    getVoices() {
      return this.voices;
    },
    cancel() {
      this.cancelCount += 1;
      this.speaking = false;
      this.pending = false;
    },
    speak(utterance) {
      this.speaking = true;
      this.spoken.push(utterance);
      // Simulate normal synchronous completion unless test holds speaking=true
      if (!this.holdSpeaking) {
        this.speaking = false;
        utterance.onend?.();
      }
    },
    addEventListener() {},
  };
}

// Import after setting SpeechSynthesisUtterance global
const { VoiceCoach } = await import('../src/utils/voiceCoach.js');
const { translate } = await import('../src/utils/translations.js');

const FULL_VOICES = [
  { name: 'Google US English', lang: 'en-US' },
  { name: 'Google UK Indian English', lang: 'en-IN' },
  { name: 'Google हिन्दी', lang: 'hi-IN' },
  { name: 'Google मराठी', lang: 'mr-IN' },
];

// Scenario 1: English
{
  const synth = createMockSynth(FULL_VOICES);
  const vc = new VoiceCoach(synth);
  vc.setLanguage('en');

  vc.speakWorkoutStart('Squat', 'en');
  vc.speakRep(1, 'en', 12);
  vc.speakIncorrectRep(translate('en', 'warn_squat_back'), 'en', 'warn_squat_back');
  vc.speakIncompleteRep('', 'en', 'INCOMPLETE_REP');
  vc.speakRestStart(30, 'en');
  vc.speakRest10s('en');
  vc.speakRestComplete('en');
  vc.speakMotivation('en', 'correct_form_msg');
  vc.speakWorkoutComplete('en');

  assert.equal(synth.spoken.length, 9);
  for (const u of synth.spoken) {
    assert.ok(u.lang === 'en-IN' || u.lang === 'en-US');
  }
  assert.ok(synth.spoken[0].text.includes('Start your workout.'));
  assert.ok(synth.spoken[1].text.includes('One. Good repetition!'));
  assert.equal(synth.spoken[2].text, 'Keep your back straight.');
  assert.equal(synth.spoken[3].text, 'Complete your movement.');
  assert.equal(synth.spoken[8].text, 'Workout completed.');
}

// Scenario 2: Hindi
{
  const synth = createMockSynth(FULL_VOICES);
  const vc = new VoiceCoach(synth);
  vc.setLanguage('hi');

  vc.speakWorkoutStart('Squat', 'hi');
  vc.speakRep(1, 'hi', 12);
  vc.speakIncorrectRep('', 'hi', 'WRONG');
  vc.speakFormWarning(translate('hi', 'warn_squat_back'), 'hi', 'warn_squat_back', true);
  vc.speakIncompleteRep('', 'hi', 'INCOMPLETE_REP');
  vc.speakRestStart(30, 'hi');
  vc.speakRestComplete('hi');
  vc.speakWorkoutComplete('hi');

  assert.equal(synth.spoken.length, 8);
  for (const u of synth.spoken) {
    assert.equal(u.lang, 'hi-IN');
    assert.equal(u.voice.lang, 'hi-IN');
  }
  assert.ok(synth.spoken[0].text.includes('अपना वर्कआउट शुरू करें।'));
  assert.ok(synth.spoken[1].text.includes('एक। बहुत अच्छा!'));
  assert.equal(synth.spoken[2].text, 'आपका पोस्चर गलत है।');
  assert.equal(synth.spoken[3].text, 'अपनी पीठ सीधी रखें।');
  assert.equal(synth.spoken[4].text, 'अपनी एक्सरसाइज पूरी करें।');
  assert.equal(synth.spoken[7].text, 'वर्कआउट पूरा हुआ।');
}

// Scenario 3: Marathi
{
  const synth = createMockSynth(FULL_VOICES);
  const vc = new VoiceCoach(synth);
  vc.setLanguage('mr');

  vc.speakWorkoutStart('Push-up', 'mr');
  vc.speakRep(1, 'mr', 12);
  vc.speakIncorrectRep('', 'mr', 'WRONG');
  vc.speakFormWarning(translate('mr', 'warn_pushup_spine'), 'mr', 'warn_pushup_spine', true);
  vc.speakIncompleteRep('', 'mr', 'INCOMPLETE_REP');
  vc.speakRestStart(30, 'mr');
  vc.speakRestComplete('mr');
  vc.speakWorkoutComplete('mr');

  assert.equal(synth.spoken.length, 8);
  for (const u of synth.spoken) {
    assert.equal(u.lang, 'mr-IN');
    assert.equal(u.voice.lang, 'mr-IN');
  }
  assert.ok(synth.spoken[0].text.includes('तुमचा व्यायाम सुरू करा.'));
  assert.ok(synth.spoken[1].text.includes('एक. खूप छान!'));
  assert.equal(synth.spoken[2].text, 'तुमची स्थिती चुकीची आहे.');
  assert.equal(synth.spoken[3].text, 'तुमची पाठ सरळ ठेवा.');
  assert.equal(synth.spoken[4].text, 'तुमची हालचाल पूर्ण करा.');
  assert.equal(synth.spoken[7].text, 'व्यायाम पूर्ण झाला.');
}

// Scenario 4: Mid-workout dynamic language switching (EN -> HI -> MR) cancels stale speech & updates immediately
{
  const synth = createMockSynth(FULL_VOICES);
  synth.holdSpeaking = true; // simulate active utterance when switching language & interrupting with priority speech
  const vc = new VoiceCoach(synth);
  vc.setLanguage('en');
  vc.speakPositionReady('en');
  assert.equal(synth.spoken[0].text, 'Position ready. Start your workout.');

  vc.setLanguage('hi');
  assert.ok(synth.cancelCount >= 1);
  vc.speakPositionReady('hi');
  assert.equal(synth.spoken[1].lang, 'hi-IN');
  assert.equal(synth.spoken[1].text, 'स्थिति सही है। अपना वर्कआउट शुरू करें।');

  vc.setLanguage('mr');
  vc.speakPositionReady('mr');
  assert.equal(synth.spoken[2].lang, 'mr-IN');
  assert.equal(synth.spoken[2].text, 'स्थिती योग्य आहे. तुमचा व्यायाम सुरू करा.');
}

// Scenario 6a: Marathi missing on device, Hindi Devanagari available -> explicit fallback + notice
{
  const synthNoMr = createMockSynth([
    { name: 'US English', lang: 'en-US' },
    { name: 'Microsoft Kalpana', lang: 'hi-IN' },
  ]);
  const vc = new VoiceCoach(synthNoMr);
  const status = vc.getVoiceStatus('mr');
  assert.equal(status.available, true);
  assert.equal(status.exactMatch, false);
  assert.equal(status.fallbackLang, 'hi-IN');
  assert.equal(status.noticeKey, 'voice_fallback_mr_to_hi');
  const spoke = vc.speakWorkoutComplete('mr');
  assert.equal(spoke, true);
  assert.equal(synthNoMr.spoken[0].lang, 'hi-IN');
}

// Scenario 6b: Both Marathi & Hindi unavailable (only English installed) -> refuses to silently speak English & reports unavailability
{
  const synthOnlyEn = createMockSynth([{ name: 'US English', lang: 'en-US' }]);
  const vc = new VoiceCoach(synthOnlyEn);

  const mrStatus = vc.getVoiceStatus('mr');
  assert.equal(mrStatus.available, false);
  assert.equal(mrStatus.noticeKey, 'voice_unavailable_mr');
  assert.equal(vc.speakWorkoutStart('Squat', 'mr'), false);

  const hiStatus = vc.getVoiceStatus('hi');
  assert.equal(hiStatus.available, false);
  assert.equal(hiStatus.noticeKey, 'voice_unavailable_hi');
  assert.equal(vc.speakWorkoutStart('Squat', 'hi'), false);
  assert.equal(synthOnlyEn.spoken.length, 0);
}

// Scenario 7: clearWarningOnCorrect does not chop off active warning mid-sentence, and cooldown prevents per-frame spam
{
  const synth = createMockSynth(FULL_VOICES);
  synth.holdSpeaking = true;
  const vc = new VoiceCoach(synth);
  vc.setLanguage('en');

  const spoke1 = vc.speakFormWarning('Keep your back straight.', 'en', 'warn_squat_back', false);
  assert.equal(spoke1, true);
  const cancelsBeforeClear = synth.cancelCount;
  vc.clearWarningOnCorrect();
  assert.equal(synth.cancelCount, cancelsBeforeClear);

  // Per-frame repeat within cooldown is suppressed; urgent rep/fault transition speaks immediately
  synth.holdSpeaking = false;
  synth.speaking = false;
  const spoke2 = vc.speakFormWarning('Keep your back straight.', 'en', 'warn_squat_back', false);
  assert.equal(spoke2, false); // suppressed by anti-spam cooldown
  const spoke3 = vc.speakIncorrectRep('Keep your back straight.', 'en', 'warn_squat_back');
  assert.equal(spoke3, true); // urgent completed-rep error speaks immediately
  assert.ok(vc.spokenHistory.length >= 2);
}

console.log('MULTILINGUAL VOICE COACH VALIDATION PASSED: English, Hindi, Marathi, dynamic switch & fallback scenarios verified.');
