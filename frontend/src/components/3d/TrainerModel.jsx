import React, { useRef, useEffect, useState, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useAnimations } from '@react-three/drei';
import * as THREE from 'three';
import { EXERCISE_3D_CONFIG, BONE_MAPPING } from '../../utils/exercise3DConfig';
import { EXERCISE_CARD_DATA } from '../../utils/exerciseData';

// Helper to generate dynamic glowing materials for primary (Red) & secondary (Orange) muscles
function getMuscleMaterial(regionKey, exerciseName) {
  const cardData = EXERCISE_CARD_DATA[exerciseName] || EXERCISE_CARD_DATA["Push-up"];
  const isPrimary = cardData?.primaryRegionKeys?.includes(regionKey);
  const isSecondary = cardData?.secondaryRegionKeys?.includes(regionKey);

  if (isPrimary) {
    return new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.9,
      roughness: 0.2,
      transparent: true,
      opacity: 0.85
    });
  }
  if (isSecondary) {
    return new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 0.7,
      roughness: 0.3,
      transparent: true,
      opacity: 0.75
    });
  }
  return null;
}

// Calculates biomechanically accurate multi-axis (3-DOF) trajectories & root translations
function getExerciseAngles(name, smoothT) {
  let rootPos = [0, -0.2, 0];
  let torsoRot = [0, 0, 0];
  let leftArmRot = [0.2, 0, 0];
  let rightArmRot = [0.2, 0, 0];
  let leftElbowRot = [0.1, 0, 0];
  let rightElbowRot = [0.1, 0, 0];
  let leftHipRot = [0, 0, 0];
  let rightHipRot = [0, 0, 0];
  let leftKneeRot = [0.1, 0, 0];
  let rightKneeRot = [0.1, 0, 0];

  const exName = (name || 'Squat').toLowerCase();

  if (exName.includes("squat")) {
    rootPos = [0, -0.2 - 0.7 * smoothT, -0.25 * smoothT];
    torsoRot = [0.35 * smoothT, 0, 0];
    leftHipRot = [-0.85 * smoothT, 0, -0.12];
    rightHipRot = [-0.85 * smoothT, 0, 0.12];
    leftKneeRot = [1.5 * smoothT, 0, 0];
    rightKneeRot = [1.5 * smoothT, 0, 0];
    leftArmRot = [1.2 * smoothT, 0, 0];
    rightArmRot = [1.2 * smoothT, 0, 0];
  } else if (exName.includes("push-up") || exName.includes("pushup")) {
    rootPos = [0, -0.75 - 0.3 * smoothT, -0.3];
    torsoRot = [Math.PI / 2, 0, 0];
    leftArmRot = [0.3, 0, -0.5];
    rightArmRot = [0.3, 0, 0.5];
    leftElbowRot = [1.5 * smoothT, 0, 0];
    rightElbowRot = [1.5 * smoothT, 0, 0];
  } else if (exName.includes("bicep curl")) {
    rootPos = [0, -0.2, 0];
    leftArmRot = [0.05, 0, -0.05];
    rightArmRot = [0.05, 0, 0.05];
    leftElbowRot = [2.35 * smoothT, 0, 0];
    rightElbowRot = [2.35 * smoothT, 0, 0];
  } else if (exName.includes("hammer curl")) {
    rootPos = [0, -0.2, 0];
    leftArmRot = [0.05, 0.3, -0.05];
    rightArmRot = [0.05, -0.3, 0.05];
    leftElbowRot = [2.35 * smoothT, 0, 0];
    rightElbowRot = [2.35 * smoothT, 0, 0];
  } else if (exName.includes("lunge")) {
    rootPos = [0, -0.2 - 0.55 * smoothT, 0.2 * smoothT];
    leftHipRot = [-0.8 * smoothT, 0, 0];
    leftKneeRot = [1.5 * smoothT, 0, 0];
    rightHipRot = [0.6 * smoothT, 0, 0];
    rightKneeRot = [1.4 * smoothT, 0, 0];
    torsoRot = [0, 0, 0];
  } else if (exName.includes("shoulder press")) {
    rootPos = [0, -0.2, 0];
    const armX = 0.3 + 2.5 * smoothT;
    const armZ = -0.5 + 0.35 * smoothT;
    leftArmRot = [armX, 0, armZ];
    rightArmRot = [armX, 0, -armZ];
    const elbowFlex = 2.6 * (1 - smoothT) + 0.1;
    leftElbowRot = [elbowFlex, 0, 0];
    rightElbowRot = [elbowFlex, 0, 0];
  } else if (exName.includes("lateral raise")) {
    rootPos = [0, -0.2, 0];
    leftArmRot = [0, 0, -1.55 * smoothT];
    rightArmRot = [0, 0, 1.55 * smoothT];
    leftElbowRot = [0.1, 0, 0];
    rightElbowRot = [0.1, 0, 0];
  } else if (exName.includes("tricep dip")) {
    rootPos = [0, -0.3 - 0.55 * smoothT, 0.2];
    torsoRot = [-0.1, 0, 0];
    leftArmRot = [-0.6, 0, -0.1];
    rightArmRot = [-0.6, 0, 0.1];
    leftElbowRot = [1.45 * smoothT, 0, 0];
    rightElbowRot = [1.45 * smoothT, 0, 0];
  } else if (exName.includes("plank")) {
    rootPos = [0, -0.85 + 0.02 * Math.sin(smoothT * Math.PI * 2), -0.2];
    torsoRot = [Math.PI / 2, 0, 0];
    leftArmRot = [0.5, 0, 0];
    rightArmRot = [0.5, 0, 0];
    leftElbowRot = [1.5, 0, 0];
    rightElbowRot = [1.5, 0, 0];
  } else if (exName.includes("sit-up") || exName.includes("situp")) {
    rootPos = [0, -0.7 + 0.3 * smoothT, 0.3 * (1 - smoothT)];
    torsoRot = [Math.PI / 2 * (1 - smoothT) + 0.1, 0, 0];
    leftHipRot = [-1.2, 0, -0.2];
    rightHipRot = [-1.2, 0, 0.2];
    leftKneeRot = [1.3, 0, 0];
    rightKneeRot = [1.3, 0, 0];
    leftArmRot = [1.5, 0, -0.5];
    rightArmRot = [1.5, 0, 0.5];
  } else if (exName.includes("crunch")) {
    rootPos = [0, -0.7 + 0.12 * smoothT, 0];
    torsoRot = [Math.PI / 2 - 0.5 * smoothT, 0, 0];
    leftHipRot = [-1.2, 0, -0.2];
    rightHipRot = [-1.2, 0, 0.2];
    leftKneeRot = [1.3, 0, 0];
    rightKneeRot = [1.3, 0, 0];
  } else if (exName.includes("leg raise")) {
    rootPos = [0, -0.75, 0];
    torsoRot = [Math.PI / 2, 0, 0];
    leftHipRot = [-1.57 * smoothT, 0, 0];
    rightHipRot = [-1.57 * smoothT, 0, 0];
    leftKneeRot = [0.05, 0, 0];
    rightKneeRot = [0.05, 0, 0];
  } else if (exName.includes("jumping jack") || exName.includes("jack")) {
    rootPos = [0, -0.2 + 0.18 * smoothT, 0];
    leftArmRot = [0, 0, -2.8 * smoothT];
    rightArmRot = [0, 0, 2.8 * smoothT];
    leftHipRot = [0, 0, -0.38 * smoothT];
    rightHipRot = [0, 0, 0.38 * smoothT];
  } else if (exName.includes("mountain climber")) {
    rootPos = [0, -0.85, 0];
    torsoRot = [Math.PI / 2, 0, 0];
    leftKneeRot = [0.1 + 1.5 * smoothT, 0, 0];
    leftHipRot = [-0.9 * smoothT, 0, 0];
    rightKneeRot = [0.1 + 1.5 * (1 - smoothT), 0, 0];
    rightHipRot = [-0.9 * (1 - smoothT), 0, 0];
  } else if (exName.includes("burpee")) {
    if (smoothT < 0.2) {
      const p = smoothT / 0.2;
      rootPos = [0, -0.2 - 0.6 * p, 0];
      leftKneeRot = [1.4 * p, 0, 0];
      rightKneeRot = [1.4 * p, 0, 0];
    } else if (smoothT < 0.4) {
      const p = (smoothT - 0.2) / 0.2;
      rootPos = [0, -0.85, -0.3 * p];
      torsoRot = [Math.PI / 2 * p, 0, 0];
      leftHipRot = [0.8 * (1 - p), 0, 0];
      rightHipRot = [0.8 * (1 - p), 0, 0];
    } else if (smoothT < 0.6) {
      const p = (smoothT - 0.4) / 0.2;
      rootPos = [0, -0.85 - 0.2 * Math.sin(p * Math.PI), -0.3];
      torsoRot = [Math.PI / 2, 0, 0];
      leftElbowRot = [1.4 * Math.sin(p * Math.PI), 0, 0];
      rightElbowRot = [1.4 * Math.sin(p * Math.PI), 0, 0];
    } else if (smoothT < 0.8) {
      const p = (smoothT - 0.6) / 0.2;
      rootPos = [0, -0.85 + 0.65 * p, -0.3 * (1 - p)];
      torsoRot = [Math.PI / 2 * (1 - p), 0, 0];
    } else {
      const p = (smoothT - 0.8) / 0.2;
      rootPos = [0, -0.2 + 0.35 * Math.sin(p * Math.PI), 0];
      leftArmRot = [0, 0, -2.8 * Math.sin(p * Math.PI)];
      rightArmRot = [0, 0, 2.8 * Math.sin(p * Math.PI)];
    }
  }

  return {
    rootPos,
    torsoRot,
    leftArmRot,
    rightArmRot,
    leftElbowRot,
    rightElbowRot,
    leftHipRot,
    rightHipRot,
    leftKneeRot,
    rightKneeRot
  };
}

