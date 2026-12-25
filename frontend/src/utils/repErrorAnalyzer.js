/**
 * Rep Replay Error Analyzer
 * Strictly reuses existing FitTrack AI poseAnalyzer validation outputs,
 * recorded frame confidences, and localized posture explanations.
 * Never fabricates errors: marks low-confidence or interrupted reps as UNCERTAIN.
 */

const FAULT_CATALOG = {
  // Push-up
  warn_pushup_hips: {
    title: 'Hips Dropping / Lower-Back Sag',
    explanation: 'Hip angle dropped below plank alignment during the push-up movement.',
    correction: 'Keep your back straight by bracing your abs and glutes throughout the rep.',
  },
  warn_pushup_hips_high: {
    title: 'Hips Piked Too High',
    explanation: 'Hips rose above the straight shoulder-to-ankle plank line.',
    correction: 'Lower your hips into a neutral straight line from head to heels.',
  },
  warn_pushup_elbow_flare: {
    title: 'Incorrect Elbow Movement (Flare)',
    explanation: 'Elbows flared excessively outward instead of tracking near 45 degrees.',
    correction: 'Tuck your elbows closer (~45 degrees) to your torso as you lower.',
  },
  warn_pushup_depth: {
    title: 'Insufficient Push-up Depth',
    explanation: 'Chest did not lower close enough to achieve sufficient elbow flexion.',
    correction: 'Lower your chest further until your elbows reach ~90 degrees.',
  },
  // Squat
  warn_squat_valgus: {
    title: 'Incorrect Knee Alignment (Inward Collapse)',
    explanation: 'Knees collapsed inward relative to hip and ankle width during the squat.',
    correction: 'Push your knees outward in line with your toes throughout the squat.',
  },
  warn_squat_lean: {
    title: 'Excessive Forward Torso Lean',
    explanation: 'Torso leaned excessively forward beyond safe hip-hinge balance.',
    correction: 'Keep your chest proud and maintain an upright back angle.',
  },
  warn_knee_toe: {
    title: 'Knees Shifting Excessively Forward',
    explanation: 'Knees traveled well ahead of ankles before hips sat back.',
    correction: 'Sit your hips backward as you descend so weight stays balanced over mid-foot.',
  },
  warn_heels_lifting: {
    title: 'Heels Lifting Off Floor',
    explanation: 'Heels rose upward during the bottom of the squat.',
    correction: 'Keep both heels flat and planted firmly on the floor.',
  },
  // Bicep / Curl / Press / Lunge / General
  warn_bicep_swing: {
    title: 'Arm / Body Swinging',
    explanation: 'Torso or upper arm swung excessively instead of isolating the bicep.',
    correction: 'Keep your elbows pinned to your sides and avoid swinging your torso.',
  },
  warn_bicep_elbow: {
    title: 'Excessive Elbow Movement',
    explanation: 'Elbows drifted forward or outward during the curl.',
    correction: 'Stabilize your upper arms vertically beside your ribcage.',
  },
  warn_bicep_lean: {
    title: 'Back Leaning Backward',
    explanation: 'Torso leaned backward to heave the weight upward.',
    correction: 'Stand tall with your core braced while curling.',
  },
  warn_press_arch: {
    title: 'Excessive Back Arch',
    explanation: 'Lower back arched backward while pressing overhead.',
    correction: 'Brace your abs and keep your ribs tucked down while pressing overhead.',
  },
  warn_press_uneven: {
    title: 'Uneven Arm Movement',
    explanation: 'Left and right wrists/elbows pressed asymmetrically.',
    correction: 'Press both arms upward evenly to the same lockout height.',
  },
  warn_lunge_lean: {
    title: 'Forward Torso Lean in Lunge',
    explanation: 'Upper body collapsed forward during the split stance descent.',
    correction: 'Keep your torso upright and shoulders stacked over your hips.',
  },
  warn_lunge_depth: {
    title: 'Insufficient Lunge Depth',
    explanation: 'Front and back knees did not bend deeply enough into the split stance.',
    correction: 'Lower your back knee further toward the floor until knees approach 90 degrees.',
  },
  // ROM / Tempo / Generic
  warn_full_rom: {
    title: 'Incomplete Range of Motion',
    explanation: 'Repetition reversed early before reaching the required target depth/flexion.',
    correction: 'Complete the full range of motion before returning to the start position.',
  },
  warn_complete_movement: {
    title: 'Incomplete Return Lockout',
    explanation: 'Repetition did not return completely to the starting lockout position.',
    correction: 'Finish the movement all the way back to full starting extension.',
  },
  warn_too_fast: {
    title: 'Ballistic / Uncontrolled Speed',
    explanation: 'Repetition was performed too quickly to control alignment safely.',
    correction: 'Slow down the lowering and lifting phases for controlled form.',
  },
  warn_hold_start: {
    title: 'Unstable Hold / Early Drop',
    explanation: 'Target posture hold broke before the required interval completed.',
    correction: 'Maintain steady alignment throughout the hold duration.',
  },
  wrong_posture: {
    title: 'Form Alignment Violation',
    explanation: 'Posture alignment deviated from exercise requirements during this repetition.',
    correction: 'Reset your stance, brace your core, and repeat with controlled alignment.',
  },
  low_tracking_confidence: {
    title: 'Uncertain Classification (Low Visibility)',
    explanation: 'Camera landmarks were partially occluded, poorly lit, or temporarily interrupted during this repetition.',
    correction: 'Keep your entire body visible in good lighting and avoid obstructing key joints.',
  },
};

