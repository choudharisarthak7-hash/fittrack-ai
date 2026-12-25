# FitTrack AI — Validation & Root-Cause Improvement Report

**Date:** 2026-12-09
**Scope:** Real-time exercise form validation, repetition state machine, multilingual voice/sound alert system (`en`, `mr`, `hi`), front-camera support, Developer Debug HUD, and automated/browser verification.

---

## 1. Root Causes Identified in Existing Pipeline

1. **Epoch / `performance.now()` Startup Cooldown Bug (`poseAnalyzer.js`)**:
   - `runRepStateMachine`, `runAlternatingCycle`, `analyzeArmCircles`, `analyzeWallSit`, and `analyzePlank` previously ignored `options.nowMs` and enforced `now - lastRepTime >= minRepMs` even when `lastRepTime === 0`. Any session or automated run finishing within the first `minRepMs` (up to `850ms`) after startup silently discarded the first valid repetition.
   - **Fix**: Propagated `options.nowMs` deterministically when supplied and changed the cooldown gate to `lastRepTime <= 0 || now - lastRepTime >= minRepMs`.
2. **Slow-Rep & Fast-Bounce Rep Blind Spots**:
   - Incomplete fast bounces (`120ms–219ms`) in `ECCENTRIC_PHASE` were ignored under the prior `220ms` cutoff instead of being recorded as `INCOMPLETE`. Lowered to `120ms`.
   - Temporal fault streaks (`requiredStreak = 2`) and sliding-window fault confirmation filter out 1-frame noise while still catching brief mistakes at peak depth (`sensitivityMatrix.test.mjs`).
3. **Single-Metric False Negatives (Added Multi-Rule Fault Detection)**:
   - Added **Squat** shallow stiff-knee forward bow detection (`rawKneeAngle >= 148 && torsoCompressionRatio < 0.74`) and lateral shoulder-tilt symmetry check (`warn_squat_uneven`).
   - Added **Bicep Curl & Hammer Curl** shoulder elevation/shrug check (`warn_shoulder_elevation`) alongside existing forward elbow Z-swing, lateral drift, and torso swing rules.
   - Added **Shoulder Press** lagging single-arm lock check (`maxWristAbove > 0.30 && minWristAbove < 0.08`) and asymmetric shoulder shrug check.
   - Added **Lateral Raise** neck-gap compression shrug detection (`baselineNeckGap` tracked in `START_POSITION` -> `warn_shoulder_elevation`).
   - Added **Glute Bridge** straight-leg check (`kneeAngle > 135` -> `warn_bend_knees_bridge`) and pelvic hip twist check.
   - Added **Plank** elbow-forward misalignment check (`Math.abs(shoulder.x - elbow.x) > torsoLen * 0.58` -> `warn_plank_arms`), preserving forearm plank validity (no false positive on extended wrists).
   - Added **Jumping Jack** bent-elbow ("T-rex arms") detection (`warn_bicep_extend`).
   - Added **High Knees & Marching in Place** lateral hip sway check (`warn_squat_uneven`).
   - Fixed **Arm Circles** symmetry guard so bilateral uneven circles fail while single-arm rehab circles pass without false positives.
4. **Explicit 5-State Tracking & Visible Rejected Reasons**:
   - `analyzePose()` now returns explicit `repStateCategory` (`TRACKING_UNAVAILABLE`, `MOVEMENT_NOT_DETECTED`, `ACTIVE_MOVEMENT`, `CORRECT_REPETITION`, `INCORRECT_REPETITION`, `INCOMPLETE_REPETITION`) and localized `repDecisionReason`.
   - `AICameraWorkout.jsx` and `CameraHUD.jsx` display **Right Reps**, **Wrong Reps**, **Partial Reps**, the **Current State**, and a dedicated **Rejected Reps** badge showing the localized reason on the main workout HUD as well as in the **Developer Debug Panel**.
