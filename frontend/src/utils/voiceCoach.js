/**
 * FitTrack AI - Multilingual Voice Coach (Web Speech API)
 * Supports English (en-IN / en-US), Hindi (hi-IN), and Marathi (mr-IN)
 * with dynamic language switching, device voice availability checks,
 * Chromium cancel()+speak() race protection, non-overlapping speech management,
 * and anti-repeat cooldowns.
 */
import { translate, getLocalizedExerciseName } from './translations.js';
import { VOICE_PRIORITY } from './workoutEventManager.js';

export class VoiceCoach {
  constructor(customSynth = null) {
    this.isBrowserSynth =
      !customSynth &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window;
    this.synth =
      customSynth ||
      (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);
    this.isEnabled = true;
    this.currentLang = 'en';
    this.voices = [];
    this.listeners = new Set();

    this.lastSpokenText = '';
    this.lastSpokenTime = 0;
    this.lastWarningKey = '';
    this.lastWarningTime = 0;
    this.lastAlertSoundTime = 0;
    this.sameWarningCooldownMs = 3200;
    this.diffWarningCooldownMs = 450;
    this.soundCooldownMs = 2000;
    this.isSpeakingWarning = false;
    this.audioCtx = null;
    this.audioUnlocked = false;
    this.autoplayBlocked = false;
    this.lastVoiceStatus = 'READY';
    this.lastVoiceError = '';
    this.lastSoundStatus = 'READY';
    this.lastSoundAt = 0;

    this._pendingSpeakTimer = null;
    this._watchdogTimer = null;
    this._deferredUntilVoices = null;
    this.spokenHistory = [];

    // Priority queue & monotonic event synchronization state
    this._queue = [];
    this._maxQueueLength = 2;
    this._activeToken = 0;
    this._activePriority = null;
    this._activeEvent = null;
    this._latestRepSequence = 0;
    this._processedEventIds = new Set();

    if (this.synth) {
      this.refreshVoices();
      if (typeof this.synth.addEventListener === 'function') {
        this.synth.addEventListener('voiceschanged', () => this._onVoicesChanged());
      } else if ('onvoiceschanged' in this.synth) {
        this.synth.onvoiceschanged = () => this._onVoicesChanged();
      }
    }
  }

  _onVoicesChanged() {
    this.refreshVoices();
    if (this._deferredUntilVoices && this.voices.length > 0) {
      const pending = this._deferredUntilVoices;
      this._deferredUntilVoices = null;
      this.speak(pending.text, pending.priority, pending.lang, pending.isWarning);
    }
  }

  refreshVoices() {
    if (!this.synth || typeof this.synth.getVoices !== 'function') return [];
    this.voices = this.synth.getVoices() || [];
    this.notifyListeners();
    return this.voices;
  }

  subscribeVoiceStatus(cb) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  notifyListeners() {
    const status = this.getVoiceStatus(this.currentLang);
    this.listeners.forEach((cb) => {
      try {
        cb(status);
      } catch (e) {}
    });
  }

  setLanguage(lang) {
    const nextLang = lang === 'hi' || lang === 'mr' ? lang : 'en';
    if (this.currentLang !== nextLang) {
      this.currentLang = nextLang;
      this.lastSpokenText = '';
      this.lastWarningKey = '';
      this.lastWarningTime = 0;
      this._deferredUntilVoices = null;
      this._queue = [];
      this._activeToken += 1;
      this._activePriority = null;
      this._activeEvent = null;
      this._clearTimers();
      if (this.synth && (this.synth.speaking || this.synth.pending)) {
        this.synth.cancel();
        this.isSpeakingWarning = false;
      }
      this.notifyListeners();
    }
  }

  _clearTimers() {
    if (this._pendingSpeakTimer) {
      clearTimeout(this._pendingSpeakTimer);
      this._pendingSpeakTimer = null;
    }
    if (this._watchdogTimer) {
      clearTimeout(this._watchdogTimer);
      this._watchdogTimer = null;
    }
  }

  resetQueue() {
    this._queue = [];
    this._deferredUntilVoices = null;
    this._activeToken += 1;
    this._activePriority = null;
    this._activeEvent = null;
    this._latestRepSequence = 0;
    this.isSpeakingWarning = false;
    this.lastWarningKey = '';
    this.lastSpokenText = '';
    this._clearTimers();
    if (this.synth && (this.synth.speaking || this.synth.pending)) {
      this.synth.cancel();
    }
    this.notifyListeners();
  }

