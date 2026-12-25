import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as THREE from 'three';
import { getMuscleActivation } from '../../utils/muscleActivation';
import {
  applyBodyPresetToBones,
  configureHumanMaterials,
} from '../../utils/humanSkinAndProportions';
import {
  applyExercisePoseToRig,
  applyMediaPipePoseToRig,
  applyNaturalIdlePose,
  captureHumanoidRig,
  interpolateStagePose,
} from '../../utils/humanRigAnimator';

const MODEL_PATHS = {
  male: '/models/human_male.glb',
  female: '/models/human_female.glb',
};

if (typeof useGLTF?.preload === 'function') {
  useGLTF.preload(MODEL_PATHS.male);
  useGLTF.preload(MODEL_PATHS.female);
}

function MatteDumbbellProp() {
  return (
    <group rotation={[0, 0, Math.PI / 2]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.014, 0.014, 0.14, 12]} />
        <meshStandardMaterial color="#334155" metalness={0.0} roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.068, 0]} castShadow>
        <cylinderGeometry args={[0.044, 0.044, 0.04, 10]} />
        <meshStandardMaterial color="#1e293b" metalness={0.0} roughness={0.85} />
      </mesh>
      <mesh position={[0, -0.068, 0]} castShadow>
        <cylinderGeometry args={[0.044, 0.044, 0.04, 10]} />
        <meshStandardMaterial color="#1e293b" metalness={0.0} roughness={0.85} />
      </mesh>
    </group>
  );
}

/**
 * Classifies a 3D click point on the standing human mesh into one of the 9 anatomical muscle groups.
 */
export function inferMuscleFromPoint(point, rootObj) {
  if (!point || !rootObj) return null;
  const local = rootObj.worldToLocal(point.clone());
  const y = local.y;
  const x = Math.abs(local.x);
  const z = local.z;

  if (y > 1.48) return null; // head/neck
  if (y >= 1.24) {
    if (x > 0.185) {
      return y >= 1.33 ? 'shoulders' : z >= 0 ? 'biceps' : 'triceps';
    }
    return z >= 0.01 ? 'chest' : 'back';
  }
  if (y >= 1.0) {
    if (x > 0.185) return z >= 0 ? 'biceps' : 'triceps';
    return z >= 0 ? 'abs' : 'back';
  }
  if (y >= 0.56) {
    return z >= 0 ? 'quadriceps' : 'hamstrings';
  }
  if (y >= 0.16 && z <= 0.03) {
    return 'calves';
  }
  return null;
}

