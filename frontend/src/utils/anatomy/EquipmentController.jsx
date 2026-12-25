import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/**
 * EquipmentController
 *
 * Realistic procedural gym equipment props (dumbbells, Olympic barbell with plates,
 * bench, exercise mat, wall) with proper metallic/rubber PBR materials.
 * Mounted strictly onto exact bone anchors / world-space solved transforms so equipment
 * never floats, disconnects, or clips through the torso.
 */

export function DumbbellProp({ side = 'r' }) {
  const assets = useMemo(() => {
    const hexGeo = new THREE.CylinderGeometry(0.046, 0.046, 0.058, 8);
    const endCapGeo = new THREE.CylinderGeometry(0.036, 0.043, 0.011, 8);
    const handleGeo = new THREE.CylinderGeometry(0.0155, 0.0155, 0.138, 20);
    const ringGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.015, 18);
    const rubberMat = new THREE.MeshStandardMaterial({ color: '#1b1f26', roughness: 0.76, metalness: 0.14 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#aeb5be', roughness: 0.28, metalness: 0.88 });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#3b424d', roughness: 0.52, metalness: 0.38 });
    return { hexGeo, endCapGeo, handleGeo, ringGeo, rubberMat, chromeMat, accentMat };
  }, []);

  useEffect(() => () => {
    assets.hexGeo.dispose();
    assets.endCapGeo.dispose();
    assets.handleGeo.dispose();
    assets.ringGeo.dispose();
    assets.rubberMat.dispose();
    assets.chromeMat.dispose();
    assets.accentMat.dispose();
  }, [assets]);

  // Cleanly centered around (0,0,0) grip origin, bar runs along local X axis
  return (
    <group name={`dumbbell_${side}`} rotation={[0, 0, Math.PI / 2]}>
      {/* Knurled steel grip shaft */}
      <mesh geometry={assets.handleGeo} material={assets.chromeMat} castShadow receiveShadow />
      {/* Inner collar rings */}
      <mesh position={[0, 0.062, 0]} geometry={assets.ringGeo} material={assets.chromeMat} castShadow />
      <mesh position={[0, -0.062, 0]} geometry={assets.ringGeo} material={assets.chromeMat} castShadow />
      {/* Hex rubber heads */}
      <mesh position={[0, 0.098, 0]} geometry={assets.hexGeo} material={assets.rubberMat} castShadow receiveShadow />
      <mesh position={[0, 0.131, 0]} geometry={assets.endCapGeo} material={assets.accentMat} castShadow />
      <mesh position={[0, -0.098, 0]} geometry={assets.hexGeo} material={assets.rubberMat} castShadow receiveShadow />
      <mesh position={[0, -0.131, 0]} geometry={assets.endCapGeo} material={assets.accentMat} castShadow />
    </group>
  );
}

/**
 * Olympic barbell (2.15 m shaft + rotating sleeves + inner collars + 20 kg / 10 kg plates).
 * Bar centerline lies strictly along local X axis centered at (0,0,0).
 */
export function OlympicBarbellProp() {
  const mats = useMemo(() => ({
    shaftMat: new THREE.MeshStandardMaterial({ color: '#b4bac2', roughness: 0.28, metalness: 0.86 }),
    knurlMat: new THREE.MeshStandardMaterial({ color: '#78808a', roughness: 0.58, metalness: 0.72 }),
    sleeveMat: new THREE.MeshStandardMaterial({ color: '#c4cad2', roughness: 0.22, metalness: 0.9 }),
    plate20Mat: new THREE.MeshStandardMaterial({ color: '#181b20', roughness: 0.72, metalness: 0.18 }),
    plate10Mat: new THREE.MeshStandardMaterial({ color: '#262b33', roughness: 0.65, metalness: 0.22 }),
    rimMat: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.35, metalness: 0.78 }),
  }), []);

  useEffect(() => () => {
    Object.values(mats).forEach((m) => m.dispose());
  }, [mats]);

  return (
    <group name="olympic_barbell" rotation={[0, 0, Math.PI / 2]}>
      {/* Main brushed steel shaft (1.32 m between sleeves) */}
      <mesh material={mats.shaftMat} castShadow receiveShadow>
        <cylinderGeometry args={[0.015, 0.015, 1.32, 20]} />
      </mesh>
      {/* Knurled hand-grip zones */}
      {[-0.36, 0.36].map((y) => (
        <mesh key={y} position={[0, y, 0]} material={mats.knurlMat} castShadow>
          <cylinderGeometry args={[0.0158, 0.0158, 0.22, 18]} />
        </mesh>
      ))}
      {/* Symmetric sleeves, collars & bumper plates */}
      {[-1, 1].map((s) => (
        <group key={s} position={[0, s * 0.66, 0]}>
          {/* Inner flange stop */}
          <mesh position={[0, s * 0.015, 0]} material={mats.sleeveMat} castShadow>
            <cylinderGeometry args={[0.036, 0.036, 0.028, 20]} />
          </mesh>
          {/* Loading sleeve */}
          <mesh position={[0, s * 0.19, 0]} material={mats.sleeveMat} castShadow>
            <cylinderGeometry args={[0.025, 0.025, 0.36, 20]} />
          </mesh>
          {/* 20 kg bumper plate (radius 0.215 m) */}
          <mesh position={[0, s * 0.068, 0]} material={mats.plate20Mat} castShadow receiveShadow>
            <cylinderGeometry args={[0.215, 0.215, 0.056, 32]} />
          </mesh>
          <mesh position={[0, s * 0.097, 0]} material={mats.rimMat}>
            <cylinderGeometry args={[0.05, 0.05, 0.008, 24]} />
          </mesh>
          {/* 10 kg bumper plate (radius 0.172 m) */}
          <mesh position={[0, s * 0.132, 0]} material={mats.plate10Mat} castShadow receiveShadow>
            <cylinderGeometry args={[0.172, 0.172, 0.044, 32]} />
          </mesh>
          {/* Outer locking collar */}
          <mesh position={[0, s * 0.172, 0]} material={mats.rimMat} castShadow>
            <cylinderGeometry args={[0.042, 0.042, 0.032, 20]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Minimal studio floor & exercise-specific environment props (matte dark aesthetic).
 */
export function ExerciseStudioProps({ propType = 'none' }) {
  return (
    <group name="studio_props">
      {/* Seamless pure-black shadow catcher matching reference studio background */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow>
        <planeGeometry args={[12, 12]} />
        <shadowMaterial transparent opacity={0.45} color="#000000" />
      </mesh>

      {(propType === 'mat' || propType === 'dumbbells_bench') && (
        <mesh position={[0, 0.006, 0.28]} receiveShadow>
          <boxGeometry args={[0.82, 0.012, 2.35]} />
          <meshStandardMaterial color="#12151c" roughness={0.92} metalness={0.0} />
        </mesh>
      )}

      {(propType === 'bench' || propType === 'dumbbells_bench') && (
        <group position={[0, 0, -0.05]}>
          <mesh position={[0, 0.39, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.38, 0.068, 1.15]} />
            <meshStandardMaterial color="#191c22" roughness={0.82} metalness={0.08} />
          </mesh>
          <mesh position={[0, 0.195, -0.4]} castShadow>
            <boxGeometry args={[0.07, 0.37, 0.07]} />
            <meshStandardMaterial color="#272b34" roughness={0.5} metalness={0.65} />
          </mesh>
          <mesh position={[0, 0.195, 0.4]} castShadow>
            <boxGeometry args={[0.07, 0.37, 0.07]} />
            <meshStandardMaterial color="#272b34" roughness={0.5} metalness={0.65} />
          </mesh>
        </group>
      )}

      {propType === 'wall' && (
        <mesh position={[0, 1.05, -0.26]} receiveShadow>
          <boxGeometry args={[1.6, 2.1, 0.05]} />
          <meshStandardMaterial color="#151820" transparent opacity={0.62} roughness={0.9} metalness={0.0} />
        </mesh>
      )}
    </group>
  );
}
