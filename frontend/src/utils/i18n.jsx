import React, { createContext, useContext, useState } from 'react';
import { DYNAMIC_TRANSLATIONS } from './dynamicTranslations';

const LanguageContext = createContext(null);

export const TRANSLATIONS = {
  en: {
    // Navigation & General
    app_title: "FitTrack AI",
    diploma_edition: "Diploma Edition",
    main_menu: "Main Menu",
    app_version: "FitTrack AI v1.0",
    engine_tagline: "MediaPipe & i18n Engine",
    dashboard: "Dashboard",
    workouts: "Workouts",
    ai_trainer: "AI Trainer",
    diet_plan: "Diet Plan",
    progress: "Progress",
    water_tracker: "Water Tracker",
    sleep_tracker: "Sleep Tracker",
    calorie_counter: "Calorie Counter",
    wearables: "Wearables",
    achievements: "Achievements",
    profile: "Profile",
    settings: "Settings",
    language: "Language",
    logout: "Logout",
    welcome_back: "Welcome back",
    streak_days: "Day Streak",
    xp_points: "XP",
    loading_engine: "Loading FitTrack AI Engine...",

    // Actions & Buttons
    start_camera: "Start Camera",
    start_camera_upper: "START CAMERA",
    stop_camera: "Stop Camera",
    end_task: "End Task",
    pause: "Pause",
    play: "Play",
    resume: "Resume",
    view_3d_guide: "View 3D Guide",
    generate_workout: "Generate Workout",
    start_workout: "Start Workout",
    start: "Start",
    save: "Save",
    cancel: "Cancel",
    retry: "Try Again",
    confirm: "Confirm",
    back: "Back",
    exit_fullscreen: "Exit Fullscreen",
    expand_camera: "Expand Camera",
    continue_workout: "Continue Workout",

    // Camera Status & Flow
    camera_starting: "Camera Starting",
    detecting_person: "Detecting Person",
    checking_position: "Checking Position",
    position_ready: "Position Ready",
    exercise_active: "Exercise Active",
    workout_started: "Workout started.",
    workout_paused: "Workout Paused",
    workout_completed: "Workout Completed",
    person_not_detected: "Person Not Detected",
    please_stand_in_frame: "Please stand inside the camera frame",
    move_closer: "Please move closer to camera",
    move_farther: "Please move backward slightly",
    move_to_center: "Keep your body centered in frame",
    verifying_stability: "Hold position... verifying posture stability",
    camera_permission_required: "Camera Permission Required",
    camera_access_required: "Camera Access Required",
    retry_camera_access: "Retry Camera Access",
    camera_perm_denied: "Camera permission denied. Please allow camera access in your browser.",
    camera_not_found: "No camera device found on your device.",
    camera_in_use: "Camera is currently in use by another application.",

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

    // Camera HUD & Voice Assistant
    ai_pose_badge: "AI POSE",
    mediapipe_active: "MediaPipe Landmarker Active",
    replay_bad_rep_btn: "Replay Bad Rep #",
    you_label: "You",
    fittrack_ai_label: "FitTrack AI",
    ai_voice_conv_title: "AI Natural Voice Conversation",
    listening: "Listening...",
    ai_voice: "AI Voice",
    toggle_voice_coach: "Toggle Voice Coach",
    invalid_rep_default_reason: "Required joint depth or posture angle threshold not met",
    invalid_rep_spoken: "Invalid rep",
    form_warning_prefix: "Form Warning",
    pausing_workout: "Pausing workout.",
    resuming_workout: "Resuming workout.",
    opening_replay: "Opening bad rep motion replay now.",
    no_bad_rep_replay: "No bad rep available to replay.",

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
    end_task_confirm_question: "Are you sure you want to end your active training task?",

    // Numbers for Voice Coach
    num_0: "Zero", num_1: "One", num_2: "Two", num_3: "Three", num_4: "Four",
    num_5: "Five", num_6: "Six", num_7: "Seven", num_8: "Eight", num_9: "Nine", num_10: "Ten",
    num_11: "Eleven", num_12: "Twelve", num_13: "Thirteen", num_14: "Fourteen", num_15: "Fifteen",

    // Auth (Login & Register)
    login_title: "Welcome Back",
    login_subtitle: "Sign in to resume your AI workout tracking",
    quick_demo_account: "Quick Demo Account",
    one_click_login: "1-Click Login",
    email_address: "Email Address",
    password: "Password",
    confirm_password: "Confirm Password",
    authenticating: "Authenticating...",
    sign_in: "Sign In",
    no_account: "Don't have an account?",
    register_now: "Register Now",
    create_account_title: "Create your FitTrack AI Account",
    create_account_subtitle: "AI Pose Analysis, Custom Diets & 3D Exercise Guidance",
    passwords_mismatch: "Passwords do not match.",
    full_name: "Full Name",
    age: "Age",
    gender: "Gender",
    male: "Male",
    female: "Female",
    other: "Other",
    height_cm: "Height (cm)",
    weight_kg: "Weight (kg)",
    primary_fitness_goal: "Primary Fitness Goal",
    creating_account: "Creating Account...",
    complete_registration: "Complete Registration",
    already_have_account: "Already have an account?",

    // Fitness Goals & Categories
    goal_all: "All",
    goal_weight_gain: "Weight Gain",
    goal_weight_loss: "Weight Loss",
    goal_muscle_building: "Muscle Building",
    goal_general_workout: "General Workout",

    // BMI Categories
    bmi_underweight: "Underweight",
    bmi_normal: "Normal Weight",
    bmi_overweight: "Overweight",
    bmi_obese: "Obese",

    // Dashboard Page
    you_are_on_a: "You are on a",
    day_streak_lowercase: "day streak",
    ready_for_workout: "! Ready for today's AI workout?",
    generate_start_workout: "Generate & Start Workout",
    current_weight: "Current Weight",
    kg_unit: "kg",
    height_label: "Height",
    cm_unit: "cm",
    bmi_index: "BMI Index",
    healthy_range: "Healthy Range: 18.5 - 24.9",
    daily_water: "Daily Water",
    ml_unit: "ml",
    add_250ml: "Add 250ml",
    hrs_unit: "hrs",
    optimal_recovery: "Optimal Recovery",
    calories_burned: "Calories Burned",
    kcal_unit: "kcal",
    goal_label: "Goal",
    weekly_calorie_progress: "Weekly Calorie & Activity Progress",
    calories_last_7_days: "Calories burned over the last 7 days",
    view_full_analytics: "View Full Analytics",
    ai_coach_insights: "AI Coach Insights",
    tailored_to: "Tailored to",
    view_goal_diet_plan: "View Goal Diet Plan",
    todays_target_workout: "Today's Target Workout",
    min_30: "30 Min",
    beginner_full_body: "Beginner Full Body",
    five_exercises_burn: "5 Exercises • Estimated 350 kcal burn",
    recent_activity_history: "Recent Activity History",
    no_recorded_workouts: "No recorded workouts yet. Click \"Generate Workout\" to perform your first AI camera workout!",
    reps_lowercase: "reps",

    // Workouts & Workout Detail Pages
    ai_workout_generator: "AI Workout Generator",
    generate_custom_workout_title: "Generate Your Customized Workout",
    generate_custom_workout_desc: "Select from goal-optimized training routines. Click any workout to inspect details or start AI camera training.",
    regenerate_recommendations: "Regenerate Recommendations",
    exercises_count_label: "Exercises",
    view_details_exercises: "View Details & Exercises",
    back_to_workouts: "Back to Workouts Catalog",
    exercise_protocol_instructions: "Exercise Protocol & Instructions",
    sets_upper: "SETS",
    reps_upper: "REPS",
    rest_upper: "REST",
    instructions_label: "Instructions:",
    mistakes_to_avoid: "Mistakes to avoid:",

    // Diet Page
    personalized_nutrition_ai: "Personalized Nutrition AI",
    custom_macro_prefix: "Custom macro distribution computed for",
    custom_macro_suffix: "kg bodyweight.",
    target_daily_calories: "Target Daily Calories",
    protein_target: "Protein Target",
    muscle_repair_building: "Muscle Repair & Building",
    carbs_target: "Carbohydrates Target",
    glycogen_energy_fuel: "Glycogen & Energy Fuel",
    fats_target: "Healthy Fats Target",
    hormonal_balance: "Hormonal Balance",
    recommended_meal_breakdown: "Recommended Meal Breakdown",

    // Progress Page
    full_performance_analytics: "Full Performance Analytics",
    progress_subtitle: "Track your fitness trajectory, calorie burn, and rep accuracy over time.",
    weekly_reps_volume: "Weekly Reps & Volume Progression",

    // Water, Sleep & Calorie Trackers
    hydration_tracker: "Hydration Tracker",
    hydration_subtitle: "Optimal hydration boosts camera pose performance and muscle endurance.",
    goal_reached: "Goal Reached",
    add_250_glass: "+250 ml Glass",
    add_500_bottle: "+500 ml Bottle",
    sleep_and_recovery: "Sleep & Recovery",
    sleep_subtitle: "Log nightly sleep to track muscular recovery and central nervous system readiness.",
    hours_logged: "Hours Logged",
    save_sleep_record: "Save Sleep Record",
    calorie_subtitle: "Track active caloric expenditure from workouts and daily activity.",
    add_calories: "Add Calories",

    // Achievements Page
    gamification_badges: "Gamification & Badges",
    achievements_subtitle: "Earn badges and level up as you complete flawless camera workout reps.",
    total_xp: "Total XP",
    unlocked: "UNLOCKED",
    locked: "LOCKED",
    ach_first_rep_title: "First Rep Master",
    ach_first_rep_desc: "Completed your first AI Camera exercise rep.",
    ach_3day_streak_title: "3-Day Streak",
    ach_3day_streak_desc: "Maintained active workouts 3 days in a row.",
    ach_form_spec_title: "Form Specialist",
    ach_form_spec_desc: "Achieved a Form Score above 90% in Squats.",
    ach_hydration_title: "Hydration Hero",
    ach_hydration_desc: "Reached 100% of daily 3,000ml water intake.",
    ach_500xp_title: "500 XP Milestone",
    ach_500xp_desc: "Earned 500 total XP points across workouts.",
    ach_veteran_title: "AI Trainer Veteran",
    ach_veteran_desc: "Completed 10 full AI pose camera sessions.",

    // Profile & Settings Pages
    profile_updated_success: "Profile updated successfully!",
    fitness_goal: "Fitness Goal",
    updating: "Updating...",
    save_profile_changes: "Save Profile Changes",
    platform_settings: "Platform Settings",
    voice_coach_setting_title: "AI Voice Coach Feedback",
    voice_coach_setting_desc: "Spoken rep counts, form tips, and position alerts during workout.",
    skeleton_glow_setting_title: "High-Visibility Skeleton Overlay",
    skeleton_glow_setting_desc: "Color-code skeletal joints green/red in real time.",

    // Bad Rep Replay Modal
    replay_bad_rep_title: "Replay Bad Rep #",
    invalid_form_badge: "INVALID FORM",
    recorded_bad_rep_motion: "Recorded Bad Rep Motion",
    frame_label: "Frame",
    angle_label: "Angle:",
    target_label: "Target",
    correct_3d_reference: "Correct 3D Form Reference",
    target_pose_badge: "TARGET POSE",
    pause_replay: "Pause Replay",
    play_replay: "Play Replay",
    form_correction_instructions: "Form Correction Instructions",
    what_went_wrong: "What went wrong:",
    bad_rep_explanation_1: "During your rep, the detected joint angle reached",
    bad_rep_explanation_2: "which did not satisfy the required",
    bad_rep_explanation_3: "form threshold.",
    got_it_continue: "Got It! Continue Workout",

    // 3D Guide & Comparison Components
    guide_3d_only: "3D Guide Only",
    compare_ref_video: "Compare Reference Video",
    tab_3d: "3D",
    tab_compare: "Compare",
    read_exercise_instructions: "Read Exercise Instructions",
    pause_demo: "Pause Demo",
    camera_mode: "Camera Mode",
    start_camera_pose_detection: "Start Camera Pose Detection",
    stop_and_reset: "Stop & Reset",
    toggle_joint_angles: "Toggle Joint Angles",
    reset_camera_view: "Reset Camera View",
    timeline_label: "Timeline:",
    exercise_instructions_heading: "Exercise Instructions",
    primary_muscles: "Primary Muscles",
    secondary_muscles: "Secondary Muscles",
    joint_angles_title: "JOINT ANGLES",
    real_reference_video: "REAL REFERENCE VIDEO",
    reference_video_missing: "Reference Video Missing",
    reference_video_missing_desc: "not found in public assets. Place licensed reference clip to enable live video sync.",
    demo_3d_model: "3D DEMONSTRATION MODEL",
    primary_biomechanics: "Primary Biomechanics:",
    sync_timeline: "Sync Timeline",
    pause_both: "Pause Both",
    play_both: "Play Both",
    restart_sync_playback: "Restart Synchronized Playback",
    speed_label: "Speed:",
    view_3d_label: "3D View:",
    view_front: "front",
    view_side: "side",
    asset_3d_unavailable: "3D Model Asset Unavailable",
    asset_3d_unavailable_desc: "Custom GLB asset could not be loaded or parsed. Falling back to built-in anatomical 3D guide.",
    reload_3d_viewport: "Reload 3D Viewport"
  },

  mr: { // Marathi (मराठी)
    // Navigation & General
    app_title: "फिटट्रॅक AI",
    diploma_edition: "डिप्लोमा आवृत्ती",
    main_menu: "मुख्य मेनू",
    app_version: "फिटट्रॅक AI v1.0",
    engine_tagline: "MediaPipe आणि i18n इंजिन",
    dashboard: "डॅशबोर्ड",
    workouts: "व्यायाम",
    ai_trainer: "AI प्रशिक्षक",
    diet_plan: "आहार योजना",
    progress: "प्रगती",
    water_tracker: "पाण्याचे प्रमाण",
    sleep_tracker: "झोपेचे प्रमाण",
    calorie_counter: "कॅलरी गणना",
    wearables: "वेअरेबल्स",
    achievements: "यश आणि पदके",
    profile: "प्रोफाइल",
    settings: "सेटिंग्ज",
    language: "भाषा",
    logout: "लॉगआउट",
    welcome_back: "पुन्हा स्वागत आहे",
    streak_days: "दिवस सातत्य",
    xp_points: "XP गुण",
    loading_engine: "फिटट्रॅक AI इंजिन लोड होत आहे...",

    // Actions & Buttons
    start_camera: "कॅमेरा सुरू करा",
    start_camera_upper: "कॅमेरा सुरू करा",
    stop_camera: "कॅमेरा थांबवा",
    end_task: "कार्य समाप्त करा",
    pause: "विराम",
    play: "सुरू करा",
    resume: "पुन्हा सुरू करा",
    view_3d_guide: "3D मार्गदर्शन पहा",
    generate_workout: "व्यायाम तयार करा",
    start_workout: "व्यायाम सुरू करा",
    start: "सुरू करा",
    save: "जतन करा",
    cancel: "रद्द करा",
    retry: "पुन्हा प्रयत्न करा",
    confirm: "खात्री करा",
    back: "मागे",
    exit_fullscreen: "पूर्ण स्क्रीन सोडा",
    expand_camera: "पूर्ण स्क्रीन करा",
    continue_workout: "व्यायाम सुरू ठेवा",

    // Camera Status & Flow
    camera_starting: "कॅमेरा सुरू होत आहे",
    detecting_person: "व्यक्ती शोधत आहे",
    checking_position: "स्थिती तपासत आहे",
    position_ready: "स्थिती योग्य आहे",
    exercise_active: "व्यायाम सुरू आहे",
    workout_started: "व्यायाम सुरू झाला आहे.",
    workout_paused: "व्यायाम थांबवला आहे",
    workout_completed: "व्यायाम पूर्ण झाला",
    person_not_detected: "व्यक्ती आढळली नाही",
    please_stand_in_frame: "कृपया कॅमेऱ्याच्या चौकटीत योग्य स्थितीत उभे रहा",
    move_closer: "कृपया कॅमेऱ्याच्या जवळ या",
    move_farther: "कृपया थोडे मागे जा",
    move_to_center: "कृपया मध्यभागी उभे रहा",
    verifying_stability: "स्थिती स्थिर ठेवून उभे रहा",
    camera_permission_required: "कॅमेरा परवानगी आवश्यक आहे",
    camera_access_required: "कॅमेरा परवानगी आवश्यक आहे",
    retry_camera_access: "पुन्हा कॅमेरा सुरू करा",
    camera_perm_denied: "कॅमेरा परवानगी नाकारली आहे. कृपया ब्राउझरमध्ये कॅमेरा अनुमती द्या.",
    camera_not_found: "तुमच्या डिव्हाइसवर कोणताही कॅमेरा आढळला नाही.",
    camera_in_use: "कॅमेरा सध्या दुसऱ्या अॅपद्वारे वापरला जात आहे.",

    // Metrics & Form Status
    reps: "पुनरावृत्ती",
    valid_reps: "योग्य पुनरावृत्ती",
    invalid_reps: "अयोग्य पुनरावृत्ती",
    target_reps: "लक्ष्य पुनरावृत्ती",
    form_score: "व्यायामाची स्थिती",
    calories: "कॅलरीज",
    duration: "कालावधी",
    confidence: "कॅमेरा अचूकता",
    correct_form: "योग्य स्थिती",
    incorrect_form: "अयोग्य स्थिती",
    low_confidence: "अचूकता कमी आहे",

    // Camera HUD & Voice Assistant
    ai_pose_badge: "AI पोझ",
    mediapipe_active: "MediaPipe लँडमार्कर सक्रिय",
    replay_bad_rep_btn: "अयोग्य रेप पुन्हा पहा #",
    you_label: "तुम्ही",
    fittrack_ai_label: "फिटट्रॅक AI",
    ai_voice_conv_title: "AI नैसर्गिक व्हॉइस संवाद",
    listening: "ऐकत आहे...",
    ai_voice: "AI आवाज",
    toggle_voice_coach: "व्हॉइस कोच सुरू/बंद करा",
    invalid_rep_default_reason: "आवश्यक कोन किंवा शरीराची स्थिती योग्य नाही",
    invalid_rep_spoken: "अयोग्य रेप",
    form_warning_prefix: "स्थिती चेतावणी",
    pausing_workout: "व्यायाम थांबवत आहे.",
    resuming_workout: "व्यायाम पुन्हा सुरू करत आहे.",
    opening_replay: "अयोग्य रेप रिप्ले उघडत आहे.",
    no_bad_rep_replay: "पाहण्यासाठी कोणताही अयोग्य रेप नाही.",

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
    end_task_confirm_question: "तुम्हाला हा सक्रिय व्यायाम समाप्त करायचा आहे का?",

    // Numbers for Voice Coach
    num_0: "शून्य", num_1: "एक", num_2: "दोन", num_3: "तीन", num_4: "चार",
    num_5: "पाच", num_6: "सहा", num_7: "सात", num_8: "आठ", num_9: "नऊ", num_10: "दहा",
    num_11: "अकरा", num_12: "बारा", num_13: "तेरा", num_14: "चौदा", num_15: "पंधरा",

    // Auth (Login & Register)
    login_title: "पुन्हा स्वागत आहे",
    login_subtitle: "तुमचा AI व्यायाम ट्रॅकिंग सुरू ठेवण्यासाठी साइन इन करा",
    quick_demo_account: "त्वरित डेमो खाते",
    one_click_login: "१-क्लिक लॉगिन",
    email_address: "ईमेल पत्ता",
    password: "पासवर्ड",
    confirm_password: "पासवर्डची खात्री करा",
    authenticating: "तपासणी सुरू आहे...",
    sign_in: "साइन इन करा",
    no_account: "खाते नाही का?",
    register_now: "आता नोंदणी करा",
    create_account_title: "तुमचे फिटट्रॅक AI खाते तयार करा",
    create_account_subtitle: "AI पोझ विश्लेषण, वैयक्तिक आहार आणि 3D व्यायाम मार्गदर्शन",
    passwords_mismatch: "पासवर्ड जुळत नाहीत.",
    full_name: "पूर्ण नाव",
    age: "वय",
    gender: "लिंग",
    male: "पुरुष",
    female: "स्त्री",
    other: "इतर",
    height_cm: "उंची (सेमी)",
    weight_kg: "वजन (किलो)",
    primary_fitness_goal: "मुख्य फिटनेस ध्येय",
    creating_account: "खाते तयार होत आहे...",
    complete_registration: "नोंदणी पूर्ण करा",
    already_have_account: "आधीच खाते आहे का?",

    // Fitness Goals & Categories
    goal_all: "सर्व",
    goal_weight_gain: "वजन वाढवणे",
    goal_weight_loss: "वजन कमी करणे",
    goal_muscle_building: "स्नायू बांधणी",
    goal_general_workout: "सामान्य व्यायाम",

    // BMI Categories
    bmi_underweight: "कमी वजन",
    bmi_normal: "सामान्य वजन",
    bmi_overweight: "जास्त वजन",
    bmi_obese: "लठ्ठपणा",

    // Dashboard Page
    you_are_on_a: "तुमचे",
    day_streak_lowercase: "दिवसांचे सातत्य सुरू आहे",
    ready_for_workout: "! आजच्या AI व्यायामासाठी तयार आहात का?",
    generate_start_workout: "व्यायाम तयार करा आणि सुरू करा",
    current_weight: "सध्याचे वजन",
    kg_unit: "किलो",
    height_label: "उंची",
    cm_unit: "सेमी",
    bmi_index: "BMI निर्देशांक",
    healthy_range: "निरोगी श्रेणी: 18.5 - 24.9",
    daily_water: "दैनंदिन पाणी",
    ml_unit: "मिली",
    add_250ml: "२५० मिली जोडा",
    hrs_unit: "तास",
    optimal_recovery: "उत्तम विश्रांती",
    calories_burned: "बर्न झालेल्या कॅलरीज",
    kcal_unit: "कॅलरी",
    goal_label: "ध्येय",
    weekly_calorie_progress: "साप्ताहिक कॅलरी आणि कृती प्रगती",
    calories_last_7_days: "मागील ७ दिवसांत बर्न झालेल्या कॅलरीज",
    view_full_analytics: "संपूर्ण विश्लेषण पहा",
    ai_coach_insights: "AI प्रशिक्षक सल्ला",
    tailored_to: "ध्येयानुसार:",
    view_goal_diet_plan: "आहार योजना पहा",
    todays_target_workout: "आजचा लक्ष्य व्यायाम",
    min_30: "३० मिनिटे",
    beginner_full_body: "सुरुवातीचा संपूर्ण शरीर व्यायाम",
    five_exercises_burn: "५ व्यायाम • अंदाजे ३५० कॅलरी बर्न",
    recent_activity_history: "अलीकडील व्यायाम इतिहास",
    no_recorded_workouts: "अद्याप कोणताही व्यायाम नोंदवलेला नाही. तुमचा पहिला AI कॅमेरा व्यायाम करण्यासाठी \"व्यायाम तयार करा\" वर क्लिक करा!",
    reps_lowercase: "रेप्स",

    // Workouts & Workout Detail Pages
    ai_workout_generator: "AI व्यायाम जनरेटर",
    generate_custom_workout_title: "तुमचा वैयक्तिक व्यायाम तयार करा",
    generate_custom_workout_desc: "तुमच्या ध्येयानुसार व्यायाम निवडा. तपशील पाहण्यासाठी किंवा AI कॅमेरा प्रशिक्षण सुरू करण्यासाठी कोणत्याही व्यायामावर क्लिक करा.",
    regenerate_recommendations: "शिफारसी पुन्हा तयार करा",
    exercises_count_label: "व्यायाम",
    view_details_exercises: "तपशील आणि व्यायाम पहा",
    back_to_workouts: "व्यायाम यादीकडे परत जा",
    exercise_protocol_instructions: "व्यायाम पद्धत आणि सूचना",
    sets_upper: "सेट्स",
    reps_upper: "रेप्स",
    rest_upper: "विश्रांती",
    instructions_label: "सूचना:",
    mistakes_to_avoid: "टाळावयाच्या चुका:",

    // Diet Page
    personalized_nutrition_ai: "वैयक्तिक पोषण AI",
    custom_macro_prefix: "तुमच्या",
    custom_macro_suffix: "किलो वजनानुसार तयार केलेले मॅक्रो प्रमाण.",
    target_daily_calories: "दैनिक कॅलरी लक्ष्य",
    protein_target: "प्रोटीन लक्ष्य",
    muscle_repair_building: "स्नायू दुरुस्ती आणि वाढ",
    carbs_target: "कार्बोहायड्रेट्स लक्ष्य",
    glycogen_energy_fuel: "ग्लायकोजेन आणि ऊर्जा इंधन",
    fats_target: "निरोगी फॅट्स लक्ष्य",
    hormonal_balance: "संप्रेरक संतुलन",
    recommended_meal_breakdown: "शिफारस केलेले जेवणाचे वेळापत्रक",

    // Progress Page
    full_performance_analytics: "संपूर्ण कामगिरी विश्लेषण",
    progress_subtitle: "वेळेनुसार तुमची फिटनेस प्रगती, कॅलरी बर्न आणि रेप अचूकता तपासा.",
    weekly_reps_volume: "साप्ताहिक रेप्स आणि व्यायाम प्रमाण",

    // Water, Sleep & Calorie Trackers
    hydration_tracker: "पाण्याचे प्रमाण ट्रॅकर",
    hydration_subtitle: "योग्य पाणी पिण्यामुळे कॅमेरा पोझ कामगिरी आणि स्नायूंची ताकद वाढते.",
    goal_reached: "लक्ष्य पूर्ण झाले",
    add_250_glass: "+२५० मिली ग्लास",
    add_500_bottle: "+५०० मिली बाटली",
    sleep_and_recovery: "झोप आणि विश्रांती",
    sleep_subtitle: "स्नायूंची विश्रांती आणि मानसिक तयारी तपासण्यासाठी रात्रीची झोप नोंदवा.",
    hours_logged: "नोंदवलेले तास",
    save_sleep_record: "झोपेची नोंद जतन करा",
    calorie_subtitle: "व्यायाम आणि दैनंदिन हालचालीतून खर्च झालेल्या कॅलरीजची नोंद ठेवा.",
    add_calories: "कॅलरीज जोडा",

    // Achievements Page
    gamification_badges: "गेमिफिकेशन आणि पदके",
    achievements_subtitle: "अचूक कॅमेरा व्यायाम पूर्ण करून पदके मिळवा आणि पातळी वाढवा.",
    total_xp: "एकूण XP",
    unlocked: "अनलॉक केले",
    locked: "लॉक केलेले",
    ach_first_rep_title: "पहिला अचूक रेप",
    ach_first_rep_desc: "तुमचा पहिला AI कॅमेरा व्यायाम रेप पूर्ण केला.",
    ach_3day_streak_title: "३ दिवसांचे सातत्य",
    ach_3day_streak_desc: "सलग ३ दिवस सक्रिय व्यायाम केला.",
    ach_form_spec_title: "फॉर्म तज्ज्ञ",
    ach_form_spec_desc: "स्क्वॅट्समध्ये ९०% पेक्षा जास्त फॉर्म स्कोर मिळवला.",
    ach_hydration_title: "जल नायक",
    ach_hydration_desc: "दैनिक ३,००० मिली पाणी पिण्याचे लक्ष्य १००% पूर्ण केले.",
    ach_500xp_title: "५०० XP टप्पा",
    ach_500xp_desc: "व्यायामातून एकूण ५०० XP गुण मिळवले.",
    ach_veteran_title: "AI प्रशिक्षक अनुभवी",
    ach_veteran_desc: "१० पूर्ण AI पोझ कॅमेरा सत्रे पूर्ण केली.",

    // Profile & Settings Pages
    profile_updated_success: "प्रोफाइल यशस्वीरित्या अद्यतनित केले!",
    fitness_goal: "फिटनेस ध्येय",
    updating: "अद्यतनित होत आहे...",
    save_profile_changes: "प्रोफाइल बदल जतन करा",
    platform_settings: "प्लॅटफॉर्म सेटिंग्ज",
    voice_coach_setting_title: "AI व्हॉइस कोच सूचना",
    voice_coach_setting_desc: "व्यायामादरम्यान तोंडी रेप मोजणी, फॉर्म टिप्स आणि स्थिती चेतावणी.",
    skeleton_glow_setting_title: "उच्च-दृश्यता सांगाडा आच्छादन",
    skeleton_glow_setting_desc: "रिअल-टाइममध्ये सांधे हिरव्या/लाल रंगात दाखवा.",

    // Bad Rep Replay Modal
    replay_bad_rep_title: "अयोग्य रेप रिप्ले #",
    invalid_form_badge: "अयोग्य स्थिती",
    recorded_bad_rep_motion: "नोंदवलेली अयोग्य रेप हालचाल",
    frame_label: "फ्रेम",
    angle_label: "कोन:",
    target_label: "लक्ष्य",
    correct_3d_reference: "योग्य 3D फॉर्म संदर्भ",
    target_pose_badge: "लक्ष्य स्थिती",
    pause_replay: "रिप्ले थांबवा",
    play_replay: "रिप्ले पहा",
    form_correction_instructions: "स्थिती सुधारणा सूचना",
    what_went_wrong: "काय चूक झाली:",
    bad_rep_explanation_1: "तुमच्या रेप दरम्यान सांध्याचा कोन",
    bad_rep_explanation_2: "पर्यंत पोहोचला, ज्याने आवश्यक",
    bad_rep_explanation_3: "फॉर्म मर्यादा पूर्ण केली नाही.",
    got_it_continue: "समजले! व्यायाम सुरू ठेवा",

    // 3D Guide & Comparison Components
    guide_3d_only: "फक्त 3D मार्गदर्शक",
    compare_ref_video: "संदर्भ व्हिडिओशी तुलना करा",
    tab_3d: "3D",
    tab_compare: "तुलना",
    read_exercise_instructions: "व्यायामाच्या सूचना ऐका",
    pause_demo: "डेमो थांबवा",
    camera_mode: "कॅमेरा मोड",
    start_camera_pose_detection: "कॅमेरा पोझ तपासणी सुरू करा",
    stop_and_reset: "थांबवा आणि रीसेट करा",
    toggle_joint_angles: "सांध्यांचे कोन दाखवा/लपवा",
    reset_camera_view: "कॅमेरा दृश्य रीसेट करा",
    timeline_label: "वेळरेषा:",
    exercise_instructions_heading: "व्यायाम सूचना",
    primary_muscles: "मुख्य स्नायू",
    secondary_muscles: "दुय्यम स्नायू",
    joint_angles_title: "सांध्यांचे कोन",
    real_reference_video: "प्रत्यक्ष संदर्भ व्हिडिओ",
    reference_video_missing: "संदर्भ व्हिडिओ उपलब्ध नाही",
    reference_video_missing_desc: "पब्लिक मालमत्तेमध्ये आढळला नाही. थेट तुलना करण्यासाठी परवानाधारक संदर्भ क्लिप ठेवा.",
    demo_3d_model: "3D प्रात्यक्षिक मॉडेल",
    primary_biomechanics: "मुख्य बायोमेकॅनिक्स:",
    sync_timeline: "वेळरेषा सिंक",
    pause_both: "दोन्ही थांबवा",
    play_both: "दोन्ही सुरू करा",
    restart_sync_playback: "सिंक केलेले प्लेबॅक पुन्हा सुरू करा",
    speed_label: "वेग:",
    view_3d_label: "3D दृश्य:",
    view_front: "समोरून",
    view_side: "बाजूने",
    asset_3d_unavailable: "3D मॉडेल उपलब्ध नाही",
    asset_3d_unavailable_desc: "कस्टम GLB मॉडेल लोड होऊ शकले नाही. अंगभूत 3D मार्गदर्शकावर परत येत आहे.",
    reload_3d_viewport: "3D दृश्य पुन्हा लोड करा"
  },

  hi: { // Hindi (हिंदी)
    // Navigation & General
    app_title: "फिटट्रैक AI",
    diploma_edition: "डिप्लोमा संस्करण",
    main_menu: "मुख्य मेनू",
    app_version: "फिटट्रैक AI v1.0",
    engine_tagline: "MediaPipe और i18n इंजन",
    dashboard: "डैशबोर्ड",
    workouts: "वर्कआउट्स",
    ai_trainer: "AI ट्रेनर",
    diet_plan: "डाइट प्लान",
    progress: "प्रगति",
    water_tracker: "वाटर ट्रैकर",
    sleep_tracker: "स्लीप ट्रैकर",
    calorie_counter: "कैलोरी काउंटर",
    wearables: "वियरेबल्स",
    achievements: "उपलब्धियां",
    profile: "प्रोफाइल",
    settings: "सेटिंग्स",
    language: "भाषा",
    logout: "लॉगआउट",
    welcome_back: "वापसी पर स्वागत है",
    streak_days: "दिन का स्ट्रिक",
    xp_points: "XP अंक",
    loading_engine: "फिटट्रैक AI इंजन लोड हो रहा है...",

    // Actions & Buttons
    start_camera: "कैमरा शुरू करें",
    start_camera_upper: "कैमरा शुरू करें",
    stop_camera: "कैमरा बंद करें",
    end_task: "कार्य समाप्त करें",
    pause: "रोकें",
    play: "चलाएं",
    resume: "फिर से शुरू करें",
    view_3d_guide: "3D गाइड देखें",
    generate_workout: "वर्कआउट जनरेट करें",
    start_workout: "वर्कआउट शुरू करें",
    start: "शुरू करें",
    save: "सहेजें",
    cancel: "रद्द करें",
    retry: "पुनः प्रयास करें",
    confirm: "पुष्टि करें",
    back: "वापस",
    exit_fullscreen: "फुलस्क्रीन से बाहर निकलें",
    expand_camera: "कैमरा बढ़ाएं",
    continue_workout: "वर्कआउट जारी रखें",

    // Camera Status & Flow
    camera_starting: "कैमरा शुरू हो रहा है",
    detecting_person: "व्यक्ति का पता लगाया जा रहा है",
    checking_position: "स्थिति की जांच हो रही है",
    position_ready: "स्थिति सही है",
    exercise_active: "व्यायाम सक्रिय है",
    workout_started: "वर्कआउट शुरू हो गया है।",
    workout_paused: "वर्कआउट रोका गया",
    workout_completed: "वर्कआउट पूरा हुआ",
    person_not_detected: "व्यक्ति का पता नहीं चला",
    please_stand_in_frame: "कृपया कैमरे के फ्रेम के अंदर सही स्थिति में खड़े हों",
    move_closer: "कृपया कैमरे के थोड़ा पास आएं",
    move_farther: "कृपया थोड़ा पीछे हटें",
    move_to_center: "कृपया फ्रेम के बीच में खड़े रहें",
    verifying_stability: "स्थिति स्थिर बनाए रखें",
    camera_permission_required: "कैमरा अनुमति आवश्यक है",
    camera_access_required: "कैमरा एक्सेस आवश्यक है",
    retry_camera_access: "कैमरा एक्सेस पुनः प्रयास करें",
    camera_perm_denied: "कैमरा अनुमति अस्वीकार की गई। कृपया ब्राउज़र में कैमरा एक्सेस की अनुमति दें।",
    camera_not_found: "आपके डिवाइस पर कोई कैमरा नहीं मिला।",
    camera_in_use: "कैमरा वर्तमान में किसी अन्य एप्लिकेशन द्वारा उपयोग किया जा रहा है।",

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

    // Camera HUD & Voice Assistant
    ai_pose_badge: "AI पोज़",
    mediapipe_active: "MediaPipe लैंडमार्कर सक्रिय",
    replay_bad_rep_btn: "गलत रेप दोबारा देखें #",
    you_label: "आप",
    fittrack_ai_label: "फिटट्रैक AI",
    ai_voice_conv_title: "AI प्राकृतिक वॉयस बातचीत",
    listening: "सुन रहा है...",
    ai_voice: "AI वॉयस",
    toggle_voice_coach: "वॉयस कोच चालू/बंद करें",
    invalid_rep_default_reason: "आवश्यक जोड़ कोण या मुद्रा सीमा पूरी नहीं हुई",
    invalid_rep_spoken: "अमान्य रेप",
    form_warning_prefix: "फॉर्म चेतावनी",
    pausing_workout: "वर्कआउट रोका जा रहा है।",
    resuming_workout: "वर्कआउट फिर से शुरू किया जा रहा है।",
    opening_replay: "गलत रेप का रीप्ले खोला जा रहा है।",
    no_bad_rep_replay: "रीप्ले के लिए कोई गलत रेप उपलब्ध नहीं है।",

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
    end_task_confirm_question: "क्या आप अपना सक्रिय प्रशिक्षण कार्य समाप्त करना चाहते हैं?",

    // Numbers for Voice Coach
    num_0: "शून्य", num_1: "एक", num_2: "दो", num_3: "तीन", num_4: "चार",
    num_5: "पाँच", num_6: "छह", num_7: "सात", num_8: "आठ", num_9: "नौ", num_10: "दस",
    num_11: "ग्यारह", num_12: "बारह", num_13: "तेरह", num_14: "चौदह", num_15: "पंद्रह",

    // Auth (Login & Register)
    login_title: "वापसी पर स्वागत है",
    login_subtitle: "अपनी AI वर्कआउट ट्रैकिंग जारी रखने के लिए साइन इन करें",
    quick_demo_account: "त्वरित डेमो खाता",
    one_click_login: "1-क्लिक लॉगिन",
    email_address: "ईमेल पता",
    password: "पासवर्ड",
    confirm_password: "पासवर्ड की पुष्टि करें",
    authenticating: "सत्यापन हो रहा है...",
    sign_in: "साइन इन करें",
    no_account: "खाता नहीं है?",
    register_now: "अभी पंजीकरण करें",
    create_account_title: "अपना फिटट्रैक AI खाता बनाएं",
    create_account_subtitle: "AI पोज़ विश्लेषण, कस्टम डाइट और 3D व्यायाम मार्गदर्शन",
    passwords_mismatch: "पासवर्ड मेल नहीं खाते।",
    full_name: "पूरा नाम",
    age: "आयु",
    gender: "लिंग",
    male: "पुरुष",
    female: "महिला",
    other: "अन्य",
    height_cm: "ऊंचाई (सेमी)",
    weight_kg: "वजन (किग्रा)",
    primary_fitness_goal: "प्राथमिक फिटनेस लक्ष्य",
    creating_account: "खाता बनाया जा रहा है...",
    complete_registration: "पंजीकरण पूरा करें",
    already_have_account: "पहले से खाता है?",

    // Fitness Goals & Categories
    goal_all: "सभी",
    goal_weight_gain: "वजन बढ़ाना",
    goal_weight_loss: "वजन घटाना",
    goal_muscle_building: "मांसपेशियां बनाना",
    goal_general_workout: "सामान्य वर्कआउट",

    // BMI Categories
    bmi_underweight: "कम वजन",
    bmi_normal: "सामान्य वजन",
    bmi_overweight: "अधिक वजन",
    bmi_obese: "मोटापा",

    // Dashboard Page
    you_are_on_a: "आपका",
    day_streak_lowercase: "दिन का स्ट्रिक चल रहा है",
    ready_for_workout: "! आज के AI वर्कआउट के लिए तैयार हैं?",
    generate_start_workout: "वर्कआउट बनाएं और शुरू करें",
    current_weight: "वर्तमान वजन",
    kg_unit: "किग्रा",
    height_label: "ऊंचाई",
    cm_unit: "सेमी",
    bmi_index: "BMI सूचकांक",
    healthy_range: "स्वस्थ सीमा: 18.5 - 24.9",
    daily_water: "दैनिक पानी",
    ml_unit: "मिली",
    add_250ml: "250 मिली जोड़ें",
    hrs_unit: "घंटे",
    optimal_recovery: "उत्तम रिकवरी",
    calories_burned: "बर्न की गई कैलोरी",
    kcal_unit: "कैलोरी",
    goal_label: "लक्ष्य",
    weekly_calorie_progress: "साप्ताहिक कैलोरी और गतिविधि प्रगति",
    calories_last_7_days: "पिछले 7 दिनों में बर्न की गई कैलोरी",
    view_full_analytics: "पूरा विश्लेषण देखें",
    ai_coach_insights: "AI कोच सुझाव",
    tailored_to: "लक्ष्य के अनुसार:",
    view_goal_diet_plan: "लक्ष्य डाइट प्लान देखें",
    todays_target_workout: "आज का लक्ष्य वर्कआउट",
    min_30: "30 मिनट",
    beginner_full_body: "शुरुआती फुल बॉडी",
    five_exercises_burn: "5 व्यायाम • अनुमानित 350 कैलोरी बर्न",
    recent_activity_history: "हालिया गतिविधि इतिहास",
    no_recorded_workouts: "अभी तक कोई वर्कआउट रिकॉर्ड नहीं हुआ है। अपना पहला AI कैमरा वर्कआउट करने के लिए \"वर्कआउट जनरेट करें\" पर क्लिक करें!",
    reps_lowercase: "रेप्स",

    // Workouts & Workout Detail Pages
    ai_workout_generator: "AI वर्कआउट जनरेटर",
    generate_custom_workout_title: "अपना कस्टमाइज्ड वर्कआउट जनरेट करें",
    generate_custom_workout_desc: "लक्ष्य-अनुकूलित प्रशिक्षण रूटीन चुनें। विवरण देखने या AI कैमरा प्रशिक्षण शुरू करने के लिए किसी भी वर्कआउट पर क्लिक करें।",
    regenerate_recommendations: "सुझाव फिर से जनरेट करें",
    exercises_count_label: "व्यायाम",
    view_details_exercises: "विवरण और व्यायाम देखें",
    back_to_workouts: "वर्कआउट कैटलॉग पर वापस जाएं",
    exercise_protocol_instructions: "व्यायाम प्रोटोकॉल और निर्देश",
    sets_upper: "सेट्स",
    reps_upper: "रेप्स",
    rest_upper: "आराम",
    instructions_label: "निर्देश:",
    mistakes_to_avoid: "बचने योग्य गलतियाँ:",

    // Diet Page
    personalized_nutrition_ai: "व्यक्तिगत पोषण AI",
    custom_macro_prefix: "आपके",
    custom_macro_suffix: "किग्रा शरीर के वजन के लिए कस्टम मैक्रो वितरण।",
    target_daily_calories: "दैनिक कैलोरी लक्ष्य",
    protein_target: "प्रोटीन लक्ष्य",
    muscle_repair_building: "मांसपेशियों की मरम्मत और निर्माण",
    carbs_target: "कार्बोहाइड्रेट लक्ष्य",
    glycogen_energy_fuel: "ग्लाइकोजन और ऊर्जा ईंधन",
    fats_target: "स्वस्थ वसा लक्ष्य",
    hormonal_balance: "हार्मोनल संतुलन",
    recommended_meal_breakdown: "अनुशंसित भोजन विवरण",

    // Progress Page
    full_performance_analytics: "पूर्ण प्रदर्शन विश्लेषण",
    progress_subtitle: "समय के साथ अपनी फिटनेस प्रगति, कैलोरी बर्न और रेप सटीकता को ट्रैक करें।",
    weekly_reps_volume: "साप्ताहिक रेप्स और वॉल्यूम प्रगति",

    // Water, Sleep & Calorie Trackers
    hydration_tracker: "हाइड्रेशन ट्रैकर",
    hydration_subtitle: "सही पानी पीने से कैमरा पोज़ प्रदर्शन और मांसपेशियों की सहनशक्ति बढ़ती है।",
    goal_reached: "लक्ष्य पूरा हुआ",
    add_250_glass: "+250 मिली गिलास",
    add_500_bottle: "+500 मिली बोतल",
    sleep_and_recovery: "नींद और रिकवरी",
    sleep_subtitle: "मांसपेशियों की रिकवरी और तंत्रिका तंत्र की तैयारी ट्रैक करने के लिए रात की नींद लॉग करें।",
    hours_logged: "लॉग किए गए घंटे",
    save_sleep_record: "नींद का रिकॉर्ड सहेजें",
    calorie_subtitle: "वर्कआउट और दैनिक गतिविधि से सक्रिय कैलोरी खर्च को ट्रैक करें।",
    add_calories: "कैलोरी जोड़ें",

    // Achievements Page
    gamification_badges: "गेमिफिकेशन और बैज",
    achievements_subtitle: "सही कैमरा वर्कआउट रेप्स पूरे करके बैज अर्जित करें और लेवल बढ़ाएं।",
    total_xp: "कुल XP",
    unlocked: "अनलॉक",
    locked: "लॉक",
    ach_first_rep_title: "पहला रेप मास्टर",
    ach_first_rep_desc: "अपना पहला AI कैमरा व्यायाम रेप पूरा किया।",
    ach_3day_streak_title: "3-दिन की स्ट्रीक",
    ach_3day_streak_desc: "लगातार 3 दिनों तक सक्रिय वर्कआउट बनाए रखा।",
    ach_form_spec_title: "फॉर्म विशेषज्ञ",
    ach_form_spec_desc: "स्क्वाट्स में 90% से अधिक फॉर्म स्कोर हासिल किया।",
    ach_hydration_title: "हाइड्रेशन हीरो",
    ach_hydration_desc: "दैनिक 3,000 मिली पानी पीने का लक्ष्य 100% पूरा किया।",
    ach_500xp_title: "500 XP मील का पत्थर",
    ach_500xp_desc: "वर्कआउट के माध्यम से कुल 500 XP अंक अर्जित किए।",
    ach_veteran_title: "AI ट्रेनर वेटरन",
    ach_veteran_desc: "10 पूर्ण AI पोज़ कैमरा सत्र पूरे किए।",

    // Profile & Settings Pages
    profile_updated_success: "प्रोफाइल सफलतापूर्वक अपडेट हो गई!",
    fitness_goal: "फिटनेस लक्ष्य",
    updating: "अपडेट हो रहा है...",
    save_profile_changes: "प्रोफाइल परिवर्तन सहेजें",
    platform_settings: "प्लेटफॉर्म सेटिंग्स",
    voice_coach_setting_title: "AI वॉयस कोच फीडबैक",
    voice_coach_setting_desc: "वर्कआउट के दौरान बोली जाने वाली रेप गिनती, फॉर्म टिप्स और स्थिति चेतावनी।",
    skeleton_glow_setting_title: "हाई-विजिबिलिटी स्केलेटन ओवरले",
    skeleton_glow_setting_desc: "रीयल-टाइम में जोड़ों को हरे/लाल रंग में दिखाएं।",

    // Bad Rep Replay Modal
    replay_bad_rep_title: "गलत रेप रीप्ले #",
    invalid_form_badge: "अमान्य फॉर्म",
    recorded_bad_rep_motion: "रिकॉर्ड की गई गलत रेप गति",
    frame_label: "फ्रेम",
    angle_label: "कोण:",
    target_label: "लक्ष्य",
    correct_3d_reference: "सही 3D फॉर्म संदर्भ",
    target_pose_badge: "लक्ष्य पोज़",
    pause_replay: "रीप्ले रोकें",
    play_replay: "रीप्ले चलाएं",
    form_correction_instructions: "फॉर्म सुधार निर्देश",
    what_went_wrong: "क्या गलत हुआ:",
    bad_rep_explanation_1: "आपके रेप के दौरान, पाया गया जोड़ का कोण",
    bad_rep_explanation_2: "तक पहुंचा, जिसने आवश्यक",
    bad_rep_explanation_3: "फॉर्म सीमा को पूरा नहीं किया।",
    got_it_continue: "समझ गया! वर्कआउट जारी रखें",

    // 3D Guide & Comparison Components
    guide_3d_only: "केवल 3D गाइड",
    compare_ref_video: "संदर्भ वीडियो से तुलना करें",
    tab_3d: "3D",
    tab_compare: "तुलना",
    read_exercise_instructions: "व्यायाम निर्देश सुनें",
    pause_demo: "डेमो रोकें",
    camera_mode: "कैमरा मोड",
    start_camera_pose_detection: "कैमरा पोज़ पहचान शुरू करें",
    stop_and_reset: "रोकें और रीसेट करें",
    toggle_joint_angles: "जोड़ों के कोण दिखाएं/छिपाएं",
    reset_camera_view: "कैमरा व्यू रीसेट करें",
    timeline_label: "टाइमलाइन:",
    exercise_instructions_heading: "व्यायाम निर्देश",
    primary_muscles: "मुख्य मांसपेशियां",
    secondary_muscles: "सहायक मांसपेशियां",
    joint_angles_title: "जोड़ों के कोण",
    real_reference_video: "वास्तविक संदर्भ वीडियो",
    reference_video_missing: "संदर्भ वीडियो अनुपलब्ध",
    reference_video_missing_desc: "पब्लिक एसेट्स में नहीं मिला। लाइव वीडियो सिंक के लिए लाइसेंस प्राप्त संदर्भ क्लिप रखें।",
    demo_3d_model: "3D प्रदर्शन मॉडल",
    primary_biomechanics: "प्राथमिक बायोमेकैनिक्स:",
    sync_timeline: "सिंक टाइमलाइन",
    pause_both: "दोनों रोकें",
    play_both: "दोनों चलाएं",
    restart_sync_playback: "सिंक्रोनाइज्ड प्लेबैक पुनः आरंभ करें",
    speed_label: "गति:",
    view_3d_label: "3D व्यू:",
    view_front: "सामने",
    view_side: "बगल से",
    asset_3d_unavailable: "3D मॉडल एसेट अनुपलब्ध",
    asset_3d_unavailable_desc: "कस्टम GLB एसेट लोड नहीं हो सका। बिल्ट-इन एनाटॉमिकल 3D गाइड पर वापस जा रहा है।",
    reload_3d_viewport: "3D व्यूपोर्ट पुनः लोड करें"
  }
};

