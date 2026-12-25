# FitTrack AI — 3D Anatomical Exercise System Verification Report

**Date:** 2026-12-25  
**Scope:** Integration of licensed anatomical 3D models (`human-muscle-rig` v1.1.1, CC BY 4.0, adapted from BodyParts3D © DBCLS), palette-texture muscle activation highlighting (`#FF3038` primary / `#B83F46` secondary), realistic dumbbell & Olympic barbell equipment synchronization, all 37 catalog exercises, interactive viewer controls, and regression verification on the existing FitTrack AI frontend.

---

## 1. Environment

- OS: Windows (PowerShell 5.1)
- Node.js / npm: installed (`node --test` runner, `three@^0.161.0`, `vite@5.4.21`)
- Browser used for WebGL verification: `C:\Program Files\Google\Chrome\Application\chrome.exe` (`Chrome/159.0.8154.108`, headless SwiftShader WebGL2)

---

## 2. Automated Verification Commands & Actual Results

| Check | Command | Result | Details |
|---|---|---|---|
| **Unit & Biomechanics Tests** | `npm test` (`node --test tests/*.test.mjs`) | **PASS (96/96)** | 96 passed, 0 failed, 0 cancelled, 0 skipped (~748 ms) |
| **Linting** | `npm run lint` | **NOT AVAILABLE** | `eslint` is not installed or listed in `devDependencies` of the supplied `package.json` (`'eslint' is not recognized as an internal or external command`). |
| **Production Build** | `npm run build` (`vite build`) | **PASS** | 2,988 modules transformed; `dist/index.html` (2.14 kB), `dist/assets/index-CmnsZsXu.css` (103.59 kB), `dist/assets/index-D0zGDFYl.js` (2,509.37 kB). Non-fatal Vite chunk-size warning (>500 kB) remains from pre-existing app bundle. |

### New Unit Test Suites Added

1. **`tests/anatomyMappingRegistry.test.mjs`** (5 tests — all passed):
   - Confirms all 26 `EXERCISE_REGISTRY` exercises, all 15 `EXERCISE_GUIDES` exercises, all 36 `EXERCISE_3D_CATALOG` exercises, `'Barbell Squat'`, and `'Biceps Curl'` alias resolve to valid anatomical motion specs and muscle mappings (37 total exercises).
   - Confirms **every** structure ID in `primary`, `secondary`, and `stabilizers` exists in **both** `human-muscle-rig.json` (male) and `human-muscle-rig.female.json` (female).
   - Confirms zero role overlap (`primary` / `secondary` / `stabilizers`) and strict bilateral left/right symmetry (`_r` ↔ `_l` mirror pairs).
   - Confirms `Biceps Curl` (`dumbbells`) targets `biceps_brachii_long`, `biceps_brachii_short`, and `brachialis` as primary and `brachioradialis` as secondary.
   - Confirms `Barbell Squat` (`barbell`, `clipName: 'squat'`, `barbellIk: true`) targets quadriceps (`rectus_femoris`, `vastus_*`) and `gluteus_maximus` as primary, `adductor_magnus` as secondary, and `erector_spinae` / `rectus_abdominis` as stabilizers.
   - Confirms `surface` fascia expansion (`erector_spinae_r` → `thoracolumbar_fascia_r`), left/right side filtering, unknown-exercise honest fallback (`supported: false`), and `MuscleActivationManager` `2048×8` palette writes (`#FF3038` peak / toggle off reset / UV-to-structure picking).

