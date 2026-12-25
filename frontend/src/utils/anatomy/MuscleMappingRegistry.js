/**
 * MuscleMappingRegistry — Central anatomical muscle mapping & ID registry
 * backed directly by human-muscle-rig (BodyParts3D CC BY 4.0) 261-structure catalog.
 *
 * Uses exact individual muscle IDs with explicit left/right separation (_r / _l)
 * and semantic training group expansion.
 *
 * Terminology note: Highlights represent illustrative biomechanical muscle involvement
 * (primary movers vs secondary/supporting muscles), NOT measured EMG activation.
 */

export const MUSCLE_COLORS = Object.freeze({
  primary: '#FF3038',      // Bright red (primary target muscles)
  secondary: '#B83F46',    // Muted red (secondary / supporting muscles)
  stabilizer: '#8A5A5E',   // Subtle rose-gray (stabilizers)
  inactive: '#989CA3',     // Anatomical neutral gray (matching studio muscle surface)
  bone: '#B6BAC2',         // Cohesive cool neutral gray for bones
  connective: '#B0B4BC',   // Subtle tendon / fascia gray
  shell: '#989CA3',        // Closed featureless head matching muscle surface
});

export const MUSCLE_COLOR_RGB = Object.freeze({
  primary: [255, 48, 56],
  secondary: [184, 63, 70],
  stabilizer: [138, 90, 94],
  inactive: [152, 156, 163],
  bone: [182, 186, 194],
  connective: [176, 180, 188],
  shell: [152, 156, 163],
});

/**
 * Helper to expand a base bilateral muscle name into right & left IDs.
 */
function bilateral(...bases) {
  const ids = [];
  for (const b of bases) {
    if (b.endsWith('_r') || b.endsWith('_l')) {
      ids.push(b);
    } else {
      ids.push(`${b}_r`, `${b}_l`);
    }
  }
  return ids;
}

/**
 * High-level semantic anatomical region aliases mapped to real human-muscle-rig IDs.
 */
export const REGION_TO_STRUCTURE_IDS = Object.freeze({
  biceps: bilateral('biceps_brachii_long', 'biceps_brachii_short', 'brachialis'),
  biceps_long: bilateral('biceps_brachii_long'),
  biceps_short: bilateral('biceps_brachii_short'),
  brachialis: bilateral('brachialis'),
  brachioradialis: bilateral('brachioradialis'),
  coracobrachialis: bilateral('coracobrachialis'),
  triceps: bilateral('triceps_long', 'triceps_lateral', 'triceps_medial', 'anconeus'),
  forearm_flexors: bilateral(
    'pronator_teres',
    'flexor_carpi_radialis',
    'palmaris_longus',
    'flexor_carpi_ulnaris',
    'flexor_digitorum_superficialis',
    'flexor_digitorum_profundus',
    'flexor_pollicis_longus',
  ),
  forearm_extensors: bilateral(
    'brachioradialis',
    'extensor_carpi_radialis_longus',
    'extensor_carpi_radialis_brevis',
    'extensor_digitorum',
    'extensor_carpi_ulnaris',
  ),
  shoulders: bilateral('deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior'),
  deltoid_anterior: bilateral('deltoid_anterior'),
  deltoid_lateral: bilateral('deltoid_lateral'),
  deltoid_posterior: bilateral('deltoid_posterior'),
  rotator_cuff: bilateral('supraspinatus', 'infraspinatus', 'teres_minor', 'subscapularis'),
  chest: bilateral(
    'pectoralis_major_clavicular',
    'pectoralis_major_sternocostal',
    'pectoralis_major_abdominal',
  ),
  chest_upper: bilateral('pectoralis_major_clavicular'),
  chest_lower: bilateral('pectoralis_major_abdominal', 'pectoralis_major_sternocostal'),
  serratus: bilateral('serratus_anterior'),
  lats: bilateral('latissimus_dorsi'),
  upper_back: bilateral('rhomboids', 'teres_major', 'trapezius_middle'),
  traps: bilateral('trapezius_upper', 'trapezius_middle', 'trapezius_lower'),
  traps_upper: bilateral('trapezius_upper'),
  lower_back: bilateral('erector_spinae', 'deep_spinal_muscles'),
  abs: bilateral('rectus_abdominis'),
  obliques: bilateral('external_oblique', 'internal_oblique'),
  deep_core: bilateral('transversus_abdominis', 'quadratus_lumborum'),
  core: bilateral('rectus_abdominis', 'external_oblique', 'internal_oblique', 'transversus_abdominis'),
  glutes: bilateral('gluteus_maximus', 'gluteus_medius', 'gluteus_minimus'),
  glute_max: bilateral('gluteus_maximus'),
  glute_med: bilateral('gluteus_medius', 'gluteus_minimus'),
  hip_flexors: bilateral('iliacus', 'psoas_major', 'sartorius', 'tensor_fasciae_latae'),
  quads: bilateral('rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius'),
  hamstrings: bilateral('biceps_femoris_long', 'biceps_femoris_short', 'semitendinosus', 'semimembranosus'),
  adductors: bilateral('adductor_magnus', 'adductor_longus', 'adductor_brevis', 'gracilis', 'pectineus'),
  adductor_magnus: bilateral('adductor_magnus'),
  calves: bilateral('gastrocnemius_medial', 'gastrocnemius_lateral', 'soleus'),
  shins: bilateral('tibialis_anterior'),
});

