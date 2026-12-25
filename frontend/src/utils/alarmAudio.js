import { voiceCoach } from './voiceCoach';
import { REMINDERS_TEXT } from './locales/reminders';
import { makeT } from './locales/common';

export const ALARM_SOUNDS = [
  { id: 'energetic_chime', label: 'Energetic Chime', desc: 'Upbeat ascending synth chime' },
  { id: 'zen_bell', label: 'Zen Yoga Bell', desc: 'Calm resonant mindfulness bowl' },
  { id: 'digital_alarm', label: 'Digital Pulse Alarm', desc: 'Crisp classic fitness timer beep' },
  { id: 'power_pulse', label: 'Power Training Horn', desc: 'High-energy HIIT wake-up tone' },
  { id: 'silent', label: 'Silent (Visual/Vibration Only)', desc: 'No audible tone' },
];

export const ALARM_MOTIVATIONAL_VOICE = {
  en: {
    workout: (title, category) =>
      `FitTrack Workout Alarm! Time for your ${category} session: ${title}. Let's crush your fitness goals today!`,
    yoga: (title) =>
      `FitTrack Yoga Reminder! Time for ${title}. Take a deep breath and step onto your mat.`,
    missed: (title, altTime) =>
      `You missed ${title}. Don't worry, you can still complete your session around ${altTime || 'later today'}!`,
  },
  hi: {
    workout: (title, category) =>
      `फिटट्रैक वर्कआउट अलार्म! आपके ${category} सत्र ${title} का समय हो गया है। आज अपने लक्ष्य को पूरा करें!`,
    yoga: (title) =>
      `फिटट्रैक योगा रिमाइंडर! ${title} का समय हो गया है। गहरी सांस लें और योगा शुरू करें।`,
    missed: (title, altTime) =>
      `आपका ${title} सत्र छूट गया। चिंता न करें, आप इसे ${altTime || 'आज बाद में'} पूरा कर सकते हैं!`,
  },
  mr: {
    workout: (title, category) =>
      `फिटट्रॅक व्यायाम अलार्म! तुमच्या ${category} सत्राची वेळ झाली आहे: ${title}. आज तुमचे ध्येय नक्की पूर्ण करा!`,
    yoga: (title) =>
      `फिटट्रॅक योगा आठवण! ${title} ची वेळ झाली आहे. दीर्घ श्वास घ्या आणि सराव सुरू करा.`,
    missed: (title, altTime) =>
      `तुमचे ${title} सत्र चुकले. काळजी करू नका, तुम्ही ते ${altTime || 'आज नंतर'} पूर्ण करू शकता!`,
  },
};

class AlarmAudioEngine {
  constructor() {
    this.ctx = null;
  }

  _getCtx() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playSound(soundId = 'energetic_chime') {
    if (soundId === 'silent') return;
    const ctx = this._getCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const playTone = (freq, startOffset, duration, type = 'sine', peak = 0.25) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peak, now + startOffset + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    try {
      if (soundId === 'zen_bell') {
        playTone(432, 0.0, 1.3, 'sine', 0.28);
        playTone(864, 0.0, 0.9, 'sine', 0.12);
        playTone(528, 0.75, 1.3, 'sine', 0.22);
      } else if (soundId === 'digital_alarm') {
        [0, 0.2, 0.4, 0.7, 0.9, 1.1].forEach((offset) => {
          playTone(980, offset, 0.13, 'square', 0.15);
        });
      } else if (soundId === 'power_pulse') {
        playTone(330, 0.0, 0.22, 'sawtooth', 0.2);
        playTone(440, 0.22, 0.22, 'sawtooth', 0.22);
        playTone(660, 0.44, 0.35, 'sawtooth', 0.25);
        playTone(880, 0.8, 0.45, 'triangle', 0.28);
      } else {
        // energetic_chime
        playTone(523.25, 0.0, 0.25, 'triangle', 0.24);
        playTone(659.25, 0.18, 0.25, 'triangle', 0.24);
        playTone(783.99, 0.36, 0.3, 'triangle', 0.26);
        playTone(1046.5, 0.56, 0.55, 'sine', 0.28);
      }
    } catch (err) {
      console.warn('Alarm sound playback warning:', err);
    }
  }

  triggerVibration(enabled = true) {
    if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate([300, 150, 300, 150, 400]);
    } catch (e) {
      // Ignore on unsupported browsers
    }
  }

  speakMotivationalAlert({ title, category, language = 'en', kind = 'alarm', altTime = null, customMessage = '' }) {
    const langPack = ALARM_MOTIVATIONAL_VOICE[language] || ALARM_MOTIVATIONAL_VOICE.en;
    const isYoga = (category || '').toLowerCase() === 'yoga' || (category || '').toLowerCase() === 'stretching';
    let text = customMessage;
    if (!text) {
      if (kind === 'missed') {
        text = langPack.missed(title, altTime);
      } else if (isYoga) {
        text = langPack.yoga(title);
      } else {
        text = langPack.workout(title, category);
      }
    }
    voiceCoach.initAudio();
    voiceCoach.refreshVoices();
    const status = voiceCoach.getVoiceStatus(language);

    const tr = makeT(REMINDERS_TEXT, language);

    if (language === 'mr' || language === 'hi') {
      if (!status.available && !status.voicesPending) {
        return {
          spoken: false,
          status: 'UNAVAILABLE',
          message: language === 'mr' ? tr('voice_unavail_mr') : tr('voice_unavail_hi'),
        };
      }
    }

    const wasEnabled = voiceCoach.isEnabled;
    if (!wasEnabled) voiceCoach.isEnabled = true;
    const spoken = voiceCoach.speak(text, true, language);
    if (!wasEnabled) voiceCoach.isEnabled = false;

    if (language === 'mr' && status.fallbackLang === 'hi-IN') {
      return {
        spoken,
        status: 'FALLBACK_HI',
        message: tr('voice_fallback_hi'),
      };
    }
    if (status.voicesPending) {
      return {
        spoken: false,
        status: 'PENDING',
        message: tr('voice_pending'),
      };
    }
    return {
      spoken,
      status: spoken ? 'SPOKEN' : (voiceCoach.lastVoiceStatus || 'FAILED'),
      message: spoken ? tr('voice_playing', { code: status.resolvedLangCode || language }) : tr('voice_failed'),
    };
  }
}

export const alarmAudio = new AlarmAudioEngine();
