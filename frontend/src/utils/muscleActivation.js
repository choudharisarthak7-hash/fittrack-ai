/** Educational muscle-role metadata, not EMG or hypertrophy prediction. */
const MULTI_PRIMARY = {
  'Squat': ['quads', 'glutes'],
  'Barbell Squat': ['quads', 'glutes'],
  'Romanian Deadlift': ['hamstrings', 'glutes'],
  'Glute Bridge': ['glutes'],
  'Lunge': ['quads', 'glutes'],
  'Reverse Lunge': ['quads', 'glutes'],
};

export function getMuscleActivation(spec) {
  if (!spec?.supported) return { primary: [], secondary: [] };
  const muscles = [...new Set((spec.highlightMuscles || []).map(m => String(m).trim()).filter(Boolean))];
  const requested = MULTI_PRIMARY[spec.id];
  const primary = requested ? muscles.filter(m => requested.includes(m)) : muscles.slice(0, 1);
  if (!primary.length && muscles.length) primary.push(muscles[0]);
  return { primary, secondary: muscles.filter(m => !primary.includes(m)) };
}