/**
 * Friendly display names for summary badges / UI legends.
 */
export const REGION_LABELS = Object.freeze({
  biceps: 'Biceps Brachii & Brachialis',
  brachioradialis: 'Brachioradialis',
  triceps: 'Triceps Brachii',
  forearm_flexors: 'Forearm Flexors',
  forearm_extensors: 'Forearm Extensors',
  shoulders: 'Deltoids',
  deltoid_anterior: 'Anterior Deltoids',
  deltoid_lateral: 'Lateral Deltoids',
  deltoid_posterior: 'Posterior Deltoids',
  rotator_cuff: 'Rotator Cuff',
  chest: 'Pectoralis Major',
  chest_upper: 'Upper Pectorals',
  chest_lower: 'Lower Pectorals',
  serratus: 'Serratus Anterior',
  lats: 'Latissimus Dorsi',
  upper_back: 'Rhomboids & Mid Back',
  traps: 'Trapezius',
  traps_upper: 'Upper Trapezius',
  lower_back: 'Erector Spinae',
  abs: 'Rectus Abdominis',
  obliques: 'Obliques',
  deep_core: 'Transversus Abdominis',
  core: 'Abdominals & Core',
  glutes: 'Gluteus Maximus & Medius',
  glute_max: 'Gluteus Maximus',
  glute_med: 'Gluteus Medius',
  hip_flexors: 'Hip Flexors',
  quads: 'Quadriceps',
  hamstrings: 'Hamstrings',
  adductors: 'Adductors',
  adductor_magnus: 'Adductor Magnus',
  calves: 'Calves (Gastrocnemius & Soleus)',
  shins: 'Tibialis Anterior',
});

/**
 * Complete biomechanically-informed muscle activation mapping for ALL 37 exercises.
 * Every structure ID maps 1:1 to human-muscle-rig (BodyParts3D) structures.
 */
