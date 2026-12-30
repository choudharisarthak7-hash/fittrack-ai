import React, { Component, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as THREE from 'three';
import { applyBodyPresetToBones } from '../../utils/humanSkinAndProportions';
import { applyNaturalIdlePose, captureHumanoidRig } from '../../utils/humanRigAnimator';
import { useWorkoutModel } from '../../utils/modelCache';
import {
  TWIN_CAMERA_LIMITS,
  TWIN_CAMERA_VIEWS,
  TWIN_MUSCLE_MAP,
  computeMuscleHighlightPatches,
  detectWebGLSupport,
  inferTwinMuscleFromWorldPoint,
} from '../../utils/digitalTwinConfig';
import {
  disposeDigitalTwinClonedMaterials,
  upgradeDigitalTwinMaterials,
} from '../../utils/digitalTwinMaterials';
import { AlertCircle, RotateCcw, Sparkles } from 'lucide-react';

class CanvasErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || '3D viewer failed to initialize.' };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback(this.state.message);
    }
    return this.props.children;
  }
}

const MAX_MUSCLE_PATCHES = 4;

const MUSCLE_GLOW_VERT = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vNormalView = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MUSCLE_GLOW_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    float ndv = max(0.0, dot(normalize(vNormalView), normalize(vViewPos)));
    // Soft feathered falloff toward silhouette edge (zero sticker border from any 360° angle)
    float core = pow(ndv, 1.9);
    float alpha = core * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

/**
 * Renders bilateral surface-conforming muscle highlights anchored to live rig bones.
 * Uses a view-space Fresnel falloff shader so highlights feather smoothly from every 360° angle
 * with zero UV seams or hard sticker edges, and updates in `useFrame` with zero React re-renders.
 */
function MuscleHighlightLayer({ rigRef, rootGroupRef, activeMuscle, hoveredMuscle, gender, visible }) {
  const meshRefs = useRef([]);

  const sharedGeo = useMemo(() => new THREE.SphereGeometry(1, 28, 20), []);
  const materials = useMemo(() => {
    return Array.from({ length: MAX_MUSCLE_PATCHES }).map(
      () =>
        new THREE.ShaderMaterial({
          vertexShader: MUSCLE_GLOW_VERT,
          fragmentShader: MUSCLE_GLOW_FRAG,
          uniforms: {
            uColor: { value: new THREE.Color('#22d3ee') },
            uOpacity: { value: 0.45 },
          },
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          blending: THREE.AdditiveBlending,
        })
    );
  }, []);

  useEffect(() => {
    return () => {
      sharedGeo.dispose();
      materials.forEach((m) => m.dispose());
    };
  }, [sharedGeo, materials]);

  useFrame((state) => {
    const rig = rigRef.current;
    const rootObj = rootGroupRef.current;
    const muscleId = visible ? hoveredMuscle || activeMuscle : null;
    const isHoverOnly = Boolean(hoveredMuscle && hoveredMuscle !== activeMuscle);

    if (!rig || !rootObj || !muscleId) {
      for (let i = 0; i < MAX_MUSCLE_PATCHES; i++) {
        const mesh = meshRefs.current[i];
        if (mesh) mesh.visible = false;
      }
      return;
    }

    const patches = computeMuscleHighlightPatches(muscleId, rig, rootObj, gender);
    const pulse = 0.5 + 0.5 * Math.sin(state.clock.elapsedTime * 3.0);
    const meta = TWIN_MUSCLE_MAP[muscleId];
    const colorHex = meta?.color || '#22d3ee';

    for (let i = 0; i < MAX_MUSCLE_PATCHES; i++) {
      const mesh = meshRefs.current[i];
      const mat = materials[i];
      const patch = patches[i];
      if (!mesh || !mat) continue;

      if (!patch) {
        mesh.visible = false;
        continue;
      }

      mesh.visible = true;
      mesh.position.copy(patch.position);
      mesh.quaternion.copy(patch.quaternion);
      mesh.scale.copy(patch.scale).multiplyScalar(1.0 + 0.04 * pulse);

      mat.uniforms.uColor.value.set(colorHex);
      mat.uniforms.uOpacity.value = isHoverOnly ? 0.36 : 0.48 + 0.16 * pulse;
    }
  });

  return (
    <group>
      {Array.from({ length: MAX_MUSCLE_PATCHES }).map((_, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          geometry={sharedGeo}
          material={materials[idx]}
          visible={false}
          renderOrder={4}
        />
      ))}
    </group>
  );
}