// Bone-mounted anatomical highlight specs positioned slightly proud of body/clothing surface
const BONE_MUSCLE_OVERLAYS = {
  quadriceps: [
    { bone: 'LeftUpLeg', pos: [0, 0.21, 0.085], scale: [0.068, 0.145, 0.05] },
    { bone: 'RightUpLeg', pos: [0, 0.21, 0.085], scale: [0.068, 0.145, 0.05] },
  ],
  quads: [
    { bone: 'LeftUpLeg', pos: [0, 0.21, 0.085], scale: [0.068, 0.145, 0.05] },
    { bone: 'RightUpLeg', pos: [0, 0.21, 0.085], scale: [0.068, 0.145, 0.05] },
  ],
  hamstrings: [
    { bone: 'LeftUpLeg', pos: [0, 0.21, -0.085], scale: [0.062, 0.14, 0.048] },
    { bone: 'RightUpLeg', pos: [0, 0.21, -0.085], scale: [0.062, 0.14, 0.048] },
  ],
  glutes: [
    { bone: 'Hips', pos: [-0.075, -0.025, -0.105], scale: [0.074, 0.074, 0.056] },
    { bone: 'Hips', pos: [0.075, -0.025, -0.105], scale: [0.074, 0.074, 0.056] },
  ],
  calves: [
    { bone: 'LeftLeg', pos: [0, 0.16, -0.068], scale: [0.046, 0.11, 0.042] },
    { bone: 'RightLeg', pos: [0, 0.16, -0.068], scale: [0.046, 0.11, 0.042] },
  ],
  chest: [
    { bone: 'Spine2', pos: [-0.068, 0.095, 0.125], scale: [0.072, 0.062, 0.042] },
    { bone: 'Spine2', pos: [0.068, 0.095, 0.125], scale: [0.072, 0.062, 0.042] },
  ],
  back: [
    { bone: 'Spine2', pos: [-0.075, 0.07, -0.12], scale: [0.072, 0.115, 0.042] },
    { bone: 'Spine2', pos: [0.075, 0.07, -0.12], scale: [0.072, 0.115, 0.042] },
  ],
  lats: [
    { bone: 'Spine2', pos: [-0.095, 0.04, -0.095], scale: [0.058, 0.11, 0.038] },
    { bone: 'Spine2', pos: [0.095, 0.04, -0.095], scale: [0.058, 0.11, 0.038] },
  ],
  core: [
    { bone: 'Spine', pos: [0, 0.06, 0.118], scale: [0.092, 0.118, 0.04] },
  ],
  abs: [
    { bone: 'Spine', pos: [0, 0.06, 0.118], scale: [0.092, 0.118, 0.04] },
  ],
  obliques: [
    { bone: 'Spine', pos: [-0.118, 0.04, 0.04], scale: [0.045, 0.095, 0.048] },
    { bone: 'Spine', pos: [0.118, 0.04, 0.04], scale: [0.045, 0.095, 0.048] },
  ],
  shoulders: [
    { bone: 'LeftArm', pos: [0, 0.035, 0], scale: [0.068, 0.068, 0.064] },
    { bone: 'RightArm', pos: [0, 0.035, 0], scale: [0.068, 0.068, 0.064] },
  ],
  biceps: [
    { bone: 'LeftArm', pos: [0, 0.145, 0.052], scale: [0.045, 0.09, 0.042] },
    { bone: 'RightArm', pos: [0, 0.145, 0.052], scale: [0.045, 0.09, 0.042] },
  ],
  triceps: [
    { bone: 'LeftArm', pos: [0, 0.145, -0.052], scale: [0.045, 0.09, 0.042] },
    { bone: 'RightArm', pos: [0, 0.145, -0.052], scale: [0.045, 0.09, 0.042] },
  ],
  forearms: [
    { bone: 'LeftForeArm', pos: [0, 0.11, 0.025], scale: [0.036, 0.082, 0.034] },
    { bone: 'RightForeArm', pos: [0, 0.11, 0.025], scale: [0.036, 0.082, 0.034] },
  ],
};

function normalizeMuscleKey(raw) {
  const k = String(raw || '').toLowerCase().trim();
  if (k.includes('quad')) return 'quadriceps';
  if (k.includes('glute')) return 'glutes';
  if (k.includes('ham')) return 'hamstrings';
  if (k.includes('calf') || k.includes('calv') || k.includes('soleus')) return 'calves';
  if (k.includes('chest') || k.includes('pec')) return 'chest';
  if (k.includes('lat')) return 'lats';
  if (k.includes('back') || k.includes('rhomb') || k.includes('trap') || k.includes('spine')) return 'back';
  if (k.includes('delt') || k.includes('shoulder') || k.includes('rotator')) return 'shoulders';
  if (k.includes('bicep') || k.includes('brach')) return 'biceps';
  if (k.includes('tricep')) return 'triceps';
  if (k.includes('forearm')) return 'forearms';
  if (k.includes('obliq')) return 'obliques';
  if (k.includes('core') || k.includes('ab') || k.includes('hip')) return 'core';
  return k;
}