export const EXERCISE_MUSCLE_MAPPINGS = Object.freeze({
  'Bicep Curl': {
    primary: bilateral('biceps_brachii_long', 'biceps_brachii_short', 'brachialis'),
    secondary: bilateral('brachioradialis', 'pronator_teres'),
    stabilizers: bilateral(
      'deltoid_anterior',
      'flexor_carpi_radialis',
      'flexor_carpi_ulnaris',
      'flexor_digitorum_superficialis',
      'rectus_abdominis',
      'erector_spinae',
    ),
    primaryLabels: ['Biceps Brachii (Long & Short Heads)', 'Brachialis'],
    secondaryLabels: ['Brachioradialis', 'Forearm Flexors'],
    stabilizerLabels: ['Anterior Deltoids', 'Wrist Flexors', 'Rectus Abdominis', 'Erector Spinae'],
    movementPattern: 'Elbow Flexion (Isolation)',
  },

  'Hammer Curl': {
    primary: bilateral('brachialis', 'brachioradialis', 'biceps_brachii_long'),
    secondary: bilateral('biceps_brachii_short', 'extensor_carpi_radialis_longus'),
    stabilizers: bilateral(
      'deltoid_anterior',
      'flexor_carpi_radialis',
      'flexor_carpi_ulnaris',
      'rectus_abdominis',
      'erector_spinae',
    ),
    primaryLabels: ['Brachialis', 'Brachioradialis', 'Biceps Brachii (Long Head)'],
    secondaryLabels: ['Biceps Brachii (Short Head)', 'Radial Wrist Extensors'],
    stabilizerLabels: ['Anterior Deltoids', 'Wrist Stabilizers', 'Core'],
    movementPattern: 'Neutral-Grip Elbow Flexion',
  },

  'Barbell Squat': {
    primary: bilateral(
      'rectus_femoris',
      'vastus_lateralis',
      'vastus_medialis',
      'vastus_intermedius',
      'gluteus_maximus',
    ),
    secondary: bilateral(
      'adductor_magnus',
      'gluteus_medius',
      'biceps_femoris_long',
      'semitendinosus',
      'semimembranosus',
    ),
    stabilizers: bilateral(
      'erector_spinae',
      'deep_spinal_muscles',
      'rectus_abdominis',
      'external_oblique',
      'transversus_abdominis',
      'gastrocnemius_medial',
      'gastrocnemius_lateral',
      'soleus',
      'tibialis_anterior',
      'trapezius_upper',
    ),
    primaryLabels: ['Quadriceps', 'Gluteus Maximus'],
    secondaryLabels: ['Adductor Magnus', 'Gluteus Medius', 'Hamstrings'],
    stabilizerLabels: ['Erector Spinae', 'Abdominals', 'Calves', 'Tibialis Anterior', 'Upper Trapezius'],
    movementPattern: 'Bilateral Knee & Hip Flexion/Extension (Compound)',
  },

  'Squat': {
    primary: bilateral(
      'rectus_femoris',
      'vastus_lateralis',
      'vastus_medialis',
      'vastus_intermedius',
      'gluteus_maximus',
    ),
    secondary: bilateral(
      'adductor_magnus',
      'gluteus_medius',
      'biceps_femoris_long',
      'semitendinosus',
      'semimembranosus',
    ),
    stabilizers: bilateral(
      'erector_spinae',
      'rectus_abdominis',
      'transversus_abdominis',
      'gastrocnemius_medial',
      'gastrocnemius_lateral',
      'soleus',
      'tibialis_anterior',
    ),
    primaryLabels: ['Quadriceps', 'Gluteus Maximus'],
    secondaryLabels: ['Adductor Magnus', 'Gluteus Medius', 'Hamstrings'],
    stabilizerLabels: ['Erector Spinae', 'Abdominals', 'Calves', 'Tibialis Anterior'],
    movementPattern: 'Bilateral Knee & Hip Flexion/Extension (Compound)',
  },

  'Push-up': {
    primary: bilateral('pectoralis_major_clavicular', 'pectoralis_major_sternocostal', 'pectoralis_major_abdominal'),
    secondary: bilateral('triceps_long', 'triceps_lateral', 'triceps_medial', 'deltoid_anterior', 'serratus_anterior'),
    stabilizers: bilateral('rectus_abdominis', 'external_oblique', 'transversus_abdominis', 'erector_spinae', 'gluteus_maximus'),
    primaryLabels: ['Pectoralis Major'],
    secondaryLabels: ['Triceps Brachii', 'Anterior Deltoids', 'Serratus Anterior'],
    stabilizerLabels: ['Core', 'Erector Spinae', 'Gluteus Maximus'],
    movementPattern: 'Horizontal Push (Closed Chain)',
  },

  'Incline Push-up': {
    primary: bilateral('pectoralis_major_sternocostal', 'pectoralis_major_abdominal'),
    secondary: bilateral('pectoralis_major_clavicular', 'triceps_long', 'triceps_lateral', 'triceps_medial', 'deltoid_anterior'),
    stabilizers: bilateral('serratus_anterior', 'rectus_abdominis', 'external_oblique'),
    primaryLabels: ['Mid & Lower Pectorals'],
    secondaryLabels: ['Upper Pectorals', 'Triceps', 'Anterior Deltoids'],
    stabilizerLabels: ['Serratus Anterior', 'Core'],
    movementPattern: 'Elevated Horizontal Push',
  },

  'Wall Push-up': {
    primary: bilateral('pectoralis_major_sternocostal', 'pectoralis_major_clavicular'),
    secondary: bilateral('triceps_long', 'triceps_lateral', 'deltoid_anterior', 'serratus_anterior'),
    stabilizers: bilateral('rectus_abdominis', 'erector_spinae'),
    primaryLabels: ['Pectoralis Major'],
    secondaryLabels: ['Triceps', 'Anterior Deltoids', 'Serratus Anterior'],
    stabilizerLabels: ['Core', 'Erector Spinae'],
    movementPattern: 'Incline Wall Horizontal Push',
  },

  'Dumbbell Bench Press': {
    primary: bilateral('pectoralis_major_sternocostal', 'pectoralis_major_clavicular', 'pectoralis_major_abdominal'),
    secondary: bilateral('deltoid_anterior', 'triceps_long', 'triceps_lateral', 'triceps_medial'),
    stabilizers: bilateral('serratus_anterior', 'coracobrachialis', 'supraspinatus', 'infraspinatus', 'rectus_abdominis'),
    primaryLabels: ['Pectoralis Major'],
    secondaryLabels: ['Anterior Deltoids', 'Triceps Brachii'],
    stabilizerLabels: ['Serratus Anterior', 'Rotator Cuff', 'Core'],
    movementPattern: 'Supine Horizontal Press',
  },

  'Dumbbell Row': {
    primary: bilateral('latissimus_dorsi', 'rhomboids', 'trapezius_middle'),
    secondary: bilateral('deltoid_posterior', 'teres_major', 'biceps_brachii_long', 'biceps_brachii_short', 'brachialis'),
    stabilizers: bilateral('erector_spinae', 'trapezius_lower', 'brachioradialis', 'rectus_abdominis', 'gluteus_maximus'),
    primaryLabels: ['Latissimus Dorsi', 'Rhomboids', 'Middle Trapezius'],
    secondaryLabels: ['Posterior Deltoids', 'Teres Major', 'Biceps & Brachialis'],
    stabilizerLabels: ['Erector Spinae', 'Lower Trapezius', 'Forearms', 'Glutes'],
    movementPattern: 'Bent-Over Horizontal Pull',
  },

  'Shoulder Press': {
    primary: bilateral('deltoid_anterior', 'deltoid_lateral'),
    secondary: bilateral('triceps_long', 'triceps_lateral', 'triceps_medial', 'pectoralis_major_clavicular', 'trapezius_upper'),
    stabilizers: bilateral('serratus_anterior', 'trapezius_lower', 'rectus_abdominis', 'erector_spinae', 'supraspinatus'),
    primaryLabels: ['Anterior Deltoids', 'Lateral Deltoids'],
    secondaryLabels: ['Triceps Brachii', 'Upper Pectorals', 'Upper Trapezius'],
    stabilizerLabels: ['Serratus Anterior', 'Core', 'Erector Spinae', 'Rotator Cuff'],
    movementPattern: 'Vertical Overhead Push',
  },

  'Lateral Raise': {
    primary: bilateral('deltoid_lateral'),
    secondary: bilateral('deltoid_anterior', 'supraspinatus', 'trapezius_upper'),
    stabilizers: bilateral('trapezius_middle', 'rectus_abdominis', 'erector_spinae', 'extensor_carpi_radialis_longus'),
    primaryLabels: ['Lateral Deltoids'],
    secondaryLabels: ['Anterior Deltoids', 'Supraspinatus', 'Upper Trapezius'],
    stabilizerLabels: ['Mid Trapezius', 'Core', 'Forearms'],
    movementPattern: 'Shoulder Abduction (Isolation)',
  },

  'Front Raise': {
    primary: bilateral('deltoid_anterior'),
    secondary: bilateral('pectoralis_major_clavicular', 'deltoid_lateral', 'serratus_anterior'),
    stabilizers: bilateral('trapezius_upper', 'rectus_abdominis', 'erector_spinae'),
    primaryLabels: ['Anterior Deltoids'],
    secondaryLabels: ['Upper Pectorals', 'Lateral Deltoids', 'Serratus Anterior'],
    stabilizerLabels: ['Upper Trapezius', 'Core', 'Erector Spinae'],
    movementPattern: 'Shoulder Flexion (Isolation)',
  },

  'Tricep Extension': {
    primary: bilateral('triceps_long', 'triceps_lateral', 'triceps_medial'),
    secondary: bilateral('anconeus'),
    stabilizers: bilateral('deltoid_anterior', 'rectus_abdominis', 'erector_spinae', 'flexor_carpi_radialis'),
    primaryLabels: ['Triceps Brachii (Long, Lateral & Medial Heads)'],
    secondaryLabels: ['Anconeus'],
    stabilizerLabels: ['Anterior Deltoids', 'Core', 'Wrist Stabilizers'],
    movementPattern: 'Overhead Elbow Extension',
  },

  'Tricep Dip': {
    primary: bilateral('triceps_long', 'triceps_lateral', 'triceps_medial', 'anconeus'),
    secondary: bilateral('deltoid_anterior', 'pectoralis_major_abdominal', 'pectoralis_major_sternocostal'),
    stabilizers: bilateral('trapezius_lower', 'serratus_anterior', 'rectus_abdominis'),
    primaryLabels: ['Triceps Brachii'],
    secondaryLabels: ['Anterior Deltoids', 'Lower Pectorals'],
    stabilizerLabels: ['Lower Trapezius', 'Serratus Anterior', 'Core'],
    movementPattern: 'Closed-Chain Vertical Dip Push',
  },

  'Arm Circles': {
    primary: bilateral('deltoid_anterior', 'deltoid_lateral', 'deltoid_posterior'),
    secondary: bilateral('supraspinatus', 'infraspinatus', 'trapezius_upper'),
    stabilizers: bilateral('serratus_anterior', 'rectus_abdominis'),
    primaryLabels: ['Deltoids (Anterior, Lateral & Posterior)'],
    secondaryLabels: ['Rotator Cuff', 'Upper Trapezius'],
    stabilizerLabels: ['Serratus Anterior', 'Core'],
    movementPattern: 'Circumduction Shoulder Mobility',
  },

  'Shoulder Warm-up': {
    primary: bilateral('deltoid_anterior', 'deltoid_lateral', 'supraspinatus', 'infraspinatus'),
    secondary: bilateral('trapezius_upper', 'trapezius_middle', 'serratus_anterior'),
    stabilizers: bilateral('erector_spinae', 'rectus_abdominis'),
    primaryLabels: ['Deltoids', 'Rotator Cuff'],
    secondaryLabels: ['Trapezius', 'Serratus Anterior'],
    stabilizerLabels: ['Erector Spinae', 'Core'],
    movementPattern: 'Overhead Scapular Mobility',
  },

  'Lunge': {
    primary: bilateral('rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius', 'gluteus_maximus'),
    secondary: bilateral('gluteus_medius', 'biceps_femoris_long', 'semitendinosus', 'semimembranosus', 'adductor_magnus'),
    stabilizers: bilateral('gastrocnemius_medial', 'gastrocnemius_lateral', 'soleus', 'rectus_abdominis', 'external_oblique', 'erector_spinae'),
    primaryLabels: ['Quadriceps', 'Gluteus Maximus'],
    secondaryLabels: ['Gluteus Medius', 'Hamstrings', 'Adductor Magnus'],
    stabilizerLabels: ['Calves', 'Core', 'Erector Spinae'],
    movementPattern: 'Split-Stance Forward Lunge',
  },

  'Reverse Lunge': {
    primary: bilateral('gluteus_maximus', 'rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius'),
    secondary: bilateral('gluteus_medius', 'biceps_femoris_long', 'semitendinosus', 'semimembranosus', 'adductor_magnus'),
    stabilizers: bilateral('soleus', 'gastrocnemius_medial', 'rectus_abdominis', 'erector_spinae'),
    primaryLabels: ['Gluteus Maximus', 'Quadriceps'],
    secondaryLabels: ['Gluteus Medius', 'Hamstrings', 'Adductor Magnus'],
    stabilizerLabels: ['Calves', 'Core', 'Erector Spinae'],
    movementPattern: 'Split-Stance Reverse Lunge',
  },

  'Romanian Deadlift': {
    primary: bilateral('biceps_femoris_long', 'biceps_femoris_short', 'semitendinosus', 'semimembranosus', 'gluteus_maximus'),
    secondary: bilateral('erector_spinae', 'deep_spinal_muscles', 'adductor_magnus'),
    stabilizers: bilateral('latissimus_dorsi', 'trapezius_upper', 'trapezius_middle', 'flexor_digitorum_superficialis', 'rectus_abdominis'),
    primaryLabels: ['Hamstrings', 'Gluteus Maximus'],
    secondaryLabels: ['Erector Spinae', 'Adductor Magnus'],
    stabilizerLabels: ['Latissimus Dorsi', 'Trapezius', 'Forearms', 'Core'],
    movementPattern: 'Hip Hinge (Posterior Chain)',
  },

  'Calf Raise': {
    primary: bilateral('gastrocnemius_medial', 'gastrocnemius_lateral', 'soleus'),
    secondary: bilateral('tibialis_posterior', 'fibularis_longus', 'fibularis_brevis'),
    stabilizers: bilateral('tibialis_anterior', 'rectus_abdominis', 'gluteus_medius'),
    primaryLabels: ['Gastrocnemius', 'Soleus'],
    secondaryLabels: ['Deep Calf & Peroneals'],
    stabilizerLabels: ['Tibialis Anterior', 'Core', 'Gluteus Medius'],
    movementPattern: 'Ankle Plantarflexion',
  },

  'Glute Bridge': {
    primary: bilateral('gluteus_maximus'),
    secondary: bilateral('biceps_femoris_long', 'semitendinosus', 'semimembranosus', 'gluteus_medius', 'adductor_magnus'),
    stabilizers: bilateral('erector_spinae', 'rectus_abdominis', 'transversus_abdominis'),
    primaryLabels: ['Gluteus Maximus'],
    secondaryLabels: ['Hamstrings', 'Gluteus Medius', 'Adductor Magnus'],
    stabilizerLabels: ['Erector Spinae', 'Core'],
    movementPattern: 'Supine Hip Extension',
  },

  'Wall Sit': {
    primary: bilateral('rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius'),
    secondary: bilateral('gluteus_maximus', 'gluteus_medius', 'soleus'),
    stabilizers: bilateral('rectus_abdominis', 'erector_spinae', 'tibialis_anterior'),
    primaryLabels: ['Quadriceps'],
    secondaryLabels: ['Glutes', 'Soleus'],
    stabilizerLabels: ['Core', 'Erector Spinae', 'Tibialis Anterior'],
    movementPattern: 'Isometric Wall Squat Hold',
  },

  'Step-up': {
    primary: bilateral('rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius', 'gluteus_maximus'),
    secondary: bilateral('gluteus_medius', 'biceps_femoris_long', 'semitendinosus', 'gastrocnemius_medial', 'soleus'),
    stabilizers: bilateral('rectus_abdominis', 'external_oblique', 'erector_spinae'),
    primaryLabels: ['Quadriceps', 'Gluteus Maximus'],
    secondaryLabels: ['Gluteus Medius', 'Hamstrings', 'Calves'],
    stabilizerLabels: ['Core', 'Erector Spinae'],
    movementPattern: 'Unilateral Vertical Step-Up',
  },

  'Plank': {
    primary: bilateral('rectus_abdominis', 'transversus_abdominis', 'external_oblique', 'internal_oblique'),
    secondary: bilateral('deltoid_anterior', 'serratus_anterior', 'gluteus_maximus', 'rectus_femoris'),
    stabilizers: bilateral('erector_spinae', 'triceps_long', 'vastus_lateralis', 'vastus_medialis'),
    primaryLabels: ['Rectus Abdominis', 'Transversus Abdominis', 'Obliques'],
    secondaryLabels: ['Anterior Deltoids', 'Serratus Anterior', 'Glutes'],
    stabilizerLabels: ['Erector Spinae', 'Triceps', 'Quadriceps'],
    movementPattern: 'Isometric Anti-Extension Core Hold',
  },

  'Crunch': {
    primary: bilateral('rectus_abdominis'),
    secondary: bilateral('external_oblique', 'internal_oblique'),
    stabilizers: bilateral('transversus_abdominis', 'iliacus', 'psoas_major'),
    primaryLabels: ['Rectus Abdominis'],
    secondaryLabels: ['External & Internal Obliques'],
    stabilizerLabels: ['Transversus Abdominis', 'Hip Flexors'],
    movementPattern: 'Supine Spinal Flexion',
  },

  'Sit-up': {
    primary: bilateral('rectus_abdominis', 'iliacus', 'psoas_major'),
    secondary: bilateral('external_oblique', 'internal_oblique', 'rectus_femoris'),
    stabilizers: bilateral('transversus_abdominis', 'sternocleidomastoid'),
    primaryLabels: ['Rectus Abdominis', 'Hip Flexors'],
    secondaryLabels: ['Obliques', 'Rectus Femoris'],
    stabilizerLabels: ['Transversus Abdominis', 'Neck Flexors'],
    movementPattern: 'Full Trunk & Hip Flexion',
  },

  'Bicycle Crunch': {
    primary: bilateral('external_oblique', 'internal_oblique', 'rectus_abdominis'),
    secondary: bilateral('iliacus', 'psoas_major', 'rectus_femoris'),
    stabilizers: bilateral('transversus_abdominis', 'tensor_fasciae_latae'),
    primaryLabels: ['Obliques', 'Rectus Abdominis'],
    secondaryLabels: ['Hip Flexors', 'Rectus Femoris'],
    stabilizerLabels: ['Transversus Abdominis'],
    movementPattern: 'Alternating Rotational Core Flexion',
  },

  'Leg Raise': {
    primary: bilateral('rectus_abdominis', 'iliacus', 'psoas_major'),
    secondary: bilateral('rectus_femoris', 'external_oblique', 'internal_oblique', 'tensor_fasciae_latae'),
    stabilizers: bilateral('transversus_abdominis', 'vastus_lateralis', 'vastus_medialis'),
    primaryLabels: ['Rectus Abdominis (Lower Focus)', 'Hip Flexors'],
    secondaryLabels: ['Rectus Femoris', 'Obliques'],
    stabilizerLabels: ['Transversus Abdominis', 'Quadriceps'],
    movementPattern: 'Supine Hip Flexion',
  },

  'Mountain Climber': {
    primary: bilateral('rectus_abdominis', 'iliacus', 'psoas_major', 'external_oblique'),
    secondary: bilateral('deltoid_anterior', 'rectus_femoris', 'serratus_anterior'),
    stabilizers: bilateral('triceps_long', 'triceps_lateral', 'gluteus_maximus', 'gastrocnemius_medial'),
    primaryLabels: ['Rectus Abdominis', 'Hip Flexors', 'Obliques'],
    secondaryLabels: ['Anterior Deltoids', 'Quadriceps', 'Serratus Anterior'],
    stabilizerLabels: ['Triceps', 'Glutes', 'Calves'],
    movementPattern: 'Dynamic Plank Knee Drive',
  },

  'Russian Twist': {
    primary: bilateral('external_oblique', 'internal_oblique'),
    secondary: bilateral('rectus_abdominis', 'transversus_abdominis'),
    stabilizers: bilateral('iliacus', 'psoas_major', 'erector_spinae', 'deltoid_anterior'),
    primaryLabels: ['External & Internal Obliques'],
    secondaryLabels: ['Rectus Abdominis', 'Transversus Abdominis'],
    stabilizerLabels: ['Hip Flexors', 'Erector Spinae', 'Anterior Deltoids'],
    movementPattern: 'Seated Thoracic Rotation',
  },

  'Jumping Jack': {
    primary: bilateral('deltoid_lateral', 'gluteus_medius', 'gluteus_minimus', 'gastrocnemius_medial', 'gastrocnemius_lateral', 'soleus'),
    secondary: bilateral('adductor_longus', 'adductor_magnus', 'rectus_femoris', 'vastus_lateralis', 'trapezius_upper', 'latissimus_dorsi'),
    stabilizers: bilateral('rectus_abdominis', 'external_oblique', 'erector_spinae'),
    primaryLabels: ['Lateral Deltoids', 'Hip Abductors', 'Calves'],
    secondaryLabels: ['Adductors', 'Quadriceps', 'Upper Trapezius', 'Lats'],
    stabilizerLabels: ['Core', 'Erector Spinae'],
    movementPattern: 'Full-Body Plyometric Abduction/Adduction',
  },

  'High Knees': {
    primary: bilateral('iliacus', 'psoas_major', 'rectus_femoris', 'gastrocnemius_medial', 'gastrocnemius_lateral'),
    secondary: bilateral('rectus_abdominis', 'vastus_lateralis', 'vastus_medialis', 'soleus', 'gluteus_maximus'),
    stabilizers: bilateral('external_oblique', 'deltoid_anterior', 'erector_spinae'),
    primaryLabels: ['Hip Flexors', 'Rectus Femoris', 'Calves'],
    secondaryLabels: ['Rectus Abdominis', 'Quadriceps', 'Glutes'],
    stabilizerLabels: ['Obliques', 'Anterior Deltoids', 'Erector Spinae'],
    movementPattern: 'Alternating Dynamic Knee Drive',
  },

  'Marching in Place': {
    primary: bilateral('iliacus', 'psoas_major', 'rectus_femoris'),
    secondary: bilateral('gluteus_medius', 'gastrocnemius_medial', 'soleus', 'rectus_abdominis'),
    stabilizers: bilateral('erector_spinae', 'deltoid_anterior'),
    primaryLabels: ['Hip Flexors', 'Rectus Femoris'],
    secondaryLabels: ['Gluteus Medius', 'Calves', 'Core'],
    stabilizerLabels: ['Erector Spinae', 'Anterior Deltoids'],
    movementPattern: 'Low-Impact Alternating Step',
  },

  'Burpee': {
    primary: bilateral(
      'pectoralis_major_sternocostal',
      'rectus_femoris',
      'vastus_lateralis',
      'vastus_medialis',
      'gluteus_maximus',
    ),
    secondary: bilateral(
      'deltoid_anterior',
      'triceps_long',
      'triceps_lateral',
      'gastrocnemius_medial',
      'gastrocnemius_lateral',
      'soleus',
    ),
    stabilizers: bilateral('rectus_abdominis', 'external_oblique', 'erector_spinae'),
    primaryLabels: ['Pectoralis Major', 'Quadriceps', 'Gluteus Maximus'],
    secondaryLabels: ['Anterior Deltoids', 'Triceps', 'Calves'],
    stabilizerLabels: ['Core', 'Erector Spinae'],
    movementPattern: 'Full-Body Squat-Plank-Jump Sequence',
  },

  'Bird Dog': {
    primary: bilateral('erector_spinae', 'deep_spinal_muscles', 'gluteus_maximus'),
    secondary: bilateral('deltoid_anterior', 'deltoid_posterior', 'rectus_abdominis', 'transversus_abdominis', 'biceps_femoris_long'),
    stabilizers: bilateral('trapezius_middle', 'trapezius_lower', 'external_oblique', 'gluteus_medius'),
    primaryLabels: ['Erector Spinae', 'Deep Spinal Muscles', 'Gluteus Maximus'],
    secondaryLabels: ['Deltoids', 'Core', 'Hamstrings'],
    stabilizerLabels: ['Mid/Lower Trapezius', 'Obliques', 'Gluteus Medius'],
    movementPattern: 'Quadruped Contralateral Stability',
  },

  'Cat-Cow Stretch': {
    primary: bilateral('erector_spinae', 'deep_spinal_muscles', 'rectus_abdominis'),
    secondary: bilateral('transversus_abdominis', 'trapezius_middle', 'serratus_anterior'),
    stabilizers: bilateral('deltoid_anterior', 'gluteus_maximus'),
    primaryLabels: ['Erector Spinae', 'Rectus Abdominis'],
    secondaryLabels: ['Transversus Abdominis', 'Mid Trapezius', 'Serratus Anterior'],
    stabilizerLabels: ['Anterior Deltoids', 'Glutes'],
    movementPattern: 'Spinal Flexion & Extension Mobility',
  },

  'Hamstring Stretch': {
    primary: bilateral('biceps_femoris_long', 'biceps_femoris_short', 'semitendinosus', 'semimembranosus'),
    secondary: bilateral('gastrocnemius_medial', 'gastrocnemius_lateral', 'gluteus_maximus'),
    stabilizers: bilateral('erector_spinae', 'rectus_abdominis'),
    primaryLabels: ['Hamstrings'],
    secondaryLabels: ['Gastrocnemius', 'Gluteus Maximus'],
    stabilizerLabels: ['Erector Spinae', 'Core'],
    movementPattern: 'Hinged Posterior-Chain Mobility',
  },
});

