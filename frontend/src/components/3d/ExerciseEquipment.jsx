import React from 'react';
import * as THREE from 'three';

const metalMaterial = new THREE.MeshStandardMaterial({
  color: '#475569',
  metalness: 0.85,
  roughness: 0.2
});

const dumbbellWeightMaterial = new THREE.MeshStandardMaterial({
  color: '#0f172a',
  metalness: 0.5,
  roughness: 0.3
});

const matMaterial = new THREE.MeshStandardMaterial({
  color: '#0284c7',
  roughness: 0.9,
  metalness: 0.1
});

const benchMaterial = new THREE.MeshStandardMaterial({
  color: '#1e293b',
  roughness: 0.6,
  metalness: 0.4
});

export const ExerciseEquipment = ({ equipmentType }) => {
  if (!equipmentType) return null;

  if (equipmentType === 'dumbbells') {
    return (
      <group>
        {/* Left Dumbbell */}
        <group position={[-0.45, 0.4, 0]}>
          <mesh material={metalMaterial} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.02, 0.02, 0.26, 16]} />
          </mesh>
          <mesh position={[0.11, 0, 0]} material={dumbbellWeightMaterial}>
            <cylinderGeometry args={[0.08, 0.08, 0.05, 16]} />
          </mesh>
          <mesh position={[-0.11, 0, 0]} material={dumbbellWeightMaterial}>
            <cylinderGeometry args={[0.08, 0.08, 0.05, 16]} />
          </mesh>
        </group>

        {/* Right Dumbbell */}
        <group position={[0.45, 0.4, 0]}>
          <mesh material={metalMaterial} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.02, 0.02, 0.26, 16]} />
          </mesh>
          <mesh position={[0.11, 0, 0]} material={dumbbellWeightMaterial}>
            <cylinderGeometry args={[0.08, 0.08, 0.05, 16]} />
          </mesh>
          <mesh position={[-0.11, 0, 0]} material={dumbbellWeightMaterial}>
            <cylinderGeometry args={[0.08, 0.08, 0.05, 16]} />
          </mesh>
        </group>
      </group>
    );
  }

  if (equipmentType === 'mat') {
    return (
      <mesh position={[0, -1.19, 0]} rotation={[-Math.PI / 2, 0, 0]} material={matMaterial}>
        <planeGeometry args={[1.2, 2.4]} />
      </mesh>
    );
  }

  if (equipmentType === 'bench') {
    return (
      <group position={[0, -0.7, -0.3]}>
        {/* Bench Pad */}
        <mesh material={benchMaterial}>
          <boxGeometry args={[0.45, 0.1, 1.2]} />
        </mesh>
        {/* Bench Legs */}
        <mesh position={[-0.18, -0.25, 0.5]} material={metalMaterial}>
          <cylinderGeometry args={[0.03, 0.03, 0.4, 16]} />
        </mesh>
        <mesh position={[0.18, -0.25, 0.5]} material={metalMaterial}>
          <cylinderGeometry args={[0.03, 0.03, 0.4, 16]} />
        </mesh>
        <mesh position={[-0.18, -0.25, -0.5]} material={metalMaterial}>
          <cylinderGeometry args={[0.03, 0.03, 0.4, 16]} />
        </mesh>
        <mesh position={[0.18, -0.25, -0.5]} material={metalMaterial}>
          <cylinderGeometry args={[0.03, 0.03, 0.4, 16]} />
        </mesh>
      </group>
    );
  }

  return null;
};