export function describeRepFault(errorType) {
  if (!errorType) return null;
  if (FAULT_CATALOG[errorType]) {
    return FAULT_CATALOG[errorType];
  }
  const readable = String(errorType)
    .replace(/^warn_/, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    title: readable,
    explanation: `Validation flagged posture rule "${readable}" during this repetition.`,
    correction: 'Review the recorded skeleton and correct alignment before your next rep.',
  };
}

/**
 * Summarizes recorded joint angles and primary ROM from frame timeline.
 */
export function summarizeRepMetrics(repFrames = []) {
  if (!repFrames.length) {
    return {
      jointAnglesSummary: {},
      movementRange: { min_angle: 0, max_angle: 0, rom: 0 },
      avgConfidence: 0,
    };
  }

  const keys = ['main', 'elbow', 'knee', 'hip', 'shoulder', 'trunkLean'];
  const minMap = {};
  const maxMap = {};
  let confSum = 0;
  let confCount = 0;

  for (const frame of repFrames) {
    if (typeof frame.confidence === 'number' && frame.confidence > 0) {
      confSum += frame.confidence;
      confCount += 1;
    }
    const angles = frame.angles || {};
    for (const k of keys) {
      const val = angles[k];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        minMap[k] = minMap[k] === undefined ? val : Math.min(minMap[k], val);
        maxMap[k] = maxMap[k] === undefined ? val : Math.max(maxMap[k], val);
      }
    }
  }

  const jointAnglesSummary = {};
  for (const k of keys) {
    if (minMap[k] !== undefined) {
      jointAnglesSummary[`min_${k}`] = Math.round(minMap[k]);
      jointAnglesSummary[`max_${k}`] = Math.round(maxMap[k]);
    }
  }

  const minMain = minMap.main !== undefined ? Math.round(minMap.main) : 0;
  const maxMain = maxMap.main !== undefined ? Math.round(maxMap.main) : 0;

  return {
    jointAnglesSummary,
    movementRange: {
      min_angle: minMain,
      max_angle: maxMain,
      rom: Math.max(0, maxMain - minMain),
    },
    avgConfidence: confCount > 0 ? Math.round((confSum / confCount) * 10) / 10 : 0,
  };
}