export const ALL_MAPPED_ANATOMY_EXERCISES = Object.keys(EXERCISE_MUSCLE_MAPPINGS);

/**
 * Side classification helper for any structure ID.
 */
export function getStructureSide(structureId) {
  if (typeof structureId !== 'string') return 'midline';
  if (structureId.endsWith('_r')) return 'right';
  if (structureId.endsWith('_l')) return 'left';
  return 'midline';
}

/**
 * Returns the opposite anatomical twin ID (e.g., biceps_brachii_long_r -> biceps_brachii_long_l).
 */
export function getMirrorStructureId(structureId) {
  if (typeof structureId !== 'string') return structureId;
  if (structureId.endsWith('_r')) return `${structureId.slice(0, -2)}_l`;
  if (structureId.endsWith('_l')) return `${structureId.slice(0, -2)}_r`;
  return structureId;
}

/**
 * Filters a list of structure IDs by anatomical side ('both' | 'right' | 'left').
 */
export function filterStructuresBySide(ids = [], side = 'both') {
  if (side === 'right') return ids.filter((id) => id.endsWith('_r'));
  if (side === 'left') return ids.filter((id) => id.endsWith('_l'));
  return [...ids];
}

/**
 * Expands structure IDs with their fascia/surface proxies when viewing normal outer surface
 * (e.g., erector_spinae_r -> thoracolumbar_fascia_r so lower back highlights accurately).
 */