5. **Voice & Audio Alert Hardening (`voiceCoach.js` + `AICameraWorkout.jsx` + `SkeletonOverlay.jsx` + `CameraHUD.jsx`)**:
   - Fixed the live-camera **1-frame error vanish bug** by adding a **Sticky Error Feedback Latch (`stickyFeedbackRef`)** (`2400ms` after rejected/incomplete reps, `950ms` for mid-rep red errors) synchronized across both the instruction banner and skeleton overlay.
   - Fixed `handleIncompleteRep` to sound `playAlertSound()`, speak the exact partial-ROM cue, and increment both `incorrectReps` and `incompleteReps` (`Partial` counter now visible across all viewports).
   - Fixed `SkeletonOverlay.jsx` bone highlighting (`errorSet.has(startIdx) || errorSet.has(endIdx)`) so single-joint errors (knees, elbows, hips, shoulders) light up connected limb segments in Rose Red immediately.
   - Fixed async `AudioContext.resume()` race in `playAlertSound()`, added passive page-wide user-gesture unlock listeners (`pointerdown`/`keydown`/`touchstart`), prevented same-text active speech cancellation (`BUSY_SAME_TEXT`), lowered `diffWarningCooldownMs` to `450ms` so switching mistakes speak immediately, and prevented silent English substitution when `hi`/`mr` TTS voices are absent.
   - Fixed `@mediapipe/pose` Vite/ESM interop (`import * as mpPose` with fallback to `window.Pose`) and fixed Developer Debug Panel `z-30` layering / modal guard (`(inputMode !== 'video' || isRunningVideoTest)`).

---

## 2. Measured Automated Test Results

### Frontend Unit & Kinematic Suite (`npm test` -> `node --test tests/*.test.mjs`)
- **Total Tests Run**: **56**
- **Passed**: **56** | **Failed**: **0** | **Skipped**: **0**
- Includes:
  - `tests/poseAnalyzer.test.mjs`: 26 exercises, 41 labeled trials (Reported **100.0% form classification accuracy, 0.0% FPR, 0.0% FNR** on the curated synthetic trial dataset + 4 regression tests).
  - `tests/all26ExercisesChecklist.test.mjs`: 27 tests covering all 26 exercises across 7 scenarios each (correct rep, incorrect posture, incomplete rep, invalid start stance, low-confidence landmarks, 2-frame tracking loss, and camera angle compatibility).
  - `tests/poseAnalyzerComprehensive.test.mjs`: Front-view Bicep Curl/Squat/Shoulder Press, ballistic fast-rep rejection, 2-frame occlusion, alternating High Knees hold, readiness guard, and validation report aggregation.
  - `tests/sensitivityMatrix.test.mjs`: Slow 17-frame Squat with 3-frame bottom valgus, explicit 5-state transitions, multi-rule sensitivity checks vs mild natural lean tolerance.
  - `tests/voiceCoach.test.mjs` & `tests/voiceCoachAudioTelemetry.test.mjs`: EN/HI/MR speech, no silent English fallback, `setCooldowns()`, `playAlertSound()` statuses, and `testAudioAndVoice()`.
  - `tests/introPresenter.test.mjs` & `tests/exerciseAnimations3D.test.mjs`: 3D clip mapping across all 26 registry + catalog exercises and intro presenter synchronization.

### Production Frontend Build (`npm run build`)
- `vite build` completed with exit code `0` (`dist/` bundle generated cleanly).

### Backend Integration Suite (`python -m unittest tests.test_workout_logging tests.test_reminders -v`)
- **Total Tests Run**: **7** | **Passed**: **7** | **Failed**: **0**
- Verified backward-compatible workout logging plus `invalid_reps`, `incomplete_reps`, and `rep_history` persistence, alongside Smart Workout Alarm tests.

---

## 3. Live Browser Verification Results (`http://localhost:5174`)

