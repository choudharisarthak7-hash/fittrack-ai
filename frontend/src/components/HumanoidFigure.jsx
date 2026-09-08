import React, { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';

// Procedural Realistic Rigged Humanoid Model in Three.js
function HumanoidModel({ exerciseName, poseStep }) {
  const groupRef = useRef();

  // Subtle breathing rotation animation
  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.8) * 0.08;
    }
  });

  const name = exerciseName.toLowerCase();
  
  // Calculate joint rotation offsets based on exercise and step (1: start, 2: mid, 3: end)
  let torsoAngle = 0;
  let leftArmAngle = 0.2;
  let rightArmAngle = 0.2;
  let leftElbowAngle = 0.1;
  let rightElbowAngle = 0.1;
  let hipAngle = 0;
  let leftKneeAngle = 0.1;
  let rightKneeAngle = 0.1;
  let bodyY = 0;

  if (name.includes("squat")) {
    if (poseStep === 2) {
      hipAngle = -0.8;
      leftKneeAngle = 1.4;
      rightKneeAngle = 1.4;
      leftArmAngle = 1.2;
      rightArmAngle = 1.2;
      bodyY = -0.6;
    }
  } else if (name.includes("push-up") || name.includes("pushup")) {
    torsoAngle = Math.PI / 2;
    bodyY = -0.8;
    if (poseStep === 2) {
      leftElbowAngle = 1.4;
      rightElbowAngle = 1.4;
      bodyY = -1.1;
    }
  } else if (name.includes("bicep curl")) {
    if (poseStep === 2) {
      leftElbowAngle = 2.2;
      rightElbowAngle = 2.2;
    }
  } else if (name.includes("lunge")) {
    if (poseStep === 2) {
      leftKneeAngle = 1.4;
      rightKneeAngle = 1.2;
      bodyY = -0.5;
    }
  } else if (name.includes("shoulder press")) {
    leftArmAngle = 1.5;
    rightArmAngle = 1.5;
    leftElbowAngle = 1.2;
    rightElbowAngle = 1.2;
    if (poseStep === 2) {
      leftElbowAngle = 0.1;
      rightElbowAngle = 0.1;
      leftArmAngle = 2.8;
      rightArmAngle = 2.8;
    }
  } else if (name.includes("lateral raise")) {
    if (poseStep === 2) {
      leftArmAngle = 1.55;
      rightArmAngle = 1.55;
    }
  } else if (name.includes("plank")) {
    torsoAngle = Math.PI / 2;
    bodyY = -0.9;
    leftElbowAngle = 1.5;
    rightElbowAngle = 1.5;
  }

  // Cyan/Metallic modern shader material
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: poseStep === 2 ? '#0284c7' : '#334155',
    roughness: 0.3,
    metalness: 0.6,
  });

  const jointMaterial = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    roughness: 0.1,
    metalness: 0.9,
    emissive: '#0284c7',
    emissiveIntensity: 0.3
  });

  return (
    <group ref={groupRef} position={[0, bodyY, 0]} rotation={[torsoAngle, 0, 0]}>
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
      <group position={[-0.32, 1.2, 0]} rotation={[leftArmAngle, 0, 0]}>
        <mesh material={jointMaterial}><sphereGeometry args={[0.1, 16, 16]} /></mesh>
        <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
          <cylinderGeometry args={[0.07, 0.06, 0.35, 16]} />
        </mesh>
        {/* Forearm */}
        <group position={[0, -0.4, 0]} rotation={[leftElbowAngle, 0, 0]}>
          <mesh material={jointMaterial}><sphereGeometry args={[0.07, 16, 16]} /></mesh>
          <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
            <cylinderGeometry args={[0.06, 0.05, 0.35, 16]} />
          </mesh>
        </group>
      </group>

      {/* Right Shoulder & Arm */}
      <group position={[0.32, 1.2, 0]} rotation={[rightArmAngle, 0, 0]}>
        <mesh material={jointMaterial}><sphereGeometry args={[0.1, 16, 16]} /></mesh>
        <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
          <cylinderGeometry args={[0.07, 0.06, 0.35, 16]} />
        </mesh>
        {/* Forearm */}
        <group position={[0, -0.4, 0]} rotation={[rightElbowAngle, 0, 0]}>
          <mesh material={jointMaterial}><sphereGeometry args={[0.07, 16, 16]} /></mesh>
          <mesh position={[0, -0.22, 0]} material={bodyMaterial}>
            <cylinderGeometry args={[0.06, 0.05, 0.35, 16]} />
          </mesh>
        </group>
      </group>

      {/* Left Thigh & Leg */}
      <group position={[-0.15, 0.45, 0]} rotation={[hipAngle, 0, 0]}>
        <mesh position={[0, -0.3, 0]} material={bodyMaterial}>
          <cylinderGeometry args={[0.1, 0.08, 0.5, 16]} />
        </mesh>
        {/* Shin */}
        <group position={[0, -0.55, 0]} rotation={[leftKneeAngle, 0, 0]}>
          <mesh material={jointMaterial}><sphereGeometry args={[0.08, 16, 16]} /></mesh>
          <mesh position={[0, -0.28, 0]} material={bodyMaterial}>
            <cylinderGeometry args={[0.07, 0.05, 0.5, 16]} />
          </mesh>
        </group>
      </group>

      {/* Right Thigh & Leg */}
      <group position={[0.15, 0.45, 0]} rotation={[hipAngle, 0, 0]}>
        <mesh position={[0, -0.3, 0]} material={bodyMaterial}>
          <cylinderGeometry args={[0.1, 0.08, 0.5, 16]} />
        </mesh>
        {/* Shin */}
        <group position={[0, -0.55, 0]} rotation={[rightKneeAngle, 0, 0]}>
          <mesh material={jointMaterial}><sphereGeometry args={[0.08, 16, 16]} /></mesh>
          <mesh position={[0, -0.28, 0]} material={bodyMaterial}>
            <cylinderGeometry args={[0.07, 0.05, 0.5, 16]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

export function HumanoidFigure({ exerciseName, poseStep }) {
  return (
    <div className="w-full h-56 bg-slate-900/60 rounded-xl overflow-hidden relative border border-slate-700/50">
      <Canvas>
        <PerspectiveCamera makeDefault position={[0, 0.3, 3.2]} fov={50} />
        <ambientLight intensity={0.9} />
        <directionalLight position={[5, 10, 5]} intensity={1.5} />
        <pointLight position={[-5, -5, -5]} intensity={0.5} />
        <HumanoidModel exerciseName={exerciseName} poseStep={poseStep} />
        <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={1.5} />
      </Canvas>
    </div>
  );
}
