import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import { interpolateStagePose } from '../../utils/humanRigAnimator';

function applyEulerDir(baseDir, parentQuat, eulerArr) {
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(eulerArr?.[0] || 0, eulerArr?.[1] || 0, eulerArr?.[2] || 0, 'XYZ')
  );
  const worldQ = parentQuat.clone().multiply(q);
  const dir = baseDir.clone().applyQuaternion(worldQ).normalize();
  return { worldQ, dir };
}

function computeBiomechanicalPoints(pose, cameraPreset = 'auto', specCam = [2.35, 1.15, 2.55]) {
  if (!pose) return null;

  const pPos = pose.pelvisPos || [0, 0.94, 0];
  const pelvis = new THREE.Vector3(pPos[0], pPos[1], pPos[2]);
  const qPelvis = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(pose.pelvis?.[0] || 0, pose.pelvis?.[1] || 0, pose.pelvis?.[2] || 0, 'XYZ')
  );

  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);

  const spineRes = applyEulerDir(up, qPelvis, pose.spine);
  const spineEnd = pelvis.clone().addScaledVector(spineRes.dir, 0.19);
  const chestRes = applyEulerDir(up, spineRes.worldQ, pose.chest);
  const neckPos = spineEnd.clone().addScaledVector(chestRes.dir, 0.28);
  const headRes = applyEulerDir(up, chestRes.worldQ, pose.head);
  const headPos = neckPos.clone().addScaledVector(headRes.dir, 0.16);

  const sideRight = new THREE.Vector3(1, 0, 0).applyQuaternion(chestRes.worldQ).normalize();
  const rShPos = neckPos.clone().addScaledVector(sideRight, 0.16);
  const lShPos = neckPos.clone().addScaledVector(sideRight, -0.16);

  const lArmRes = applyEulerDir(down, chestRes.worldQ, pose.leftShoulder);
  const lElbPos = lShPos.clone().addScaledVector(lArmRes.dir, 0.27);
  const lForeRes = applyEulerDir(down, lArmRes.worldQ, pose.leftElbow);
  const lHandPos = lElbPos.clone().addScaledVector(lForeRes.dir, 0.25);

  const rArmRes = applyEulerDir(down, chestRes.worldQ, pose.rightShoulder);
  const rElbPos = rShPos.clone().addScaledVector(rArmRes.dir, 0.27);
  const rForeRes = applyEulerDir(down, rArmRes.worldQ, pose.rightElbow);
  const rHandPos = rElbPos.clone().addScaledVector(rForeRes.dir, 0.25);

  const hipSide = new THREE.Vector3(1, 0, 0).applyQuaternion(qPelvis).normalize();
  const rHipPos = pelvis.clone().addScaledVector(hipSide, 0.095);
  const lHipPos = pelvis.clone().addScaledVector(hipSide, -0.095);

  const lThigh = applyEulerDir(down, qPelvis, pose.leftHip);
  const lKneePos = lHipPos.clone().addScaledVector(lThigh.dir, 0.41);
  const lShin = applyEulerDir(down, lThigh.worldQ, pose.leftKnee);
  const lAnkPos = lKneePos.clone().addScaledVector(lShin.dir, 0.4);

  const rThigh = applyEulerDir(down, qPelvis, pose.rightHip);
  const rKneePos = rHipPos.clone().addScaledVector(rThigh.dir, 0.41);
  const rShin = applyEulerDir(down, rThigh.worldQ, pose.rightKnee);
  const rAnkPos = rKneePos.clone().addScaledVector(rShin.dir, 0.4);

  let yaw = 0.45;
  if (cameraPreset === 'front') yaw = 0.06;
  else if (cameraPreset === 'side') yaw = Math.PI / 2 - 0.1;
  else if (cameraPreset === 'back') yaw = Math.PI;
  else if (Array.isArray(specCam)) {
    yaw = Math.atan2(specCam[0], Math.max(0.05, specCam[2]));
  }

  const cosY = Math.cos(-yaw);
  const sinY = Math.sin(-yaw);
  const project = (v) => {
    const rx = v.x * cosY - v.z * sinY;
    const rz = v.x * sinY + v.z * cosY;
    const persp = 1 / (1 - Math.max(-0.5, Math.min(0.5, rz * 0.15)));
    return [130 + rx * 92 * persp, 198 - v.y * 92 * persp];
  };

  return {
    pelvis: project(pelvis),
    neck: project(neckPos),
    head: project(headPos),
    lSh: project(lShPos),
    lElb: project(lElbPos),
    lHand: project(lHandPos),
    rSh: project(rShPos),
    rElb: project(rElbPos),
    rHand: project(rHandPos),
    lHip: project(lHipPos),
    lKnee: project(lKneePos),
    lAnk: project(lAnkPos),
    rHip: project(rHipPos),
    rKnee: project(rKneePos),
    rAnk: project(rAnkPos),
  };
}