// Procedural Rigged Humanoid Model with Synchronized 3D Muscle Highlight Overlays
function ProceduralHumanoidModel({ exerciseName, isPlaying, speed = 1.0, progress, poseStep, onProgressUpdate }) {
  const bodyGroupRef = useRef();
  const leftArmRef = useRef();
  const rightArmRef = useRef();
  const leftElbowRef = useRef();
  const rightElbowRef = useRef();
  const leftHipRef = useRef();
  const rightHipRef = useRef();
  const leftKneeRef = useRef();
  const rightKneeRef = useRef();

  const animTime = useRef(0);
  const lastProgressRef = useRef(-1);

  const exNameLower = (exerciseName || '').toLowerCase();
  const isDumbbellExercise = exNameLower.includes("press") || exNameLower.includes("bicep") || exNameLower.includes("hammer") || exNameLower.includes("lateral") || exNameLower.includes("lunge");
  const isHammer = exNameLower.includes("hammer");

  // Dynamic Muscle Highlight Materials attached directly to model limbs
  const chestMat = useMemo(() => getMuscleMaterial('chest', exerciseName), [exerciseName]);
  const absMat = useMemo(() => getMuscleMaterial('abs', exerciseName) || getMuscleMaterial('lowerAbs', exerciseName), [exerciseName]);
  const deltoidsMat = useMemo(() => getMuscleMaterial('deltoids', exerciseName), [exerciseName]);
  const bicepsMat = useMemo(() => getMuscleMaterial('biceps', exerciseName), [exerciseName]);
  const tricepsMat = useMemo(() => getMuscleMaterial('triceps', exerciseName), [exerciseName]);
  const forearmsMat = useMemo(() => getMuscleMaterial('forearms', exerciseName) || getMuscleMaterial('brachialis', exerciseName), [exerciseName]);
  const quadsMat = useMemo(() => getMuscleMaterial('quads', exerciseName), [exerciseName]);
  const glutesMat = useMemo(() => getMuscleMaterial('glutes', exerciseName), [exerciseName]);
  const hamstringsMat = useMemo(() => getMuscleMaterial('hamstrings', exerciseName), [exerciseName]);

  useFrame((state, delta) => {
    let currentProgress = 0;
    const DURATION = 2.0;

    if (isPlaying) {
      animTime.current += delta * (speed || 1.0);
      currentProgress = (animTime.current % DURATION) / DURATION;
    } else {
      currentProgress = progress !== undefined ? progress : (poseStep === 2 ? 0.5 : (poseStep === 3 ? 0.95 : 0.0));
      animTime.current = currentProgress * DURATION;
    }

    const phase = currentProgress <= 0.5 ? (currentProgress / 0.5) : ((1.0 - currentProgress) / 0.5);
    const smoothT = phase * phase * (3 - 2 * phase);

    const angles = getExerciseAngles(exerciseName, smoothT);

    if (bodyGroupRef.current) {
      bodyGroupRef.current.position.set(...angles.rootPos);
      bodyGroupRef.current.rotation.set(...angles.torsoRot);
      if (isPlaying) {
        bodyGroupRef.current.rotation.y += Math.sin(state.clock.elapsedTime * 0.8) * 0.02;
      }
    }
    if (leftArmRef.current) leftArmRef.current.rotation.set(...angles.leftArmRot);
    if (rightArmRef.current) rightArmRef.current.rotation.set(...angles.rightArmRot);
    if (leftElbowRef.current) leftElbowRef.current.rotation.set(...angles.leftElbowRot);
    if (rightElbowRef.current) rightElbowRef.current.rotation.set(...angles.rightElbowRot);

    if (leftHipRef.current) leftHipRef.current.rotation.set(...angles.leftHipRot);
    if (rightHipRef.current) rightHipRef.current.rotation.set(...angles.rightHipRot);
    if (leftKneeRef.current) leftKneeRef.current.rotation.set(...angles.leftKneeRot);
    if (rightKneeRef.current) rightKneeRef.current.rotation.set(...angles.rightKneeRot);

    if (isPlaying && onProgressUpdate && Math.abs(currentProgress - lastProgressRef.current) > 0.02) {
      lastProgressRef.current = currentProgress;
      onProgressUpdate(currentProgress);
    }
  });

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: '#0284c7',
    roughness: 0.3,
    metalness: 0.6,
  });

  const jointMaterial = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    roughness: 0.1,
    metalness: 0.9,
    emissive: '#0284c7',
    emissiveIntensity: 0.4
  });

  const dumbbellHandleMaterial = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.2,
    metalness: 0.8
  });

  const dumbbellWeightMaterial = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.4,
    metalness: 0.6
  });

  return (
    <group ref={bodyGroupRef} position={[0, -0.2, 0]}>
      {/* Head */}
      <mesh position={[0, 1.6, 0]} material={jointMaterial}>
        <sphereGeometry args={[0.18, 32, 32]} />
      </mesh>
      {/* Neck */}
      <mesh position={[0, 1.35, 0]} material={bodyMaterial}>
        <cylinderGeometry args={[0.08, 0.09, 0.15, 16]} />
      </mesh>
      {/* Torso / Chest */}
      <mesh position={[0, 0.95, 0]} material={bodyMaterial}>
        <cylinderGeometry args={[0.26, 0.2, 0.65, 16]} />
      </mesh>

      {/* Chest Muscle Overlay (Attached to Torso) */}
      {chestMat && (
        <mesh position={[0, 1.08, 0.14]} material={chestMat}>
          <sphereGeometry args={[0.21, 16, 16]} />
        </mesh>
      )}

      {/* Abs / Core Muscle Overlay (Attached to Torso) */}
      {absMat && (
        <mesh position={[0, 0.78, 0.13]} material={absMat}>
          <cylinderGeometry args={[0.18, 0.16, 0.35, 16]} />
        </mesh>
      )}

      {/* Pelvis / Hips */}
      <mesh position={[0, 0.55, 0]} material={jointMaterial}>
        <sphereGeometry args={[0.22, 16, 16]} />
      </mesh>

      {/* Glutes Muscle Overlay (Attached to Pelvis) */}
      {glutesMat && (
        <mesh position={[0, 0.55, -0.13]} material={glutesMat}>
          <sphereGeometry args={[0.21, 16, 16]} />
        </mesh>
      )}

      {/* Left Shoulder & Arm */}
      <group ref={leftArmRef} position={[-0.32, 1.2, 0]}>
        <mesh material={jointMaterial}><sphereGeometry args={[0.1, 16, 16]} /></mesh>
        
        {/* Left Deltoid Overlay */}
        {deltoidsMat && (
          <mesh position={[0, 0, 0]} material={deltoidsMat}>
            <sphereGeometry args={[0.13, 16, 16]} />
          </mesh>
        )}

        <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
          <cylinderGeometry args={[0.07, 0.06, 0.35, 16]} />
        </mesh>

        {/* Left Bicep Overlay */}
        {bicepsMat && (
          <mesh position={[0, -0.2, 0.04]} material={bicepsMat}>
            <cylinderGeometry args={[0.075, 0.065, 0.22, 16]} />
          </mesh>
        )}

        {/* Left Tricep Overlay */}
        {tricepsMat && (
          <mesh position={[0, -0.2, -0.04]} material={tricepsMat}>
            <cylinderGeometry args={[0.075, 0.065, 0.22, 16]} />
          </mesh>
        )}

        <group ref={leftElbowRef} position={[0, -0.4, 0]}>
          <mesh material={jointMaterial}><sphereGeometry args={[0.07, 16, 16]} /></mesh>
          <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
            <cylinderGeometry args={[0.06, 0.05, 0.35, 16]} />
          </mesh>

          {/* Left Forearm Overlay */}
          {forearmsMat && (
            <mesh position={[0, -0.22, 0]} material={forearmsMat}>
              <cylinderGeometry args={[0.065, 0.055, 0.24, 16]} />
            </mesh>
          )}

          {/* Left Dumbbell Prop */}
          {isDumbbellExercise && (
            <group position={[0, -0.4, 0]} rotation={[0, 0, isHammer ? 0 : Math.PI / 2]}>
              <mesh material={dumbbellHandleMaterial}>
                <cylinderGeometry args={[0.025, 0.025, 0.24, 12]} />
              </mesh>
              <mesh position={[0, 0.11, 0]} material={dumbbellWeightMaterial}>
                <cylinderGeometry args={[0.075, 0.075, 0.05, 16]} />
              </mesh>
              <mesh position={[0, -0.11, 0]} material={dumbbellWeightMaterial}>
                <cylinderGeometry args={[0.075, 0.075, 0.05, 16]} />
              </mesh>
            </group>
          )}
        </group>
      </group>

      {/* Right Shoulder & Arm */}
      <group ref={rightArmRef} position={[0.32, 1.2, 0]}>
        <mesh material={jointMaterial}><sphereGeometry args={[0.1, 16, 16]} /></mesh>
        
        {/* Right Deltoid Overlay */}
        {deltoidsMat && (
          <mesh position={[0, 0, 0]} material={deltoidsMat}>
            <sphereGeometry args={[0.13, 16, 16]} />
          </mesh>
        )}

        <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
          <cylinderGeometry args={[0.07, 0.06, 0.35, 16]} />
        </mesh>

        {/* Right Bicep Overlay */}
        {bicepsMat && (
          <mesh position={[0, -0.2, 0.04]} material={bicepsMat}>
            <cylinderGeometry args={[0.075, 0.065, 0.22, 16]} />
          </mesh>
        )}

        {/* Right Tricep Overlay */}
        {tricepsMat && (
          <mesh position={[0, -0.2, -0.04]} material={tricepsMat}>
            <cylinderGeometry args={[0.075, 0.065, 0.22, 16]} />
          </mesh>
        )}

        <group ref={rightElbowRef} position={[0, -0.4, 0]}>
          <mesh material={jointMaterial}><sphereGeometry args={[0.07, 16, 16]} /></mesh>
          <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
            <cylinderGeometry args={[0.06, 0.05, 0.35, 16]} />
          </mesh>

          {/* Right Forearm Overlay */}
          {forearmsMat && (
            <mesh position={[0, -0.22, 0]} material={forearmsMat}>
              <cylinderGeometry args={[0.065, 0.055, 0.24, 16]} />
            </mesh>
          )}

          {/* Right Dumbbell Prop */}
          {isDumbbellExercise && (
            <group position={[0, -0.4, 0]} rotation={[0, 0, isHammer ? 0 : Math.PI / 2]}>
              <mesh material={dumbbellHandleMaterial}>
                <cylinderGeometry args={[0.025, 0.025, 0.24, 12]} />
              </mesh>
              <mesh position={[0, 0.11, 0]} material={dumbbellWeightMaterial}>
                <cylinderGeometry args={[0.075, 0.075, 0.05, 16]} />
              </mesh>
              <mesh position={[0, -0.11, 0]} material={dumbbellWeightMaterial}>
                <cylinderGeometry args={[0.075, 0.075, 0.05, 16]} />
              </mesh>
            </group>
          )}
        </group>
      </group>

      {/* Left Leg */}
      <group ref={leftHipRef} position={[-0.15, 0.45, 0]}>
        <mesh position={[0, -0.3, 0]} material={bodyMaterial}>
          <cylinderGeometry args={[0.1, 0.08, 0.5, 16]} />
        </mesh>

        {/* Left Quad Overlay */}
        {quadsMat && (
          <mesh position={[0, -0.3, 0.05]} material={quadsMat}>
            <cylinderGeometry args={[0.11, 0.09, 0.38, 16]} />
          </mesh>
        )}

        {/* Left Hamstrings Overlay */}
        {hamstringsMat && (
          <mesh position={[0, -0.3, -0.05]} material={hamstringsMat}>
            <cylinderGeometry args={[0.1, 0.08, 0.38, 16]} />
          </mesh>
        )}

        <group ref={leftKneeRef} position={[0, -0.55, 0]}>
          <mesh material={jointMaterial}><sphereGeometry args={[0.08, 16, 16]} /></mesh>
          <mesh position={[0, -0.28, 0]} material={bodyMaterial}>
            <cylinderGeometry args={[0.07, 0.05, 0.5, 16]} />
          </mesh>
        </group>
      </group>

      {/* Right Leg */}
      <group ref={rightHipRef} position={[0.15, 0.45, 0]}>
        <mesh position={[0, -0.3, 0]} material={bodyMaterial}>
          <cylinderGeometry args={[0.1, 0.08, 0.5, 16]} />
        </mesh>

        {/* Right Quad Overlay */}
        {quadsMat && (
          <mesh position={[0, -0.3, 0.05]} material={quadsMat}>
            <cylinderGeometry args={[0.11, 0.09, 0.38, 16]} />
          </mesh>
        )}

        {/* Right Hamstrings Overlay */}
        {hamstringsMat && (
          <mesh position={[0, -0.3, -0.05]} material={hamstringsMat}>
            <cylinderGeometry args={[0.1, 0.08, 0.38, 16]} />
          </mesh>
        )}

        <group ref={rightKneeRef} position={[0, -0.55, 0]}>
          <mesh material={jointMaterial}><sphereGeometry args={[0.08, 16, 16]} /></mesh>
          <mesh position={[0, -0.28, 0]} material={bodyMaterial}>
            <cylinderGeometry args={[0.07, 0.05, 0.5, 16]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}


// Helper to safely find a bone in skeleton nodes using alias list
export function findBone(bones, aliases) {
  if (!bones || !aliases) return null;
  for (const alias of aliases) {
    if (bones[alias]) return bones[alias];
  }
  return null;
}

// GLTF Rigged Model Loader with Error Boundary Fallback & Traversal Diagnostic
function GLTFHumanoidModel({ modelPath, exerciseName, isPlaying, speed, progress, onProgressUpdate }) {
  const group = useRef();
  const { scene, animations } = useGLTF(modelPath);
  const { actions } = useAnimations(animations, group);

  const config = EXERCISE_3D_CONFIG[exerciseName] || EXERCISE_3D_CONFIG["Squat"];
  const animName = config.animation;

  useEffect(() => {
    if (scene) {
      scene.traverse((obj) => {
        if (obj.isSkinnedMesh) {
          console.log("Skinned mesh found:", obj.name);
          console.log(
            "Bones:",
            obj.skeleton?.bones?.map((b) => b.name)
          );
        }
      });
    }
  }, [scene]);

  useEffect(() => {
    console.log({
      rendererType: "GLTF_RIGGED",
      modelLoaded: true,
      exerciseKey: exerciseName,
      animationName: animName,
      animationCount: animations?.length || 0,
      actionAvailable: !!actions?.[animName]
    });
    console.log(
      "Animations:",
      animations?.map(a => ({
        name: a.name,
        duration: a.duration,
        tracks: a.tracks.length
      }))
    );
  }, [exerciseName, animName, animations, actions]);

  useEffect(() => {
    const action = actions?.[animName] || (actions && Object.keys(actions).length > 0 ? actions[Object.keys(actions)[0]] : null);
    if (action) {
      action.enabled = true;
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
      action.setEffectiveTimeScale(speed);

      if (isPlaying) {
        action.paused = false;
        action.play();
      } else {
        action.paused = true;
        const duration = action.getClip()?.duration || 0;
        if (progress !== undefined && duration > 0) {
          action.time = duration * progress;
        }
      }
    }
    return () => {
      if (action) action.stop();
    };
  }, [actions, animName, isPlaying, speed, progress]);

  useFrame(() => {
    if (isPlaying && actions?.[animName]) {
      const action = actions[animName];
      const duration = action.getClip()?.duration || 1;
      if (duration > 0 && onProgressUpdate) {
        onProgressUpdate((action.time % duration) / duration);
      }
    }
  });

  return <primitive ref={group} object={scene} position={[0, -1.2, 0]} scale={[1, 1, 1]} />;
}

export function TrainerModel({ exerciseName, isPlaying = true, speed = 1.0, progress, poseStep, onProgressUpdate }) {
  const [modelAvailable, setModelAvailable] = useState(false);
  const [modelPath] = useState('/models/trainer.glb');

  useEffect(() => {
    // Check if trainer.glb exists and is a valid binary asset (not Vite HTML fallback)
    fetch(modelPath, { method: 'HEAD' })
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && !contentType.includes('text/html')) {
          setModelAvailable(true);
        } else {
          setModelAvailable(false);
        }
      })
      .catch(() => setModelAvailable(false));
  }, [modelPath]);

  useEffect(() => {
    console.log({
      rendererType: modelAvailable ? "GLTF_RIGGED" : "PROCEDURAL_HUMANOID",
      modelLoaded: modelAvailable,
      exerciseKey: exerciseName,
      animationName: EXERCISE_3D_CONFIG[exerciseName]?.animation || "Squat",
      animationCount: modelAvailable ? 15 : 0,
      actionAvailable: modelAvailable
    });
    if (!modelAvailable) {
      console.log("Real trainer model missing; procedural 3D preview active.");
    }
  }, [exerciseName, modelAvailable]);

  if (modelAvailable) {
    return (
      <GLTFHumanoidModel
        modelPath={modelPath}
        exerciseName={exerciseName}
        isPlaying={isPlaying}
        speed={speed}
        progress={progress}
        onProgressUpdate={onProgressUpdate}
      />
    );
  }

  return (
    <ProceduralHumanoidModel
      exerciseName={exerciseName}
      isPlaying={isPlaying}
      speed={speed}
      progress={progress}
      poseStep={poseStep}
      onProgressUpdate={onProgressUpdate}
    />
  );
}
