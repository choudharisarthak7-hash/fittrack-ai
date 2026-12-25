import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MuscleActivationManager } from '../../utils/anatomy/MuscleActivationManager';
import { getExerciseMuscleActivation } from '../../utils/anatomy/MuscleMappingRegistry';
import { ExerciseAnimationController } from '../../utils/anatomy/ExerciseAnimationController';
import { resolveHandGripAnchor } from '../../utils/anatomy/anatomicalRigSolver';
import { DumbbellProp, OlympicBarbellProp } from '../../utils/anatomy/EquipmentController';

const MODEL_ASSETS = {
  male: {
    glb: '/models/anatomy/human-muscle-rig.meshopt.glb',
    meta: '/models/anatomy/human-muscle-rig.json',
  },
  female: {
    glb: '/models/anatomy/human-muscle-rig.female.meshopt.glb',
    meta: '/models/anatomy/human-muscle-rig.female.json',
  },
};

const SOFT_LAYERS = new Set(['muscles', 'connective', 'shell']);

// Module-level promise cache so switching exercises never re-downloads 1.5 MB GLB files
const assetCache = new Map();

function loadAnatomyAsset(gender) {
  const key = gender === 'female' ? 'female' : 'male';
  if (assetCache.has(key)) return assetCache.get(key);

  const urls = MODEL_ASSETS[key];
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const promise = Promise.all([
    fetch(urls.meta).then((res) => {
      if (!res.ok) throw new Error(`Failed to load anatomy metadata (${res.status}): ${urls.meta}`);
      return res.json();
    }),
    loader.loadAsync(urls.glb),
  ]).catch((err) => {
    assetCache.delete(key);
    throw err;
  });

  assetCache.set(key, promise);
  return promise;
}

export function preloadAnatomyAssets(gender = 'male') {
  loadAnatomyAsset(gender).catch(() => {});
}

/**
 * AnatomicalModel
 *
 * Renders the licensed BodyParts3D / human-muscle-rig (CC BY 4.0) full-body
 * 261-structure, 76-joint anatomical model with:
 *  - Neutral studio gray muscular surface with baked AO & groove definition
 *  - Palette-texture muscle highlighting (#FF3038 primary, #B83F46 secondary)
 *  - Optional X-Ray / Isolate modes revealing deep muscles (brachialis, adductors, vastus intermedius)
 *  - Real-time skeletal animation playback & synchronized gym equipment (dumbbells & barbell)
 *  - Click-to-inspect anatomical structure picking via vertex UV lookup
 */
