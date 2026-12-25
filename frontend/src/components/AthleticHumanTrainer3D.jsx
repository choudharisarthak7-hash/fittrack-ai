import React, { Suspense, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { ContactShadows, OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { resolveExerciseAnimation } from '../utils/exerciseAnimations3D';
import { RealisticHumanCharacter } from './human3d/RealisticHumanCharacter';
import { Exercise3DViewer } from './anatomy/Exercise3DViewer';

/**
 * AthleticHumanTrainer3D
 *
 * Delegates exercise visualization ('stage' | 'continuous') directly to the new
 * BodyParts3D anatomical Exercise3DViewer (CC BY 4.0) while preserving real-time
 * MediaPipe pose mirroring on the existing humanoid avatar if invoked in 'mediapipe' mode.
 */
export function AthleticHumanTrainer3D({
  exerciseName,
  poseStep = 2,
  playbackMode = 'continuous', // 'stage' | 'continuous' | 'mediapipe'
  cameraPreset = 'auto',
  heightClass = 'h-80 sm:h-96',
  avatarGender = 'male',
  skinTone = '#e6eaf2',
  outfitColor = '#14B8A6',
  bodyPreset = 'athletic',
  showMuscleHighlight = true,
  liveLandmarksRef = null,
  mirroredCamera = true,
}) {
  const spec = useMemo(() => resolveExerciseAnimation(exerciseName), [exerciseName]);

  if (playbackMode !== 'mediapipe') {
    return (
      <Exercise3DViewer
        exerciseName={exerciseName}
        heightClass={heightClass}
        defaultGender={avatarGender}
        externalGender={avatarGender}
        externalCameraPreset={cameraPreset === 'side' ? 'right' : cameraPreset}
        externalShowMuscle={showMuscleHighlight}
        externalPlaybackMode={playbackMode === 'stage' ? 'stage' : 'continuous'}
        externalPoseStep={poseStep}
        showInfoPanel={false}
        hideHeaderControls={false}
      />
    );
  }

  // Real-time MediaPipe live pose sync fallback
  const cameraPos = [0.25, 1.05, 3.35];
  return (
    <div
      className={`ft-force-dark w-full ${heightClass} bg-black rounded-2xl overflow-hidden relative border border-white/10 shadow-inner`}
    >
      <Canvas shadows dpr={[1, 2]}>
        <PerspectiveCamera makeDefault position={cameraPos} fov={44} />
        <ambientLight intensity={0.78} color="#fff7ed" />
        <hemisphereLight intensity={0.62} color="#f8fafc" groundColor="#1e293b" />
        <directionalLight position={[3.2, 5.0, 4.0]} intensity={1.35} castShadow />
        <Suspense fallback={null}>
          <RealisticHumanCharacter
            avatarGender={avatarGender}
            skinTone={skinTone}
            outfitColor={outfitColor}
            bodyPreset={bodyPreset}
            animationMode="mediapipe"
            exerciseSpec={spec}
            playbackMode="continuous"
            liveLandmarksRef={liveLandmarksRef}
            mirroredCamera={mirroredCamera}
            showDumbbells={false}
            showMuscleHighlight={false}
          />
        </Suspense>
        <ContactShadows position={[0, 0.004, 0]} opacity={0.5} scale={3.6} blur={1.8} far={2.2} color="#000000" />
        <OrbitControls target={[0, 0.92, 0]} enablePan={false} enableZoom minDistance={1.5} maxDistance={4.4} />
      </Canvas>
    </div>
  );
}
