import React from 'react';

export const ExerciseEnvironment = () => {
  return (
    <group>
      {/* Studio Lighting Setup */}
      <ambientLight intensity={0.7} />
      <directionalLight
        position={[5, 12, 8]}
        intensity={1.4}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight position={[-5, 8, -5]} intensity={0.5} />
      <pointLight position={[0, -2, 4]} intensity={0.3} color="#0284c7" />

      {/* Ground Reference Grid & Floor Plane */}
      <gridHelper
        args={[10, 20, '#0284c7', '#334155']}
        position={[0, -1.2, 0]}
      />
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -1.21, 0]}
        receiveShadow
      >
        <planeGeometry args={[12, 12]} />
        <meshStandardMaterial
          color="#0f172a"
          roughness={0.8}
          metalness={0.2}
          transparent
          opacity={0.6}
        />
      </mesh>
    </group>
  );
};
