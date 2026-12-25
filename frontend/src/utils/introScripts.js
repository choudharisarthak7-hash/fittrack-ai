/**
 * FitTrack AI - Multilingual AI Presenter Introduction Script & Master Audio Timeline Controller
 * Covers 10 structured chapters in English (en-IN), Hindi (hi-IN), and Marathi (mr-IN),
 * phoneme/viseme syllable lip-sync, Mute/Unmute, Pause/Resume/Replay/Stop, and zero-rerender
 * high-frequency frame telemetry.
 */
import { voiceCoach } from './voiceCoach.js';

export const INTRO_LANG_CODES = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
};

function buildSentenceCues(text, cueSpecs) {
  const len = Math.max(1, text.length);
  const raw = cueSpecs.map((spec) => {
    let start = spec.defaultStart;
    let end = spec.defaultEnd;
    if (spec.match) {
      const idx = text.toLowerCase().indexOf(spec.match.toLowerCase());
      if (idx >= 0) {
        start = Math.max(0, idx / len);
        end = Math.min(0.98, Math.max(start + 0.06, (idx + spec.match.length) / len));
      }
    }
    return {
      pose: spec.pose,
      smile: spec.smile ?? 0.2,
      brow: spec.brow ?? 0.1,
      startRatio: Number(start.toFixed(3)),
      endRatio: Number(end.toFixed(3)),
    };
  });

  // Sort by startRatio and prevent cue windows from overlapping the next phrase
  raw.sort((a, b) => a.startRatio - b.startRatio);
  for (let i = 0; i < raw.length - 1; i += 1) {
    if (raw[i].endRatio >= raw[i + 1].startRatio) {
      raw[i].endRatio = Number(Math.max(raw[i].startRatio + 0.04, raw[i + 1].startRatio - 0.01).toFixed(3));
    }
  }
  return raw;
}

/**
 * Compute viseme mouth aperture & corner width for a character at the live speech cursor.
 */
export function getVisemeForChar(ch) {
  if (!ch || /[\s.,!?;:।\-–—]/.test(ch)) {
    return { openness: 0.06, width: 1.0 };
  }
  if (/[pbmfvपफबभमव]/i.test(ch)) {
    return { openness: 0.12, width: 0.94 };
  }
  if (/[aoअआऑओऔाोौ]/i.test(ch)) {
    return { openness: 0.88, width: 0.96 };
  }
  if (/[eiuइईउऊएऐिीुूेै]/i.test(ch)) {
    return { openness: 0.54, width: 1.12 };
  }
  return { openness: 0.44, width: 1.02 };
}

/**
 * Given a sentence, active word start charIndex, and normalized intra-word phase [0..1],
 * steps smoothly across the exact characters/syllables of the word so mouth opens & closes naturally.
 */
export function sampleWordViseme(text, anchorCharIndex, intraWordProgress = 0.5) {
  if (!text || text.length === 0) return { openness: 0.06, width: 1.0 };
  const idx = Math.max(0, Math.min(text.length - 1, anchorCharIndex));

  // Find word bounds around anchorCharIndex
  let start = idx;
  while (start > 0 && !/[\s.,!?;:।]/.test(text[start - 1])) start -= 1;
  let end = idx;
  while (end < text.length - 1 && !/[\s.,!?;:।]/.test(text[end + 1])) end += 1;

  const wordLen = Math.max(1, end - start + 1);
  const subIdx = start + Math.min(wordLen - 1, Math.floor(Math.max(0, Math.min(0.999, intraWordProgress)) * wordLen));
  const baseViseme = getVisemeForChar(text[subIdx]);

  // Subtle syllable modulation inside word so multi-syllable words open and close cleanly
  const syllableEnv = 0.72 + 0.28 * Math.sin(intraWordProgress * Math.PI);
  return {
    openness: Number(Math.max(0.06, Math.min(0.95, baseViseme.openness * syllableEnv)).toFixed(3)),
    width: baseViseme.width,
  };
}

