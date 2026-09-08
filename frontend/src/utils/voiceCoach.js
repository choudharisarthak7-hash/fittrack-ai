/**
 * FitTrack AI - Advanced Voice Coach (Web Speech API)
 * Supports English, Marathi (मराठी), and Hindi (हिंदी) real-time speech synthesis.
 */
import { TRANSLATIONS } from './i18n';

class VoiceCoach {
  constructor() {
    this.synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
    this.isEnabled = true;
    this.lastSpokenText = "";
    this.lastSpokenTime = 0;
    this.lastWarningTime = 0;
    this.lastAlertSoundTime = 0;
    this.audioCtx = null;
  }

  initAudio() {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx && !this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      if (this.synth && this.synth.resume) {
        this.synth.resume();
      }
    } catch (e) {
      console.warn("Audio initialization warning:", e);
    }
  }

  playAlertSound() {
    const now = Date.now();
    if (now - this.lastAlertSoundTime < 3000) return;
    this.lastAlertSoundTime = now;
    try {
      this.initAudio();
      if (!this.audioCtx) return;

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, this.audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(220, this.audioCtx.currentTime + 0.25);
      
      gain.gain.setValueAtTime(0.3, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.25);
      
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      
      osc.start();
      osc.stop(this.audioCtx.currentTime + 0.25);
    } catch (e) {
      console.warn("Alert sound error:", e);
    }
  }

  getLangCode(lang) {
    if (lang === 'mr') return 'mr-IN';
    if (lang === 'hi') return 'hi-IN';
    return 'en-US';
  }

  speak(text, priority = false, lang = 'en') {
    if (!this.synth || !this.isEnabled || !text) return;
    
    const now = Date.now();
    if (!priority && text === this.lastSpokenText && (now - this.lastSpokenTime < 2500)) {
      return;
    }

    if (priority && this.synth.speaking) {
      this.synth.cancel();
    }

    const langCode = this.getLangCode(lang);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langCode;
    utterance.rate = lang === 'en' ? 1.1 : 0.95;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    // Pick best matching voice for selected language
    const voices = this.synth.getVoices();
    const matchedVoice = voices.find(v => v.lang.includes(langCode) || v.lang.startsWith(lang));
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    this.lastSpokenText = text;
    this.lastSpokenTime = now;
    this.synth.speak(utterance);
  }

  speakRep(repCount, lang = 'en') {
    const key = `num_${repCount}`;
    const word = TRANSLATIONS[lang]?.[key] || TRANSLATIONS['en']?.[key] || String(repCount);
    this.speak(word, true, lang);
  }

  speakFormWarning(warningMsg, lang = 'en') {
    const now = Date.now();
    if (now - this.lastWarningTime > 3000) {
      this.lastWarningTime = now;
      this.speak(warningMsg, false, lang);
    }
  }

  speakPositionReady(lang = 'en') {
    const text = TRANSLATIONS[lang]?.position_ready || "Position ready. Start exercise.";
    this.speak(text, true, lang);
  }

  speakWorkoutStart(workoutName, lang = 'en') {
    const text = TRANSLATIONS[lang]?.workout_started || `Workout started. ${workoutName || ''}.`;
    this.speak(text, true, lang);
  }

  speakWorkoutPause(lang = 'en') {
    const text = TRANSLATIONS[lang]?.workout_paused || "Workout paused.";
    this.speak(text, true, lang);
  }

  speakWorkoutComplete(lang = 'en') {
    const text = TRANSLATIONS[lang]?.workout_completed || "Workout completed!";
    this.speak(text, true, lang);
  }

  toggleVoice(enabled) {
    this.isEnabled = enabled;
    if (!enabled && this.synth) {
      this.synth.cancel();
    }
  }
}

export const voiceCoach = new VoiceCoach();