/**
 * Minimal futuristic studio plinth under the avatar's feet to ground contact shadows.
 */
const StudioStage = React.memo(function StudioStage() {
  return (
    <group position={[0, -0.002, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1.15, 64]} />
        <meshStandardMaterial color="#0b1426" roughness={0.78} metalness={0.15} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]}>
        <ringGeometry args={[0.72, 0.745, 72]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.55} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <ringGeometry args={[0.96, 0.972, 72]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.28} toneMapped={false} />
      </mesh>
    </group>
  );
});

const DigitalTwinAvatarMesh = React.memo(function DigitalTwinAvatarMesh({
  gltf,
  gender,
  bodyType,
  skinTone,
  outfitColor,
  customScale,
  selectedMuscle,
  showMuscleHighlights,
  onSelectMuscle,
  onHoverMuscle,
}) {
  const rootGroupRef = useRef();
  const rigRef = useRef(null);
  const [hoveredMuscle, setHoveredMuscle] = useState(null);

  const clonedScene = useMemo(() => cloneSkeleton(gltf.scene), [gltf.scene]);

  useEffect(() => {
    const rig = captureHumanoidRig(clonedScene);
    rigRef.current = rig;
    applyBodyPresetToBones(rig?.bones, bodyType, customScale);
    upgradeDigitalTwinMaterials(clonedScene, gender, skinTone, outfitColor);
    if (rig) {
      applyNaturalIdlePose(rig, 0);
    }

    return () => {
      rigRef.current = null;
      disposeDigitalTwinClonedMaterials(clonedScene);
    };
  }, [clonedScene, gender, bodyType, customScale]);

  useEffect(() => {
    upgradeDigitalTwinMaterials(clonedScene, gender, skinTone, outfitColor);
  }, [clonedScene, gender, skinTone, outfitColor]);

  useFrame((state) => {
    if (rigRef.current) {
      applyNaturalIdlePose(rigRef.current, state.clock.elapsedTime);
    }
  });

  const heightScale =
    customScale && typeof customScale.height_scale === 'number' && Number.isFinite(customScale.height_scale)
      ? Math.max(0.9, Math.min(1.12, customScale.height_scale))
      : 1.0;

  return (
    <>
      <group ref={rootGroupRef} scale={[1, heightScale, 1]}>
        <primitive
          object={clonedScene}
          onClick={(e) => {
            if (!onSelectMuscle || !rigRef.current || !rootGroupRef.current) return;
            e.stopPropagation();
            const muscleId = inferTwinMuscleFromWorldPoint(
              e.point,
              rigRef.current,
              rootGroupRef.current,
              gender
            );
            if (muscleId) onSelectMuscle(muscleId);
          }}
          onPointerMove={(e) => {
            if (!rigRef.current || !rootGroupRef.current) return;
            e.stopPropagation();
            const muscleId = inferTwinMuscleFromWorldPoint(
              e.point,
              rigRef.current,
              rootGroupRef.current,
              gender
            );
            if (muscleId !== hoveredMuscle) {
              setHoveredMuscle(muscleId);
              onHoverMuscle?.(muscleId);
            }
            document.body.style.cursor = muscleId ? 'pointer' : 'grab';
          }}
          onPointerOut={() => {
            setHoveredMuscle(null);
            onHoverMuscle?.(null);
            document.body.style.cursor = 'auto';
          }}
        />
      </group>

      <MuscleHighlightLayer
        rigRef={rigRef}
        rootGroupRef={rootGroupRef}
        activeMuscle={selectedMuscle}
        hoveredMuscle={hoveredMuscle}
        gender={gender}
        visible={showMuscleHighlights}
      />
    </>
  );
});

/**
 * Smooth camera controller supporting 360° OrbitControls, preset transitions (Front/Back/Left/Right),
 * zoom in/out steps, and camera reset. Cancels animation immediately when the user drags or scrolls.
 */
