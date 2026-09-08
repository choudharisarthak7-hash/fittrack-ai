# FitTrack AI - 3D Exercise Reference & Skeletal Animation Workflow

This document outlines the standard engineering workflow for capturing real exercise references, extracting biomechanical thresholds via MediaPipe Pose, retargeting skeletal animations in Blender, and integrating 3D demonstrations into FitTrack AI.

---

## 1. Biomechanical Reference Pipeline Architecture

`	ext
REAL EXERCISE REFERENCE VIDEO / MOCAP
                 │
                 ▼
     MEDIAPIPE POSE EXTRACTION
(Joint Angles, Velocity, Keyframe Stages)
                 │
                 ▼
     SKELETAL ANIMATION RETARGETING
  (Blender / Mixamo Humanoid Rigging)
                 │
                 ▼
       BAKED GLB EXPORT & CACHE
     (frontend/public/models/ & /animations/)
                 │
                 ▼
      FITTRACK AI 3D GUIDE ENGINE
 (TrainerModel.jsx & ExerciseReferenceComparison.jsx)
                 │
                 ▼
     MEDIAPIPE AI CAMERA EVALUATION
 (Shared thresholds in exerciseBiomechanics.js)
`

---

## 2. Step 1: Reference Video Recording & Acquisition

### Camera & Capture Specifications
- **Resolution**: 1080p @ 60 FPS (or 30 FPS minimum).
- **Framing**: Full body visible from head to feet with 15% margin on top and bottom.
- **Lighting**: Bright, even studio lighting with clear contrast between body/clothing and background.
- **Recommended Angles per Exercise Category**:
  - **Side View**: Squat, Push-up, Plank, Sit-up, Crunch, Leg Raise, Tricep Dip.
  - **Front View**: Bicep Curl, Hammer Curl, Shoulder Press, Lateral Raise, Jumping Jack.
  - **45° Angle**: Lunge, Mountain Climber, Burpee.

### File Placement
Store curated reference clips under:
`	ext
frontend/public/reference-videos/<exercise-id>.mp4
`
Examples:
- rontend/public/reference-videos/squat.mp4
- rontend/public/reference-videos/shoulder-press.mp4
- rontend/public/reference-videos/burpee.mp4

---

## 3. Step 2: Biomechanical Trajectory Extraction (MediaPipe Pose)

Extract normalized joint angles and keyframe stage timestamps for each exercise clip using FitTrack AI's poseAnalyzer.js utilities (calculateAngle, smoothAngle, EXERCISE_THRESHOLDS).

### Keyframe Stage Definition (exerciseReferenceConfig.js)
Map exercise reps into discrete keyframe stages rather than generic start/mid/end:
- **Shoulder Press**: start (0%) → pressEarly (20%) → pressMid (35%) → 	opOverhead (50%) → lowerMid (75%) → 
eturn (100%).
- **Burpee**: standing (0%) → squatDown (15%) → handsFloor (25%) → plankEntry (38%) → plankPushup (50%) → eetForward (65%) → 
ise (78%) → jumpOverhead (90%) → landing (100%).

---

## 4. Step 3: Skeletal Retargeting & Blender Cleanup

1. **Import Rig**: Load 	rainer.glb (Standard Mixamo / GLTF Humanoid Skeleton) into Blender.
2. **Bone Mapping**: Ensure target bones map cleanly:
   - Pelvis / Root: Hips
   - Spine: Spine, Spine1, Spine2
   - Upper Limbs: LeftShoulder, LeftArm, LeftForeArm, LeftHand
   - Lower Limbs: LeftUpLeg, LeftLeg, LeftFoot
3. **Keyframe Alignment**:
   - Align start position with hands beside shoulders for Shoulder Press, high plank for Push-up, or upright standing for Squat.
   - Adjust hip/pelvis root translation so feet remain planted on floor during standing exercises.
4. **Cleanup Checklist**:
   - [x] Zero mesh interpenetration.
   - [x] No hyperextended knees or elbows.
   - [x] Hands meet floor/bench where required (Push-up, Plank, Tricep Dip).
   - [x] Symmetrical left/right movement for bilateral exercises.
5. **Export**: Export as binary GLB with embedded AnimationClips (gLTF 2.0 (.glb) format).

---

## 5. Step 4: FitTrack AI Engine Integration

1. Configure asset entry in rontend/src/utils/exerciseReferenceConfig.js.
2. Link MediaPipe form thresholds in rontend/src/utils/exerciseBiomechanics.js.
3. Test 60 FPS playback in <TrainerModel> and synchronized comparison mode in <ExerciseReferenceComparison>.
4. Verify build using 
pm run build.