const MUSCLE_HIGHLIGHT_POSITIONS = {
  chest: [0, 1.32, 0.14],
  shoulders: [0.22, 1.41, 0.02],
  biceps: [0.25, 1.24, 0.04],
  triceps: [0.25, 1.24, -0.04],
  back: [0, 1.3, -0.14],
  abs: [0, 1.12, 0.12],
  core: [0, 1.12, 0.12],
  glutes: [0.08, 0.94, -0.11],
  quadriceps: [0.1, 0.74, 0.09],
  quads: [0.1, 0.74, 0.09],
  hamstrings: [0.1, 0.74, -0.08],
  calves: [0.1, 0.35, -0.07],
  forearms: [0.25, 1.05, 0.04],
};

/**
 * Shared realistic human 3D rigged character driven smoothly by:
 * - Natural human idle stance
 * - Any exercise spec from `exerciseAnimations3D.js`
 * - Real-time MediaPipe pose landmarks (`liveLandmarksRef` or `liveLandmarks`)
 */
export function RealisticHumanCharacter({
  avatarGender = 'male',
  skinTone = '#e6eaf2',
  outfitColor = '',
  bodyPreset = 'athletic',
  animationMode = 'idle', // 'idle' | 'exercise' | 'mediapipe'
  exerciseSpec = null,
  playbackMode = 'continuous', // 'continuous' | 'stage'
  poseStep = 2,
  isPlaying = true,
  playbackSpeed = 1,
  onProgress,
  liveLandmarksRef = null,
  liveLandmarks = null,
  mirroredCamera = true,
  selectedMuscle = null,
  showMuscleMarker = false,
  showMuscleHighlight = true,
  onSelectMuscle = null,
  onHoverMuscle = null,
  onTrackingStatus = null,
  autoRotate = false,
  showDumbbells = false,
}) {
  const modelUrl = avatarGender === 'female' ? MODEL_PATHS.female : MODEL_PATHS.male;
  const gltf = useGLTF(modelUrl);

  const rootGroupRef = useRef();
  const clonedScene = useMemo(() => cloneSkeleton(gltf.scene), [gltf.scene]);
  const texCacheRef = useRef({});
  const rigRef = useRef(null);
  const animClockRef = useRef(0);
  const leftHandMountRef = useRef();
  const rightHandMountRef = useRef();
  const lastTrackedStatusRef = useRef(null);
  const muscleGlowMeshesRef = useRef([]);

  // Build rig & calibrate rest bones whenever model changes
  useEffect(() => {
    const rig = captureHumanoidRig(clonedScene);
    rigRef.current = rig;
    applyBodyPresetToBones(rig?.bones, bodyPreset);
    return () => {
      rigRef.current = null;
    };
  }, [clonedScene, bodyPreset]);

  // Apply skin tone & matte human shader parameters cleanly
  useEffect(() => {
    configureHumanMaterials(clonedScene, skinTone, outfitColor, texCacheRef);
    // Anatomical presentation: neutral silver/porcelain surface rather than the
    // textured cartoon trainer. This is a visual treatment of the existing rig,
    // not a replacement anatomical mesh.
    clonedScene.traverse((obj) => {
      if (!obj.isMesh) return;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      materials.forEach((mat) => {
        if (!mat) return;
        mat.map = null;
        mat.color.set('#dce4f1');
        mat.metalness = 0.16;
        mat.roughness = 0.4;
        mat.needsUpdate = true;
      });
    });
  }, [clonedScene, skinTone, outfitColor]);

  // Clean up generated canvas textures on unmount
  useEffect(() => {
    return () => {
      Object.values(texCacheRef.current || {}).forEach((tex) => {
        try {
          tex?.dispose();
        } catch {
          // ignore cleanup errors
        }
      });
      texCacheRef.current = {};
    };
  }, []);

  // Sync dumbbell props onto hands cleanly without metallic textures
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig?.bones || !showDumbbells) return undefined;
    const leftMount = leftHandMountRef.current;
    const rightMount = rightHandMountRef.current;
    if (leftMount && rig.bones.LeftHand) {
      rig.bones.LeftHand.add(leftMount);
    }
    if (rightMount && rig.bones.RightHand) {
      rig.bones.RightHand.add(rightMount);
    }
    return () => {
      leftMount?.removeFromParent();
      rightMount?.removeFromParent();
    };
  }, [clonedScene, showDumbbells]);

  // Attach vivid RED (Primary) & YELLOW (Secondary) glowing muscle light overlays + soft outer halo
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig?.bones || !showMuscleHighlight || animationMode !== 'exercise') return undefined;
    const rawList = exerciseSpec?.highlightMuscles || [];
    if (!rawList.length) return undefined;

    const normalized = [...new Set(rawList.map(normalizeMuscleKey).filter((k) => BONE_MUSCLE_OVERLAYS[k]))];
    const created = [];
    muscleGlowMeshesRef.current = [];
    const { primary } = getMuscleActivation(exerciseSpec);
    const primaryKeys = new Set(primary.map(normalizeMuscleKey));

    normalized.forEach((muscleKey) => {
      const isPrimary = primaryKeys.has(muscleKey);
      const coreColor = isPrimary ? '#ff315d' : '#ffab38';
      const haloColor = isPrimary ? '#ff315d' : '#ffab38';
      const overlays = BONE_MUSCLE_OVERLAYS[muscleKey] || [];
      overlays.forEach(({ bone, pos, scale }) => {
        const boneObj = rig.bones[bone];
        if (!boneObj) return;

        // Inner vivid muscle glow (visible cleanly through dark clothing)
        const geoCore = new THREE.SphereGeometry(1, 16, 14);
        const matCore = new THREE.MeshBasicMaterial({
          color: coreColor,
          transparent: true,
          opacity: isPrimary ? 0.62 : 0.50,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const coreMesh = new THREE.Mesh(geoCore, matCore);
        coreMesh.position.set(pos[0], pos[1], pos[2]);
        coreMesh.scale.set(scale[0], scale[1], scale[2]);
        coreMesh.renderOrder = isPrimary ? 12 : 10;
        boneObj.add(coreMesh);

        // Soft outer light halo
        const geoHalo = new THREE.SphereGeometry(1, 14, 12);
        const matHalo = new THREE.MeshBasicMaterial({
          color: haloColor,
          transparent: true,
          opacity: isPrimary ? 0.28 : 0.22,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const haloMesh = new THREE.Mesh(geoHalo, matHalo);
        haloMesh.position.set(pos[0], pos[1], pos[2]);
        haloMesh.scale.set(scale[0] * 1.48, scale[1] * 1.38, scale[2] * 1.48);
        haloMesh.renderOrder = isPrimary ? 11 : 9;
        boneObj.add(haloMesh);

        muscleGlowMeshesRef.current.push({ core: matCore, halo: matHalo, primary: isPrimary });
        created.push({ mesh: coreMesh, geo: geoCore, mat: matCore });
        created.push({ mesh: haloMesh, geo: geoHalo, mat: matHalo });
      });
    });

    return () => {
      muscleGlowMeshesRef.current = [];
      created.forEach(({ mesh, geo, mat }) => {
        mesh.removeFromParent();
        geo.dispose();
        mat.dispose();
      });
    };
  }, [clonedScene, exerciseSpec, showMuscleHighlight, animationMode]);

  useFrame((state, delta) => {
    const rig = rigRef.current;
    if (!rig) return;

    // Glow tracks the effort phase of the demonstration. This is an educational
    // approximation based on the exercise, NOT sensor-measured muscle activity.
    const progress = animationMode === 'exercise' && playbackMode !== 'stage'
      ? animClockRef.current / 2.4
      : poseStep === 2 ? 0.5 : 0;
    const effort = Math.sin(Math.PI * Math.max(0, Math.min(1, progress)));
    muscleGlowMeshesRef.current.forEach(({ core, halo, primary }) => {
      core.opacity = (primary ? 0.42 : 0.28) + effort * (primary ? 0.42 : 0.26);
      halo.opacity = (primary ? 0.16 : 0.11) + effort * (primary ? 0.23 : 0.16);
    });

    if (rootGroupRef.current && autoRotate) {
      rootGroupRef.current.rotation.y += delta * 0.45;
    } else if (rootGroupRef.current && animationMode !== 'mediapipe') {
      // Smoothly return facing front when autoRotate turns off
      rootGroupRef.current.rotation.y = THREE.MathUtils.lerp(rootGroupRef.current.rotation.y, 0, 0.08);
    }

    // 1. REAL-TIME MEDIAPIPE SYNCHRONIZATION MODE
    if (animationMode === 'mediapipe') {
      const lms = liveLandmarksRef?.current || liveLandmarks;
      const synced = lms
        ? applyMediaPipePoseToRig(rig, lms, {
            mirrored: mirroredCamera,
            smoothAlpha: 0.36,
          })
        : false;

      if (onTrackingStatus && lastTrackedStatusRef.current !== synced) {
        lastTrackedStatusRef.current = synced;
        onTrackingStatus(synced);
      }
      if (!synced) {
        applyNaturalIdlePose(rig, state.clock.elapsedTime);
      }
      return;
    }

    // 2. EXERCISE WORKOUT ANIMATION MODE (all supported exercises)
    if (animationMode === 'exercise' && exerciseSpec?.supported && exerciseSpec.stages) {
      const { start, middle, end } = exerciseSpec.stages;

      if (playbackMode === 'stage') {
        const targetPose =
          poseStep === 1 ? start.pose : poseStep === 3 ? end.pose : middle.pose;
        applyExercisePoseToRig(rig, targetPose, 0.25);
        return;
      }

      if (isPlaying) {
        animClockRef.current = (animClockRef.current + Math.min(0.05, delta) * playbackSpeed) % 2.4;
      }
      const t = animClockRef.current;
      let framePose;
      if (t <= 1.2) {
        const u = THREE.MathUtils.smoothstep(t / 1.2, 0, 1);
        framePose = interpolateStagePose(start.pose, middle.pose, u);
      } else {
        const u = THREE.MathUtils.smoothstep((t - 1.2) / 1.2, 0, 1);
        framePose = interpolateStagePose(middle.pose, end.pose, u);
      }
      applyExercisePoseToRig(rig, framePose, 0.65);

      if (onProgress) {
        onProgress(Math.max(0, Math.min(1, t / 2.4)));
      }
      return;
    }

    // 3. NATURAL STANDING IDLE BREATHING
    applyNaturalIdlePose(rig, state.clock.elapsedTime);
  });

  const markerPos =
    showMuscleMarker && selectedMuscle ? MUSCLE_HIGHLIGHT_POSITIONS[selectedMuscle] : null;

  return (
    <group ref={rootGroupRef}>
      <primitive
        object={clonedScene}
        onClick={(e) => {
          if (!onSelectMuscle) return;
          e.stopPropagation();
          const m = inferMuscleFromPoint(e.point, clonedScene);
          if (m) onSelectMuscle(m);
        }}
        onPointerMove={(e) => {
          if (!onHoverMuscle) return;
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          const m = inferMuscleFromPoint(e.point, clonedScene);
          onHoverMuscle(m);
        }}
        onPointerOut={() => {
          if (onHoverMuscle) {
            document.body.style.cursor = 'auto';
            onHoverMuscle(null);
          }
        }}
      />

      {showDumbbells && (
        <>
          <group ref={leftHandMountRef} position={[0, 0.05, 0.02]}>
            <MatteDumbbellProp />
          </group>
          <group ref={rightHandMountRef} position={[0, 0.05, 0.02]}>
            <MatteDumbbellProp />
          </group>
        </>
      )}

      {markerPos && (
        <mesh position={markerPos}>
          <sphereGeometry args={[0.045, 16, 16]} />
          <meshBasicMaterial color="#22d3ee" transparent opacity={0.45} />
        </mesh>
      )}
    </group>
  );
}