  getRepNumberText(repCount, lang = this.currentLang) {
    const activeLang = lang || this.currentLang || 'en';
    const key = `num_${repCount}`;
    const word = translate(activeLang, key);
    return word !== key ? word : String(repCount);
  }

  initAudio() {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx && !this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx
          .resume()
          .then(() => {
            this.audioUnlocked = true;
            this.autoplayBlocked = false;
            this.notifyListeners();
          })
          .catch(() => {});
      } else if (this.audioCtx && this.audioCtx.state === 'running') {
        this.audioUnlocked = true;
        this.autoplayBlocked = false;
      }
      if (this.synth && typeof this.synth.resume === 'function') {
        this.synth.resume();
      }
      this.refreshVoices();
    } catch (e) {
      console.warn('Audio initialization warning:', e);
    }
  }

  unlockFromGesture() {
    this.audioUnlocked = true;
    this.autoplayBlocked = false;
    this.initAudio();
    this.notifyListeners();
  }

  setCooldowns({ sameWarningMs, diffWarningMs, soundMs } = {}) {
    if (typeof sameWarningMs === 'number' && sameWarningMs >= 0) this.sameWarningCooldownMs = sameWarningMs;
    if (typeof diffWarningMs === 'number' && diffWarningMs >= 0) this.diffWarningCooldownMs = diffWarningMs;
    if (typeof soundMs === 'number' && soundMs >= 0) this.soundCooldownMs = soundMs;
  }

  getAudioTelemetry(lang = this.currentLang) {
    return {
      voiceEnabled: this.isEnabled,
      voiceStatus: this.getVoiceStatus(lang),
      lastVoiceStatus: this.lastVoiceStatus,
      lastVoiceError: this.lastVoiceError,
      lastSpokenText: this.lastSpokenText,
      lastSoundStatus: this.lastSoundStatus,
      audioCtxState: this.audioCtx?.state || (typeof window !== 'undefined' ? 'uninitialized' : 'unavailable'),
      lastSoundAt: this.lastSoundAt,
      sameWarningCooldownMs: this.sameWarningCooldownMs,
      diffWarningCooldownMs: this.diffWarningCooldownMs,
      soundCooldownMs: this.soundCooldownMs,
      queueLength: this._queue.length,
      activePriority: this._activePriority,
      latestRepSequence: this._latestRepSequence,
    };
  }

  _emitBeep() {
    if (!this.audioCtx || this.audioCtx.state !== 'running') {
      this.lastSoundStatus = 'SUSPENDED_BLOCKED';
      this.notifyListeners();
      return false;
    }
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, this.audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(240, this.audioCtx.currentTime + 0.14);

    gain.gain.setValueAtTime(0.22, this.audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.14);

    osc.connect(gain);
    gain.connect(this.audioCtx.destination);

    osc.start();
    osc.stop(this.audioCtx.currentTime + 0.14);
    this.lastSoundStatus = 'PLAYED';
    this.lastSoundAt = Date.now();
    this.notifyListeners();
    return true;
  }

  playAlertSound() {
    if (!this.isEnabled) {
      this.lastSoundStatus = 'MUTED';
      return false;
    }
    const now = Date.now();
    if (now - this.lastAlertSoundTime < this.soundCooldownMs) {
      this.lastSoundStatus = 'COOLDOWN_SKIPPED';
      return false;
    }
    this.lastAlertSoundTime = now;
    try {
      this.initAudio();
      if (!this.audioCtx) {
        this.lastSoundStatus = 'UNSUPPORTED';
        return false;
      }
      if (this.audioCtx.state === 'suspended') {
        this.lastSoundStatus = 'RESUMING';
        this.audioCtx
          .resume()
          .then(() => {
            this.audioUnlocked = true;
            this.autoplayBlocked = false;
            this._emitBeep();
          })
          .catch(() => {
            this.lastSoundStatus = 'SUSPENDED_BLOCKED';
            this.autoplayBlocked = true;
            this.notifyListeners();
          });
        return true;
      }
      return this._emitBeep();
    } catch (e) {
      this.lastSoundStatus = 'ERROR';
      console.warn('Alert sound error:', e);
      return false;
    }
  }

  testAudioAndVoice(lang = this.currentLang) {
    this.unlockFromGesture();
    this.lastAlertSoundTime = 0;
    const soundOk = this.playAlertSound();
    const msg = translate(lang || this.currentLang, 'warn_squat_back');
    const voiceOk = this.speak(msg, true, lang || this.currentLang, true);
    return { soundOk, voiceOk };
  }

  getLangCode(lang = this.currentLang) {
    if (lang === 'mr') return 'mr-IN';
    if (lang === 'hi') return 'hi-IN';
    const voices = this.voices.length ? this.voices : (this.synth?.getVoices?.() || []);
    const hasEnIn = voices.some((v) => (v.lang || '').toLowerCase() === 'en-in');
    return hasEnIn ? 'en-IN' : 'en-US';
  }

  _findBestVoice(lang) {
    const voices = this.voices.length ? this.voices : (this.synth?.getVoices?.() || []);
    const norm = (v) => (v.lang || '').toLowerCase().replace('_', '-');

    if (lang === 'mr') {
      return (
        voices.find((v) => norm(v) === 'mr-in') ||
        voices.find((v) => norm(v).startsWith('mr')) ||
        null
      );
    }
    if (lang === 'hi') {
      return (
        voices.find((v) => norm(v) === 'hi-in') ||
        voices.find((v) => norm(v).startsWith('hi')) ||
        null
      );
    }
    return (
      voices.find((v) => norm(v) === 'en-in') ||
      voices.find((v) => norm(v) === 'en-us') ||
      voices.find((v) => norm(v).startsWith('en')) ||
      null
    );
  }

  /**
   * Inspect device SpeechSynthesis voice support for the selected language.
   * Never silently falls back to English when Hindi or Marathi is selected.
   */
  getVoiceStatus(lang = this.currentLang) {
    if (!this.synth) {
      return {
        supported: false,
        available: false,
        exactMatch: false,
        requestedLang: lang,
        resolvedLangCode: this.getLangCode(lang),
        voice: null,
        fallbackLang: null,
        autoplayBlocked: this.autoplayBlocked,
        noticeKey: lang === 'mr' ? 'voice_unavailable_mr' : lang === 'hi' ? 'voice_unavailable_hi' : null,
      };
    }

    const voices = this.voices.length ? this.voices : (this.synth.getVoices?.() || []);
    const exactVoice = this._findBestVoice(lang);

    if (exactVoice) {
      return {
        supported: true,
        available: true,
        exactMatch: true,
        requestedLang: lang,
        resolvedLangCode: exactVoice.lang || this.getLangCode(lang),
        voice: exactVoice,
        fallbackLang: null,
        autoplayBlocked: this.autoplayBlocked,
        noticeKey: null,
      };
    }

    if (voices.length === 0) {
      return {
        supported: true,
        available: true,
        exactMatch: false,
        voicesPending: true,
        requestedLang: lang,
        resolvedLangCode: this.getLangCode(lang),
        voice: null,
        fallbackLang: null,
        autoplayBlocked: this.autoplayBlocked,
        noticeKey: null,
      };
    }

    if (lang === 'mr') {
      const hiVoice = this._findBestVoice('hi');
      if (hiVoice) {
        return {
          supported: true,
          available: true,
          exactMatch: false,
          requestedLang: 'mr',
          resolvedLangCode: hiVoice.lang || 'hi-IN',
          voice: hiVoice,
          fallbackLang: 'hi-IN',
          autoplayBlocked: this.autoplayBlocked,
          noticeKey: 'voice_fallback_mr_to_hi',
        };
      }
      return {
        supported: true,
        available: false,
        exactMatch: false,
        requestedLang: 'mr',
        resolvedLangCode: 'mr-IN',
        voice: null,
        fallbackLang: null,
        autoplayBlocked: this.autoplayBlocked,
        noticeKey: 'voice_unavailable_mr',
      };
    }

    if (lang === 'hi') {
      return {
        supported: true,
        available: false,
        exactMatch: false,
        requestedLang: 'hi',
        resolvedLangCode: 'hi-IN',
        voice: null,
        fallbackLang: null,
        autoplayBlocked: this.autoplayBlocked,
        noticeKey: 'voice_unavailable_hi',
      };
    }

    return {
      supported: true,
      available: voices.length > 0,
      exactMatch: false,
      requestedLang: 'en',
      resolvedLangCode: 'en-US',
      voice: voices[0] || null,
      fallbackLang: null,
      autoplayBlocked: this.autoplayBlocked,
      noticeKey: null,
    };
  }

  _recordSpoken(text, lang, isWarning) {
    this.spokenHistory.push({
      text,
      lang,
      type: isWarning ? 'warning' : 'coaching',
      timestamp: Date.now(),
    });
    if (this.spokenHistory.length > 50) {
      this.spokenHistory.shift();
    }
  }

  speak(text, priority = false, lang = this.currentLang, isWarning = false, meta = {}) {
    if (!this.isEnabled) {
      this.lastVoiceStatus = 'MUTED';
      return false;
    }
    if (!this.synth || !text) {
      this.lastVoiceStatus = 'UNSUPPORTED';
      return false;
    }

    const activeLang = lang || this.currentLang || 'en';
    const voiceStatus = this.getVoiceStatus(activeLang);

    // Wait briefly for browser voices to load before speaking Hindi/Marathi so we never emit English voice accidentally
    if (this.isBrowserSynth && voiceStatus.voicesPending && (activeLang === 'mr' || activeLang === 'hi')) {
      this._deferredUntilVoices = { text, priority, lang: activeLang, isWarning, meta };
      this.lastVoiceStatus = 'DEFERRED_VOICES';
      return false;
    }

    // Do NOT silently speak English when Marathi or Hindi voice is unavailable
    if (!voiceStatus.available && (activeLang === 'mr' || activeLang === 'hi')) {
      this.lastVoiceStatus = 'UNAVAILABLE';
      this.notifyListeners();
      return false;
    }

    const now = Date.now();
    if (!priority && text === this.lastSpokenText && now - this.lastSpokenTime < 3000) {
      this.lastVoiceStatus = 'COOLDOWN_SKIPPED';
      return false;
    }

    const isSynthActive = Boolean(this.synth.speaking || this.synth.pending);
    if (!isSynthActive && this._activePriority !== null) {
      this._activePriority = null;
      this._activeEvent = null;
    }
    let cancelledActive = false;
    if (isSynthActive) {
      if (text === this.lastSpokenText && isWarning === this.isSpeakingWarning) {
        this.lastVoiceStatus = 'BUSY_SAME_TEXT';
        return false;
      }
      if (priority || this.isSpeakingWarning) {
        this._activeToken += 1;
        this.synth.cancel();
        this.isSpeakingWarning = false;
        this._activePriority = null;
        this._activeEvent = null;
        cancelledActive = true;
      } else {
        this.lastVoiceStatus = 'BUSY_SKIPPED';
        return false;
      }
    }

    const UtteranceCtor =
      typeof SpeechSynthesisUtterance !== 'undefined'
        ? SpeechSynthesisUtterance
        : (typeof globalThis !== 'undefined' ? globalThis.SpeechSynthesisUtterance : null);

    if (!UtteranceCtor) {
      this.lastVoiceStatus = 'UNSUPPORTED';
      return false;
    }

    const myToken = (this._activeToken += 1);
    const eventPriority = meta?.priority ?? (isWarning ? VOICE_PRIORITY.INCORRECT_FORM : VOICE_PRIORITY.REP_COUNT);
    // Reserve active slot synchronously so back-to-back calls (e.g. REP_CORRECT + ENCOURAGEMENT)
    // before queueMicrotask(dispatchSpeak) see this active priority cleanly.
    this._activePriority = eventPriority;
    this._activeEvent = meta?.event || null;

    const utterance = new UtteranceCtor(text);
    utterance.lang = voiceStatus.resolvedLangCode;
    utterance.rate = activeLang === 'en' ? 1.02 : 0.95;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    if (voiceStatus.voice) {
      utterance.voice = voiceStatus.voice;
    }

    utterance.onend = () => {
      if (myToken !== this._activeToken) return;
      this.isSpeakingWarning = false;
      this._activePriority = null;
      this._activeEvent = null;
      this._activeUtterance = null;
      this.lastVoiceStatus = 'SPOKEN';
      if (this._watchdogTimer) {
        clearTimeout(this._watchdogTimer);
        this._watchdogTimer = null;
      }
      this.notifyListeners();
      this._drainQueue();
    };
    utterance.onerror = (ev) => {
      if (myToken !== this._activeToken) return;
      this.isSpeakingWarning = false;
      this._activePriority = null;
      this._activeEvent = null;
      this._activeUtterance = null;
      this.lastVoiceError = String(ev?.error || 'speech_error');
      this.lastVoiceStatus = ev?.error === 'not-allowed' ? 'BLOCKED' : 'ERROR';
      if (this._watchdogTimer) {
        clearTimeout(this._watchdogTimer);
        this._watchdogTimer = null;
      }
      if (ev?.error === 'not-allowed') {
        this.autoplayBlocked = true;
      }
      this.notifyListeners();
      this._drainQueue();
    };

    const dispatchSpeak = () => {
      if (myToken !== this._activeToken) return;
      this.isSpeakingWarning = isWarning;
      this._activePriority = eventPriority;
      this._activeEvent = meta?.event || null;
      this._activeUtterance = utterance;
      this.lastVoiceStatus = 'SPEAKING';
      this.lastVoiceError = '';
      this.lastSpokenText = text;
      this.lastSpokenTime = Date.now();
      this._recordSpoken(text, activeLang, isWarning);
      if (this.isBrowserSynth) {
        if (this._watchdogTimer) clearTimeout(this._watchdogTimer);
        this._watchdogTimer = setTimeout(() => {
          if (myToken !== this._activeToken) return;
          this.isSpeakingWarning = false;
          this._activePriority = null;
          this._activeEvent = null;
          this._activeUtterance = null;
          this._drainQueue();
        }, 8000);
      }
      this.synth.speak(utterance);
      this.notifyListeners();
    };

    if (this._pendingSpeakTimer) {
      clearTimeout(this._pendingSpeakTimer);
      this._pendingSpeakTimer = null;
    }

    // Avoid overlapping warning sound effects (140ms alert chirp) with the first words of speech
    const sinceBeepMs = this.lastSoundAt > 0 ? Date.now() - this.lastSoundAt : 9999;
    const beepOverlapGuardMs =
      this.isBrowserSynth && this.audioCtx && isWarning && sinceBeepMs >= 0 && sinceBeepMs < 150
        ? Math.min(150, 150 - sinceBeepMs)
        : 0;

    if (beepOverlapGuardMs > 0) {
      this._pendingSpeakTimer = setTimeout(() => {
        this._pendingSpeakTimer = null;
        dispatchSpeak();
      }, beepOverlapGuardMs);
    } else if (this.isBrowserSynth && cancelledActive) {
      // Microtask yield after Chromium synth.cancel() without arbitrary fixed delay
      queueMicrotask(dispatchSpeak);
    } else {
      dispatchSpeak();
    }
    return true;
  }

  _drainQueue() {
    while (this._queue.length > 0) {
      this._queue.sort((a, b) => a.priority - b.priority || b.sequence - a.sequence);
      const next = this._queue.shift();
      if (!next) continue;
      // Drop superseded rep counts so an outdated rep number is never spoken late
      if (next.priority === VOICE_PRIORITY.REP_COUNT && next.sequence < this._latestRepSequence) {
        continue;
      }
      if (next.priority === VOICE_PRIORITY.ENCOURAGEMENT && next.sequence < this._latestRepSequence) {
        continue;
      }
      // Drop aged items (> 2.2s) using consistent queued clock domain
      const nowClock = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      if (next.priority >= VOICE_PRIORITY.REP_COUNT && next.queuedAtMono && nowClock - next.queuedAtMono > 2200) {
        continue;
      }
      this.speak(next.text, true, next.language, next.isWarning, { priority: next.priority, event: next.event });
      break;
    }
  }

  /**
   * Authoritative priority-based event handler:
   * P1: Critical safety -> P2: Incorrect form -> P3: Rep counting -> P4: Encouragement.
   */
  handleWorkoutEvent(event) {
    if (!event || !event.eventId) return false;
    if (this._processedEventIds.has(event.eventId)) {
      this.lastVoiceStatus = 'DUPLICATE_SKIPPED';
      return false;
    }
    this._processedEventIds.add(event.eventId);
    if (this._processedEventIds.size > 200) {
      const oldest = this._processedEventIds.values().next().value;
      this._processedEventIds.delete(oldest);
    }

    const activeLang = event.language || this.currentLang || 'en';
    const priority = event.priority || VOICE_PRIORITY.REP_COUNT;
    const now = Date.now();

    let text = event.instruction || '';
    let isWarning = false;

    if (event.type === 'REP_CORRECT') {
      this.lastWarningKey = '';
      this._latestRepSequence = Math.max(this._latestRepSequence, event.sequence || 0);
      text = this.getRepNumberText(event.repNumber, activeLang);
      isWarning = false;
      // Evict any older queued rep counts & encouragement immediately
      this._queue = this._queue.filter((item) => item.priority < VOICE_PRIORITY.REP_COUNT);
    } else if (event.type === 'ENCOURAGEMENT') {
      text = translate(activeLang, event.milestone === 'almost_done' ? 'motivational_almost_done' : 'motivational_mid');
      isWarning = false;
    } else {
      isWarning = true;
      const key = event.errorType || text;
      const urgent = event.type === 'REP_INCORRECT' || event.type === 'REP_INCOMPLETE' || event.type === 'CRITICAL_SAFETY';
      const sameWarning = key === this.lastWarningKey;
      const reqCooldown = sameWarning ? this.sameWarningCooldownMs : this.diffWarningCooldownMs;

      if (!urgent && now - this.lastWarningTime <= reqCooldown) {
        this.lastVoiceStatus = 'COOLDOWN_SKIPPED';
        return false;
      }
      if (urgent && sameWarning && this._activeEvent?.errorType === key && (this.synth?.speaking || this.synth?.pending)) {
        this.lastVoiceStatus = 'BUSY_SAME_TEXT';
        return false;
      }
      this.lastWarningTime = now;
      this.lastWarningKey = key;
      // Higher-priority correction invalidates queued low-priority counts/encouragement
      this._queue = this._queue.filter((item) => item.priority <= priority && item.sequence > (event.sequence || 0));
    }

    if (!this.isEnabled) {
      this.lastVoiceStatus = 'MUTED';
      return false;
    }
    const vStatus = this.getVoiceStatus(activeLang);
    if (!vStatus.available && (activeLang === 'hi' || activeLang === 'mr')) {
      this.lastVoiceStatus = 'UNAVAILABLE';
      this.notifyListeners();
      return false;
    }

    const activeNow = Boolean(this.synth && (this.synth.speaking || this.synth.pending || this._activePriority !== null));
    const shouldPreempt =
      !activeNow ||
      priority < (this._activePriority ?? 99) ||
      (priority === VOICE_PRIORITY.REP_COUNT && (this._activePriority ?? 99) >= VOICE_PRIORITY.REP_COUNT) ||
      (priority <= VOICE_PRIORITY.INCORRECT_FORM && (event.errorType !== this._activeEvent?.errorType));

    if (shouldPreempt) {
      return this.speak(text, true, activeLang, isWarning, { priority, event });
    }

    // Queue only if priority <= 3 (or encouragement when completely empty) within controlled short queue
    if (this._queue.length >= this._maxQueueLength) {
      this._queue.pop();
    }
    this._queue.push({
      event,
      sequence: event.sequence || 0,
      priority,
      text,
      language: activeLang,
      isWarning,
      timestamp: event.timestamp || 0,
      queuedAtMono: typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(),
    });
    this.lastVoiceStatus = 'QUEUED';
    return true;
  }

  speakRep(repCount, lang = this.currentLang, targetReps = 12) {
    const activeLang = lang || this.currentLang || 'en';
    const numWord = this.getRepNumberText(repCount, activeLang);
    this.lastWarningKey = '';

    let message = numWord;
    if (targetReps > 0 && repCount === Math.floor(targetReps / 2)) {
      message = `${numWord}. ${translate(activeLang, 'motivational_mid')}`;
    } else if (targetReps > 2 && repCount === targetReps - 1) {
      message = `${numWord}. ${translate(activeLang, 'motivational_almost_done')}`;
    } else if (repCount % 3 === 1 || repCount <= 2) {
      message = translate(activeLang, 'rep_announced_tpl', { count: numWord });
    }
    return this.speak(message, true, activeLang, false, { priority: VOICE_PRIORITY.REP_COUNT });
  }

  speakIncorrectRep(warningMsg, lang = this.currentLang, warningKey = '') {
    const activeLang = lang || this.currentLang || 'en';
    const msg = warningMsg || translate(activeLang, 'wrong_posture');
    return this.speakFormWarning(msg, activeLang, warningKey || 'INCORRECT_REP', true);
  }

  speakIncompleteRep(warningMsg = '', lang = this.currentLang, warningKey = 'INCOMPLETE_REP') {
    const activeLang = lang || this.currentLang || 'en';
    const message = warningMsg || translate(activeLang, 'warn_complete_movement');
    return this.speakFormWarning(message, activeLang, warningKey, true);
  }

  speakFormWarning(warningMsg, lang = this.currentLang, warningKey = '', urgent = false) {
    const activeLang = lang || this.currentLang || 'en';
    const now = Date.now();
    const key = warningKey || warningMsg;
    const sameWarning = key === this.lastWarningKey;
    const requiredCooldown = sameWarning ? this.sameWarningCooldownMs : this.diffWarningCooldownMs;

    if (urgent || now - this.lastWarningTime > requiredCooldown) {
      this.lastWarningTime = now;
      this.lastWarningKey = key;
      return this.speak(warningMsg, urgent || !sameWarning, activeLang, true);
    }
    this.lastVoiceStatus = 'COOLDOWN_SKIPPED';
    return false;
  }

  /**
   * Resets warning cooldown tracking when posture returns to good form without
   * chopping off an already-playing corrective voice instruction mid-sentence.
   */
  clearWarningOnCorrect() {
    if (this.lastWarningKey) {
      this.lastWarningKey = '';
    }
  }

  speakPositionReady(lang = this.currentLang) {
    const activeLang = lang || this.currentLang || 'en';
    return this.speak(translate(activeLang, 'position_ready'), true, activeLang, false);
  }

  speakWorkoutStart(workoutName, lang = this.currentLang) {
    const activeLang = lang || this.currentLang || 'en';
    const localizedEx = workoutName ? getLocalizedExerciseName(workoutName, activeLang) : '';
    const text = localizedEx
      ? `${translate(activeLang, 'start_your_workout')} ${translate(activeLang, 'exercise_started_tpl', { exercise: localizedEx })}`
      : translate(activeLang, 'start_your_workout');
    return this.speak(text, true, activeLang, false);
  }

  speakExerciseEnd(workoutName, lang = this.currentLang) {
    const activeLang = lang || this.currentLang || 'en';
    const localizedEx = getLocalizedExerciseName(workoutName || 'Workout', activeLang);
    return this.speak(translate(activeLang, 'exercise_ended_tpl', { exercise: localizedEx }), true, activeLang, false);
  }

  speakMotivation(lang = this.currentLang, key = 'correct_form_msg') {
    const activeLang = lang || this.currentLang || 'en';
    return this.speak(translate(activeLang, key), false, activeLang, false);
  }

  speakRestStart(seconds = 30, lang = this.currentLang) {
    const activeLang = lang || this.currentLang || 'en';
    return this.speak(translate(activeLang, 'rest_timer_start', { seconds }), true, activeLang, false);
  }

  speakRest10s(lang = this.currentLang) {
    const activeLang = lang || this.currentLang || 'en';
    return this.speak(translate(activeLang, 'rest_timer_10s'), true, activeLang, false);
  }

  speakRestComplete(lang = this.currentLang) {
    const activeLang = lang || this.currentLang || 'en';
    return this.speak(translate(activeLang, 'rest_timer_complete'), true, activeLang, false);
  }

  speakWorkoutPause(lang = this.currentLang) {
    const activeLang = lang || this.currentLang || 'en';
    return this.speak(translate(activeLang, 'workout_paused'), true, activeLang, false);
  }

  speakWorkoutResume(lang = this.currentLang) {
    const activeLang = lang || this.currentLang || 'en';
    return this.speak(translate(activeLang, 'workout_resumed'), true, activeLang, false);
  }

  speakWorkoutComplete(lang = this.currentLang) {
    const activeLang = lang || this.currentLang || 'en';
    return this.speak(translate(activeLang, 'workout_completed'), true, activeLang, false);
  }

  toggleVoice(enabled) {
    this.isEnabled = enabled;
    if (!enabled) {
      this._deferredUntilVoices = null;
      this._queue = [];
      this._activePriority = null;
      this._activeEvent = null;
      this._activeUtterance = null;
      this._activeToken += 1;
      this._clearTimers();
      if (this.synth) {
        this.synth.cancel();
      }
      this.isSpeakingWarning = false;
    }
  }
}

export const voiceCoach = new VoiceCoach();
