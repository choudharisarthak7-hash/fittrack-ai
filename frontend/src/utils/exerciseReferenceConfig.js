/**
 * FitTrack AI - Centralized Exercise Reference & Animation Config
 * Maps reference videos, GLTF animation clips, camera orientation, equipment props,
 * and exercise-specific keyframe stages for all 15 exercises.
 */

export const EXERCISE_REFERENCE_CONFIG = {
  'Squat': {
    id: 'squat',
    name: 'Squat',
    referenceVideo: '/reference-videos/squat.mp4',
    animation: 'Squat',
    defaultView: 'side',
    preferredAnalysisView: 'side',
    secondaryView: '45',
    orientation: 'standing',
    equipment: null,
    keyframes: {
      start: 0.0,
      squatMid: 0.25,
      bottom: 0.50,
      riseMid: 0.75,
      return: 1.00
    }
  },
  'Push-up': {
    id: 'pushup',
    name: 'Push-up',
    referenceVideo: '/reference-videos/push-up.mp4',
    animation: 'PushUp',
    defaultView: 'side',
    preferredAnalysisView: 'side',
    secondaryView: '45',
    orientation: 'horizontal_face_down',
    equipment: 'mat',
    keyframes: {
      highPlank: 0.0,
      descending: 0.25,
      bottomChest: 0.50,
      ascending: 0.75,
      topPlank: 1.00
    }
  },
  'Lunge': {
    id: 'lunge',
    name: 'Lunge',
    referenceVideo: '/reference-videos/lunge.mp4',
    animation: 'Lunge',
    defaultView: 'side',
    preferredAnalysisView: 'side',
    secondaryView: '45',
    orientation: 'standing',
    equipment: null,
    keyframes: {
      standing: 0.0,
      stepForward: 0.25,
      deepLunge: 0.50,
      pushBack: 0.75,
      returnStanding: 1.00
    }
  },
  'Bicep Curl': {
    id: 'bicep_curl',
    name: 'Bicep Curl',
    referenceVideo: '/reference-videos/bicep-curl.mp4',
    animation: 'BicepCurl',
    defaultView: 'front',
    preferredAnalysisView: 'front',
    secondaryView: '45',
    orientation: 'standing',
    equipment: 'dumbbells',
    keyframes: {
      armsExtended: 0.0,
      curlingUp: 0.25,
      peakFlexion: 0.50,
      lowering: 0.75,
      fullExtension: 1.00
    }
  },
  'Hammer Curl': {
    id: 'hammer_curl',
    name: 'Hammer Curl',
    referenceVideo: '/reference-videos/hammer-curl.mp4',
    animation: 'HammerCurl',
    defaultView: 'front',
    preferredAnalysisView: 'front',
    secondaryView: '45',
    orientation: 'standing',
    equipment: 'dumbbells',
    keyframes: {
      neutralGripDown: 0.0,
      lifting: 0.25,
      peakContract: 0.50,
      lowering: 0.75,
      bottomReturn: 1.00
    }
  },
  'Shoulder Press': {
    id: 'shoulder_press',
    name: 'Shoulder Press',
    referenceVideo: '/reference-videos/shoulder-press.mp4',
    animation: 'ShoulderPress',
    defaultView: 'front',
    preferredAnalysisView: 'front',
    secondaryView: '45',
    orientation: 'standing',
    equipment: 'dumbbells',
    keyframes: {
      rackPosition: 0.0,
      pressingUp: 0.25,
      overheadLockout: 0.50,
      lowering: 0.75,
      rackReturn: 1.00
    }
  },
  'Lateral Raise': {
    id: 'lateral_raise',
    name: 'Lateral Raise',
    referenceVideo: '/reference-videos/lateral-raise.mp4',
    animation: 'LateralRaise',
    defaultView: 'front',
    preferredAnalysisView: 'front',
    secondaryView: '45',
    orientation: 'standing',
    equipment: 'dumbbells',
    keyframes: {
      armsAtSides: 0.0,
      abducting: 0.25,
      shoulderHeightT: 0.50,
      lowering: 0.75,
      returnSides: 1.00
    }
  },
  'Tricep Dip': {
    id: 'tricep_dip',
    name: 'Tricep Dip',
    referenceVideo: '/reference-videos/tricep-dip.mp4',
    animation: 'TricepDip',
    defaultView: 'side',
    preferredAnalysisView: 'side',
    secondaryView: '45',
    orientation: 'seated_elevated',
    equipment: 'bench',
    keyframes: {
      topLockout: 0.0,
      lowering: 0.25,
      bottom90Deg: 0.50,
      pressingUp: 0.75,
      topReturn: 1.00
    }
  },
  'Plank': {
    id: 'plank',
    name: 'Plank',
    referenceVideo: '/reference-videos/plank.mp4',
    animation: 'PlankHold',
    defaultView: 'side',
    preferredAnalysisView: 'side',
    secondaryView: '45',
    orientation: 'horizontal_face_down',
    equipment: 'mat',
    keyframes: {
      setup: 0.0,
      holdActive: 0.50,
      holdFinish: 1.00
    }
  },
  'Sit-up': {
    id: 'sit_up',
    name: 'Sit-up',
    referenceVideo: '/reference-videos/sit-up.mp4',
    animation: 'SitUp',
    defaultView: 'side',
    preferredAnalysisView: 'side',
    secondaryView: '45',
    orientation: 'supine',
    equipment: 'mat',
    keyframes: {
      lyingSupine: 0.0,
      curlingUp: 0.25,
      uprightTop: 0.50,
      loweringBack: 0.75,
      flatReturn: 1.00
    }
  },
  'Crunch': {
    id: 'crunch',
    name: 'Crunch',
    referenceVideo: '/reference-videos/crunch.mp4',
    animation: 'Crunch',
    defaultView: 'side',
    preferredAnalysisView: 'side',
    secondaryView: '45',
    orientation: 'supine',
    equipment: 'mat',
    keyframes: {
      lyingSupine: 0.0,
      flexingAbs: 0.25,
      peakCrunch: 0.50,
      lowering: 0.75,
      returnSupine: 1.00
    }
  },
  'Leg Raise': {
    id: 'leg_raise',
    name: 'Leg Raise',
    referenceVideo: '/reference-videos/leg-raise.mp4',
    animation: 'LegRaise',
    defaultView: 'side',
    preferredAnalysisView: 'side',
    secondaryView: '45',
    orientation: 'supine',
    equipment: 'mat',
    keyframes: {
      legsFlat: 0.0,
      raising: 0.25,
      vertical90Deg: 0.50,
      lowering: 0.75,
      flatReturn: 1.00
    }
  },
  'Jumping Jack': {
    id: 'jumping_jack',
    name: 'Jumping Jack',
    referenceVideo: '/reference-videos/jumping-jack.mp4',
    animation: 'JumpingJack',
    defaultView: 'front',
    preferredAnalysisView: 'front',
    secondaryView: '45',
    orientation: 'standing',
    equipment: null,
    keyframes: {
      startClosed: 0.0,
      jumpOut: 0.25,
      openPeak: 0.50,
      jumpIn: 0.75,
      returnClosed: 1.00
    }
  },
  'Mountain Climber': {
    id: 'mountain_climber',
    name: 'Mountain Climber',
    referenceVideo: '/reference-videos/mountain-climber.mp4',
    animation: 'MountainClimber',
    defaultView: 'side',
    preferredAnalysisView: 'side',
    secondaryView: '45',
    orientation: 'horizontal_face_down',
    equipment: 'mat',
    keyframes: {
      plankStart: 0.0,
      leftKneeDrive: 0.25,
      midSwitch: 0.50,
      rightKneeDrive: 0.75,
      returnPlank: 1.00
    }
  },
  'Burpee': {
    id: 'burpee',
    name: 'Burpee',
    referenceVideo: '/reference-videos/burpee.mp4',
    animation: 'Burpee',
    defaultView: '45',
    preferredAnalysisView: 'side',
    secondaryView: 'front',
    orientation: 'multi_orientation',
    equipment: 'mat',
    keyframes: {
      standing: 0.0,
      squatDown: 0.15,
      handsFloor: 0.25,
      plankEntry: 0.38,
      plankPushup: 0.50,
      feetForward: 0.65,
      rise: 0.78,
      jumpOverhead: 0.90,
      landing: 1.00
    }
  }
};
