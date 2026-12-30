/**
 * Centralized Single-Source-of-Truth Workout Event Manager
 * Guarantees: ONE confirmed repetition = ONE unique event = ONE synchronized
 * visual counter update + ONE priority-ordered voice/audio response.
 */

export const VOICE_PRIORITY = {
  CRITICAL_SAFETY: 1,
  INCORRECT_FORM: 2,
  REP_COUNT: 3,
  ENCOURAGEMENT: 4,
};

export class WorkoutEventManager {
  constructor() {
    this.exerciseName = 'Squat';
    this.language = 'en';
    this.correctReps = 0;
    this.incorrectReps = 0;
    this.incompleteReps = 0;
    this.sequence = 0;
    this.lastTimestamp = 0;
    this.events = [];
    this.listeners = new Set();
    this._recentSignatures = new Map();
  }

  _nextTimestamp() {
    const raw =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    const monotonic = raw > this.lastTimestamp ? raw : this.lastTimestamp + 0.01;
    this.lastTimestamp = monotonic;
    return monotonic;
  }

  _nextEventId(prefix = 'evt') {
    this.sequence += 1;
    return `${prefix}-${this.sequence}-${Math.round(this._nextTimestamp() * 100)}`;
  }

  getSnapshot() {
    return {
      exerciseName: this.exerciseName,
      language: this.language,
      correctReps: this.correctReps,
      incorrectReps: this.incorrectReps,
      incompleteReps: this.incompleteReps,
      sequence: this.sequence,
      lastEvent: this.events[this.events.length - 1] || null,
    };
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _emit(event) {
    this.events.push(event);
    if (this.events.length > 60) {
      this.events.shift();
    }
    const snapshot = this.getSnapshot();
    this.listeners.forEach((cb) => {
      try {
        cb(event, snapshot);
      } catch (_) {}
    });
    return { event, snapshot };
  }

  resetSession(exerciseName = this.exerciseName, language = this.language) {
    this.exerciseName = exerciseName || 'Squat';
    this.language = language || 'en';
    this.correctReps = 0;
    this.incorrectReps = 0;
    this.incompleteReps = 0;
    this.events = [];
    this._recentSignatures.clear();
  }

  setLanguage(language) {
    this.language = language || 'en';
  }

  /**
   * Commits a confirmed repetition outcome from analyzePose() synchronously.
   * Visual counters and voice playback both consume the exact returned event.
   */
  commitRepetition(analysis, { language = this.language, warningMsg = '', instructionMsg = '', targetReps = 12, frameTimestampMs = null } = {}) {
    if (!analysis || !analysis.repCompleted) return null;
    if (analysis === this._lastCommittedAnalysis) return null;
    if (typeof frameTimestampMs === 'number' && frameTimestampMs === this._lastCommittedFrameMs) {
      return null;
    }

    const activeLang = language || this.language || 'en';
    const exerciseName = analysis.exercise || this.exerciseName;
    const isCorrect = analysis.repOutcome === 'CORRECT' || Boolean(analysis.repValid);
    const isIncomplete = !isCorrect && analysis.repOutcome === 'INCOMPLETE';
    const now = this._nextTimestamp();

    // Prevent duplicate event generation for same frame outcome within 80ms
    const sig = `${exerciseName}|${analysis.repOutcome || (isCorrect ? 'CORRECT' : 'INCORRECT')}|${analysis.warning || 'none'}|${this.correctReps}|${this.incorrectReps}`;
    const lastSigTime = this._recentSignatures.get(sig);
    if (lastSigTime !== undefined && now - lastSigTime < 80) {
      return null;
    }
    this._recentSignatures.set(sig, now);
    this._lastCommittedAnalysis = analysis;
    this._lastCommittedFrameMs = typeof frameTimestampMs === 'number' ? frameTimestampMs : null;

    if (isCorrect) {
      this.correctReps += 1;
      const event = {
        eventId: this._nextEventId('rep_ok'),
        sequence: this.sequence,
        type: 'REP_CORRECT',
        priority: VOICE_PRIORITY.REP_COUNT,
        exerciseName,
        repNumber: this.correctReps,
        status: 'CORRECT',
        errorType: null,
        instruction: instructionMsg || '',
        timestamp: now,
        language: activeLang,
      };
      const emitted = this._emit(event);

      // Optional milestone encouragement queued separately at lower priority (Priority 4)
      let encouragementEvent = null;
      if (
        (targetReps > 2 && this.correctReps === Math.floor(targetReps / 2)) ||
        (targetReps > 2 && this.correctReps === targetReps - 1)
      ) {
        encouragementEvent = this._emit({
          eventId: this._nextEventId('enc'),
          sequence: this.sequence,
          type: 'ENCOURAGEMENT',
          priority: VOICE_PRIORITY.ENCOURAGEMENT,
          exerciseName,
          repNumber: this.correctReps,
          milestone: this.correctReps === targetReps - 1 ? 'almost_done' : 'halfway',
          status: 'ENCOURAGEMENT',
          errorType: null,
          instruction: '',
          timestamp: this._nextTimestamp(),
          language: activeLang,
        }).event;
      }

      return { ...emitted, encouragementEvent };
    }

    // Incorrect or Incomplete repetition: never increments correctReps
    if (isIncomplete) {
      this.incompleteReps += 1;
    }
    this.incorrectReps += 1;
    const errorType = analysis.warning || (isIncomplete ? 'warn_full_rom' : 'wrong_posture');
    const correctionText = warningMsg || instructionMsg || errorType;

    const event = {
      eventId: this._nextEventId(isIncomplete ? 'rep_inc' : 'rep_bad'),
      sequence: this.sequence,
      type: isIncomplete ? 'REP_INCOMPLETE' : 'REP_INCORRECT',
      priority: VOICE_PRIORITY.INCORRECT_FORM,
      exerciseName,
      repNumber: this.incorrectReps,
      correctReps: this.correctReps,
      incorrectReps: this.incorrectReps,
      incompleteReps: this.incompleteReps,
      status: isIncomplete ? 'INCOMPLETE' : 'INCORRECT',
      errorType,
      instruction: correctionText,
      timestamp: now,
      language: activeLang,
    };
    return this._emit(event);
  }

  emitFormWarning({ exerciseName = this.exerciseName, errorType, instruction, language = this.language, critical = false }) {
    if (!errorType || !instruction) return null;
    const now = this._nextTimestamp();
    const priority = critical ? VOICE_PRIORITY.CRITICAL_SAFETY : VOICE_PRIORITY.INCORRECT_FORM;
    const event = {
      eventId: this._nextEventId(critical ? 'crit' : 'warn'),
      sequence: this.sequence,
      type: critical ? 'CRITICAL_SAFETY' : 'FORM_WARNING',
      priority,
      exerciseName,
      repNumber: null,
      status: 'WARNING',
      errorType,
      instruction,
      timestamp: now,
      language: language || this.language || 'en',
    };
    return this._emit(event);
  }
}

export function createWorkoutEventManager() {
  return new WorkoutEventManager();
}
