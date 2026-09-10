/**
 * FitTrack AI - Natural Voice Conversation Engine
 * Uses Web Speech API (SpeechRecognition) for real-time multilingual voice commands
 * in English (en-US), Hindi (hi-IN), and Marathi (mr-IN).
 */
import { voiceCoach } from './voiceCoach';

class VoiceAssistant {
  constructor() {
    this.recognition = null;
    this.isListening = false;
    this.lang = 'en-US';
    this.onIntentDetected = null;
    this.initRecognition();
  }

  initRecognition() {
    if (typeof window === 'undefined') return;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      console.warn('Speech Recognition API is not supported in this browser environment.');
      return;
    }

    try {
      this.recognition = new SpeechRec();
      this.recognition.continuous = true;
      this.recognition.interimResults = false;
      this.recognition.maxAlternatives = 1;

      this.recognition.onresult = (event) => {
        const lastIndex = event.results.length - 1;
        const transcript = event.results[lastIndex][0].transcript.trim().toLowerCase();
        console.log('[VoiceAssistant Transcript]:', transcript);
        this.processTranscript(transcript);
      };

      this.recognition.onerror = (event) => {
        console.warn('[VoiceAssistant Error]:', event.error);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          this.isListening = false;
        }
      };

      this.recognition.onend = () => {
        if (this.isListening) {
          try {
            this.recognition.start();
          } catch (e) {
            // Ignore restart errors
          }
        }
      };
    } catch (err) {
      console.warn('VoiceAssistant initialization error:', err);
    }
  }

  setLanguage(languageCode = 'en') {
    if (languageCode === 'hi') {
      this.lang = 'hi-IN';
    } else if (languageCode === 'mr') {
      this.lang = 'mr-IN';
    } else {
      this.lang = 'en-US';
    }
    if (this.recognition) {
      this.recognition.lang = this.lang;
    }
  }

  startListening(languageCode = 'en', callback = null) {
    this.setLanguage(languageCode);
    this.onIntentDetected = callback;
    this.isListening = true;

    if (this.recognition) {
      try {
        this.recognition.start();
        console.log('[VoiceAssistant Started listening in]:', this.lang);
      } catch (err) {
        // Recognition might already be active
      }
    }
  }

  stopListening() {
    this.isListening = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (err) {
        // Ignore stop errors
      }
    }
  }

  processTranscript(text) {
    if (!text) return;

    let intent = null;

    if (
      text.includes('how many reps') ||
      text.includes('reps left') ||
      text.includes('reps remaining') ||
      text.includes('kitne rep') ||
      text.includes('kitne reps') ||
      text.includes('kiti reps') ||
      text.includes('baki ahet')
    ) {
      intent = 'REPS_LEFT';
    } else if (
      text.includes('why invalid') ||
      text.includes('why was my last rep') ||
      text.includes('why bad rep') ||
      text.includes('last rep galat') ||
      text.includes('bad rep kyu') ||
      text.includes('rep chuki') ||
      text.includes('shevatcha rep')
    ) {
      intent = 'WHY_INVALID';
    } else if (
      text.includes('correctly') ||
      text.includes('doing this right') ||
      text.includes('how is my form') ||
      text.includes('form sahi hai') ||
      text.includes('form kaisa hai') ||
      text.includes('mi barobar') ||
      text.includes('barobar karat')
    ) {
      intent = 'FORM_CHECK';
    } else if (
      text.includes('stop workout') ||
      text.includes('stop camera') ||
      text.includes('end workout') ||
      text.includes('band karo') ||
      text.includes('thambva')
    ) {
      intent = 'STOP_WORKOUT';
    } else if (
      text.includes('pause workout') ||
      text.includes('pause camera') ||
      text.includes('pause karo') ||
      text.includes('rok do')
    ) {
      intent = 'PAUSE_WORKOUT';
    } else if (
      text.includes('resume workout') ||
      text.includes('continue workout') ||
      text.includes('chalu karo') ||
      text.includes('suru kara')
    ) {
      intent = 'RESUME_WORKOUT';
    } else if (
      text.includes('replay bad rep') ||
      text.includes('replay rep') ||
      text.includes('bad rep dikhao')
    ) {
      intent = 'REPLAY_BAD_REP';
    }

    if (intent && this.onIntentDetected) {
      this.onIntentDetected(intent, text);
    }
  }
}

export const voiceAssistant = new VoiceAssistant();