2. **`tests/anatomicalRigSolver.test.mjs`** (4 tests — all passed):
   - Verifies 76-joint initialization on both male and female metadata, scapulohumeral rhythm, clavicle follow driver, soft-tissue ease joints (`_ease1`/`_ease2`), joint limit clamping, and normalized palm grip anchors (`palm_r`/`palm_l`).
   - Verifies alternating **Biceps Curl** raises right hand toward shoulder while left arm stays extended (and vice versa in second half of cycle), with realistic finger-curl grip angles.
   - Verifies **Barbell Squat** lowers pelvis cleanly with coordinated hip/knee flexion and grounded feet near `y = 0`.
   - Verifies all **37 exercises** solve cleanly at `t = 0, 0.25, 0.5, 0.75, 1.0` to finite unit quaternions and produce distinct pose signatures (≥ 30 unique mid-phase poses).

3. **Existing Regression Suites** (87 tests — all passed):
   - `all26ExercisesChecklist.test.mjs` (27/27)
   - `exerciseAnimations3D.test.mjs` (3/3)
   - `humanRigAnimator.test.mjs` (4/4 — now passing with Three.js installed)
   - `introPresenter.test.mjs` (7/7)
   - `invalidRepCounting.test.mjs` (5/5)
   - `muscleActivation.test.mjs` (4/4)
   - `poseAnalyzer.test.mjs` (11/11)
   - `poseAnalyzerComprehensive.test.mjs` (8/8)
   - `voiceCoach.test.mjs` & `voiceCoachAudioTelemetry.test.mjs` (4/4)
   - `wearables.test.mjs` (7/7)
   - `workoutSyncAndPriority.test.mjs` (7/7)

---

## 3. Real Browser WebGL2 Verification (Headless Chrome)

Tested against the built production `dist/` served over localhost (`127.0.0.1`) with an in-process mock returning 200 JSON for `/api/auth/me` and `/api/*` so the real `<ProtectedRoute>` and `/exercise-3d` page could be rendered without modifying authentication code.

- **Public route regression checks:** `/welcome` (rendered OK), `/login` (rendered OK), `/register` (rendered OK).
- **Console errors:** `0` (`[]`).
- **Failed asset / network requests (final pass):** `0` (`[]`) — both male (`1.54 MB`) and female (`1.56 MB`) meshopt GLB models and JSON metadata loaded cleanly with zero 404s.
- **Interactive UI checks executed:**
  - `Biceps Curl` alias URL query resolution (`?exercise=Biceps%20Curl`).
  - Camera presets (`3/4`, `Front`, `Back`, `Right`).
  - Playback scrub (`0%–100%`), `Start` phase jump, repetition counter incrementing (`Reps: 0` → `1` → `2` → `4` across animated cycles).
  - Primary / Secondary highlight toggle (confirmed turning `Primary` off clears bright red biceps highlight cleanly).
  - Male ↔ Female anatomical model switching (confirmed distinct female BodyParts3D skeleton and muscle proportions load cleanly).
  - Surface ↔ X-Ray mode toggle (confirmed translucent muscle veil and full underlying skeleton/bones + active red biceps visible).
  - Mobile portrait viewport (`390×844`, DPR 2) layout and camera distance scaling.

### Visual Defects Found & Fixed During Screenshot Inspection

1. **Barbell placement flipped anterior:** Initial `crossVectors(barAxis, spineUp)` produced `+Z` (front of neck). Fixed to `crossVectors(spineUp, barAxis)` (`-Z`), placing the Olympic barbell solidly across the posterior upper trapezius shelf with both hands gripping the shaft via two-bone arm IK.
2. **Missing `meta.patches[]` cell inheritance:** Carved deep-muscle window cells (`336–381`) in `human-muscle-rig` left gray gaps across `gluteus_maximus`, `rectus_femoris`, `vastus_lateralis`, and `vastus_medialis`. Implemented patch-cell inheritance in `MuscleActivationManager.js` so all primary/secondary muscles render seamlessly across the surface.
3. **Studio floor seam artifact:** The `ContactShadows` plane produced a visible dark rectangle inside the gray circular floor. Replaced with a pure-black shadow-catcher (`<shadowMaterial />`) and removed the redundant `ContactShadows` pass for pure `#000000` studio aesthetics and lower GPU overhead.
4. **Hip-hinge leg counter-rotation:** `Dumbbell Row`, `Romanian Deadlift`, and `Hamstring Stretch` tilted the thighs along with `pelvis.flexion`. Added hip counter-flexion so legs stay planted upright on the floor while the torso hinges forward cleanly.
5. **Headroom & mobile framing:** Adjusted `Barbell Squat`, `Squat`, `Bicep Curl`, `Shoulder Press`, and `Jumping Jack` camera distances/targets and added portrait aspect-ratio pullback scaling in `CameraController.jsx` so full body and barbell plates fit inside both desktop (`1440×1040`) and mobile (`390×844`) viewports.
6. **Structure metadata tooltip key:** Updated hover/click detail panel to read `structure.names.en` and `structure.names.la` (matching the actual JSON schema).

