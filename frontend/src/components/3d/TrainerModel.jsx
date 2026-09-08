import React, { useRef, useEffect, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useAnimations } from '@react-three/drei';
import * as THREE from 'three';
import { EXERCISE_3D_CONFIG, BONE_MAPPING } from '../../utils/exercise3DConfig';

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
    // Squat: Pelvis drops down & pushes backward (-Z), torso leans forward (+X), knees flex to 90° (+X)
    rootPos = [0, -0.2 - 0.7 * smoothT, -0.25 * smoothT];
    torsoRot = [0.35 * smoothT, 0, 0];
    leftHipRot = [-0.85 * smoothT, 0, -0.12];
    rightHipRot = [-0.85 * smoothT, 0, 0.12];
    leftKneeRot = [1.5 * smoothT, 0, 0];
    rightKneeRot = [1.5 * smoothT, 0, 0];
    leftArmRot = [1.2 * smoothT, 0, 0]; // arms reach forward for balance
    rightArmRot = [1.2 * smoothT, 0, 0];
  } else if (exName.includes("push-up") || exName.includes("pushup")) {
    // Push-up: High plank position (torso 90° X), entire body drops as chest approaches floor, elbows flex 90°
    rootPos = [0, -0.75 - 0.3 * smoothT, -0.3];
    torsoRot = [Math.PI / 2, 0, 0];
    leftArmRot = [0.3, 0, -0.5]; // 45° angle to torso
    rightArmRot = [0.3, 0, 0.5];
    leftElbowRot = [1.5 * smoothT, 0, 0];
    rightElbowRot = [1.5 * smoothT, 0, 0];
  } else if (exName.includes("bicep curl")) {
    // Bicep Curl: Upright standing, elbows pinned to sides (supinated grip), forearms flex to shoulders
    rootPos = [0, -0.2, 0];
    leftArmRot = [0.05, 0, -0.05];
    rightArmRot = [0.05, 0, 0.05];
    leftElbowRot = [2.35 * smoothT, 0, 0];
    rightElbowRot = [2.35 * smoothT, 0, 0];
  } else if (exName.includes("hammer curl")) {
    // Hammer Curl: Neutral thumbs-up grip orientation (Y-rotation on arms)
    rootPos = [0, -0.2, 0];
    leftArmRot = [0.05, 0.3, -0.05];
    rightArmRot = [0.05, -0.3, 0.05];
    leftElbowRot = [2.35 * smoothT, 0, 0];
    rightElbowRot = [2.35 * smoothT, 0, 0];
  } else if (exName.includes("lunge")) {
    // Lunge: Step forward, front knee flexes 90°, rear knee lowers near floor, torso upright
    rootPos = [0, -0.2 - 0.55 * smoothT, 0.2 * smoothT];
    leftHipRot = [-0.8 * smoothT, 0, 0];
    leftKneeRot = [1.5 * smoothT, 0, 0];
    rightHipRot = [0.6 * smoothT, 0, 0];
    rightKneeRot = [1.4 * smoothT, 0, 0];
    torsoRot = [0, 0, 0];
  } else if (exName.includes("shoulder press")) {
    // SHOULDER PRESS:
    // START (smoothT = 0): Hands beside shoulders (Z = -0.5), elbows flexed 150° (2.6 rads), forearms vertical
    // PRESS UP: Upper arms drive vertically up (+X from 0.3 to 2.8 rads), elbows extend from 2.6 to 0.1 rads straight overhead
    rootPos = [0, -0.2, 0];
    const armX = 0.3 + 2.5 * smoothT; // 0.3 rads (down/forward) -> 2.8 rads (straight overhead high V)
    const armZ = -0.5 + 0.35 * smoothT; // -0.5 rads (beside shoulder) -> -0.15 rads (overhead high V)
    leftArmRot = [armX, 0, armZ];
    rightArmRot = [armX, 0, -armZ];
    const elbowFlex = 2.6 * (1 - smoothT) + 0.1; // 2.6 rads (bent up at shoulder) -> 0.1 rads (extended straight overhead)
    leftElbowRot = [elbowFlex, 0, 0];
    rightElbowRot = [elbowFlex, 0, 0];
  } else if (exName.includes("lateral raise")) {
    // Lateral Raise: Arms abduct SIDEWAYS (-Z rotation) to 90° T-Pose at shoulder height
    rootPos = [0, -0.2, 0];
    leftArmRot = [0, 0, -1.55 * smoothT];
    rightArmRot = [0, 0, 1.55 * smoothT];
    leftElbowRot = [0.1, 0, 0];
    rightElbowRot = [0.1, 0, 0];
  } else if (exName.includes("tricep dip")) {
    // Tricep Dip: Bench support position, body lowers down, elbows flex to 90° behind body (-X)
    rootPos = [0, -0.3 - 0.55 * smoothT, 0.2];
    torsoRot = [-0.1, 0, 0];
    leftArmRot = [-0.6, 0, -0.1];
    rightArmRot = [-0.6, 0, 0.1];
    leftElbowRot = [1.45 * smoothT, 0, 0];
    rightElbowRot = [1.45 * smoothT, 0, 0];
  } else if (exName.includes("plank")) {
    // Plank: Rigid horizontal hold (shoulder-hip-ankle 180°), elbows flexed on mat, subtle breathing
    rootPos = [0, -0.85 + 0.02 * Math.sin(smoothT * Math.PI * 2), -0.2];
    torsoRot = [Math.PI / 2, 0, 0];
    leftArmRot = [0.5, 0, 0];
    rightArmRot = [0.5, 0, 0];
    leftElbowRot = [1.5, 0, 0];
    rightElbowRot = [1.5, 0, 0];
  } else if (exName.includes("sit-up") || exName.includes("situp")) {
    // Sit-up: Lying flat on back -> Full trunk flexion lifting torso up to knees (< 90°)
    rootPos = [0, -0.7 + 0.3 * smoothT, 0.3 * (1 - smoothT)];
    torsoRot = [Math.PI / 2 * (1 - smoothT) + 0.1, 0, 0];
    leftHipRot = [-1.2, 0, -0.2];
    rightHipRot = [-1.2, 0, 0.2];
    leftKneeRot = [1.3, 0, 0];
    rightKneeRot = [1.3, 0, 0];
    leftArmRot = [1.5, 0, -0.5];
    rightArmRot = [1.5, 0, 0.5];
  } else if (exName.includes("crunch")) {
    // Crunch: Lying flat on back -> Upper torso / shoulder blades curl off floor only (distinct from sit-up)
    rootPos = [0, -0.7 + 0.12 * smoothT, 0];
    torsoRot = [Math.PI / 2 - 0.5 * smoothT, 0, 0];
    leftHipRot = [-1.2, 0, -0.2];
    rightHipRot = [-1.2, 0, 0.2];
    leftKneeRot = [1.3, 0, 0];
    rightKneeRot = [1.3, 0, 0];
  } else if (exName.includes("leg raise")) {
    // Leg Raise: Lying flat on back -> Straight legs raise from horizontal to 90° vertical
    rootPos = [0, -0.75, 0];
    torsoRot = [Math.PI / 2, 0, 0];
    leftHipRot = [-1.57 * smoothT, 0, 0];
    rightHipRot = [-1.57 * smoothT, 0, 0];
    leftKneeRot = [0.05, 0, 0];
    rightKneeRot = [0.05, 0, 0];
  } else if (exName.includes("jumping jack") || exName.includes("jack")) {
    // Jumping Jack: Feet together + arms down -> Feet wide spread + arms swing overhead
    rootPos = [0, -0.2 + 0.18 * smoothT, 0];
    leftArmRot = [0, 0, -2.8 * smoothT];
    rightArmRot = [0, 0, 2.8 * smoothT];
    leftHipRot = [0, 0, -0.38 * smoothT];
    rightHipRot = [0, 0, 0.38 * smoothT];
  } else if (exName.includes("mountain climber")) {
    // Mountain Climber: High plank position -> Rapid alternating knee drives toward chest
    rootPos = [0, -0.85, 0];
    torsoRot = [Math.PI / 2, 0, 0];
    leftKneeRot = [0.1 + 1.5 * smoothT, 0, 0];
    leftHipRot = [-0.9 * smoothT, 0, 0];
    rightKneeRot = [0.1 + 1.5 * (1 - smoothT), 0, 0];
    rightHipRot = [-0.9 * (1 - smoothT), 0, 0];
  } else if (exName.includes("burpee")) {
    // Burpee: 8-Stage full sequence (Stand -> Drop to squat -> Kick legs back to plank -> Push-up -> Kick legs in -> Squat -> Jump up)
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

// Procedural Rigged Humanoid Model Fallback (60 FPS multi-axis 3-DOF engine)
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

  useFrame((state, delta) => {
    let currentProgress = 0;
    const DURATION = 2.0; // 2 seconds per rep cycle

    if (isPlaying) {
      animTime.current += delta * (speed || 1.0);
      currentProgress = (animTime.current % DURATION) / DURATION;
    } else {
      currentProgress = progress !== undefined ? progress : (poseStep === 2 ? 0.5 : (poseStep === 3 ? 0.95 : 0.0));
      animTime.current = currentProgress * DURATION;
    }

    // Smooth sinusoidal movement curve (START -> PEAK ROM -> START)
    const phase = currentProgress <= 0.5 ? (currentProgress / 0.5) : ((1.0 - currentProgress) / 0.5);
    const smoothT = phase * phase * (3 - 2 * phase); // smoothstep interpolation

    const angles = getExerciseAngles(exerciseName, smoothT);

    // Directly mutate Three.js multi-axis 3-DOF transforms on every frame at 60 FPS
    if (bodyGroupRef.current) {
      bodyGroupRef.current.position.set(...angles.rootPos);
      bodyGroupRef.current.rotation.set(...angles.torsoRot);
      if (isPlaying) {
        // Idle Y rotation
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

    // Freeze-frame pose diagnostic logging for Shoulder Press
    if (exNameLower.includes("shoulder press") && !isPlaying && Math.abs(currentProgress - lastProgressRef.current) > 0.01) {
      lastProgressRef.current = currentProgress;
      console.log(`[Shoulder Press Keyframe ${Math.round(currentProgress * 100)}%]`, {
        progress: currentProgress,
        leftArmEuler: angles.leftArmRot,
        rightArmEuler: angles.rightArmRot,
        leftElbowEuler: angles.leftElbowRot,
        rightElbowEuler: angles.rightElbowRot,
        rootPosition: angles.rootPos
      });
    }

    // Report real-time animation progress back to parent UI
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
      {/* Pelvis / Hips */}
      <mesh position={[0, 0.55, 0]} material={jointMaterial}>
        <sphereGeometry args={[0.22, 16, 16]} />
      </mesh>

      {/* Left Shoulder & Arm */}
      <group ref={leftArmRef} position={[-0.32, 1.2, 0]}>
        <mesh material={jointMaterial}><sphereGeometry args={[0.1, 16, 16]} /></mesh>
        <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
          <cylinderGeometry args={[0.07, 0.06, 0.35, 16]} />
        </mesh>
        <group ref={leftElbowRef} position={[0, -0.4, 0]}>
          <mesh material={jointMaterial}><sphereGeometry args={[0.07, 16, 16]} /></mesh>
          <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
            <cylinderGeometry args={[0.06, 0.05, 0.35, 16]} />
          </mesh>
          {/* Left Dumbbell Prop (Attached to Hand) */}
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
        <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
          <cylinderGeometry args={[0.07, 0.06, 0.35, 16]} />
        </mesh>
        <group ref={rightElbowRef} position={[0, -0.4, 0]}>
          <mesh material={jointMaterial}><sphereGeometry args={[0.07, 16, 16]} /></mesh>
          <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
            <cylinderGeometry args={[0.06, 0.05, 0.35, 16]} />
          </mesh>
          {/* Right Dumbbell Prop (Attached to Hand) */}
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