const RAW_SCRIPTS = {
  en: [
    {
      id: 'greeting',
      badge: 'Greeting',
      text: 'Hello everyone! I am Coach Aarav, welcoming you to FitTrack AI.',
      approxDurationMs: 4400,
      cueSpecs: [
        { pose: 'raise_one_hand_greet', smile: 0.85, brow: 0.65, match: 'Hello everyone!', defaultStart: 0.0, defaultEnd: 0.46 },
        { pose: 'welcome_open_hands', smile: 0.65, brow: 0.35, match: 'welcoming you to FitTrack AI', defaultStart: 0.48, defaultEnd: 0.96 },
      ],
    },
    {
      id: 'intro_fittrack',
      badge: 'FitTrack AI Overview',
      text: 'FitTrack AI is your intelligent AI-powered fitness trainer and daily health companion.',
      approxDurationMs: 5200,
      cueSpecs: [
        { pose: 'welcome_open_hands', smile: 0.45, brow: 0.25, match: 'FitTrack AI is your intelligent', defaultStart: 0.04, defaultEnd: 0.56 },
        { pose: 'reassuring_nod', smile: 0.4, brow: 0.2, match: 'daily health companion', defaultStart: 0.58, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'four_goals',
      badge: '4 Fitness Categories',
      text: 'Choose from four dedicated programs: Weight Gain, Weight Loss, Muscle Building, and General Fitness.',
      approxDurationMs: 6200,
      cueSpecs: [
        { pose: 'explain_left', smile: 0.3, brow: 0.2, match: 'Weight Gain', defaultStart: 0.28, defaultEnd: 0.5 },
        { pose: 'explain_right', smile: 0.3, brow: 0.2, match: 'Weight Loss', defaultStart: 0.51, defaultEnd: 0.71 },
        { pose: 'confident_posture', smile: 0.45, brow: 0.25, match: 'Muscle Building, and General Fitness', defaultStart: 0.72, defaultEnd: 0.96 },
      ],
    },
    {
      id: 'workout_plans',
      badge: 'Personalized Workouts',
      text: 'Every category provides personalized workout plans with structured exercises, sets, reps, and weekly schedules.',
      approxDurationMs: 6000,
      cueSpecs: [
        { pose: 'workout_present', smile: 0.35, brow: 0.25, match: 'personalized workout plans', defaultStart: 0.08, defaultEnd: 0.56 },
        { pose: 'balanced_emphasis', smile: 0.3, brow: 0.15, match: 'weekly schedules', defaultStart: 0.58, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'ai_detection',
      badge: 'AI Pose Detection',
      text: 'Train safely with AI-powered exercise detection and instant posture correction directly through your camera.',
      approxDurationMs: 5800,
      cueSpecs: [
        { pose: 'gesture_ai_trainer', smile: 0.35, brow: 0.35, match: 'AI-powered exercise detection', defaultStart: 0.08, defaultEnd: 0.58 },
        { pose: 'confident_posture', smile: 0.3, brow: 0.2, match: 'posture correction', defaultStart: 0.6, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'reps_feedback',
      badge: 'Rep Counting & Feedback',
      text: 'Get accurate repetition counting and real-time form feedback to improve every single workout session.',
      approxDurationMs: 5600,
      cueSpecs: [
        { pose: 'rep_cadence_explain', smile: 0.35, brow: 0.25, match: 'repetition counting', defaultStart: 0.08, defaultEnd: 0.55 },
        { pose: 'reassuring_nod', smile: 0.4, brow: 0.2, match: 'real-time form feedback', defaultStart: 0.56, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'diet_plans',
      badge: 'Personalized Diet Plans',
      text: 'Enjoy personalized diet plans with balanced calorie targets, protein distribution, and vegetarian or non-vegetarian choices.',
      approxDurationMs: 6200,
      cueSpecs: [
        { pose: 'feature_left', smile: 0.35, brow: 0.2, match: 'personalized diet plans', defaultStart: 0.08, defaultEnd: 0.48 },
        { pose: 'feature_right', smile: 0.35, brow: 0.2, match: 'vegetarian or non-vegetarian choices', defaultStart: 0.5, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'voice_assist',
      badge: 'Multilingual Voice',
      text: 'Stay motivated with multilingual voice assistance guiding your workouts in English, Hindi, and Marathi.',
      approxDurationMs: 5400,
      cueSpecs: [
        { pose: 'balanced_emphasis', smile: 0.45, brow: 0.3, match: 'multilingual voice assistance', defaultStart: 0.08, defaultEnd: 0.52 },
        { pose: 'explain_right', smile: 0.45, brow: 0.25, match: 'English, Hindi, and Marathi', defaultStart: 0.54, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'progress_goals',
      badge: 'Progress & Goals',
      text: 'Monitor your fitness goals, weight trends, workouts, and nutrition milestones in clear progress charts.',
      approxDurationMs: 5600,
      cueSpecs: [
        { pose: 'upward_progress', smile: 0.45, brow: 0.3, match: 'clear progress charts', defaultStart: 0.48, defaultEnd: 0.94 },
        { pose: 'feature_left', smile: 0.35, brow: 0.2, match: 'Monitor your fitness goals', defaultStart: 0.06, defaultEnd: 0.46 },
      ],
    },
    {
      id: 'thank_you',
      badge: 'Thank You',
      text: "Let's start your fitness journey together! Thank you for choosing FitTrack AI.",
      approxDurationMs: 4800,
      cueSpecs: [
        { pose: 'extend_hand_invite', smile: 0.85, brow: 0.45, match: "start your fitness journey together", defaultStart: 0.04, defaultEnd: 0.56 },
        { pose: 'thank_you_close', smile: 0.9, brow: 0.4, match: 'Thank you for choosing FitTrack AI', defaultStart: 0.58, defaultEnd: 0.98 },
      ],
    },
  ],
  hi: [
    {
      id: 'greeting',
      badge: 'अभिवादन',
      text: 'नमस्कार सभी को! मैं कोच आरव हूँ, फिटट्रैक एआई में आपका स्वागत करता हूँ।',
      approxDurationMs: 5200,
      cueSpecs: [
        { pose: 'raise_one_hand_greet', smile: 0.85, brow: 0.65, match: 'नमस्कार सभी को', defaultStart: 0.0, defaultEnd: 0.44 },
        { pose: 'welcome_open_hands', smile: 0.65, brow: 0.35, match: 'स्वागत करता हूँ', defaultStart: 0.46, defaultEnd: 0.96 },
      ],
    },
    {
      id: 'intro_fittrack',
      badge: 'फिटट्रैक एआई परिचय',
      text: 'फिटट्रैक एआई आपका स्मार्ट एआई आधारित फिटनेस ट्रेनर और दैनिक हेल्थ साथी है।',
      approxDurationMs: 5600,
      cueSpecs: [
        { pose: 'welcome_open_hands', smile: 0.45, brow: 0.25, match: 'फिटट्रैक एआई आपका स्मार्ट', defaultStart: 0.04, defaultEnd: 0.56 },
        { pose: 'reassuring_nod', smile: 0.4, brow: 0.2, match: 'दैनिक हेल्थ साथी', defaultStart: 0.58, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'four_goals',
      badge: '4 फिटनेस श्रेणियाँ',
      text: 'चार फिटनेस लक्ष्यों में से चुनें: वेट गेन, वेट लॉस, मसल बिल्डिंग और जनरल फिटनेस।',
      approxDurationMs: 6600,
      cueSpecs: [
        { pose: 'explain_left', smile: 0.3, brow: 0.2, match: 'वेट गेन', defaultStart: 0.28, defaultEnd: 0.5 },
        { pose: 'explain_right', smile: 0.3, brow: 0.2, match: 'वेट लॉस', defaultStart: 0.51, defaultEnd: 0.71 },
        { pose: 'confident_posture', smile: 0.45, brow: 0.25, match: 'मसल बिल्डिंग और जनरल फिटनेस', defaultStart: 0.72, defaultEnd: 0.96 },
      ],
    },
    {
      id: 'workout_plans',
      badge: 'पर्सनलाइज़्ड वर्कआउट',
      text: 'हर श्रेणी के लिए पर्सनलाइज़्ड वर्कआउट प्लान, सेट्स, रेप्स और साप्ताहिक शेड्यूल मिलता है।',
      approxDurationMs: 6400,
      cueSpecs: [
        { pose: 'workout_present', smile: 0.35, brow: 0.25, match: 'पर्सनलाइज़्ड वर्कआउट प्लान', defaultStart: 0.08, defaultEnd: 0.56 },
        { pose: 'balanced_emphasis', smile: 0.3, brow: 0.15, match: 'साप्ताहिक शेड्यूल', defaultStart: 0.58, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'ai_detection',
      badge: 'एआई पॉश्चर सुधार',
      text: 'कैमरे के माध्यम से एआई आधारित एक्सरसाइज़ डिटेक्शन और तुरंत पॉश्चर करेक्शन के साथ सुरक्षित अभ्यास करें।',
      approxDurationMs: 6400,
      cueSpecs: [
        { pose: 'gesture_ai_trainer', smile: 0.35, brow: 0.35, match: 'एक्सरसाइज़ डिटेक्शन', defaultStart: 0.08, defaultEnd: 0.58 },
        { pose: 'confident_posture', smile: 0.3, brow: 0.2, match: 'पॉश्चर करेक्शन', defaultStart: 0.6, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'reps_feedback',
      badge: 'रेप काउंटिंग और फीडबैक',
      text: 'हर वर्कआउट में सटीक रेप काउंटिंग और रीयल-टाइम फीडबैक से अपनी तकनीक बेहतर बनाएं।',
      approxDurationMs: 6200,
      cueSpecs: [
        { pose: 'rep_cadence_explain', smile: 0.35, brow: 0.25, match: 'रेप काउंटिंग', defaultStart: 0.08, defaultEnd: 0.55 },
        { pose: 'reassuring_nod', smile: 0.4, brow: 0.2, match: 'रीयल-टाइम फीडबैक', defaultStart: 0.56, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'diet_plans',
      badge: 'पर्सनलाइज़्ड डाइट प्लान',
      text: 'कैलोरी लक्ष्य, प्रोटीन संतुलन और शाकाहारी व मांसाहारी विकल्पों के साथ व्यक्तिगत डाइट प्लान पाएं।',
      approxDurationMs: 6600,
      cueSpecs: [
        { pose: 'feature_left', smile: 0.35, brow: 0.2, match: 'कैलोरी लक्ष्य', defaultStart: 0.08, defaultEnd: 0.48 },
        { pose: 'feature_right', smile: 0.35, brow: 0.2, match: 'व्यक्तिगत डाइट प्लान', defaultStart: 0.5, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'voice_assist',
      badge: 'बहुभाषी वॉइस सहायता',
      text: 'अंग्रेज़ी, हिंदी और मराठी में स्पष्ट बहुभाषी वॉइस सहायता के साथ हर सत्र में प्रेरित रहें।',
      approxDurationMs: 6000,
      cueSpecs: [
        { pose: 'balanced_emphasis', smile: 0.45, brow: 0.3, match: 'बहुभाषी वॉइस सहायता', defaultStart: 0.08, defaultEnd: 0.52 },
        { pose: 'explain_right', smile: 0.45, brow: 0.25, match: 'अंग्रेज़ी, हिंदी और मराठी', defaultStart: 0.54, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'progress_goals',
      badge: 'प्रोग्रेस और लक्ष्य',
      text: 'आकर्षक प्रोग्रेस चार्ट में अपने फिटनेस लक्ष्य, वज़न, वर्कआउट और पोषण की प्रगति ट्रैक करें।',
      approxDurationMs: 6200,
      cueSpecs: [
        { pose: 'feature_left', smile: 0.35, brow: 0.2, match: 'अपने फिटनेस लक्ष्य', defaultStart: 0.06, defaultEnd: 0.46 },
        { pose: 'upward_progress', smile: 0.45, brow: 0.3, match: 'प्रगति ट्रैक करें', defaultStart: 0.48, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'thank_you',
      badge: 'धन्यवाद',
      text: 'आइए अपनी फिटनेस यात्रा एक साथ शुरू करें! फिटट्रैक एआई चुनने के लिए धन्यवाद।',
      approxDurationMs: 5400,
      cueSpecs: [
        { pose: 'extend_hand_invite', smile: 0.85, brow: 0.45, match: 'फिटनेस यात्रा एक साथ शुरू करें', defaultStart: 0.04, defaultEnd: 0.56 },
        { pose: 'thank_you_close', smile: 0.9, brow: 0.4, match: 'धन्यवाद', defaultStart: 0.58, defaultEnd: 0.98 },
      ],
    },
  ],
  mr: [
    {
      id: 'greeting',
      badge: 'अभिवादन',
      text: 'नमस्कार सर्वांना! मी कोच आरव, फिटट्रॅक एआय मध्ये आपले स्वागत करतो.',
      approxDurationMs: 5300,
      cueSpecs: [
        { pose: 'raise_one_hand_greet', smile: 0.85, brow: 0.65, match: 'नमस्कार सर्वांना', defaultStart: 0.0, defaultEnd: 0.44 },
        { pose: 'welcome_open_hands', smile: 0.65, brow: 0.35, match: 'स्वागत करतो', defaultStart: 0.46, defaultEnd: 0.96 },
      ],
    },
    {
      id: 'intro_fittrack',
      badge: 'फिटट्रॅक एआय ओळख',
      text: 'फिटट्रॅक एआय हा तुमचा स्मार्ट एआय आधारित फिटनेस ट्रेनर आणि आरोग्य सोबती आहे.',
      approxDurationMs: 5700,
      cueSpecs: [
        { pose: 'welcome_open_hands', smile: 0.45, brow: 0.25, match: 'फिटट्रॅक एआय हा तुमचा स्मार्ट', defaultStart: 0.04, defaultEnd: 0.56 },
        { pose: 'reassuring_nod', smile: 0.4, brow: 0.2, match: 'आरोग्य सोबती', defaultStart: 0.58, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'four_goals',
      badge: '४ फिटनेस प्रकार',
      text: 'चार फिटनेस ध्येयांमधून निवडा: वेट गेन, वेट लॉस, मसल बिल्डिंग आणि जनरल फिटनेस.',
      approxDurationMs: 6700,
      cueSpecs: [
        { pose: 'explain_left', smile: 0.3, brow: 0.2, match: 'वेट गेन', defaultStart: 0.28, defaultEnd: 0.5 },
        { pose: 'explain_right', smile: 0.3, brow: 0.2, match: 'वेट लॉस', defaultStart: 0.51, defaultEnd: 0.71 },
        { pose: 'confident_posture', smile: 0.45, brow: 0.25, match: 'मसल बिल्डिंग आणि जनरल फिटनेस', defaultStart: 0.72, defaultEnd: 0.96 },
      ],
    },
    {
      id: 'workout_plans',
      badge: 'वैयक्तिक वर्कआउट प्लॅन',
      text: 'प्रत्येक ध्येयासाठी वैयक्तिक वर्कआउट प्लॅन, सेट्स, रेप्स आणि साप्ताहिक वेळापत्रक मिळते.',
      approxDurationMs: 6500,
      cueSpecs: [
        { pose: 'workout_present', smile: 0.35, brow: 0.25, match: 'वैयक्तिक वर्कआउट प्लॅन', defaultStart: 0.08, defaultEnd: 0.56 },
        { pose: 'balanced_emphasis', smile: 0.3, brow: 0.15, match: 'साप्ताहिक वेळापत्रक', defaultStart: 0.58, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'ai_detection',
      badge: 'एआय पॉश्चर सुधारणा',
      text: 'थेट कॅमेऱ्यातून एआय आधारित एक्सरसाइझ डिटेक्शन आणि त्वरित पॉश्चर सुधारणेसह सुरक्षित व्यायाम करा.',
      approxDurationMs: 6600,
      cueSpecs: [
        { pose: 'gesture_ai_trainer', smile: 0.35, brow: 0.35, match: 'एक्सरसाइझ डिटेक्शन', defaultStart: 0.08, defaultEnd: 0.58 },
        { pose: 'confident_posture', smile: 0.3, brow: 0.2, match: 'पॉश्चर सुधारणेसह', defaultStart: 0.6, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'reps_feedback',
      badge: 'रेप मोजणी आणि फीडबॅक',
      text: 'अचूक रिपिटिशन मोजणी आणि रिअल-टाइम फीडबॅकमुळे तुमचा प्रत्येक व्यायाम प्रभावी होतो.',
      approxDurationMs: 6300,
      cueSpecs: [
        { pose: 'rep_cadence_explain', smile: 0.35, brow: 0.25, match: 'रिपिटिशन मोजणी', defaultStart: 0.08, defaultEnd: 0.55 },
        { pose: 'reassuring_nod', smile: 0.4, brow: 0.2, match: 'रिअल-टाइम फीडबॅकमुळे', defaultStart: 0.56, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'diet_plans',
      badge: 'वैयक्तिक आहार योजना',
      text: 'संतुलित कॅलरी लक्ष्य, प्रोटीन वितरण आणि शाकाहारी व मांसाहारी पर्यायांसह वैयक्तिक डाएट प्लॅन मिळवा.',
      approxDurationMs: 6700,
      cueSpecs: [
        { pose: 'feature_left', smile: 0.35, brow: 0.2, match: 'कॅलरी लक्ष्य', defaultStart: 0.08, defaultEnd: 0.48 },
        { pose: 'feature_right', smile: 0.35, brow: 0.2, match: 'वैयक्तिक डाएट प्लॅन', defaultStart: 0.5, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'voice_assist',
      badge: 'बहुभाषिक व्हॉइस मदत',
      text: 'इंग्रजी, हिंदी आणि मराठी भाषेतील बहुभाषिक व्हॉइस मार्गदर्शनाने प्रत्येक सत्रात उत्साही राहा.',
      approxDurationMs: 6100,
      cueSpecs: [
        { pose: 'balanced_emphasis', smile: 0.45, brow: 0.3, match: 'बहुभाषिक व्हॉइस', defaultStart: 0.08, defaultEnd: 0.52 },
        { pose: 'explain_right', smile: 0.45, brow: 0.25, match: 'इंग्रजी, हिंदी आणि मराठी', defaultStart: 0.54, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'progress_goals',
      badge: 'प्रगती व ध्येये',
      text: 'स्पष्ट प्रगती चार्टमध्ये तुमची फिटनेस ध्येये, वर्कआउट आणि आहाराची प्रगती सहज तपासा.',
      approxDurationMs: 6200,
      cueSpecs: [
        { pose: 'feature_left', smile: 0.35, brow: 0.2, match: 'फिटनेस ध्येये', defaultStart: 0.06, defaultEnd: 0.46 },
        { pose: 'upward_progress', smile: 0.45, brow: 0.3, match: 'प्रगती सहज तपासा', defaultStart: 0.48, defaultEnd: 0.94 },
      ],
    },
    {
      id: 'thank_you',
      badge: 'धन्यवाद',
      text: 'चला तुमचा फिटनेस प्रवास एकत्र सुरू करूया! फिटट्रॅक एआय निवडल्याबद्दल धन्यवाद.',
      approxDurationMs: 5500,
      cueSpecs: [
        { pose: 'extend_hand_invite', smile: 0.85, brow: 0.45, match: 'फिटनेस प्रवास एकत्र सुरू करूया', defaultStart: 0.04, defaultEnd: 0.56 },
        { pose: 'thank_you_close', smile: 0.9, brow: 0.4, match: 'धन्यवाद', defaultStart: 0.58, defaultEnd: 0.98 },
      ],
    },
  ],
};

export const INTRO_SCRIPTS = Object.fromEntries(
  Object.entries(RAW_SCRIPTS).map(([lang, items]) => [
    lang,
    items.map(({ cueSpecs, ...rest }) => ({
      ...rest,
      cues: buildSentenceCues(rest.text, cueSpecs),
    })),
  ])
);

export const INTRO_UI = {
  en: {
    brandName: 'FITTRACK AI',
    brandSubtitle: 'AI Powered Fitness Trainer and Tracker',
    introIndicator: 'AI Introduction',
    welcomeHeading: 'WELCOME TO FITTRACK AI',
    welcomeDescription: 'Your Personal AI-Powered Fitness Trainer and Tracker.',
    getStarted: 'Get Started',
    liveCoachBadge: 'Coach Aarav • 3D AI Trainer',
    featureHighlights: [
      { id: 'assistance', title: 'AI-powered workout assistance', subtitle: 'Guided sessions & live form cues' },
      { id: 'posture', title: 'Real-time exercise posture detection', subtitle: 'MediaPipe joint tracking & rep counting' },
      { id: 'workouts', title: 'Personalized workout plans', subtitle: 'Goal-based routines & weekly schedules' },
      { id: 'diet', title: 'Personalized diet and nutrition', subtitle: 'Balanced calories & macro targets' },
      { id: 'progress', title: 'Fitness progress tracking', subtitle: 'Charts, streaks, XP & body metrics' },
    ],
    languageLabel: 'Presenter Language',
    playIntro: 'Play Introduction',
    pause: 'Pause',
    resume: 'Resume',
    replay: 'Replay',
    mute: 'Mute',
    unmute: 'Unmute',
    skipIntro: 'Skip Introduction',
    startJourney: 'Start Your Fitness Journey',
    speakingLabel: 'Presenter Speaking',
    pausedLabel: 'Paused',
    mutedLabel: 'Muted (Subtitles)',
    readyLabel: 'Ready to Introduce',
    completedLabel: 'Introduction Complete',
    silentCaptionModeLabel: 'Silent Subtitles Mode',
    autoplayBlockedHint: 'Audio autoplay blocked — press Play Introduction to hear Coach Aarav.',
    voiceUnavailableHi: 'Hindi (hi-IN) voice pack is unavailable in this browser. Showing synchronized Hindi subtitles without speaking English.',
    voiceUnavailableMr: 'Marathi (mr-IN) voice pack is unavailable in this browser. Showing synchronized Marathi subtitles without speaking English.',
    voiceFallbackMrToHi: 'Marathi (mr-IN) voice unavailable on this device — speaking Devanagari script with Hindi voice while displaying Marathi subtitles.',
    voiceErrorHint: 'Speech playback encountered an issue. Showing synchronized subtitles cleanly.',
    segmentProgress: 'Chapter',
  },
  hi: {
    brandName: 'FITTRACK AI',
    brandSubtitle: 'एआई संचालित फिटनेस ट्रेनर और ट्रैकर',
    introIndicator: 'एआई परिचय',
    welcomeHeading: 'FITTRACK AI में आपका स्वागत है',
    welcomeDescription: 'आपका व्यक्तिगत एआई-संचालित फिटनेस ट्रेनर और ट्रैकर।',
    getStarted: 'शुरू करें',
    liveCoachBadge: 'कोच आरव • 3D एआई ट्रेनर',
    featureHighlights: [
      { id: 'assistance', title: 'एआई-संचालित वर्कआउट सहायता', subtitle: 'स्मार्ट सत्र और लाइव मार्गदर्शन' },
      { id: 'posture', title: 'रीयल-टाइम पॉश्चर डिटेक्शन', subtitle: 'मीडियापाइप पोज़ विश्लेषण और रेप काउंटिंग' },
      { id: 'workouts', title: 'पर्सनलाइज़्ड वर्कआउट प्लान', subtitle: 'लक्ष्य आधारित रूटीन और साप्ताहिक शेड्यूल' },
      { id: 'diet', title: 'पर्सनलाइज़्ड डाइट और पोषण', subtitle: 'संतुलित कैलोरी और प्रोटीन लक्ष्य' },
      { id: 'progress', title: 'फिटनेस प्रोग्रेस ट्रैकिंग', subtitle: 'चार्ट, स्ट्रीक्स, XP और लक्ष्य निगरानी' },
    ],
    languageLabel: 'प्रेज़ेंटर भाषा',
    playIntro: 'परिचय चलाएं',
    pause: 'रोकें',
    resume: 'जारी रखें',
    replay: 'फिर से चलाएं',
    mute: 'म्यूट',
    unmute: 'अनम्यूट',
    skipIntro: 'परिचय छोड़ें',
    startJourney: 'अपनी फिटनेस यात्रा शुरू करें',
    speakingLabel: 'प्रेज़ेंटर बोल रहे हैं',
    pausedLabel: 'रुका हुआ',
    mutedLabel: 'म्यूट (सबटाइटल)',
    readyLabel: 'परिचय के लिए तैयार',
    completedLabel: 'परिचय पूरा हुआ',
    silentCaptionModeLabel: 'केवल सबटाइटल मोड',
    autoplayBlockedHint: 'ब्राउज़र ने ऑटोप्ले रोक दिया है। आवाज़ सुनने के लिए परिचय चलाएं दबाएं।',
    voiceUnavailableHi: 'इस ब्राउज़र में हिंदी (hi-IN) वॉइस उपलब्ध नहीं है। अंग्रेज़ी बोले बिना केवल हिंदी सबटाइटल दिखाए जा रहे हैं।',
    voiceUnavailableMr: 'इस ब्राउज़र में मराठी (mr-IN) वॉइस उपलब्ध नहीं है। अंग्रेज़ी बोले बिना केवल मराठी सबटाइटल दिखाए जा रहे हैं।',
    voiceFallbackMrToHi: 'मराठी (mr-IN) वॉइस उपलब्ध नहीं है — हिंदी वॉइस के साथ मराठी सबटाइटल चल रहे हैं।',
    voiceErrorHint: 'वॉइस प्लेबैक में समस्या आई। सबटाइटल के साथ परिचय जारी है।',
    segmentProgress: 'अध्याय',
  },
  mr: {
    brandName: 'FITTRACK AI',
    brandSubtitle: 'एआय आधारित फिटनेस ट्रेनर आणि ट्रॅकर',
    introIndicator: 'एआय परिचय',
    welcomeHeading: 'FITTRACK AI मध्ये आपले स्वागत आहे',
    welcomeDescription: 'तुमचा वैयक्तिक एआय-आधारित फिटनेस ट्रेनर आणि ट्रॅकर.',
    getStarted: 'सुरू करा',
    liveCoachBadge: 'कोच आरव • 3D एआय ट्रेनर',
    featureHighlights: [
      { id: 'assistance', title: 'एआय-आधारित वर्कआउट मदत', subtitle: 'स्मार्ट सत्र आणि थेट मार्गदर्शन' },
      { id: 'posture', title: 'रिअल-टाइम पॉश्चर डिटेक्शन', subtitle: 'मीडियापाइप पोझ तपासणी आणि रेप मोजणी' },
      { id: 'workouts', title: 'वैयक्तिक वर्कआउट प्लॅन', subtitle: 'ध्येयानुसार वेळापत्रक आणि व्यायाम' },
      { id: 'diet', title: 'वैयक्तिक आहार आणि पोषण', subtitle: 'संतुलित कॅलरी आणि प्रोटीन नियोजन' },
      { id: 'progress', title: 'फिटनेस प्रगती ट्रॅकिंग', subtitle: 'चार्ट्स, स्ट्रीक्स, XP आणि ध्येय नोंद' },
    ],
    languageLabel: 'सादरीकरण भाषा',
    playIntro: 'परिचय सुरू करा',
    pause: 'थांबवा',
    resume: 'पुढे चालू ठेवा',
    replay: 'पुन्हा सुरू करा',
    mute: 'म्यूट',
    unmute: 'अनम्यूट',
    skipIntro: 'परिचय वगळा',
    startJourney: 'तुमचा फिटनेस प्रवास सुरू करा',
    speakingLabel: 'प्रेझेंटर बोलत आहे',
    pausedLabel: 'थांबवलेले',
    mutedLabel: 'म्यूट (सबटायटल)',
    readyLabel: 'परिचयासाठी सज्ज',
    completedLabel: 'परिचय पूर्ण झाला',
    silentCaptionModeLabel: 'फक्त सबटायटल मोड',
    autoplayBlockedHint: 'ब्राउझरने ऑटोप्ले थांबवले आहे. आवाज ऐकण्यासाठी परिचय सुरू करा वर क्लिक करा.',
    voiceUnavailableHi: 'या ब्राउझरमध्ये हिंदी (hi-IN) व्हॉइस उपलब्ध नाही. इंग्रजी न बोलता सबटायटल्स दाखवले जात आहेत.',
    voiceUnavailableMr: 'या ब्राउझरमध्ये मराठी (mr-IN) व्हॉइस उपलब्ध नाही. इंग्रजी न बोलता फक्त मराठी सबटायटल्स दाखवले जात आहेत.',
    voiceFallbackMrToHi: 'मराठी (mr-IN) व्हॉइस उपलब्ध नाही — हिंदी देवनागरी व्हॉइससह मराठी सबटायटल्स चालू आहेत.',
    voiceErrorHint: 'व्हॉइस प्लेबॅकमध्ये अडचण आली. सबटायटल्ससह परिचय सुरू आहे.',
    segmentProgress: 'भाग',
  },
};

export function getIntroSegments(lang = 'en') {
  return INTRO_SCRIPTS[lang] || INTRO_SCRIPTS.en;
}

export function getIntroUi(lang = 'en') {
  return INTRO_UI[lang] || INTRO_UI.en;
}

export function resolveActiveCue(segment, segmentProgress) {
  const p = Math.max(0, Math.min(1, segmentProgress || 0));
  const cues = segment?.cues || [];
  for (const cue of cues) {
    if (p >= cue.startRatio && p <= cue.endRatio) {
      const span = Math.max(0.05, cue.endRatio - cue.startRatio);
      return {
        pose: cue.pose,
        smile: cue.smile ?? 0.2,
        brow: cue.brow ?? 0.1,
        cueProgress: Math.max(0, Math.min(1, (p - cue.startRatio) / span)),
      };
    }
  }
  return { pose: 'neutral', smile: 0.2, brow: 0.08, cueProgress: 0 };
}

/**
 * Separates discrete UI state changes (`onStateChange` for React) from continuous
 * 30Hz timeline/viseme updates (`onFrameTick` for Canvas ref) to prevent React re-render overhead.
 */
export class IntroSpeechController {
  constructor({
    synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null,
    UtteranceCtor = typeof window !== 'undefined' && 'SpeechSynthesisUtterance' in window
      ? window.SpeechSynthesisUtterance
      : null,
    voiceProvider = voiceCoach,
    minSpokenDurationMs = 450,
    onStateChange = () => {},
    onFrameTick = () => {},
  } = {}) {
    this.synth = synth;
    this.UtteranceCtor = UtteranceCtor;
    this.voiceProvider = voiceProvider;
    this.minSpokenDurationMs = minSpokenDurationMs;
    this.onStateChange = onStateChange;
    this.onFrameTick = onFrameTick;

    this.generation = 0;
    this.clockTimer = null;
    this.captionTimer = null;
    this.autoplayTimer = null;

    this.segmentElapsedMs = 0;
    this.lastTickAt = 0;
    this.lastBoundaryAt = 0;
    this.lastCharIndex = -1;

    this.frameState = {
      segmentProgress: 0,
      activeCuePose: 'neutral',
      activeCueProgress: 0,
      smileIntensity: 0.2,
      browLift: 0.08,
      mouthOpenness: 0,
      mouthWidth: 1.0,
    };

    this.state = {
      status: 'idle', // idle | playing | paused | completed | error
      language: 'en',
      langCode: INTRO_LANG_CODES.en,
      segmentIndex: 0,
      totalSegments: INTRO_SCRIPTS.en.length,
      currentSegment: INTRO_SCRIPTS.en[0],
      activeCuePose: 'neutral',
      activeCueProgress: 0,
      mouthOpenness: 0,
      mouthWidth: 1.0,
      segmentProgress: 0,
      isMuted: false,
      voiceStatus: this._computeVoiceStatus('en'),
      silentCaptionMode: false,
      autoplayBlocked: false,
      error: null,
    };
  }

  _computeVoiceStatus(lang) {
    if (this.voiceProvider && typeof this.voiceProvider.getVoiceStatus === 'function') {
      const status = this.voiceProvider.getVoiceStatus(lang);
      if (lang === 'en' && !status.voice) {
        return { ...status, resolvedLangCode: INTRO_LANG_CODES.en };
      }
      return status;
    }
    return {
      supported: Boolean(this.synth),
      available: Boolean(this.synth),
      exactMatch: false,
      requestedLang: lang,
      resolvedLangCode: INTRO_LANG_CODES[lang] || 'en-IN',
      voice: null,
      fallbackLang: null,
      noticeKey: null,
    };
  }

  refreshVoiceStatus() {
    if (this.voiceProvider && typeof this.voiceProvider.refreshVoices === 'function') {
      this.voiceProvider.refreshVoices();
    }
    this._emit({
      voiceStatus: this._computeVoiceStatus(this.state.language),
    });
  }

  getState() {
    return { ...this.state, ...this.frameState };
  }

  getFrameState() {
    return { ...this.frameState };
  }

  _emitFrame(patch = {}) {
    this.frameState = { ...this.frameState, ...patch };
    this.state.segmentProgress = this.frameState.segmentProgress;
    this.state.activeCuePose = this.frameState.activeCuePose;
    this.state.activeCueProgress = this.frameState.activeCueProgress;
    this.state.mouthOpenness = this.frameState.mouthOpenness;
    this.state.mouthWidth = this.frameState.mouthWidth;
    try {
      this.onFrameTick({ ...this.frameState });
    } catch (e) {}
  }

  _emit(patch = {}) {
    this.state = { ...this.state, ...patch };
    try {
      this.onStateChange(this.getState());
    } catch (e) {}
  }

  _clearTimers() {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
    if (this.captionTimer) {
      clearTimeout(this.captionTimer);
      this.captionTimer = null;
    }
    if (this.autoplayTimer) {
      clearTimeout(this.autoplayTimer);
      this.autoplayTimer = null;
    }
  }

  _cancelSynth() {
    if (this.synth && typeof this.synth.cancel === 'function') {
      try {
        this.synth.cancel();
      } catch (e) {}
    }
  }

  setMuted(muted) {
    const nextMuted = Boolean(muted);
    if (this.state.isMuted === nextMuted) return;
    const currentIndex = this.state.segmentIndex;
    const wasPlaying = this.state.status === 'playing';
    const savedOffset = this.segmentElapsedMs;

    this._emit({ isMuted: nextMuted });

    if (wasPlaying) {
      this.generation += 1;
      const gen = this.generation;
      this._clearTimers();
      this._cancelSynth();
      if (nextMuted) {
        this._runSilentCaptionSegment(currentIndex, gen, savedOffset);
      } else {
        this._speakSegment(currentIndex, gen, false, savedOffset);
      }
    }
  }

  toggleMute() {
    this.setMuted(!this.state.isMuted);
  }

  setLanguage(lang) {
    const nextLang = lang === 'hi' || lang === 'mr' ? lang : 'en';
    const wasPlaying = this.state.status === 'playing';
    const currentIndex = this.state.segmentIndex;

    if (this.voiceProvider && typeof this.voiceProvider.setLanguage === 'function') {
      this.voiceProvider.setLanguage(nextLang);
    }

    this.generation += 1;
    this._clearTimers();
    this._cancelSynth();
    this.segmentElapsedMs = 0;
    this.lastCharIndex = -1;

    const segments = getIntroSegments(nextLang);
    const clampedIndex = Math.min(currentIndex, segments.length - 1);
    const voiceStatus = this._computeVoiceStatus(nextLang);

    this._emitFrame({
      segmentProgress: 0,
      activeCuePose: 'neutral',
      activeCueProgress: 0,
      smileIntensity: 0.2,
      browLift: 0.08,
      mouthOpenness: 0,
      mouthWidth: 1.0,
    });

    this._emit({
      language: nextLang,
      langCode: INTRO_LANG_CODES[nextLang],
      segmentIndex: clampedIndex,
      totalSegments: segments.length,
      currentSegment: segments[clampedIndex],
      voiceStatus,
      autoplayBlocked: false,
      error: null,
    });

    if (wasPlaying) {
      this.play({ fromIndex: clampedIndex, isAutoplay: false });
    }
  }

  _startMasterTimelineClock(gen, segment, isSilentMode) {
    if (this.clockTimer) clearInterval(this.clockTimer);
    this.lastTickAt = Date.now();
    const expectedMs = segment.approxDurationMs || 5500;

    this.clockTimer = setInterval(() => {
      if (gen !== this.generation || this.state.status !== 'playing') {
        return;
      }
      const now = Date.now();
      const dt = Math.max(0, now - this.lastTickAt);
      this.lastTickAt = now;
      this.segmentElapsedMs = Math.min(expectedMs * 1.12, this.segmentElapsedMs + dt);

      const progress = Math.max(0, Math.min(0.99, this.segmentElapsedMs / expectedMs));
      const { pose, smile, brow, cueProgress } = resolveActiveCue(segment, progress);

      if (isSilentMode || this.state.silentCaptionMode || this.state.isMuted) {
        this._emitFrame({
          segmentProgress: Number(progress.toFixed(3)),
          activeCuePose: pose,
          activeCueProgress: Number(cueProgress.toFixed(3)),
          smileIntensity: smile,
          browLift: brow,
          mouthOpenness: 0,
          mouthWidth: 1.0,
        });
        return;
      }

      const text = segment.text || '';
      const estChar = Math.min(text.length - 1, Math.floor(progress * text.length));
      const anchor = this.lastCharIndex >= 0 && now - this.lastBoundaryAt < 450 ? this.lastCharIndex : estChar;
      const intraWordPhase = Math.min(1, (now - this.lastBoundaryAt) / 280);
      const viseme = sampleWordViseme(text, anchor, intraWordPhase);

      this._emitFrame({
        segmentProgress: Number(progress.toFixed(3)),
        activeCuePose: pose,
        activeCueProgress: Number(cueProgress.toFixed(3)),
        smileIntensity: smile,
        browLift: brow,
        mouthOpenness: viseme.openness,
        mouthWidth: viseme.width,
      });
    }, 33);
  }

  _advanceOrComplete(index, gen) {
    if (gen !== this.generation) return;
    const segments = getIntroSegments(this.state.language);
    if (index + 1 < segments.length) {
      this._speakSegment(index + 1, gen, false, 0);
    } else {
      this._clearTimers();
      this._emitFrame({
        segmentProgress: 1,
        activeCuePose: 'thank_you_close',
        activeCueProgress: 1,
        smileIntensity: 0.75,
        browLift: 0.25,
        mouthOpenness: 0,
        mouthWidth: 1.0,
      });
      this._emit({
        status: 'completed',
        segmentIndex: segments.length - 1,
        currentSegment: segments[segments.length - 1],
        silentCaptionMode: false,
      });
    }
  }

  _runSilentCaptionSegment(index, gen, offsetMs = 0) {
    if (gen !== this.generation) return;
    const segments = getIntroSegments(this.state.language);
    const segment = segments[index];
    if (!segment) return;

    this.segmentElapsedMs = offsetMs;
    this.lastCharIndex = -1;
    const expectedMs = segment.approxDurationMs || 5500;
    const progress = Math.min(0.95, offsetMs / expectedMs);
    const { pose, smile, brow, cueProgress } = resolveActiveCue(segment, progress);

    this._emitFrame({
      segmentProgress: progress,
      activeCuePose: pose,
      activeCueProgress: cueProgress,
      smileIntensity: smile,
      browLift: brow,
      mouthOpenness: 0,
      mouthWidth: 1.0,
    });

    this._emit({
      status: 'playing',
      segmentIndex: index,
      totalSegments: segments.length,
      currentSegment: segment,
      silentCaptionMode: true,
      autoplayBlocked: false,
      error: null,
    });

    this._startMasterTimelineClock(gen, segment, true);
    const remainingMs = Math.max(900, expectedMs - this.segmentElapsedMs);
    this.captionTimer = setTimeout(() => {
      this._advanceOrComplete(index, gen);
    }, remainingMs);
  }

  _speakSegment(index, gen, isAutoplay = false, resumeOffsetMs = 0) {
    if (gen !== this.generation) return;
    const lang = this.state.language;
    const segments = getIntroSegments(lang);
    const segment = segments[index];
    if (!segment) return;

    const voiceStatus = this._computeVoiceStatus(lang);

    if (this.state.isMuted || !this.synth || !this.UtteranceCtor || !voiceStatus.available) {
      this._emit({ voiceStatus });
      this._runSilentCaptionSegment(index, gen, resumeOffsetMs);
      return;
    }

    this._cancelSynth();

    this.segmentElapsedMs = resumeOffsetMs;
    this.lastCharIndex = -1;
    const expectedMs = segment.approxDurationMs || 5500;
    const initProgress = Math.min(0.95, resumeOffsetMs / expectedMs);
    const initCue = resolveActiveCue(segment, initProgress);

    const textSlice =
      resumeOffsetMs > 200
        ? segment.text.slice(Math.floor((resumeOffsetMs / expectedMs) * segment.text.length))
        : segment.text;

    const utterance = new this.UtteranceCtor(textSlice || segment.text);
    const resolvedLang = voiceStatus.voice?.lang || voiceStatus.resolvedLangCode || INTRO_LANG_CODES[lang];
    utterance.lang = resolvedLang;
    if (voiceStatus.voice) {
      utterance.voice = voiceStatus.voice;
    }
    utterance.rate = 0.98;
    utterance.pitch = 1.02;
    utterance.volume = 1.0;

    let started = false;
    let spokenStartedAt = 0;

    this._emitFrame({
      segmentProgress: initProgress,
      activeCuePose: initCue.pose,
      activeCueProgress: initCue.cueProgress,
      smileIntensity: initCue.smile,
      browLift: initCue.brow,
      mouthOpenness: 0,
      mouthWidth: 1.0,
    });

    this._emit({
      status: 'playing',
      segmentIndex: index,
      totalSegments: segments.length,
      currentSegment: segment,
      voiceStatus,
      silentCaptionMode: false,
      autoplayBlocked: false,
      error: null,
    });

    utterance.onstart = () => {
      if (gen !== this.generation) return;
      started = true;
      spokenStartedAt = Date.now();
      if (this.autoplayTimer) {
        clearTimeout(this.autoplayTimer);
        this.autoplayTimer = null;
      }
      this.lastBoundaryAt = Date.now();
      this._startMasterTimelineClock(gen, segment, false);
    };

    utterance.onboundary = (event) => {
      if (gen !== this.generation || this.state.status !== 'playing') return;
      this.lastBoundaryAt = Date.now();

      const text = segment.text || '';
      if (event && typeof event.charIndex === 'number' && text.length > 0) {
        const offsetChars = segment.text.length - (textSlice || segment.text).length;
        this.lastCharIndex = Math.max(0, Math.min(text.length - 1, event.charIndex + offsetChars));
        const wordRatio = this.lastCharIndex / text.length;
        this.segmentElapsedMs = wordRatio * expectedMs;

        const progress = Math.max(0, Math.min(0.99, wordRatio));
        const { pose, smile, brow, cueProgress } = resolveActiveCue(segment, progress);
        const viseme = sampleWordViseme(text, this.lastCharIndex, 0.35);

        this._emitFrame({
          segmentProgress: Number(progress.toFixed(3)),
          activeCuePose: pose,
          activeCueProgress: Number(cueProgress.toFixed(3)),
          smileIntensity: smile,
          browLift: brow,
          mouthOpenness: viseme.openness,
          mouthWidth: viseme.width,
        });
      }
    };

    utterance.onend = (event) => {
      if (gen !== this.generation) return;
      if (this.clockTimer) {
        clearInterval(this.clockTimer);
        this.clockTimer = null;
      }
      this._emitFrame({ mouthOpenness: 0, mouthWidth: 1.0 });

      const wallElapsed = started ? Date.now() - spokenStartedAt : 0;
      const speechEventElapsedMs =
        event && typeof event.elapsedTime === 'number' ? event.elapsedTime * 1000 : 0;
      const effectiveElapsedMs = Math.max(wallElapsed, speechEventElapsedMs);

      if (!started || effectiveElapsedMs < this.minSpokenDurationMs) {
        this._clearTimers();
        if (isAutoplay) {
          this.segmentElapsedMs = 0;
          this._emitFrame({
            segmentProgress: 0,
            activeCuePose: 'neutral',
            activeCueProgress: 0,
            smileIntensity: 0.2,
            browLift: 0.08,
            mouthOpenness: 0,
            mouthWidth: 1.0,
          });
          this._emit({
            status: 'idle',
            autoplayBlocked: true,
          });
        } else {
          this._runSilentCaptionSegment(index, gen, 0);
        }
        return;
      }
      this._advanceOrComplete(index, gen);
    };

    utterance.onerror = (err) => {
      if (gen !== this.generation) return;
      const errType = err?.error || err?.message || 'speech_error';
      if (errType === 'canceled' || errType === 'interrupted') {
        return;
      }
      this._clearTimers();
      this._emitFrame({ mouthOpenness: 0, mouthWidth: 1.0 });

      if (errType === 'not-allowed' || isAutoplay) {
        this.segmentElapsedMs = 0;
        this._emitFrame({
          segmentProgress: 0,
          activeCuePose: 'neutral',
          activeCueProgress: 0,
        });
        this._emit({
          status: 'idle',
          autoplayBlocked: true,
          error: null,
        });
      } else {
        // Resilient fallback to silent captions on TTS playback failure
        this._emit({ error: String(errType) });
        this._runSilentCaptionSegment(index, gen, this.segmentElapsedMs);
      }
    };

    try {
      if (typeof this.synth.resume === 'function') {
        this.synth.resume();
      }
      this.synth.speak(utterance);

      if (this.synth.speaking) {
        this._startMasterTimelineClock(gen, segment, false);
      }

      if (isAutoplay) {
        this.autoplayTimer = setTimeout(() => {
          if (gen !== this.generation) return;
          if (!started && !this.synth?.speaking) {
            this.generation += 1;
            this._clearTimers();
            this._cancelSynth();
            this.segmentElapsedMs = 0;
            this._emitFrame({
              segmentProgress: 0,
              activeCuePose: 'neutral',
              activeCueProgress: 0,
              mouthOpenness: 0,
              mouthWidth: 1.0,
            });
            this._emit({
              status: 'idle',
              autoplayBlocked: true,
            });
          }
        }, 900);
      }
    } catch (e) {
      this._clearTimers();
      this._emitFrame({ mouthOpenness: 0, mouthWidth: 1.0 });
      if (isAutoplay) {
        this._emit({ status: 'idle', autoplayBlocked: true });
      } else {
        this._emit({ error: e?.message || 'Speech playback failed' });
        this._runSilentCaptionSegment(index, gen, 0);
      }
    }
  }

  play({ fromIndex = this.state.segmentIndex, isAutoplay = false } = {}) {
    const segments = getIntroSegments(this.state.language);
    const startIndex = this.state.status === 'completed' ? 0 : Math.max(0, Math.min(fromIndex, segments.length - 1));
    this.generation += 1;
    const gen = this.generation;
    this._clearTimers();
    this._cancelSynth();
    this.segmentElapsedMs = 0;
    this._speakSegment(startIndex, gen, isAutoplay, 0);
  }

  pause() {
    if (this.state.status !== 'playing') return;
    if (this.state.silentCaptionMode || this.state.isMuted) {
      this.generation += 1;
      this._clearTimers();
      this._emitFrame({ mouthOpenness: 0, mouthWidth: 1.0 });
      this._emit({ status: 'paused' });
      return;
    }

    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
    if (this.synth && typeof this.synth.pause === 'function') {
      try {
        this.synth.pause();
      } catch (e) {}
    }
    this._emitFrame({ mouthOpenness: 0, mouthWidth: 1.0 });
    this._emit({ status: 'paused' });
  }

  resume() {
    if (this.state.status !== 'paused') return;
    const segment = this.state.currentSegment || getIntroSegments(this.state.language)[this.state.segmentIndex];

    if (this.state.silentCaptionMode || this.state.isMuted) {
      this.generation += 1;
      const gen = this.generation;
      this._emit({ status: 'playing' });
      this._startMasterTimelineClock(gen, segment, true);
      const remainingMs = Math.max(700, (segment.approxDurationMs || 5500) - this.segmentElapsedMs);
      this.captionTimer = setTimeout(() => {
        this._advanceOrComplete(this.state.segmentIndex, gen);
      }, remainingMs);
      return;
    }

    if (this.synth && this.synth.paused && typeof this.synth.resume === 'function') {
      try {
        this.synth.resume();
        this._emit({ status: 'playing' });
        this._startMasterTimelineClock(this.generation, segment, false);
        return;
      } catch (e) {}
    }
    this.play({ fromIndex: this.state.segmentIndex, isAutoplay: false });
  }

  replay() {
    this.generation += 1;
    const gen = this.generation;
    this._clearTimers();
    this._cancelSynth();
    this.segmentElapsedMs = 0;
    this.lastCharIndex = -1;
    const segments = getIntroSegments(this.state.language);
    this._emitFrame({
      segmentProgress: 0,
      activeCuePose: 'neutral',
      activeCueProgress: 0,
      smileIntensity: 0.2,
      browLift: 0.08,
      mouthOpenness: 0,
      mouthWidth: 1.0,
    });
    this._emit({
      segmentIndex: 0,
      currentSegment: segments[0],
      error: null,
      autoplayBlocked: false,
    });
    this._speakSegment(0, gen, false, 0);
  }

  selectSegment(index) {
    const segments = getIntroSegments(this.state.language);
    const target = Math.max(0, Math.min(index, segments.length - 1));
    const shouldSpeak = this.state.status === 'playing';
    this.generation += 1;
    const gen = this.generation;
    this._clearTimers();
    this._cancelSynth();
    this.segmentElapsedMs = 0;
    this.lastCharIndex = -1;
    this._emitFrame({
      segmentProgress: 0,
      activeCuePose: 'neutral',
      activeCueProgress: 0,
      smileIntensity: 0.2,
      browLift: 0.08,
      mouthOpenness: 0,
      mouthWidth: 1.0,
    });
    this._emit({
      segmentIndex: target,
      currentSegment: segments[target],
      status: shouldSpeak ? 'playing' : 'idle',
    });
    if (shouldSpeak) {
      this._speakSegment(target, gen, false, 0);
    }
  }

  stop() {
    this.generation += 1;
    this._clearTimers();
    this._cancelSynth();
    this.segmentElapsedMs = 0;
    this.lastCharIndex = -1;
    this._emitFrame({
      segmentProgress: 0,
      activeCuePose: 'neutral',
      activeCueProgress: 0,
      smileIntensity: 0.2,
      browLift: 0.08,
      mouthOpenness: 0,
      mouthWidth: 1.0,
    });
    this._emit({
      status: 'idle',
      silentCaptionMode: false,
    });
  }

  destroy() {
    this.stop();
  }
}