Verified in live Chromium webview (`1440x900`) on `/ai-trainer?exercise=Squat&mode=video` (user session `Chinmay Deshpande`):
- **MediaPipe Pose Loading**: `@mediapipe/pose` loaded cleanly (`200 OK`), no console errors or page errors observed.
- **Developer Debug Panel**: All 10 telemetry fields + `REP ACCEPT / REJECT LOG` verified rendered and live-updating. Fixed the responsive layout layering (`hidden sm:block`, `z-30`, and guarding behind `(inputMode !== 'video' || isRunningVideoTest)`) and re-verified on `http://localhost:5174/ai-trainer?exercise=Squat` at `1440x900`: zero console errors, visible `State:` badge, unobstructed `Test Audio` click, and `SOUND ALERT: PLAYED (Ctx: running)`.
- **Real Video Playback (`welcome-presenter.mp4`)**:
  - Detected `63/63 frames (100% detected)`, **`POSE: LOCKED (33/33 pts • 100%)`**, `8–10 FPS / 48–58 ms`, `SHO 100%, ELB 100%, WRI 99%, HIP 100%, KNE 100%, ANK 100%`, live joint angles (`MAIN 178°`, `ELB 173°`, `KNEE 178°`, `HIP 172°`, `SHLD 13°`, `LEAN 0°`), `REP STATE: START_POSITION`, `FORM: CORRECT (98%)`.
  - Valid reps = `0`, Invalid reps = `0`, Incomplete = `0` (accurate because `welcome-presenter.mp4` shows a standing speaker, confirming zero false-positive rep counts during non-squat upper-body gestures).
- **Audio & Multilingual TTS in Browser**:
  - **English (`EN`)**: `SOUND ALERT: PLAYED (Ctx: running)`, `VOICE (EN): SPOKEN`.
  - **Hindi (`HI`)** & **Marathi (`MR`)**: Alert beep `PLAYED (Ctx: running)`; Windows browser reported `VOICE (HI): UNAVAILABLE` and `VOICE (MR): UNAVAILABLE` (due to missing OS Devanagari speech packs) and correctly displayed localized Hindi/Marathi fallback notices on-screen without silently speaking English.

---

## 4. Exercises Requiring Side or 45° Camera View (14 / 26)

Front view reliably evaluates alignment, symmetry, valgus, and frontal-plane arm paths for **10 full front-view exercises** and provides **limited alignment/valgus feedback for Squat & Calf Raise**. It **refuses form validation (`warn_front_view_required_side`)** until switched to Side / 45° / Auto Side View for these **14 sagittal/mat exercises**:
- `Push-up`, `Tricep Dip`, `Tricep Extension`, `Front Raise`, `Lunge`, `Glute Bridge`, `Leg Raise`, `Wall Sit`, `Plank`, `Crunch`, `Sit-up`, `Bicycle Crunch`, `Mountain Climber`, `Burpee`.

---

## 5. Honest Remaining Limitations & Unverified Items

1. **Live Human Webcam Workout Recordings Across All 26 Exercises**:
   - While MediaPipe Pose WASM + skeleton tracking + joint angles were verified on a real human MP4 (`welcome-presenter.mp4`), **dynamic human workout videos / live webcam sessions showing intentional correct, slightly wrong, severely wrong, and half-ROM repetitions across all 26 individual exercises have NOT been executed in this automated environment** (the headless environment has no physical webcam or 26 distinct real workout video recordings). Therefore, real-world false-positive and false-negative rates under varied lighting, baggy clothing, and camera tilt remain unverified beyond the automated kinematic suites and the standing presenter video.
2. **2D Projected Pose Constraints**:
   - Standard MediaPipe 2D `(x, y)` coordinates underestimate anterior sagittal knee/hip flexion from pure 0° front view (`Squat`, `Lunge`) and are sensitive to extreme z-axis depth noise (`z` coordinate varies by lighting/model version). Side/45° positioning remains strongly recommended for sagittal exercises.
3. **OS Speech Packs for Hindi & Marathi**:
   - On Windows desktop Chromium without installed Hindi/Marathi system TTS voices, `SpeechSynthesis` reports `UNAVAILABLE` and falls back to audible WebAudio alert beeps + clear Hindi/Marathi on-screen banner instructions. Devices with Android/Windows Hindi & Marathi TTS packs installed will hear spoken guidance automatically.
4. **Initial Background Poll Request**:
   - On initial trainer mount in browser testing, a background `GET /api/reminders/due` XHR logged `status: 0` when cancelled during route mount/auth timing; video validation and workout functionality remained unaffected.
