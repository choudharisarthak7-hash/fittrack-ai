import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

/**
 * CameraController
 *
 * Smoothly transitions between optimal 3/4 view and front / back / left / right views
 * while yielding immediately when the user drags or zooms OrbitControls.
 */
export function CameraController({
  preset = 'auto',
  exerciseCamera = null,
  exerciseId = '',
  presetTrigger = 0,
}) {
  const { camera, size } = useThree();
  const controlsRef = useRef(null);
  const desiredPosRef = useRef(new THREE.Vector3(-1.52, 1.12, 2.72));
  const desiredTargetRef = useRef(new THREE.Vector3(0, 0.88, 0.06));
  const transitioningRef = useRef(true);

  useEffect(() => {
    const baseTarget = exerciseCamera?.target
      ? new THREE.Vector3(...exerciseCamera.target)
      : new THREE.Vector3(0, 0.92, 0.05);
    const basePos = exerciseCamera?.position
      ? new THREE.Vector3(...exerciseCamera.position)
      : new THREE.Vector3(-1.52, 1.12, 2.72);

    // Pull back gracefully on narrow portrait mobile screens so full body & barbell stay visible
    const aspect = size.height > 0 ? size.width / size.height : 1.5;
    const aspectScale = aspect < 0.9 ? Math.min(1.55, 1.05 / Math.max(0.55, aspect)) : 1.0;

    const baseOffset = basePos.clone().sub(baseTarget).multiplyScalar(aspectScale);
    const dist = Math.max(2.15, baseOffset.length());
    const camY = Math.max(0.55, baseTarget.y + 0.14);

    if (preset === 'front') {
      desiredPosRef.current.set(0, camY, baseTarget.z + dist);
    } else if (preset === 'back') {
      desiredPosRef.current.set(0, camY, baseTarget.z - dist);
    } else if (preset === 'left') {
      // Anatomical left side is +X
      desiredPosRef.current.set(dist, camY, baseTarget.z);
    } else if (preset === 'right') {
      // Anatomical right side is -X
      desiredPosRef.current.set(-dist, camY, baseTarget.z);
    } else {
      desiredPosRef.current.copy(baseTarget).add(baseOffset);
    }

    desiredTargetRef.current.copy(baseTarget);
    if (exerciseCamera?.fov && Math.abs(camera.fov - exerciseCamera.fov) > 0.5) {
      camera.fov = exerciseCamera.fov;
      camera.updateProjectionMatrix();
    }
    transitioningRef.current = true;
  }, [preset, exerciseId, presetTrigger, exerciseCamera, camera, size.width, size.height]);

  useFrame((_, delta) => {
    if (!transitioningRef.current || !controlsRef.current) return;
    const step = 1 - Math.exp(-Math.min(0.05, delta) * 7.5);
    camera.position.lerp(desiredPosRef.current, step);
    controlsRef.current.target.lerp(desiredTargetRef.current, step);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(desiredPosRef.current) < 0.015 &&
      controlsRef.current.target.distanceTo(desiredTargetRef.current) < 0.015
    ) {
      transitioningRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      enableZoom
      minDistance={1.15}
      maxDistance={4.8}
      minPolarAngle={0.18}
      maxPolarAngle={Math.PI * 0.495}
      onStart={() => {
        transitioningRef.current = false;
      }}
    />
  );
}
