import React from 'react';
import { AthleticHumanTrainer3D } from './AthleticHumanTrainer3D';

export function HumanoidFigure({
  exerciseName,
  poseStep = 2,
  playbackMode = 'stage',
  isPlaying = true,
  playbackSpeed = 1,
  cameraPreset = 'auto',
  heightClass = 'h-60',
  onProgress,
}) {
  return (
    <AthleticHumanTrainer3D
      exerciseName={exerciseName}
      poseStep={poseStep}
      playbackMode={playbackMode}
      isPlaying={isPlaying}
      playbackSpeed={playbackSpeed}
      cameraPreset={cameraPreset}
      heightClass={heightClass}
      onProgress={onProgress}
    />
  );
}
