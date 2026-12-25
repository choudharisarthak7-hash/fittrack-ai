# FitTrack AI — Per-Exercise Test Checklist & Form Coverage

All 26 exercises defined in `EXERCISE_REGISTRY` (`frontend/src/utils/exerciseRegistry.js`) have dedicated kinematic analyzers in `frontend/src/utils/poseAnalyzer.js` and are automated across the 7-scenario test matrix in `frontend/tests/all26ExercisesChecklist.test.mjs`, `frontend/tests/poseAnalyzer.test.mjs`, `frontend/tests/poseAnalyzerComprehensive.test.mjs`, and `frontend/tests/sensitivityMatrix.test.mjs`.

## Legend
- **Front View Support**:
  - `full`: Fully validated from Front View (`cameraView = 'front'`).
  - `limited`: Front view tracks alignment, valgus, symmetry, and cadence; **Side or 45° View** recommended for sagittal depth accuracy (`Squat`, `Calf Raise`).
  - `unsupported`: Front view reliably blocked before rep counting; **Side or 45° View** is requested via `warn_front_view_required_side`.

---

## Automated 7-Scenario Verification (55/55 Frontend Tests Passing, 7/7 Backend Tests Passing)

Every exercise below is tested for:
1. **Correct complete repetition** (full ROM + valid alignment + temporal stability)
2. **Incorrect posture** (exercise-specific multi-rule form violations)
3. **Incomplete repetition** (half-ROM never counted valid; flagged incomplete when threshold exceeded)
4. **Incorrect starting position** (`WAITING` / wrong start stance rejected)
5. **Missing or low-confidence landmarks** (`NO_PERSON` / `ADJUST_CAMERA` -> `TRACKING_UNAVAILABLE`)
6. **Temporary camera tracking loss** (2-frame drop handled via `smoothLandmarksAdaptive` without double-counting)
7. **Wrong camera angle** (`front` blocks all 14 `unsupported` exercises; `side` enables them)

