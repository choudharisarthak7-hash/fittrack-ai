# FitTrack AI — Pose Detection Review & Changes

## What was found

1. **Stale landmark reuse:** the smoothing layer could carry a previous joint position for up to three frames. The carried landmark retained a usable visibility score, so form logic could treat an old position as a current observation.
2. **Weak bilateral validation:** some two-arm/two-leg exercises could pass readiness when only one side was visible.
3. **Incomplete same-side chains:** arm-based checks could proceed without the hip on the same side, weakening torso-swing and alignment checks.
4. **Camera-view mismatch:** the app called the pose analyzer with no explicit camera mode, so a front camera could still run checks designed for side/45-degree views.
5. **Tracking interruptions:** low-confidence frames could reset the rep state even when the interruption was temporary.

## Changes made

- Carried-over landmarks now have zero effective confidence for analysis. They may remain useful for visual smoothing, but they are not accepted as fresh evidence for form validation.
- Bilateral exercise checks now require the configured landmarks on both sides.
- Arm-based checks require a fresh shoulder–elbow–wrist–hip chain on the same side.
- The camera workout explicitly declares `cameraView: 'front'`.
- A conservative view-compatibility guard prevents the app from validating/counting front-view reps for exercises whose setup guidance requires a side/45-degree view.
- Low-confidence frames preserve the current rep state rather than immediately replacing it with an empty state.

## Front-camera compatibility from the current exercise registry

### Front view supported
Bicep Curl, Hammer Curl, Shoulder Press, Lateral Raise, Arm Circles, Shoulder Warm-up, Russian Twist, Jumping Jack, High Knees, Marching in Place.

### Front view supported with limitations
Squat, Calf Raise. Front view can help with movement and knee/leg alignment, but depth/heel mechanics are less reliable than a suitable side view.

### Side/45-degree view required
Push-up, Tricep Dip, Tricep Extension, Front Raise, Lunge, Glute Bridge, Leg Raise, Wall Sit, Plank, Crunch, Sit-up, Bicycle Crunch, Mountain Climber, Burpee.

The app intentionally asks the user to adjust the camera for these exercises instead of claiming a correct form result from an unsuitable front view.

## Verification performed

- Frontend Node test suite: 12 passed, 0 failed, 3 skipped.
- The skipped tests require Three.js to be installed.
- Existing synthetic pose suite: 26 exercise entries / 41 labeled trials passed. This is regression coverage only, **not real-world accuracy proof**.
- Backend pytest suite: 5 passed.
- Python backend compilation: passed.
- Frontend production build was not verified because `npm ci` did not complete in this environment.

## Real-world validation still required

No real webcam recording was included with this request. Therefore, this build has **not** been validated against actual people, camera distances, lighting, clothing, body shapes, movement speeds, or deliberate incorrect reps.

For real-world validation, record short clips with:
- the full body visible and camera fixed at the front;
- one clip with 3–5 correct reps;
- one clip with 3–5 deliberately incorrect reps;
- the exercise name and the specific fault (e.g. half squat, knees collapsing inward, torso swinging).

A single front-facing RGB camera cannot reliably infer every 3D movement or subtle joint fault. The system should report low confidence or request another camera angle rather than invent certainty.
