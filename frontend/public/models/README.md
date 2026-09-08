# FitTrack AI - 3D Rigged Humanoid Model Directory

Place your custom rigged 3D human avatar file here:

```text
frontend/public/models/trainer.glb
```

## 🦴 Expected Bone Structure & Naming
The 3D guide automatically maps standard Mixamo / GLTF humanoid skeletons:

- `Hips`
- `Spine`, `Spine1`, `Spine2`
- `Neck`, `Head`
- `LeftShoulder`, `LeftArm`, `LeftForeArm`, `LeftHand`
- `RightShoulder`, `RightArm`, `RightForeArm`, `RightHand`
- `LeftUpLeg`, `LeftLeg`, `LeftFoot`
- `RightUpLeg`, `RightLeg`, `RightFoot`

## 🎭 Embedded Animation Clips
If embedding all 15 exercise animations into `trainer.glb`, name the animation clips:
1. `Squat`
2. `PushUp`
3. `Lunge`
4. `BicepCurl`
5. `HammerCurl`
6. `ShoulderPress`
7. `LateralRaise`
8. `TricepDip`
9. `Plank`
10. `SitUp`
11. `Crunch`
12. `LegRaise`
13. `JumpingJack`
14. `MountainClimber`
15. `Burpee`

## 🛡️ Fallback System
If `trainer.glb` is not present, FitTrack AI automatically renders the built-in procedural rigged 3D humanoid avatar with full interactive animation controls (Play/Pause, Timeline Seek, Speed Controls, Camera Angle Presets, Joint Angle Overlays, and Fitness Props).
