import React, { createContext, useContext, useState } from 'react';

const LanguageContext = createContext(null);

export const TRANSLATIONS = {
  en: {
    // Navigation & General
    app_title: "FitTrack AI",
    dashboard: "Dashboard",
    workouts: "Workouts",
    ai_trainer: "AI Trainer",
    diet_plan: "Diet Plan",
    progress: "Progress",
    water_tracker: "Water Tracker",
    sleep_tracker: "Sleep Tracker",
    calorie_counter: "Calorie Counter",
    achievements: "Achievements",
    profile: "Profile",
    settings: "Settings",
    language: "Language",
    logout: "Logout",
    welcome_back: "Welcome back",
    streak_days: "Day Streak",
    xp_points: "XP",

    // Actions & Buttons
    start_camera: "Start Camera",
    stop_camera: "Stop Camera",
    end_task: "End Task",
    pause: "Pause",
    resume: "Resume",
    view_3d_guide: "View 3D Guide",
    generate_workout: "Generate Workout",
    start_workout: "Start Workout",
    save: "Save",
    cancel: "Cancel",
    retry: "Try Again",
    confirm: "Confirm",
    exit_fullscreen: "Exit Fullscreen",
    expand_camera: "Expand Camera",
    continue_workout: "Continue Workout",

    // Camera Status & Flow
    camera_starting: "Camera Starting",
    detecting_person: "Detecting Person",
    checking_position: "Checking Position",
    position_ready: "Position Ready",
    exercise_active: "Exercise Active",
    workout_paused: "Workout Paused",
    workout_completed: "Workout Completed",
    person_not_detected: "Person Not Detected",
    please_stand_in_frame: "Please stand inside the camera frame",
    move_closer: "Please move closer to camera",
    move_farther: "Please move backward slightly",
    move_to_center: "Keep your body centered in frame",
    verifying_stability: "Hold position... verifying posture stability",
    camera_permission_required: "Camera Permission Required",

    // Metrics & Form Status
    reps: "Reps",
    valid_reps: "Valid Reps",
    invalid_reps: "Invalid Reps",
    target_reps: "Target Reps",
    form_score: "Form Score",
    calories: "Calories",
    duration: "Duration",
    confidence: "Camera Confidence",
    correct_form: "Correct Form",
    incorrect_form: "Incorrect Form",
    low_confidence: "Low Confidence",

    // Exercise Instructions & Warnings for All 15 Exercises
    warn_squat_deep: "Go lower safely! Avoid knee strain.",
    warn_squat_deep_inst: "Push hips down and bend knees to 90 degrees.",
    warn_squat_back: "Keep your back straight! Do not lean forward.",
    warn_squat_back_inst: "Chest up! Keep your spine neutral during squat.",
    warn_squat_shallow: "Go lower into the squat!",
    warn_squat_shallow_inst: "Lower your hips below knee level.",

    warn_pushup_spine: "Keep your back straight! Engage your core.",
    warn_pushup_spine_inst: "Tighten core and align hips with shoulders.",
    warn_pushup_hips_high: "Lower your hips! Keep body straight.",
    warn_pushup_hips_high_inst: "Lower your hips into a straight plank line.",
    warn_pushup_depth: "Lower your chest deeper!",
    warn_pushup_depth_inst: "Bend elbows to 90 degrees before pushing up.",

    warn_lunge_torso: "Keep your torso upright!",
    warn_lunge_torso_inst: "Keep your upper body straight without leaning.",
    warn_lunge_depth: "Step deeper into the lunge!",
    warn_lunge_depth_inst: "Lower back knee close to the floor.",

    warn_bicep_elbow: "Keep your elbows pinned to your ribs!",
    warn_bicep_elbow_inst: "Keep elbows glued to sides without swinging body.",
    warn_bicep_curl_higher: "Curl higher to top!",
    warn_bicep_curl_higher_inst: "Contract your biceps fully at top of motion.",

    warn_hammer_elbow: "Keep your elbows close to your torso!",
    warn_hammer_elbow_inst: "Avoid swinging shoulders during hammer curl.",
    warn_hammer_curl_higher: "Curl higher with neutral grip!",
    warn_hammer_curl_higher_inst: "Bring thumbs up towards shoulders.",

    warn_shoulder_uneven: "Press both arms evenly!",
    warn_shoulder_uneven_inst: "Push both dumbbells overhead simultaneously.",
    warn_shoulder_overhead: "Press fully overhead!",
    warn_shoulder_overhead_inst: "Push arms fully straight overhead.",

    warn_lateral_height: "Do not raise arms above shoulder height!",
    warn_lateral_height_inst: "Keep arms parallel to shoulder level.",
    warn_lateral_raise_higher: "Raise arms to shoulder level!",
    warn_lateral_raise_higher_inst: "Lift arms up to 90 degrees shoulder abduction.",

    warn_dip_depth: "Lower your body deeper into dip!",
    warn_dip_depth_inst: "Bend elbows to 90 degrees before pushing back up.",
    warn_dip_extend: "Extend arms fully at top!",
    warn_dip_extend_inst: "Lock out triceps at top of dip motion.",

    warn_plank_sagging: "Sagging hips detected! Lift your core.",
    warn_plank_sagging_inst: "Engage your abdominal muscles to raise hips.",
    warn_plank_hips_high: "Lower your hips! Align body straight.",
    warn_plank_hips_high_inst: "Flatten your hips to form a straight line.",

    warn_situp_higher: "Come up higher into full sit-up!",
    warn_situp_higher_inst: "Lift chest all the way up to knees.",

    warn_crunch_higher: "Lift your shoulders higher off floor!",
    warn_crunch_higher_inst: "Contract abs to lift shoulder blades up.",

    warn_leg_raise_straight: "Keep your legs straighter!",
    warn_leg_raise_straight_inst: "Avoid bending knees while raising legs.",
    warn_leg_raise_higher: "Raise your legs higher!",
    warn_leg_raise_higher_inst: "Lift legs up toward 90 degree angle.",

    warn_jack_arms: "Raise your arms fully overhead!",
    warn_jack_arms_inst: "Touch hands together above head during jack.",
    warn_jack_legs: "Open your legs wider!",
    warn_jack_legs_inst: "Jump feet wider than shoulder width.",

    warn_climber_spine: "Keep your body straight in plank position!",
    warn_climber_spine_inst: "Do not raise hips high while driving knees.",
    warn_climber_drive: "Drive your knee closer to your chest!",
    warn_climber_drive_inst: "Pull knee rapidly up toward elbows.",

    warn_burpee_sequence: "Complete full plank and stand sequence!",
    warn_burpee_sequence_inst: "Drop to full plank then jump up to standing.",

    // End Task Modal
    end_task_title: "End Workout Task",
    end_task_confirm_question: "Are you sure you want to end this workout?",

    // Numbers for Voice Coach
    num_0: "Zero", num_1: "One", num_2: "Two", num_3: "Three", num_4: "Four",
    num_5: "Five", num_6: "Six", num_7: "Seven", num_8: "Eight", num_9: "Nine", num_10: "Ten",
    num_11: "Eleven", num_12: "Twelve", num_13: "Thirteen", num_14: "Fourteen", num_15: "Fifteen"
  },

  mr: { // Marathi (मराठी)
    // Navigation & General
    app_title: "फिटट्रॅक AI",
    dashboard: "डॅशबोर्ड",
    workouts: "व्यायाम",
    ai_trainer: "AI प्रशिक्षक",
    diet_plan: "आहार योजना",
    progress: "प्रगती",
    water_tracker: "पाण्याचे प्रमाण",
    sleep_tracker: "झोपेचे प्रमाण",
    calorie_counter: "कॅलरी गणना",
    achievements: "यश आणि पदके",
    profile: "प्रोफाइल",
    settings: "सेटिंद्ग्स",
    language: "भाषा",
    logout: "लॉगआउट",
    welcome_back: "पुन्हा स्वागत आहे",
    streak_days: "दिवस सातत्य",
    xp_points: "XP गुण",

    // Actions & Buttons
    start_camera: "कॅमेरा सुरू करा",
    stop_camera: "कॅमेरा थांबवा",
    end_task: "कार्य समाप्त करा",
    pause: "विराम",
    resume: "पुन्हा सुरू करा",
    view_3d_guide: "3D मार्गदर्शन पहा",
    generate_workout: "व्यायाम तयार करा",
    start_workout: "व्यायाम सुरू करा",
    save: "जतन करा",
    cancel: "रद्द करा",
    retry: "पुन्हा प्रयत्न करा",
    confirm: "खात्री करा",
    exit_fullscreen: "पूर्ण स्क्रीन सोडा",
    expand_camera: "पूर्ण स्क्रीन करा",
    continue_workout: "व्यायाम सुरू ठेवा",

    // Camera Status & Flow
    camera_starting: "कॅमेरा सुरू होत आहे",
    detecting_person: "व्यक्ती शोधत आहे",
    checking_position: "स्थिती तपासत आहे",
    position_ready: "स्थिती योग्य आहे",
    exercise_active: "व्यायाम सुरू आहे",
    workout_paused: "व्यायाम थांबवला आहे",
    workout_completed: "व्यायाम पूर्ण झाला",
    person_not_detected: "व्यक्ती आढळली नाही",
    please_stand_in_frame: "कृपया कॅमेऱ्याच्या चौकटीत योग्य स्थितीत उभे रहा",
    move_closer: "कृपया कॅमेऱ्याच्या जवळ या",
    move_farther: "कृपया थोडे मागे जा",
    move_to_center: "कृपया मध्यभागी उभे रहा",
    verifying_stability: "स्थिती स्थिर ठेवून उभे रहा",
    camera_permission_required: "कॅमेरा परवानगी आवश्यक आहे",

    // Metrics & Form Status
    reps: "पुनरावृत्ती",
    valid_reps: "योग्य पुनरावृत्ती",
    invalid_reps: "अयोग्य पुनरावृत्ती",
    target_reps: "लक्ष्य पुनरावृत्ती",
    form_score: "व्यायामाची स्थिती",
    calories: "कॅलरीज",
    duration: "कालावधी",
    confidence: "कॅमरा अचूकता",
    correct_form: "योग्य स्थिती",
    incorrect_form: "अयोग्य स्थिती",
    low_confidence: "अचूकता कमी आहे",

    // Exercise Instructions & Warnings
    warn_squat_deep: "सुरक्षितपणे खाली जा! गुडघ्यांवर ताण टाळा.",
    warn_squat_deep_inst: "कमर खाली करून गुडघे ९० अंशापर्यंत वाकवा.",
    warn_squat_back: "पाठीचा कणा सरळ ठेवा! पुढे झुकू नका.",
    warn_squat_back_inst: "छाती वर ठेवा आणि पाठ सरळ ठेवा.",
    warn_squat_shallow: "व्यायामात आणखी खाली जा!",
    warn_squat_shallow_inst: "गुडघ्यांच्या पातळीच्या खाली कमर आणा.",

    warn_pushup_spine: "पाठीचा कणा सरळ ठेवा! पोट घट्ट ठेवा.",
    warn_pushup_spine_inst: "पोट घट्ट ठेवून कमर सरळ रेषेत आणा.",
    warn_pushup_hips_high: "कमर खाली करा! शरीर सरळ ठेवा.",
    warn_pushup_hips_high_inst: "कमर खाली करून सरळ रेषेत आणा.",
    warn_pushup_depth: "छाती आणखी खाली आणा!",
    warn_pushup_depth_inst: "कोपर ९० अंशापर्यंत वाकवा.",

    warn_lunge_torso: "शरीर सरळ ठेवा!",
    warn_lunge_torso_inst: "पुढे न झुकता पाठ सरळ ठेवा.",
    warn_lunge_depth: "लंजमध्ये आणखी खाली जा!",
    warn_lunge_depth_inst: "मागील गुडघा जमिनीच्या जवळ आणा.",

    warn_bicep_elbow: "कोपर छातीला टेकवून ठेवा!",
    warn_bicep_elbow_inst: "कोपर शरीराला टेकवून ठेवा, शरीर हालवू नका.",
    warn_bicep_curl_higher: "हात आणखी वर करा!",
    warn_bicep_curl_higher_inst: "वरच्या बाजूला बायसेप्स पूर्ण आकुंचित करा.",

    warn_hammer_elbow: "कोपर शरीराच्या जवळ ठेवा!",
    warn_hammer_elbow_inst: "हॅमर कर्ल करताना खांदे हालवू नका.",
    warn_hammer_curl_higher: "हात आणखी वर आणा!",
    warn_hammer_curl_higher_inst: "अंगठे खांद्याकडे वर आणा.",

    warn_shoulder_uneven: "दोन्ही हात समान वेगाने वर करा!",
    warn_shoulder_uneven_inst: "दोन्ही हात एकाच वेळी वर दाबा.",
    warn_shoulder_overhead: "हात पूर्णपणे वर करा!",
    warn_shoulder_overhead_inst: "हात पूर्णपणे वर सरळ करा.",

    warn_lateral_height: "हात खांद्याच्या वर नेऊ नका!",
    warn_lateral_height_inst: "हात खांद्याच्या रेषेत समांतर ठेवा.",
    warn_lateral_raise_higher: "हात खांद्याच्या पातळीपर्यंत उचला!",
    warn_lateral_raise_higher_inst: "हात ९० अंशापर्यंत वर उचला.",

    warn_dip_depth: "शरीर आणखी खाली आणा!",
    warn_dip_depth_inst: "कोपर ९० अंशापर्यंत वाकवा.",
    warn_dip_extend: "वर आल्यावर हात सरळ करा!",
    warn_dip_extend_inst: "ट्रायसेप्स पूर्ण सरळ करा.",

    warn_plank_sagging: "कमर खाली झुकली आहे! पोट वर करा.",
    warn_plank_sagging_inst: "पोटाचे स्नायू आवळून कमर वर उचला.",
    warn_plank_hips_high: "कमर खाली करा! शरीर सरळ रेषेत आणा.",
    warn_plank_hips_high_inst: "कमर सरळ रेषेत आणा.",

    warn_situp_higher: "पूर्णपणे वर या!",
    warn_situp_higher_inst: "छाती गुडघ्यांपर्यंत पूर्ण वर आणा.",

    warn_crunch_higher: "खांदे आणखी वर उचला!",
    warn_crunch_higher_inst: "पोटावर ताण देऊन खांदे वर उचला.",

    warn_leg_raise_straight: "पाय सरळ ठेवा!",
    warn_leg_raise_straight_inst: "पाय उचलताना गुडघे वाकवू नका.",
    warn_leg_raise_higher: "पाय आणखी वर उचला!",
    warn_leg_raise_higher_inst: "पाय ९० अंशापर्यंत वर आणा.",

    warn_jack_arms: "हात पूर्णपणे डोक्यावर न्या!",
    warn_jack_arms_inst: "डोक्यावर दोन्ही हात एकत्र स्पर्श करा.",
    warn_jack_legs: "पाय आणखी रुंद करा!",
    warn_jack_legs_inst: "उडी मारताना पाय खांद्यापेक्षा जास्त पसरवा.",

    warn_climber_spine: "फळ्याच्या स्थितीत शरीर सरळ ठेवा!",
    warn_climber_spine_inst: "गुडघे पुढे आणताना कमर वर उचलू नका.",
    warn_climber_drive: "गुडघा छातीजवळ आणा!",
    warn_climber_drive_inst: "गुडघा वेगाने कोपराकडे ओढा.",

    warn_burpee_sequence: "पूर्ण बर्पी क्रम पूर्ण करा!",
    warn_burpee_sequence_inst: "खाली जाऊन फळी करा आणि उडी मारून उभे राहा.",

    // End Task Modal
    end_task_title: "कार्य समाप्ती",
    end_task_confirm_question: "तुम्हाला हा व्यायाम समाप्त करायचा आहे का?",

    // Numbers for Voice Coach
    num_0: "शून्य", num_1: "एक", num_2: "दोन", num_3: "तीन", num_4: "चार",
    num_5: "पाच", num_6: "सहा", num_7: "सात", num_8: "आठ", num_9: "नऊ", num_10: "दहा",
    num_11: "अकरा", num_12: "बारा", num_13: "तेरा", num_14: "चौदा", num_15: "पंधरा"
  },

  hi: { // Hindi (हिंदी)
    // Navigation & General
    app_title: "फिटट्रैक AI",
    dashboard: "डैशबोर्ड",
    workouts: "वर्कआउट्स",
    ai_trainer: "AI ट्रेनर",
    diet_plan: "डाइट प्लान",
    progress: "प्रगति",
    water_tracker: "वाटर ट्रैकर",
    sleep_tracker: "स्लीप ट्रैकर",
    calorie_counter: "कैलोरी काउंटर",
    achievements: "उपलब्धियां",
    profile: "प्रोफाइल",
    settings: "सेटिंग्स",
    language: "भाषा",
    logout: "लॉगआउट",
    welcome_back: "वापसी पर स्वागत है",
    streak_days: "दिन का स्ट्रिक",
    xp_points: "XP अंक",

    // Actions & Buttons
    start_camera: "कैमरा शुरू करें",
    stop_camera: "कैमरा बंद करें",
    end_task: "कार्य समाप्त करें",
    pause: "रोकें",
    resume: "फिर से शुरू करें",
    view_3d_guide: "3D गाइड देखें",
    generate_workout: "वर्कआउट जनरेट करें",
    start_workout: "वर्कआउट शुरू करें",
    save: "सहेजें",
    cancel: "रद्द करें",
    retry: "पुनः प्रयास करें",
    confirm: "पुष्टि करें",
    exit_fullscreen: "फुलस्क्रीन से बाहर निकलें",
    expand_camera: "कैमरा बढ़ाएं",
    continue_workout: "वर्कआउट जारी रखें",

    // Camera Status & Flow
    camera_starting: "कैमरा शुरू हो रहा है",
    detecting_person: "व्यक्ति का पता लगाया जा रहा है",
    checking_position: "स्थिति की जांच हो रही है",
    position_ready: "स्थिति सही है",
    exercise_active: "व्यायाम सक्रिय है",
    workout_paused: "वर्कआउट रोका गया",
    workout_completed: "वर्कआउट पूरा हुआ",
    person_not_detected: "व्यक्ति का पता नहीं चला",
    please_stand_in_frame: "कृपया कैमरे के फ्रेम के अंदर सही स्थिति में खड़े हों",
    move_closer: "कृपया कैमरे के थोड़ा पास आएं",
    move_farther: "कृपया थोड़ा पीछे हटें",
    move_to_center: "कृपया फ्रेम के बीच में खड़े रहें",
    verifying_stability: "स्थिति स्थिर बनाए रखें",
    camera_permission_required: "कैमरा अनुमति आवश्यक है",

    // Metrics & Form Status
    reps: "दोहराव",
    valid_reps: "मान्य दोहराव",
    invalid_reps: "अमान्य दोहराव",
    target_reps: "लक्ष्य दोहराव",
    form_score: "फॉर्म स्कोर",
    calories: "कैलोरी",
    duration: "अवधि",
    confidence: "कैमरा सटीकता",
    correct_form: "सही फॉर्म",
    incorrect_form: "गलत फॉर्म",
    low_confidence: "कम सटीकता",

    // Exercise Instructions & Warnings
    warn_squat_deep: "सुरक्षित रूप से नीचे जाएं! घुटनों पर दबाव से बचें।",
    warn_squat_deep_inst: "कूल्हे नीचे करें और घुटनों को 90 डिग्री तक मोड़ें।",
    warn_squat_back: "अपनी पीठ सीधी रखें! आगे न झुकें।",
    warn_squat_back_inst: "छाती ऊपर रखें और रीढ़ सीधी रखें।",
    warn_squat_shallow: "और नीचे जाएं!",
    warn_squat_shallow_inst: "कूल्हों को घुटने के स्तर से नीचे लाएं।",

    warn_pushup_spine: "अपनी पीठ सीधी रखें! कोर को व्यस्त रखें।",
    warn_pushup_spine_inst: "कोर को कस लें और पीठ को सीधा रखें।",
    warn_pushup_hips_high: "कमर नीचे करें! शरीर सीधा रखें।",
    warn_pushup_hips_high_inst: "कमर को नीचे करके सीधी रेखा बनाएं।",
    warn_pushup_depth: "छाती और नीचे लाएं!",
    warn_pushup_depth_inst: "कोहनी को 90 डिग्री तक मोड़ें।",

    warn_lunge_torso: "शरीर सीधा रखें!",
    warn_lunge_torso_inst: "आगे झुके बिना पीठ सीधी रखें।",
    warn_lunge_depth: "लंज में और नीचे जाएं!",
    warn_lunge_depth_inst: "पीछे वाले घुटने को फर्श के पास लाएं।",

    warn_bicep_elbow: "अपनी कोहनी को पसलियों से सटा कर रखें!",
    warn_bicep_elbow_inst: "कोहनी को शरीर से सटा कर रखें, झूला न झूलें।",
    warn_bicep_curl_higher: "हाथ और ऊपर लाएं!",
    warn_bicep_curl_higher_inst: "शीर्ष पर बाइसेप्स को पूरा सिकोड़ें।",

    warn_hammer_elbow: "कोहनी को शरीर के पास रखें!",
    warn_hammer_elbow_inst: "हैमर कर्ल के दौरान कंधे न हिलाएं।",
    warn_hammer_curl_higher: "हाथ और ऊपर लाएं!",
    warn_hammer_curl_higher_inst: "अंगूठों को कंधों की ओर ऊपर लाएं।",

    warn_shoulder_uneven: "दोनों हाथों को समान रूप से ऊपर दबाएं!",
    warn_shoulder_uneven_inst: "दोनों हाथों को एक साथ ऊपर उठाएं।",
    warn_shoulder_overhead: "पूरी तरह से ऊपर दबाएं!",
    warn_shoulder_overhead_inst: "भुजाओं को पूरी तरह ऊपर सीधा उठाएं।",

    warn_lateral_height: "कंधे की ऊंचाई से ऊपर हाथ न उठाएं!",
    warn_lateral_height_inst: "हाथों को कंधे के समानांतर रखें।",
    warn_lateral_raise_higher: "हाथों को कंधे के स्तर तक उठाएं!",
    warn_lateral_raise_higher_inst: "हाथों को 90 डिग्री तक ऊपर उठाएं।",

    warn_dip_depth: "शरीर को और नीचे लाएं!",
    warn_dip_depth_inst: "कोहनी को 90 डिग्री तक मोड़ें।",
    warn_dip_extend: "ऊपर आने पर हाथ सीधे करें!",
    warn_dip_extend_inst: "शीर्ष पर ट्राइसेप्स को पूरा सीधा करें।",

    warn_plank_sagging: "कमर नीचे झुक रही है! कोर उठाएं।",
    warn_plank_sagging_inst: "पेट की मांसपेशियों को कसकर कमर ऊपर उठाएं।",
    warn_plank_hips_high: "कमर नीचे करें! शरीर सीधा रखें।",
    warn_plank_hips_high_inst: "कमर को सीधी रेखा में लाएं।",

    warn_situp_higher: "पूरा ऊपर आएं!",
    warn_situp_higher_inst: "छाती को घुटनों तक पूरा ऊपर लाएं।",

    warn_crunch_higher: "कंधों को और ऊपर उठाएं!",
    warn_crunch_higher_inst: "पेट को कसकर कंधों को ऊपर उठाएं।",

    warn_leg_raise_straight: "पैरों को सीधा रखें!",
    warn_leg_raise_straight_inst: "पैर उठाते समय घुटने न मोड़ें।",
    warn_leg_raise_higher: "पैरों को और ऊपर उठाएं!",
    warn_leg_raise_higher_inst: "पैरों को 90 डिग्री तक ऊपर लाएं।",

    warn_jack_arms: "हाथों को सिर के ऊपर पूरा ले जाएं!",
    warn_jack_arms_inst: "सिर के ऊपर दोनों हाथों को स्पर्श करें।",
    warn_jack_legs: "पैरों को और चौड़ा करें!",
    warn_jack_legs_inst: "कंधे की चौड़ाई से अधिक पैर फैलाएं।",

    warn_climber_spine: "प्लांक स्थिति में शरीर सीधा रखें!",
    warn_climber_spine_inst: "घुटने आगे लाते समय कमर ऊपर न उठाएं।",
    warn_climber_drive: "घुटने को छाती के पास लाएं!",
    warn_climber_drive_inst: "घुटने को तेजी से कोहनी की ओर खींचें।",

    warn_burpee_sequence: "पूरा बर्पी अनुक्रम पूरा करें!",
    warn_burpee_sequence_inst: "नीचे जाकर प्लांक करें और कूदकर सीधे खड़े हों।",

    // End Task Modal
    end_task_title: "कार्य समाप्त करें",
    end_task_confirm_question: "क्या आप यह वर्कआउट समाप्त करना चाहते हैं?",

    // Numbers for Voice Coach
    num_0: "शून्य", num_1: "एक", num_2: "दो", num_3: "तीन", num_4: "चार",
    num_5: "पाच", num_6: "छह", num_7: "सात", num_8: "आठ", num_9: "नौ", num_10: "दस",
    num_11: "ग्यारह", num_12: "बारह", num_13: "तेरह", num_14: "चौदह", num_15: "पंद्रह"
  }
};

export const LanguageProvider = ({ children }) => {
  const [language, setLanguage] = useState(() => {
    return localStorage.getItem('fittrack_language') || 'en';
  });

  const changeLanguage = (lang) => {
    setLanguage(lang);
    localStorage.setItem('fittrack_language', lang);
  };

  const t = (key) => {
    if (!key) return '';
    return TRANSLATIONS[language]?.[key] || TRANSLATIONS['en']?.[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, changeLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    const lang = localStorage.getItem('fittrack_language') || 'en';
    return {
      language: lang,
      changeLanguage: (l) => localStorage.setItem('fittrack_language', l),
      t: (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS['en']?.[key] || key || ''
    };
  }
  return context;
};
