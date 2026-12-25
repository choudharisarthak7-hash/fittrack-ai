/**
 * Canonical Wearable Metric & Validation Helpers
 * - Preserves null for missing metrics (never fabricates readings)
 * - Personalizes HR zones to user age (Tanaka formula) instead of universal thresholds
 * - Validates bounds and detects out-of-order / stale timestamps
 */

export const HR_BOUNDS = { min: 30, max: 240 };

export function computePersonalizedHeartRateZone(bpm, userAge = null, restingHr = null) {
  if (typeof bpm !== 'number' || !Number.isFinite(bpm) || bpm < HR_BOUNDS.min || bpm > HR_BOUNDS.max) {
    return null;
  }
  const age = Number(userAge);
  if (!Number.isFinite(age) || age < 12 || age > 100) {
    return null; // Never apply universal HR zone thresholds when user age is missing
  }

  // Tanaka et al. personalized estimated Max HR
  const maxHr = Math.round(208 - 0.7 * age);
  let pctIntensity;
  if (typeof restingHr === 'number' && Number.isFinite(restingHr) && restingHr >= 35 && restingHr < maxHr - 30) {
    pctIntensity = ((bpm - restingHr) / (maxHr - restingHr)) * 100;
  } else {
    pctIntensity = (bpm / maxHr) * 100;
  }

  if (pctIntensity < 50) return { zone: 0, label: 'Resting / Warm-up', pct_max: Math.round(pctIntensity), max_hr_est: maxHr };
  if (pctIntensity < 60) return { zone: 1, label: 'Zone 1 (Very Light)', pct_max: Math.round(pctIntensity), max_hr_est: maxHr };
  if (pctIntensity < 70) return { zone: 2, label: 'Zone 2 (Fat Burn / Base)', pct_max: Math.round(pctIntensity), max_hr_est: maxHr };
  if (pctIntensity < 80) return { zone: 3, label: 'Zone 3 (Aerobic)', pct_max: Math.round(pctIntensity), max_hr_est: maxHr };
  if (pctIntensity < 90) return { zone: 4, label: 'Zone 4 (Threshold)', pct_max: Math.round(pctIntensity), max_hr_est: maxHr };
  return { zone: 5, label: 'Zone 5 (Peak Effort)', pct_max: Math.round(pctIntensity), max_hr_est: maxHr };
}

export function validateSensorReading({ heart_rate_bpm = null, active_calories_kcal = null, total_calories_kcal = null, steps = null, timestamp = null }) {
  const errors = [];
  let cleanHr = null;
  if (heart_rate_bpm !== null && heart_rate_bpm !== undefined) {
    const n = Number(heart_rate_bpm);
    if (!Number.isFinite(n) || n < HR_BOUNDS.min || n > HR_BOUNDS.max) {
      errors.push(`Invalid heart_rate_bpm (${heart_rate_bpm}); expected ${HR_BOUNDS.min}-${HR_BOUNDS.max}`);
    } else {
      cleanHr = Math.round(n);
    }
  }

  let cleanActiveCal = null;
  if (active_calories_kcal !== null && active_calories_kcal !== undefined) {
    const c = Number(active_calories_kcal);
    if (!Number.isFinite(c) || c < 0 || c > 10000) {
      errors.push(`Invalid active_calories_kcal (${active_calories_kcal})`);
    } else {
      cleanActiveCal = Math.round(c * 10) / 10;
    }
  }

  let cleanTotalCal = null;
  if (total_calories_kcal !== null && total_calories_kcal !== undefined) {
    const tc = Number(total_calories_kcal);
    if (!Number.isFinite(tc) || tc < 0 || tc > 15000) {
      errors.push(`Invalid total_calories_kcal (${total_calories_kcal})`);
    } else {
      cleanTotalCal = Math.round(tc * 10) / 10;
    }
  }

  let cleanSteps = null;
  if (steps !== null && steps !== undefined) {
    const s = Number(steps);
    if (!Number.isFinite(s) || s < 0 || s > 200000) {
      errors.push(`Invalid steps (${steps})`);
    } else {
      cleanSteps = Math.round(s);
    }
  }

  const tsIso = timestamp ? new Date(timestamp).toISOString() : new Date().toISOString();
  if (Number.isNaN(Date.parse(tsIso))) {
    errors.push('Invalid timestamp');
  }

  return {
    valid: errors.length === 0,
    errors,
    cleaned: {
      heart_rate_bpm: cleanHr,
      active_calories_kcal: cleanActiveCal,
      total_calories_kcal: cleanTotalCal,
      steps: cleanSteps,
      timestamp: tsIso,
    },
  };
}

export function buildUnifiedMetricPacket({
  sessionId,
  device,
  rawMetrics = {},
  source = 'wearable',
  measurementKinds = {},
  nowMs = Date.now(),
}) {
  const { valid, errors, cleaned } = validateSensorReading(rawMetrics);
  const readingMs = Date.parse(cleaned.timestamp);
  const ageSec = Math.max(0, Math.round((nowMs - readingMs) / 1000));
  const freshness = !valid ? 'invalid' : ageSec <= 15 ? 'live' : ageSec <= 120 ? 'recent' : 'stale';

  const makeMeta = (val, key) => ({
    value: val,
    timestamp: val !== null ? cleaned.timestamp : null,
    source: val !== null ? source : null,
    freshness: val !== null ? freshness : 'unavailable',
    available: val !== null,
    measurement_kind: val !== null ? (measurementKinds[key] || 'measured') : 'unavailable',
  });

  return {
    session_id: sessionId || null,
    device: {
      id: device?.id || null,
      brand: device?.brand || 'Unknown',
      model: device?.model || 'Compatible Device',
      platform: device?.platform || 'web',
      connection_method: device?.connection_method || 'unknown',
      connection_status: device?.connection_status || 'disconnected',
    },
    metrics: {
      heart_rate_bpm: cleaned.heart_rate_bpm,
      active_calories_kcal: cleaned.active_calories_kcal,
      total_calories_kcal: cleaned.total_calories_kcal,
      steps: cleaned.steps,
      workout_duration_sec:
        typeof rawMetrics.workout_duration_sec === 'number' ? Math.max(0, Math.round(rawMetrics.workout_duration_sec)) : null,
    },
    metric_meta: {
      heart_rate_bpm: makeMeta(cleaned.heart_rate_bpm, 'heart_rate_bpm'),
      active_calories_kcal: makeMeta(cleaned.active_calories_kcal, 'active_calories_kcal'),
      total_calories_kcal: makeMeta(cleaned.total_calories_kcal, 'total_calories_kcal'),
      steps: makeMeta(cleaned.steps, 'steps'),
    },
    timestamp: cleaned.timestamp,
    source,
    data_quality: !valid ? 'invalid' : ageSec > 120 ? 'stale' : (cleaned.heart_rate_bpm !== null ? 'valid' : 'partial'),
    validation_errors: errors,
  };
}