export const GOAL_KEY_MAP = {
  'All': 'goal_all',
  'Weight Gain': 'goal_weight_gain',
  'Weight Loss': 'goal_weight_loss',
  'Muscle Building': 'goal_muscle_building',
  'General Workout': 'goal_general_workout',
};

export const BMI_CATEGORY_KEY_MAP = {
  'Underweight': 'bmi_underweight',
  'Normal Weight': 'bmi_normal',
  'Overweight': 'bmi_overweight',
  'Obese': 'bmi_obese',
};

export const translateDynamic = (text, language = 'en') => {
  if (!text || typeof text !== 'string' || language === 'en') return text || '';
  const trimmed = text.trim();

  if (DYNAMIC_TRANSLATIONS[trimmed]?.[language]) {
    return DYNAMIC_TRANSLATIONS[trimmed][language];
  }

  // Handle "<N> min" (e.g., "45 min")
  const minMatch = trimmed.match(/^(\d+)\s*min$/i);
  if (minMatch) {
    return language === 'mr' ? `${minMatch[1]} मिनिटे` : `${minMatch[1]} मिनट`;
  }

  // Handle "<N>s" rest time (e.g., "60s")
  const secMatch = trimmed.match(/^(\d+)s$/i);
  if (secMatch) {
    return `${secMatch[1]} से.`;
  }

  // Handle "<N> kcal" (e.g., "2831 kcal")
  const kcalMatch = trimmed.match(/^(\d+)\s*kcal$/i);
  if (kcalMatch) {
    return language === 'mr' ? `${kcalMatch[1]} कॅलरी` : `${kcalMatch[1]} कैलोरी`;
  }

  // Handle "<Exercise> Session" logged from AI camera workouts
  const sessionMatch = trimmed.match(/^(.+?)\s+Session$/i);
  if (sessionMatch && DYNAMIC_TRANSLATIONS[sessionMatch[1]]?.[language]) {
    return `${DYNAMIC_TRANSLATIONS[sessionMatch[1]][language]} सत्र`;
  }

  // Handle comma-separated tags (e.g., "Chest, Triceps, Core")
  if (trimmed.includes(',')) {
    const parts = trimmed.split(',').map((p) => p.trim());
    if (parts.some((p) => DYNAMIC_TRANSLATIONS[p]?.[language])) {
      return parts.map((p) => DYNAMIC_TRANSLATIONS[p]?.[language] || p).join(', ');
    }
  }

  return text;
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

  const td = (text) => translateDynamic(text, language);

  return (
    <LanguageContext.Provider value={{ language, changeLanguage, t, td }}>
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
      t: (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS['en']?.[key] || key || '',
      td: (text) => translateDynamic(text, lang)
    };
  }
  return context;
};
