import { EXERCISE_THRESHOLDS } from './poseAnalyzer';

export const EXERCISE_BIOMECHANICS = {
  Squat: {
    primaryJoint: 'Knee Flexion and Hip Hinge',
    aiThresholds: EXERCISE_THRESHOLDS.squat,
    acceptableRanges: {
      kneeAngle: '90 deg - 115 deg at peak ROM',
      hipAngle: '> 60 deg (neutral spine)',
      standingKnee: '> 148 deg'
    },
    keyframe3DValues: {
      peakKneeFlexion: 90,
      peakHipFlexion: 65,
      torsoLean: 20
    }
  },
  'Push-up': {
    primaryJoint: 'Elbow Flexion and Spine Alignment',
    aiThresholds: EXERCISE_THRESHOLDS.pushup,
    acceptableRanges: {
      elbowAngle: '90 deg - 115 deg at bottom',
      spineAngle: '140 deg - 210 deg (rigid plank)',
      standingElbow: '> 142 deg'
    },
    keyframe3DValues: {
      peakElbowFlexion: 90,
      spineAlignment: 180
    }
  },
  Lunge: {
    primaryJoint: 'Front Knee and Torso Incline',
    aiThresholds: EXERCISE_THRESHOLDS.lunge,
    acceptableRanges: {
      frontKneeAngle: '90 deg - 115 deg flex',
      torsoIncline: '> 125 deg (upright)',
      standingKnee: '> 145 deg'
    },
    keyframe3DValues: {
      frontKneeFlexion: 90,
      rearKneeFlexion: 90,
      torsoUpright: 180
    }
  },
  'Bicep Curl': {
    primaryJoint: 'Elbow Flexion and Elbow Stability',
    aiThresholds: EXERCISE_THRESHOLDS.bicepCurl,
    acceptableRanges: {
      elbowAngle: '< 85 deg contraction',
      elbowFlare: '< 40 deg pinned to ribs',
      extensionAngle: '> 135 deg'
    },
    keyframe3DValues: {
      peakElbowFlexion: 45,
      elbowFlare: 0
    }
  },
  'Hammer Curl': {
    primaryJoint: 'Elbow Flexion and Neutral Wrist',
    aiThresholds: EXERCISE_THRESHOLDS.hammerCurl,
    acceptableRanges: {
      elbowAngle: '< 85 deg neutral contraction',
      shoulderSwing: '< 40 deg stable torso',
      extensionAngle: '> 135 deg'
    },
    keyframe3DValues: {
      peakElbowFlexion: 45,
      wristOrientation: 'neutral'
    }
  },
  'Shoulder Press': {
    primaryJoint: 'Overhead Extension and Arm Symmetry',
    aiThresholds: EXERCISE_THRESHOLDS.shoulderPress,
    acceptableRanges: {
      overheadElbow: '> 145 deg overhead extension',
      bottomElbow: '< 110 deg flex at shoulders',
      armAsymmetry: '< 25 deg difference'
    },
    keyframe3DValues: {
      bottomElbowFlexion: 90,
      overheadExtension: 175,
      symmetry: 100
    }
  },
  'Lateral Raise': {
    primaryJoint: 'Shoulder Abduction',
    aiThresholds: EXERCISE_THRESHOLDS.lateralRaise,
    acceptableRanges: {
      abductionAngle: '70 deg - 110 deg shoulder height',
      bottomAbduction: '< 35 deg'
    },
    keyframe3DValues: {
      peakAbduction: 90,
      elbowBend: 10
    }
  },
  'Tricep Dip': {
    primaryJoint: 'Elbow Extension and Dip Depth',
    aiThresholds: EXERCISE_THRESHOLDS.tricepDip,
    acceptableRanges: {
      dipDepth: '< 115 deg flex at bottom',
      lockoutAngle: '> 145 deg top extension'
    },
    keyframe3DValues: {
      peakDipFlexion: 90,
      topLockout: 175
    }
  },
  Plank: {
    primaryJoint: 'Spine Alignment (Shoulder-Hip-Ankle)',
    aiThresholds: EXERCISE_THRESHOLDS.plank,
    acceptableRanges: {
      spineAlignment: '145 deg - 200 deg (straight line plank)',
      holdTicks: 'Static hold'
    },
    keyframe3DValues: {
      alignmentAngle: 180
    }
  },
  'Sit-up': {
    primaryJoint: 'Full Trunk Flexion',
    aiThresholds: EXERCISE_THRESHOLDS.situp,
    acceptableRanges: {
      trunkAngle: '< 95 deg to knees',
      extensionAngle: '> 135 deg lying flat'
    },
    keyframe3DValues: {
      peakTrunkFlexion: 60
    }
  },
  Crunch: {
    primaryJoint: 'Upper Trunk Flexion',
    aiThresholds: EXERCISE_THRESHOLDS.crunch,
    acceptableRanges: {
      trunkAngle: '< 110 deg shoulder lift',
      extensionAngle: '> 140 deg lying flat'
    },
    keyframe3DValues: {
      peakTrunkFlexion: 105
    }
  },
  'Leg Raise': {
    primaryJoint: 'Hip Flexion and Knee Straightness',
    aiThresholds: EXERCISE_THRESHOLDS.legRaise,
    acceptableRanges: {
      legAngle: '< 120 deg vertical lift',
      kneeStraight: '> 135 deg straight legs',
      standingLeg: '> 150 deg'
    },
    keyframe3DValues: {
      peakLegLift: 90,
      kneeExtension: 175
    }
  },
  'Jumping Jack': {
    primaryJoint: 'Synchronized Overhead Arms and Leg Spread',
    aiThresholds: EXERCISE_THRESHOLDS.jumpingJack,
    acceptableRanges: {
      armOverhead: 'Wrists above shoulders',
      legSpread: '> 0.15 frame distance'
    },
    keyframe3DValues: {
      armAbduction: 170,
      legSpread: 0.38
    }
  },
  'Mountain Climber': {
    primaryJoint: 'Knee Drive and Plank Stability',
    aiThresholds: EXERCISE_THRESHOLDS.mountainClimber,
    acceptableRanges: {
      kneeHipDist: '< 0.22 hip distance',
      plankAlignment: '> 135 deg straight back'
    },
    keyframe3DValues: {
      kneeDriveDist: 0.10,
      plankAlignment: 180
    }
  },
  Burpee: {
    primaryJoint: 'Multi-Stage Squat -> Plank -> Jump',
    aiThresholds: EXERCISE_THRESHOLDS.burpee,
    acceptableRanges: {
      plankHeightDiff: '< 0.22 plank transition',
      standHeightDiff: '> 0.28 jump extension'
    },
    keyframe3DValues: {
      stages: 8
    }
  }
};
