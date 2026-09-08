/**
 * FitTrack AI - Centralized 3D Exercise & Animation Configuration
 * Configures animation mappings, camera presets, playback speeds, keyframe seeking,
 * equipment props, and biomechanical joint angle overlays for all 15 exercises.
 */

export const EXERCISE_3D_CONFIG = {
  "Squat": {
    animation: "Squat",
    defaultView: "side",
    speed: 0.8,
    cameraPosition: [0, 0.4, 3.5],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: null,
    importantAngles: [
      { name: "Knee Angle", key: "knee", target: "90° at peak ROM" },
      { name: "Hip Angle", key: "hip", target: "Neutral spine (> 60°)" }
    ]
  },
  "Push-up": {
    animation: "PushUp",
    defaultView: "side",
    speed: 0.9,
    cameraPosition: [0, -0.2, 3.6],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "mat",
    importantAngles: [
      { name: "Elbow Angle", key: "elbow", target: "90° flex at bottom" },
      { name: "Spine Alignment", key: "spine", target: "180° straight line" }
    ]
  },
  "Lunge": {
    animation: "Lunge",
    defaultView: "45",
    speed: 0.85,
    cameraPosition: [0, 0.3, 3.6],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "dumbbells",
    importantAngles: [
      { name: "Front Knee", key: "knee", target: "90° flex" },
      { name: "Torso Incline", key: "torso", target: "Upright (> 125°)" }
    ]
  },
  "Bicep Curl": {
    animation: "BicepCurl",
    defaultView: "front",
    speed: 1.0,
    cameraPosition: [0, 0.5, 3.2],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "dumbbells",
    importantAngles: [
      { name: "Elbow Angle", key: "elbow", target: "< 85° contraction" },
      { name: "Elbow Flare", key: "torsoElbow", target: "< 40° pinned to ribs" }
    ]
  },
  "Hammer Curl": {
    animation: "HammerCurl",
    defaultView: "front",
    speed: 1.0,
    cameraPosition: [0, 0.5, 3.2],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "dumbbells",
    importantAngles: [
      { name: "Elbow Angle", key: "elbow", target: "< 85° neutral contraction" },
      { name: "Shoulder Swing", key: "shoulder", target: "Stable (0° swing)" }
    ]
  },
  "Shoulder Press": {
    animation: "ShoulderPress",
    defaultView: "front",
    speed: 0.9,
    cameraPosition: [0, 0.6, 3.4],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "dumbbells",
    importantAngles: [
      { name: "Left Elbow", key: "elbowLeft", target: "> 145° overhead" },
      { name: "Right Elbow", key: "elbowRight", target: "> 145° overhead" }
    ]
  },
  "Lateral Raise": {
    animation: "LateralRaise",
    defaultView: "front",
    speed: 0.85,
    cameraPosition: [0, 0.5, 3.5],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "dumbbells",
    importantAngles: [
      { name: "Abduction Angle", key: "abduction", target: "90° shoulder height" }
    ]
  },
  "Tricep Dip": {
    animation: "TricepDip",
    defaultView: "side",
    speed: 0.9,
    cameraPosition: [0, 0.1, 3.4],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "bench",
    importantAngles: [
      { name: "Elbow Flexion", key: "elbow", target: "90° dip depth" }
    ]
  },
  "Plank": {
    animation: "Plank",
    defaultView: "side",
    speed: 0.5,
    cameraPosition: [0, -0.4, 3.5],
    keyframes: { start: 0.0, middle: 0.5, end: 1.0 },
    equipment: "mat",
    importantAngles: [
      { name: "Spine Alignment", key: "spine", target: "180° rigid plank" }
    ]
  },
  "Sit-up": {
    animation: "SitUp",
    defaultView: "side",
    speed: 0.9,
    cameraPosition: [0, -0.3, 3.5],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "mat",
    importantAngles: [
      { name: "Trunk Flexion", key: "trunk", target: "< 95° to knees" }
    ]
  },
  "Crunch": {
    animation: "Crunch",
    defaultView: "side",
    speed: 1.0,
    cameraPosition: [0, -0.3, 3.4],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "mat",
    importantAngles: [
      { name: "Upper Trunk", key: "trunk", target: "< 110° shoulder lift" }
    ]
  },
  "Leg Raise": {
    animation: "LegRaise",
    defaultView: "side",
    speed: 0.85,
    cameraPosition: [0, -0.3, 3.6],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "mat",
    importantAngles: [
      { name: "Leg Lift Angle", key: "leg", target: "< 120° toward vertical" },
      { name: "Knee Straightness", key: "knee", target: "> 135° straight legs" }
    ]
  },
  "Jumping Jack": {
    animation: "JumpingJack",
    defaultView: "front",
    speed: 1.1,
    cameraPosition: [0, 0.4, 3.8],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: null,
    importantAngles: [
      { name: "Wrist Overhead", key: "wrists", target: "Above shoulder Y-level" },
      { name: "Leg Spread", key: "legSpread", target: "> 0.15 frame distance" }
    ]
  },
  "Mountain Climber": {
    animation: "MountainClimber",
    defaultView: "side",
    speed: 1.2,
    cameraPosition: [0, -0.4, 3.6],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "mat",
    importantAngles: [
      { name: "Knee Drive", key: "kneeDist", target: "< 0.22 hip distance" },
      { name: "Plank Spine", key: "spine", target: "> 135° straight back" }
    ]
  },
  "Burpee": {
    animation: "Burpee",
    defaultView: "45",
    speed: 0.95,
    cameraPosition: [0, 0.1, 4.0],
    keyframes: { start: 0.0, middle: 0.5, end: 0.95 },
    equipment: "mat",
    importantAngles: [
      { name: "Sequence Stage", key: "stage", target: "Plank → Stand → Jump" }
    ]
  }
};

/**
 * Standard Humanoid Bone Name Mapping
 */
export const BONE_MAPPING = {
  hips: ["Hips", "mixamorigHips", "pelvis", "root"],
  spine: ["Spine", "mixamorigSpine", "spine_01"],
  spine1: ["Spine1", "mixamorigSpine1", "spine_02"],
  chest: ["Spine2", "mixamorigSpine2", "chest"],
  neck: ["Neck", "mixamorigNeck", "neck"],
  head: ["Head", "mixamorigHead", "head"],
  leftShoulder: ["LeftShoulder", "mixamorigLeftShoulder", "shoulder_l"],
  leftArm: ["LeftArm", "mixamorigLeftArm", "upperarm_l"],
  leftForearm: ["LeftForeArm", "mixamorigLeftForeArm", "lowerarm_l"],
  leftHand: ["LeftHand", "mixamorigLeftHand", "hand_l"],
  rightShoulder: ["RightShoulder", "mixamorigRightShoulder", "shoulder_r"],
  rightArm: ["RightArm", "mixamorigRightArm", "upperarm_r"],
  rightForearm: ["RightForeArm", "mixamorigRightForeArm", "lowerarm_r"],
  rightHand: ["RightHand", "mixamorigRightHand", "hand_r"],
  leftHip: ["LeftUpLeg", "mixamorigLeftUpLeg", "thigh_l"],
  leftKnee: ["LeftLeg", "mixamorigLeftLeg", "calf_l"],
  leftFoot: ["LeftFoot", "mixamorigLeftFoot", "foot_l"],
  rightHip: ["RightUpLeg", "mixamorigRightUpLeg", "thigh_r"],
  rightKnee: ["RightLeg", "mixamorigRightLeg", "calf_r"],
  rightFoot: ["RightFoot", "mixamorigRightFoot", "foot_r"]
};