### Exercises Visually Inspected in Headless Chrome WebGL2 Renders

- **Bicep Curl** (3/4 peak, front peak, back peak, right side peak, start extended, female peak, X-Ray mode, primary toggled off)
- **Barbell Squat** (3/4 depth, side depth, back depth, 3/4 standing, mobile `390×844` depth)
- **Push-up** (peak depth on mat)
- **Shoulder Press** (overhead lockout with dumbbells)
- **Dumbbell Row** (bent-over peak pull with dumbbells, re-verified after leg fix)
- **Romanian Deadlift** (hip-hinge peak stretch with dumbbells, re-verified after leg fix)
- **Lunge** (forward split lunge depth)
- **Jumping Jack** (overhead star, re-verified after headroom fix)
- **Hamstring Stretch** (hinged stretch, verified after leg fix)

---

## 4. Asset Licensing & Attribution

The bundled anatomical models in `public/models/anatomy/` are **human-muscle-rig v1.1.1** (male & female meshopt GLBs + JSON metadata + `human-muscle-rig.NOTICE.md`), verified by SHA-256 against the official GitHub release:

- `human-muscle-rig-male-1.1.1.zip`: `2C211D55FE206A36A424148C1C5F18689922FE29B2F0AE731B1CAB9257FE7421`
- `human-muscle-rig-female-1.1.1.zip`: `1CB7AE2EA2EACDAD8593F27FAB95E0A38BDE4F439233650A48D6B232D9B5F30A`

> human-muscle-rig © 2026 Robin Neubauer, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Adapted from BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (https://dbarchive.biosciencedbc.jp/en/bodyparts3d/).

---

## 5. Honest Limitations & Unexecuted Checks

- **Educational visualization only:** Muscle highlights illustrate anatomical mover roles (primary `#FF3038`, secondary `#B83F46`, subtle stabilizers), **not** sensor-measured EMG activation or hypertrophy predictions.
- **ESLint not run:** `eslint` is absent from the project's `devDependencies`, so `npm run lint` could not execute.
- **Visual inspection coverage:** 9 of the 37 catalog exercises were individually screenshotted in headless Chrome WebGL2; all 37 exercises were validated mathematically via Node tests (finite unit quaternions, valid muscle IDs across male & female metadata, bilateral symmetry, distinct mid-phase poses).
- **Backend API & physical devices:** No backend server is included in this frontend repository, so live authenticated API flows (workouts CRUD, profile sync, reminders push, diet catalog, live MediaPipe webcam) were not executed end-to-end against a real backend. Testing was performed on headless Chrome SwiftShader WebGL2, not on physical iOS/Android GPUs.
- **Headless verification vs manual user orbit:** Camera preset buttons and zoom/damping config were tested via DOM interaction; physical touch pinch-zoom and trackpad drag smoothness should be spot-checked on target mobile/desktop hardware.
- **Equipment physics:** Dumbbell and barbell grips are kinematically constrained (`palm_r`/`palm_l` anchors and two-bone arm IK on the posterior upper-trap shelf) rather than rigid-body physics simulations.