export function expandWithSurfaceProxies(ids = [], meta = null, includeSurface = true) {
  if (!includeSurface || !meta?.structures) return [...new Set(ids)];
  const byId = new Map(meta.structures.map((s) => [s.id, s]));
  const expanded = new Set(ids);
  for (const id of ids) {
    const s = byId.get(id);
    if (s?.surface && Array.isArray(s.surface)) {
      for (const surfId of s.surface) expanded.add(surfId);
    }
  }
  return Array.from(expanded);
}

/**
 * Resolves the full anatomical muscle activation profile for an exercise ID.
 * Never fabricates highlights for unmapped exercises.
 */
export function getExerciseMuscleActivation(exerciseId, meta = null) {
  const mapping = EXERCISE_MUSCLE_MAPPINGS[exerciseId];
  if (!mapping) {
    return {
      supported: false,
      primaryIds: [],
      secondaryIds: [],
      stabilizerIds: [],
      primaryLabels: [],
      secondaryLabels: [],
      stabilizerLabels: [],
      movementPattern: null,
    };
  }

  let primaryIds = [...new Set(mapping.primary)];
  let secondaryIds = [...new Set(mapping.secondary.filter((id) => !primaryIds.includes(id)))];
  let stabilizerIds = [...new Set(mapping.stabilizers.filter((id) => !primaryIds.includes(id) && !secondaryIds.includes(id)))];

  if (meta?.structures) {
    const valid = new Set(meta.structures.map((s) => s.id));
    primaryIds = primaryIds.filter((id) => valid.has(id));
    secondaryIds = secondaryIds.filter((id) => valid.has(id));
    stabilizerIds = stabilizerIds.filter((id) => valid.has(id));
  }

  return {
    supported: true,
    primaryIds,
    secondaryIds,
    stabilizerIds,
    primaryLabels: mapping.primaryLabels,
    secondaryLabels: mapping.secondaryLabels,
    stabilizerLabels: mapping.stabilizerLabels,
    movementPattern: mapping.movementPattern,
  };
}