| # | Exercise | Front View Support | Primary Metrics & Joint Rules | Mistakes Detected | Automated Suite | Live Human Webcam Recording |
|---|---|---|---|---|---|---|
| 1 | **Bicep Curl** | `full` | Elbow angle, upper-arm swing, forward Z-drift, torso lean/swing, shoulder elevation, bilateral symmetry | Elbow swing out, forward elbow lift, torso swinging, shoulder shrug (`warn_shoulder_elevation`), uneven bilateral curl, incomplete curl/extension | Passed (Unit + Matrix) | Pending live user recording |
| 2 | **Hammer Curl** | `full` | Same + neutral wrist forearm drift | Elbow drift, forward elbow swing, torso swing, shoulder shrug, lateral wrist flair | Passed (Unit + Matrix) | Pending live user recording |
| 3 | **Shoulder Press** | `full` | Bilateral elbow angle (`max`/`min`), wrist height above shoulder norm, torso lean, arch compression, shoulder tilt | Partial overhead extension, one-arm lagging/uneven press, back arching (`warn_shoulder_arch`), shoulder elevation | Passed (Unit + Matrix) | Pending live user recording |
| 4 | **Lateral Raise** | `full` | Bilateral abduction, elbow angle, trunk lean, symmetry, nose-to-shoulder neck-gap ratio | Raising too high (`warn_lateral_height`), bent elbows, torso leaning, asymmetrical lift, shoulder shrugging (`warn_shoulder_elevation`) | Passed (Unit + Matrix) | Pending live user recording |
| 5 | **Arm Circles** | `full` | Radial sweep angle (`thetaDeg >= 300°`), elbow angle, trunk lean, peak elevation, bilateral delta | Leaning torso, bent elbows, tiny/shallow circles, asymmetrical two-arm drop (while allowing single-arm circles) | Passed (Unit + Matrix) | Pending live user recording |
| 6 | **Shoulder Warm-up** | `full` | Bilateral shoulder abduction, trunk lean, symmetry | Torso leaning, asymmetrical arms, incomplete overhead sweep | Passed (Unit + Matrix) | Pending live user recording |
| 7 | **Russian Twist** | `full` | Mid-wrist offset / shoulder width, torso recline angle, wrist separation | Sitting upright (`warn_lean_back_twist`), unclasped wandering hands, lateral hip tilt | Passed (Unit + Matrix) | Pending live user recording |
| 8 | **Jumping Jack** | `full` | Shoulder elevation angle, ankle spread / shoulder width ratio, elbow extension | Not spreading legs wide enough (`warn_jack_legs`), feet left apart on return, T-rex bent elbows (`warn_bicep_extend`), asymmetrical arms | Passed (Unit + Matrix) | Pending live user recording |
| 9 | **High Knees** | `full` | Normalized hip-to-knee vertical drop ratio, trunk lean, lateral hip tilt | Leaning torso, lateral hip sway (`warn_squat_uneven`), holding 1 knee up without alternating | Passed (Unit + Matrix) | Pending live user recording |
| 10 | **Marching in Place** | `full` | Normalized hip-to-knee drop ratio, trunk lean, lateral hip tilt | Leaning torso, lateral hip sway | Passed (Unit + Matrix) | Pending live user recording |
| 11 | **Squat** | `limited` (Front tracks knees/hips/torso; Side best for depth) | Knee angle + front foreshortening, torso compression ratio, trunk lean, knee-to-ankle/hip valgus, bilateral knee/shoulder symmetry, heel lift | Stiff-leg waist bow (`warn_squat_hinge_only`), shallow depth, bottom collapse (`warn_squat_deep`), knee valgus (`warn_squat_valgus`), uneven hips/shoulders (`warn_squat_uneven`), heels lifting, forward torso lean | Passed (Unit + Matrix) | Presenter MP4 verified Pose Lock & Angles; dynamic squat rep recording pending |
| 12 | **Calf Raise** | `limited` | Foot-index to heel lift ratio, knee angle, trunk lean | Bending knees (`warn_keep_knees_straight`), forward torso lean (`warn_torso_upright`), insufficient heel rise | Passed (Unit + Matrix) | Pending live user recording |
| 13 | **Push-up** | `unsupported` (Side / 45° required) | Elbow angle, shoulder-hip-ankle alignment & signed vertical offset, bilateral elbow flare | Sagging hips (`warn_pushup_spine`), piked hips (`warn_pushup_hips_high`), asymmetrical/flared elbows, shallow chest depth | Passed (Unit + Matrix) | Pending live user recording |
| 14 | **Tricep Dip** | `unsupported` (Side required) | Elbow angle, trunk lean, bilateral elbow symmetry | Excess forward lean (`warn_torso_upright`), uneven elbows, shallow dip | Passed (Unit + Matrix) | Pending live user recording |
| 15 | **Tricep Extension** | `unsupported` (Side required) | Elbow extension angle, upper-arm angle stability, trunk lean | Moving upper arm/elbow forward (`warn_bicep_elbow`), torso sway (`warn_torso_upright`), incomplete lockout | Passed (Unit + Matrix) | Pending live user recording |
| 16 | **Front Raise** | `unsupported` (Side / 45° required) | Hip-shoulder-wrist elevation, elbow angle, trunk lean | Swinging arms above shoulder line, bent elbows, torso lean | Passed (Unit + Matrix) | Pending live user recording |
| 17 | **Lunge** | `unsupported` (Side / 45° required) | Front/min knee angle, hip angle, trunk lean, knee valgus, hip drop | Excess forward lean, insufficient depth (`warn_lunge_depth`), knee caving inward (`warn_lunge_knee_in`), uneven hip tilt | Passed (Unit + Matrix) | Pending live user recording |
| 18 | **Glute Bridge** | `unsupported` (Side required) | Shoulder-hip-knee angle, signed hip offset, knee bend angle, hip level tilt | Hyperextending lumbar (`warn_pushup_hips_high`), straight legs (`warn_bend_knees_bridge`), pelvic twist (`warn_squat_uneven`) | Passed (Unit + Matrix) | Pending live user recording |
| 19 | **Leg Raise** | `unsupported` (Side required) | Shoulder-hip-ankle/knee angle, knee straightness | Bending knees (`warn_keep_knees_straight`), insufficient raise height | Passed (Unit + Matrix) | Pending live user recording |
| 20 | **Wall Sit** | `unsupported` (Side required) | Sustained knee angle (hold interval 5s), trunk lean | Sitting too high (`warn_squat_go_deeper`), sinking too deep, leaning forward | Passed (Unit + Matrix) | Pending live user recording |
| 21 | **Plank** | `unsupported` (Side required) | Body angle (5s hold interval), signed hip offset, elbow-under-shoulder alignment | Hips sagging (`warn_plank_sagging`), hips piked (`warn_pushup_hips_high`), elbows pitched too far forward (`warn_plank_arms`) | Passed (Unit + Matrix) | Pending live user recording |
| 22 | **Crunch** | `unsupported` (Side required) | Shoulder-hip-knee trunk angle, knee setup check, baseline hip lift | Lifting hips off mat (`warn_keep_hips_on_mat`), partial ROM | Passed (Unit + Matrix) | Pending live user recording |
| 23 | **Sit-up** | `unsupported` (Side required) | Full shoulder-hip-knee angle, baseline ankle lift | Feet lifting (`warn_squat_heels`), unbent legs (`warn_adjust_camera`), partial sit-up | Passed (Unit + Matrix) | Pending live user recording |
| 24 | **Bicycle Crunch** | `unsupported` (Side required) | Normalized opposite elbow-to-knee cross distance, torso lean back | Sitting upright (`warn_lean_back_twist`), holding side without neutral reset | Passed (Unit + Matrix) | Pending live user recording |
| 25 | **Mountain Climber** | `unsupported` (Side required) | Shoulder-to-knee drive ratio, plank hip alignment | Hips sagging or piked (`warn_plank_sagging`, `warn_pushup_hips_high`), shallow knee drive | Passed (Unit + Matrix) | Pending live user recording |
| 26 | **Burpee** | `unsupported` (Side required) | Vertical torso angle transitions, body plank angle, knee/hand depth | Plank hip sag (`warn_plank_sagging`), incomplete floor drop (`warn_full_rom`) | Passed (Unit + Matrix) | Pending live user recording |

## Webcam Testing Guide
1. Open `http://localhost:5174/ai-trainer` (or via Dashboard -> AI Trainer).
2. Ensure full upper/lower body required for the selected exercise is inside frame (stand ~2–3 meters back for full-body movements like Squat or Jumping Jack).
3. Select **Front View** for the 10 full front-view exercises + Squat/Calf Raise alignment checks; switch camera or body 45°–90° and choose **Side / 45° View** for the 14 sagittal/mat exercises.
4. Click **Start** / **Calibrate** in clean starting posture (`WAITING -> START_POSITION`), perform 2 valid reps, 2 faulty reps (e.g., knee valgus or torso swing), and 2 half-ROM reps, and verify separate counts + **Rejected Reps** reasons + audio/voice announcements.