export function ExerciseFallback2D({
  spec,
  playbackMode = 'stage',
  poseStep = 2,
  isPlaying = true,
  playbackSpeed = 1,
  cameraPreset = 'auto',
  errorMessage = '',
  onRetry = null,
}) {
  const [ratio, setRatio] = useState(poseStep === 1 ? 0 : poseStep === 3 ? 1 : 0.5);

  useEffect(() => {
    if (playbackMode === 'stage') {
      setRatio(poseStep === 1 ? 0 : poseStep === 3 ? 1 : 0.5);
      return undefined;
    }
    if (!isPlaying) return undefined;

    let rafId = null;
    let last = performance.now();
    let clock = 0;

    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      clock = (clock + dt * playbackSpeed) % 2.4;
      setRatio(clock / 2.4);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [playbackMode, poseStep, isPlaying, playbackSpeed]);

  const pose = React.useMemo(() => {
    if (!spec?.stages) return null;
    const { start, middle, end } = spec.stages;
    if (playbackMode === 'stage') {
      return poseStep === 1 ? start.pose : poseStep === 3 ? end.pose : middle.pose;
    }
    if (ratio <= 0.5) {
      return interpolateStagePose(start.pose, middle.pose, THREE.MathUtils.smoothstep(ratio * 2, 0, 1));
    }
    return interpolateStagePose(middle.pose, end.pose, THREE.MathUtils.smoothstep((ratio - 0.5) * 2, 0, 1));
  }, [spec, playbackMode, poseStep, ratio]);

  const pts = React.useMemo(
    () => computeBiomechanicalPoints(pose, cameraPreset, spec?.cameraView),
    [pose, cameraPreset, spec?.cameraView]
  );

  return (
    <div className="w-full h-full flex flex-col items-center justify-between p-3 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 text-slate-200 select-none">
      <div className="w-full flex items-center justify-between gap-2 text-[10px]">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold">
          <AlertTriangle className="w-3 h-3" />
          <span>{errorMessage ? '3D Fallback Guide' : 'Guided Motion Fallback'}</span>
        </span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600/80 hover:bg-cyan-500 text-white font-bold transition"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry 3D</span>
          </button>
        )}
      </div>

      {pts && (
        <svg viewBox="0 0 260 212" className="w-full flex-1 max-h-48">
          <ellipse cx="130" cy="200" rx="74" ry="8" fill="rgba(14,165,233,0.16)" />
          <line x1={pts.lHip[0]} y1={pts.lHip[1]} x2={pts.lKnee[0]} y2={pts.lKnee[1]} stroke="#0ea5e9" strokeWidth="7" strokeLinecap="round" />
          <line x1={pts.lKnee[0]} y1={pts.lKnee[1]} x2={pts.lAnk[0]} y2={pts.lAnk[1]} stroke="#38bdf8" strokeWidth="6" strokeLinecap="round" />
          <line x1={pts.rHip[0]} y1={pts.rHip[1]} x2={pts.rKnee[0]} y2={pts.rKnee[1]} stroke="#0284c7" strokeWidth="7" strokeLinecap="round" />
          <line x1={pts.rKnee[0]} y1={pts.rKnee[1]} x2={pts.rAnk[0]} y2={pts.rAnk[1]} stroke="#7dd3fc" strokeWidth="6" strokeLinecap="round" />
          <line x1={pts.pelvis[0]} y1={pts.pelvis[1]} x2={pts.neck[0]} y2={pts.neck[1]} stroke="#f1f5f9" strokeWidth="10" strokeLinecap="round" />
          <line x1={pts.lSh[0]} y1={pts.lSh[1]} x2={pts.rSh[0]} y2={pts.rSh[1]} stroke="#cbd5e1" strokeWidth="6" strokeLinecap="round" />
          <line x1={pts.lSh[0]} y1={pts.lSh[1]} x2={pts.lElb[0]} y2={pts.lElb[1]} stroke="#22d3ee" strokeWidth="5.5" strokeLinecap="round" />
          <line x1={pts.lElb[0]} y1={pts.lElb[1]} x2={pts.lHand[0]} y2={pts.lHand[1]} stroke="#67e8f9" strokeWidth="5" strokeLinecap="round" />
          <line x1={pts.rSh[0]} y1={pts.rSh[1]} x2={pts.rElb[0]} y2={pts.rElb[1]} stroke="#06b6d4" strokeWidth="5.5" strokeLinecap="round" />
          <line x1={pts.rElb[0]} y1={pts.rElb[1]} x2={pts.rHand[0]} y2={pts.rHand[1]} stroke="#a5f3fc" strokeWidth="5" strokeLinecap="round" />
          <circle cx={pts.head[0]} cy={pts.head[1]} r="11" fill="#eab696" stroke="#38bdf8" strokeWidth="2" />
        </svg>
      )}

      {errorMessage && (
        <p className="text-[10px] text-slate-400 text-center truncate w-full">{errorMessage}</p>
      )}
    </div>
  );
}
