# Blender 3D Model & Animation Retargeting Guide

This guide explains how to prepare, retarget, bake, and export rigged 3D human models and skeletal animations for **FitTrack AI**.

---

## 🛠️ Step-by-Step Blender Workflow

### 1. Open Rigged Human Avatar in Blender
1. Download a rigged human character model (e.g., Mixamo character, MakeHuman, or custom GLTF avatar).
2. Open Blender and import your character model (`File > Import > glTF 2.0 (.glb/.gltf)` or `.fbx`).
3. Verify that the armature skeleton contains standard humanoid bone chains (Hips, Spine, Shoulders, Arms, Legs).

### 2. Import Exercise Animations
1. Download or record your target exercise motion capture / animation file (e.g. `Squat.fbx`, `PushUp.fbx`).
2. Import the animation armature into your Blender scene.

### 3. Retarget Animation to Human Skeleton
1. Use Blender's **Rokoko Studio Live** or **Auto-Rig Pro / Dope Sheet** retargeting tool.
2. Select the Source Armature (Exercise Motion) and Target Armature (Human Avatar).
3. Map corresponding bones:
   - `Hips` → `Hips`
   - `LeftUpLeg` → `LeftUpLeg`
   - `LeftLeg` → `LeftLeg`
   - `RightArm` → `RightArm`
   - etc.

### 4. Correct Joint Offsets & Overlaps
1. Switch to **Pose Mode** on your character armature.
2. Scrub through the timeline and inspect joint rotations from Front, Side, and Top orthographic views.
3. Ensure feet remain planted on ground level (`Z = 0`) without clipping into the floor or floating.

### 5. Bake Animation
1. Select your target character armature.
2. Navigate to `Object > Animation > Bake Action...`.
3. Set Frame Range (e.g. `Start: 1`, `End: 60`).
4. Enable **Only Selected Bones**, **Visual Keying**, and **Clear Constraints**.
5. Click **OK** to bake keyframes onto the skeleton.

### 6. Export Binary GLTF (.glb)
1. Select your character mesh and armature.
2. Go to `File > Export > glTF 2.0 (.glb)`.
3. Export settings:
   - **Format**: `glTF Binary (.glb)`
   - **Include**: `Selected Objects` checked
   - **Transform**: `Y+ Up` checked
   - **Animation**: `Animation` checked, `Group by NLA Track` checked
4. Save the file to `frontend/public/models/trainer.glb`.

---

## ⚙️ Config Integration in FitTrack AI
Once exported, register any custom animation clips in `frontend/src/utils/exercise3DConfig.js`:

```javascript
export const EXERCISE_3D_CONFIG = {
  squat: {
    animation: "Squat",
    defaultView: "side",
    speed: 0.8,
    cameraPosition: [0, 0.4, 3.5],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: null,
    importantAngles: ["knee", "hip"]
  }
};
```