/**
 * Classifies a completed or interrupted repetition using existing poseAnalyzer results
 * and observed frame confidence. Marks ambiguous/occluded attempts as UNCERTAIN instead
 * of inventing posture errors.
 */
export function classifyRepForReplay(analysis, repFrames = [], options = {}) {
  const interrupted = Boolean(options.interrupted);
  const { jointAnglesSummary, movementRange, avgConfidence } = summarizeRepMetrics(repFrames);

  const totalFrames = repFrames.length;
  const lowConfFrames = repFrames.filter(
    (f) => !f.landmarks || f.landmarks.length < 29 || (typeof f.confidence === 'number' && f.confidence < 58)
  ).length;
  const lowConfRatio = totalFrames > 0 ? lowConfFrames / totalFrames : 0;

  // Locate earliest frame where an active fault occurred (if any)
  let errorFrame = null;
  for (const f of repFrames) {
    if (f.warning && f.warning !== 'correct_form' && f.warning !== 'please_stand_in_frame') {
      errorFrame = f;
      break;
    }
  }

  const rawErrors =
    (analysis?.repErrors && analysis.repErrors.length > 0 ? analysis.repErrors : null) ||
    (analysis?.warning ? [analysis.warning] : null) ||
    (errorFrame?.warning ? [errorFrame.warning] : []);

  const primaryError = rawErrors[0] || null;
  const hasExplicitFault = Boolean(analysis && !analysis.repValid && primaryError);

  // Rule: mark UNCERTAIN when tracking/lighting/visibility prevents confident classification
  // and no clear valid completion occurred (or camera access was interrupted mid-rep).
  const isTrackingUncertain =
    interrupted ||
    (!analysis?.repValid &&
      ((totalFrames > 0 && lowConfRatio >= 0.4) ||
        (avgConfidence > 0 && avgConfidence < 58)));

  if (isTrackingUncertain) {
    const info = describeRepFault('low_tracking_confidence');
    return {
      status: 'UNCERTAIN',
      error_type: interrupted ? 'camera_interrupted' : 'low_tracking_confidence',
      error_phase: errorFrame?.phase || analysis?.phase || 'TRACKING_UNAVAILABLE',
      error_timestamp_ms: errorFrame?.t_ms ?? null,
      explanation: interrupted
        ? 'Camera tracking was interrupted mid-repetition before completion could be confirmed.'
        : info.explanation,
      correction_instruction: info.correction,
      joint_angles_summary: jointAnglesSummary,
      movement_range: movementRange,
      avg_confidence: avgConfidence,
    };
  }

  if (analysis?.repValid || analysis?.repOutcome === 'CORRECT') {
    return {
      status: 'VALID',
      error_type: null,
      error_phase: null,
      error_timestamp_ms: null,
      explanation: `Complete repetition with valid range of motion (${movementRange.rom}°).`,
      correction_instruction: 'Maintain this controlled form and steady tempo.',
      joint_angles_summary: jointAnglesSummary,
      movement_range: movementRange,
      avg_confidence: avgConfidence,
    };
  }

  const errKey =
    primaryError ||
    (analysis?.repOutcome === 'INCOMPLETE' ? 'warn_full_rom' : 'wrong_posture');
  const faultInfo = describeRepFault(errKey);

  return {
    status: hasExplicitFault || analysis?.repCompleted ? 'INVALID' : 'UNCERTAIN',
    error_type: errKey,
    error_phase: errorFrame?.phase || analysis?.phase || 'ECCENTRIC_PHASE',
    error_timestamp_ms: errorFrame?.t_ms ?? (repFrames[Math.floor(totalFrames / 2)]?.t_ms ?? null),
    explanation: faultInfo.explanation,
    correction_instruction: faultInfo.correction,
    joint_angles_summary: jointAnglesSummary,
    movement_range: movementRange,
    avg_confidence: avgConfidence,
  };
}