function CameraRig({ cameraCommand }) {
  const controlsRef = useRef();
  const { camera } = useThree();
  const desiredPosRef = useRef(null);
  const desiredTargetRef = useRef(null);

  useEffect(() => {
    if (!cameraCommand) return;
    const controls = controlsRef.current;

    if (cameraCommand.type === 'view') {
      const preset = TWIN_CAMERA_VIEWS[cameraCommand.view] || TWIN_CAMERA_VIEWS.front;
      desiredPosRef.current = new THREE.Vector3(...preset.position);
      desiredTargetRef.current = new THREE.Vector3(...preset.target);
    } else if (cameraCommand.type === 'reset') {
      const preset = TWIN_CAMERA_VIEWS.front;
      desiredPosRef.current = new THREE.Vector3(...preset.position);
      desiredTargetRef.current = new THREE.Vector3(...preset.target);
    } else if (cameraCommand.type === 'zoom' && controls) {
      const target = desiredTargetRef.current || controls.target.clone();
      const offset = camera.position.clone().sub(target);
      const currentDist = offset.length() || 3.65;
      const nextDist = THREE.MathUtils.clamp(
        currentDist + (cameraCommand.direction === 'in' ? -TWIN_CAMERA_LIMITS.zoomStep : TWIN_CAMERA_LIMITS.zoomStep),
        TWIN_CAMERA_LIMITS.minDistance,
        TWIN_CAMERA_LIMITS.maxDistance
      );
      offset.normalize().multiplyScalar(nextDist);
      desiredTargetRef.current = target.clone();
      desiredPosRef.current = target.clone().add(offset);
    }
  }, [cameraCommand, camera]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || !desiredPosRef.current || !desiredTargetRef.current) return;

    const alpha = 1 - Math.exp(-Math.min(delta, 0.05) * 6.5);
    camera.position.lerp(desiredPosRef.current, alpha);
    controls.target.lerp(desiredTargetRef.current, alpha);
    controls.update();

    if (
      camera.position.distanceTo(desiredPosRef.current) < 0.015 &&
      controls.target.distanceTo(desiredTargetRef.current) < 0.015
    ) {
      camera.position.copy(desiredPosRef.current);
      controls.target.copy(desiredTargetRef.current);
      controls.update();
      desiredPosRef.current = null;
      desiredTargetRef.current = null;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.07}
      target={TWIN_CAMERA_VIEWS.front.target}
      minDistance={TWIN_CAMERA_LIMITS.minDistance}
      maxDistance={TWIN_CAMERA_LIMITS.maxDistance}
      minPolarAngle={TWIN_CAMERA_LIMITS.minPolarAngle}
      maxPolarAngle={TWIN_CAMERA_LIMITS.maxPolarAngle}
      onStart={() => {
        desiredPosRef.current = null;
        desiredTargetRef.current = null;
      }}
    />
  );
}