export function AnatomicalModel({
  gender = 'male',
  exerciseSpec,
  isPlaying = true,
  playbackSpeed = 1.0,
  playbackMode = 'continuous', // 'continuous' | 'stage'
  poseStep = 2,
  scrubProgressRef = null,
  restartToken = 0,
  showPrimary = true,
  showSecondary = true,
  displayMode = 'normal', // 'normal' | 'xray'
  selectedStructureId = null,
  onSelectStructure = null,
  onHoverStructure = null,
  onProgress = null,
  onRepCount = null,
  onLoaded = null,
  onError = null,
}) {
  const [bundle, setBundle] = useState(null);
  const controllerRef = useRef(null);
  const activationRef = useRef(null);
  const modelRootRef = useRef(null);
  const barbellGroupRef = useRef(null);
  const leftDbMountRef = useRef(null);
  const rightDbMountRef = useRef(null);
  const lastRepRef = useRef(-1);
  const lastProgressEmitRef = useRef(0);
  const layerMaterialsRef = useRef([]);

  // Load GLB + metadata (cached per gender)
  useEffect(() => {
    let active = true;
    setBundle(null);

    loadAnatomyAsset(gender)
      .then(([meta, gltf]) => {
        if (!active) return;
        const clonedScene = cloneSkeleton(gltf.scene);
        const activation = new MuscleActivationManager(meta);
        const controller = new ExerciseAnimationController(meta, clonedScene, gltf.animations || []);

        const byIndex = [...(meta.layers || [])].sort((a, b) => a.index - b.index);
        const skinned = [];
        clonedScene.traverse((obj) => {
          if (obj.isSkinnedMesh) skinned.push(obj);
        });

        const materialsToDispose = [];
        const layers = [];
        const veilTwins = [];

        skinned.forEach((mesh, i) => {
          const layerInfo = byIndex[i] || { id: `layer_${i}` };
          mesh.frustumCulled = false;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.name = layerInfo.id;

          const opaque = new THREE.MeshStandardMaterial({
            map: activation.texture,
            roughness: layerInfo.id === 'bones' ? 0.62 : 0.56,
            metalness: layerInfo.id === 'bones' ? 0.04 : 0.08,
            envMapIntensity: 0.45,
          });
          const cutout = new THREE.MeshStandardMaterial({
            map: activation.texture,
            roughness: 0.52,
            metalness: 0.08,
            alphaTest: 0.5,
          });
          const veil = new THREE.MeshStandardMaterial({
            map: activation.veilTexture,
            roughness: 0.72,
            metalness: 0.02,
            transparent: true,
            opacity: 0.2,
            depthWrite: false,
            depthFunc: THREE.LessEqualDepth,
          });
          const depthOnly = new THREE.MeshBasicMaterial({
            colorWrite: false,
            depthWrite: true,
            transparent: true,
          });

          materialsToDispose.push(opaque, cutout, veil, depthOnly);
          mesh.material = opaque;

          const prepassMesh = new THREE.SkinnedMesh(mesh.geometry, depthOnly);
          prepassMesh.position.copy(mesh.position);
          prepassMesh.quaternion.copy(mesh.quaternion);
          prepassMesh.scale.copy(mesh.scale);
          prepassMesh.frustumCulled = false;
          prepassMesh.visible = false;
          mesh.parent.add(prepassMesh);
          prepassMesh.bind(mesh.skeleton, mesh.bindMatrix);

          const veilMesh = new THREE.SkinnedMesh(mesh.geometry, veil);
          veilMesh.position.copy(mesh.position);
          veilMesh.quaternion.copy(mesh.quaternion);
          veilMesh.scale.copy(mesh.scale);
          veilMesh.frustumCulled = false;
          veilMesh.visible = false;
          mesh.parent.add(veilMesh);
          veilMesh.bind(mesh.skeleton, mesh.bindMatrix);

          veilTwins.push(prepassMesh, veilMesh);
          layers.push({ id: layerInfo.id, mesh, opaque, cutout, prepassMesh, veilMesh });
        });

        layerMaterialsRef.current = materialsToDispose;
        activationRef.current = activation;
        controllerRef.current = controller;

        // Initial resting frame so first paint is never T-pose!
        const initProgress = exerciseSpec?.supported
          ? (exerciseSpec.stages?.middle?.progress ?? 0.25)
          : 0;
        controller.setProgress(initProgress);
        const initIntensity = controller.applyExerciseFrame(exerciseSpec, initProgress);
        const muscleMap = exerciseSpec?.supported
          ? getExerciseMuscleActivation(exerciseSpec.id, meta)
          : { primaryIds: [], secondaryIds: [], stabilizerIds: [] };
        activation.update({
          primaryIds: muscleMap.primaryIds,
          secondaryIds: muscleMap.secondaryIds,
          stabilizerIds: muscleMap.stabilizerIds,
          showPrimary,
          showSecondary,
          primaryIntensity: initIntensity.primary,
          secondaryIntensity: initIntensity.secondary,
          selectedStructureId,
          displayMode,
          lerpAlpha: 1.0,
        });

        setBundle({ meta, scene: clonedScene, layers, veilTwins });
        onLoaded?.(meta);
      })
      .catch((err) => {
        if (!active) return;
        console.error('[AnatomicalModel] Failed to load anatomical model:', err);
        onError?.(err);
      });

    return () => {
      active = false;
      layerMaterialsRef.current.forEach((m) => m.dispose());
      layerMaterialsRef.current = [];
      if (activationRef.current) {
        activationRef.current.dispose();
        activationRef.current = null;
      }
      if (controllerRef.current) {
        controllerRef.current.dispose();
        controllerRef.current = null;
      }
    };
  }, [gender]);

  // Apply normal vs x-ray display mode whenever toggled
  useEffect(() => {
    if (!bundle) return;
    let slot = 10;
    for (const layer of bundle.layers) {
      const soft = SOFT_LAYERS.has(layer.id);
      const isXray = displayMode === 'xray';
      layer.mesh.material = soft && isXray ? layer.cutout : layer.opaque;
      const showVeil = soft && isXray;
      layer.prepassMesh.visible = showVeil;
      layer.veilMesh.visible = showVeil;
      if (showVeil) {
        layer.prepassMesh.renderOrder = slot++;
        layer.veilMesh.renderOrder = slot++;
      }
    }
  }, [bundle, displayMode]);

  // Reset cycle & rep counter on exercise switch or explicit restart
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    controller.resetPlayback();
    lastRepRef.current = 0;
    onRepCount?.(0);
    onProgress?.(0);
  }, [exerciseSpec?.id, restartToken]);

  // Attach dumbbell props directly into palm_r and palm_l anatomical grip anchors
  const hasDumbbells =
    Boolean(exerciseSpec?.supported) &&
    (exerciseSpec.propType === 'dumbbells' || exerciseSpec.propType === 'dumbbells_bench');

  const hasBarbell = Boolean(exerciseSpec?.supported) && exerciseSpec.propType === 'barbell';

  useEffect(() => {
    const controller = controllerRef.current;
    if (!bundle || !controller || !hasDumbbells) return undefined;

    const rMount = rightDbMountRef.current;
    const lMount = leftDbMountRef.current;
    const xAxis = new THREE.Vector3(1, 0, 0);

    const mountSide = (mount, side) => {
      if (!mount) return;
      const anchor = resolveHandGripAnchor(bundle.meta, side);
      const bone = controller.boneByName.get(anchor.jointName);
      if (!bone) return;
      mount.position.copy(anchor.offset);
      // Align dumbbell shaft along palm grip bar axis (local X -> anchor.along)
      mount.quaternion.setFromUnitVectors(xAxis, anchor.along);
      bone.add(mount);
    };

    mountSide(rMount, 'r');
    mountSide(lMount, 'l');

    return () => {
      rMount?.removeFromParent();
      lMount?.removeFromParent();
    };
  }, [bundle, hasDumbbells, exerciseSpec?.id]);

  // Per-frame skeletal animation + palette muscle activation + barbell world lock
  useFrame((state, delta) => {
    const controller = controllerRef.current;
    const activation = activationRef.current;
    if (!bundle || !controller || !activation) return;

    let progress;
    if (!exerciseSpec?.supported) {
      progress = 0;
    } else if (playbackMode === 'stage') {
      progress =
        poseStep === 1
          ? exerciseSpec.stages?.start?.progress ?? 0
          : poseStep === 3
          ? exerciseSpec.stages?.end?.progress ?? 0.96
          : exerciseSpec.stages?.middle?.progress ?? 0.5;
      controller.setProgress(progress);
    } else if (scrubProgressRef && scrubProgressRef.current !== null) {
      progress = THREE.MathUtils.clamp(scrubProgressRef.current, 0, 1);
      controller.setProgress(progress);
      scrubProgressRef.current = null;
    } else {
      const res = controller.advance(delta, exerciseSpec.durationSec || 3.0, playbackSpeed, isPlaying);
      progress = res.progress;
      if (res.repCount !== lastRepRef.current) {
        lastRepRef.current = res.repCount;
        onRepCount?.(res.repCount);
      }
    }

    const intensity = controller.applyExerciseFrame(exerciseSpec, progress);

    // Sync Olympic barbell strictly to upper-trapezius bar shelf world transform
    if (hasBarbell && barbellGroupRef.current) {
      const barTransform = controller.getBarbellWorldTransform();
      if (barTransform) {
        barbellGroupRef.current.position.copy(barTransform.center);
        barbellGroupRef.current.quaternion.copy(barTransform.quaternion);
      }
    }

    // Smooth muscle activation palette update synchronized with animation phase
    const mapping = exerciseSpec?.supported
      ? getExerciseMuscleActivation(exerciseSpec.id, bundle.meta)
      : { primaryIds: [], secondaryIds: [], stabilizerIds: [] };

    activation.update({
      primaryIds: mapping.primaryIds,
      secondaryIds: mapping.secondaryIds,
      stabilizerIds: mapping.stabilizerIds,
      showPrimary,
      showSecondary,
      primaryIntensity: intensity.primary,
      secondaryIntensity: intensity.secondary,
      selectedStructureId,
      displayMode,
      lerpAlpha: isPlaying && playbackMode === 'continuous' ? 0.3 : 1.0,
    });

    // Throttled progress callback for scrub bar UI
    const now = state.clock.elapsedTime;
    if (onProgress && now - lastProgressEmitRef.current > 0.04) {
      lastProgressEmitRef.current = now;
      onProgress(progress);
    }
  });

  if (!bundle) return null;

  const pickStructure = (e) => {
    const activation = activationRef.current;
    if (!activation || !e?.uv) return null;
    return activation.getStructureAtU(e.uv.x);
  };

  return (
    <group ref={modelRootRef} name="anatomical_human_root">
      <primitive
        object={bundle.scene}
        onClick={(e) => {
          if (!onSelectStructure) return;
          e.stopPropagation();
          const s = pickStructure(e);
          if (s && s.layer !== 'shell') {
            onSelectStructure(s);
          }
        }}
        onPointerMove={(e) => {
          if (!onHoverStructure) return;
          e.stopPropagation();
          const s = pickStructure(e);
          if (s && s.layer !== 'shell') {
            document.body.style.cursor = 'pointer';
            onHoverStructure(s);
          }
        }}
        onPointerOut={() => {
          if (onHoverStructure) {
            document.body.style.cursor = 'auto';
            onHoverStructure(null);
          }
        }}
      />

      {/* Dumbbell palm grip mounts (re-parented into hand_r / hand_l bones by effect above) */}
      {hasDumbbells && (
        <>
          <group ref={rightDbMountRef}>
            <DumbbellProp side="r" />
          </group>
          <group ref={leftDbMountRef}>
            <DumbbellProp side="l" />
          </group>
        </>
      )}

      {/* Olympic barbell tracked strictly on upper traps every frame */}
      {hasBarbell && (
        <group ref={barbellGroupRef}>
          <OlympicBarbellProp />
        </group>
      )}
    </group>
  );
}