function WebGLUnavailableFallback({ message, onSelectMuscle, selectedMuscle, muscles }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-950/70 rounded-2xl border border-slate-800/80">
      <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mb-3">
        <Sparkles className="w-6 h-6 text-cyan-400" />
      </div>
      <h3 className="text-base font-bold text-slate-100">3D WebGL View Unavailable</h3>
      <p className="text-xs text-slate-400 mt-1 max-w-sm">
        {message || 'Your browser or GPU does not currently support WebGL. You can still inspect all 12 muscle groups and update measurements below.'}
      </p>
      {Array.isArray(muscles) && muscles.length > 0 && (
        <div className="flex flex-wrap justify-center gap-2 mt-5 max-w-md">
          {muscles.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMuscle?.(m.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                selectedMuscle === m.id
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900/70 border-slate-700/70 text-slate-300 hover:border-cyan-500/50'
              }`}
            >
              {m.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DigitalTwinSceneInner({
  gender,
  bodyType,
  skinTone,
  outfitColor,
  customScale,
  selectedMuscle,
  showMuscleHighlights,
  cameraCommand,
  onSelectMuscle,
  onHoverMuscle,
  muscles,
}) {
  const [webglOk] = useState(() => detectWebGLSupport());
  const { gltf, status, progress, error, retry } = useWorkoutModel(gender === 'female' ? 'female' : 'male');

  if (!webglOk) {
    return (
      <WebGLUnavailableFallback
        muscles={muscles}
        selectedMuscle={selectedMuscle}
        onSelectMuscle={onSelectMuscle}
      />
    );
  }

  if (status === 'error') {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-950/70 rounded-2xl border border-rose-500/30">
        <AlertCircle className="w-8 h-8 text-rose-400 mb-3" />
        <h3 className="text-base font-bold text-slate-100">Unable to load 3D human model</h3>
        <p className="text-xs text-slate-400 mt-1 max-w-sm">{error || 'Network or parsing error occurred.'}</p>
        <button
          type="button"
          onClick={retry}
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Retry Load
        </button>
      </div>
    );
  }

  if (status !== 'ready' || !gltf?.scene) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 rounded-full border-2 border-cyan-500/20 border-t-cyan-400 animate-spin mb-4" />
        <p className="text-sm font-semibold text-slate-100">Loading Realistic 3D Human...</p>
        <div className="w-48 h-1.5 bg-slate-800 rounded-full overflow-hidden mt-3">
          <div
            className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-200"
            style={{ width: `${Math.max(8, progress || 0)}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-400 mt-1.5">{progress > 0 ? `${progress}%` : 'Initializing WebGL studio...'}</p>
      </div>
    );
  }

  return (
    <CanvasErrorBoundary
      fallback={(msg) => (
        <WebGLUnavailableFallback
          message={msg}
          muscles={muscles}
          selectedMuscle={selectedMuscle}
          onSelectMuscle={onSelectMuscle}
        />
      )}
    >
      <Canvas
        shadows="soft"
        dpr={[1, 1.75]}
        camera={{
          position: TWIN_CAMERA_VIEWS.front.position,
          fov: TWIN_CAMERA_LIMITS.fov,
          near: 0.1,
          far: 25,
        }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        className="w-full h-full"
      >
        {/* Calibrated studio 3-point lighting for natural human skin & fabric depth */}
        <hemisphereLight args={['#dbeafe', '#1e293b', 0.72]} />
        <directionalLight
          position={[2.6, 4.1, 3.2]}
          intensity={2.15}
          color="#fff7ed"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-near={0.5}
          shadow-camera-far={10}
          shadow-camera-left={-1.6}
          shadow-camera-right={1.6}
          shadow-camera-top={2.4}
          shadow-camera-bottom={-0.3}
          shadow-bias={-0.0004}
          shadow-normalBias={0.025}
        />
        <directionalLight position={[-2.8, 2.2, 2.0]} intensity={0.95} color="#bfdbfe" />
        <directionalLight position={[0.0, 2.8, -3.2]} intensity={1.35} color="#67e8f9" />

        {/* Single-frame baked studio softbox environment (zero per-frame GPU overhead) */}
        <Environment resolution={256} frames={1}>
          <Lightformer
            form="rect"
            intensity={2.0}
            color="#fff7ed"
            scale={[4, 5, 1]}
            position={[3.5, 2.6, 2.8]}
            target={[0, 1.0, 0]}
          />
          <Lightformer
            form="rect"
            intensity={1.1}
            color="#dbeafe"
            scale={[4, 5, 1]}
            position={[-3.5, 2.2, 2.0]}
            target={[0, 1.0, 0]}
          />
          <Lightformer
            form="ring"
            intensity={1.4}
            color="#67e8f9"
            scale={3.5}
            position={[0, 3.6, -2.5]}
            target={[0, 1.0, 0]}
          />
        </Environment>

        <DigitalTwinAvatarMesh
          key={gltf.scene.uuid}
          gltf={gltf}
          gender={gender}
          bodyType={bodyType}
          skinTone={skinTone}
          outfitColor={outfitColor}
          customScale={customScale}
          selectedMuscle={selectedMuscle}
          showMuscleHighlights={showMuscleHighlights}
          onSelectMuscle={onSelectMuscle}
          onHoverMuscle={onHoverMuscle}
        />

        <ContactShadows
          key={`${gender}-${bodyType}`}
          position={[0, 0.002, 0]}
          opacity={0.58}
          scale={2.8}
          blur={2.1}
          far={2.2}
          frames={1}
          color="#020617"
        />
        <StudioStage />
        <CameraRig cameraCommand={cameraCommand} />
      </Canvas>
    </CanvasErrorBoundary>
  );
}

export default React.memo(DigitalTwinSceneInner);
