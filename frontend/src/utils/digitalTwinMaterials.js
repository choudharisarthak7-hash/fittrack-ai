import * as THREE from 'three';
import { createCustomizedAtlasTexture } from './humanSkinAndProportions';

/**
 * Global per-gender cached procedural PBR maps for the Digital Twin avatar.
 * Upgrades the GLB's `KHR_materials_unlit` MeshBasicMaterial into a physically shaded
 * MeshStandardMaterial with region-calibrated roughness & subtle organic micro-bump maps.
 */
const PBR_MAP_CACHE = new Map();
const ATLAS_TEX_CACHE = new Map();
const SOURCE_IMG_IDS = new WeakMap();
let _nextImgId = 1;
const MAX_ATLAS_CACHE = 8;

function getSourceImgId(img) {
  if (!img || typeof img !== 'object') return 'none';
  let id = SOURCE_IMG_IDS.get(img);
  if (!id) {
    id = _nextImgId++;
    SOURCE_IMG_IDS.set(img, id);
  }
  return `${id}_${img.naturalWidth || img.width || 0}x${img.naturalHeight || img.height || 0}`;
}

function pseudoNoise(x, y, seed = 1) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates region-aware roughnessMap & bumpMap matching the UV layout of
 * human_male.glb / human_female.glb (ReadyPlayerMe 512x512 atlas, upsampled to 512x512 crisp canvas).
 */
function getRegionPBRMaps(gender = 'male') {
  const key = gender === 'female' ? 'female' : 'male';
  if (PBR_MAP_CACHE.has(key)) return PBR_MAP_CACHE.get(key);
  if (typeof document === 'undefined') return { roughnessMap: null, bumpMap: null };

  const size = 512;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (!rCtx || !bCtx) return { roughnessMap: null, bumpMap: null };

  const rImg = rCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rData = rImg.data;
  const bData = bImg.data;

  const isFemale = key === 'female';

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;

      let rough = 0.72; // default matte-natural
      let bump = 128;

      if (u < 0.5 && v < 0.5) {
        // Top-left: Hair (crown/edges) + Face & Neck skin
        if (v < 0.14 || u < 0.09 || u > 0.41) {
          // Hair strands: subtle directional roughness & micro-grain
          rough = 0.64 + (pseudoNoise(x * 0.25, y * 1.4, 3) - 0.5) * 0.08;
          bump = 128 + (pseudoNoise(x * 0.5, y * 2.2, 4) - 0.5) * 44;
        } else {
          // Human facial skin: soft matte-satin (not plastic!) with subtle pore micro-texture
          rough = 0.58 + (pseudoNoise(x * 0.85, y * 0.85, 1) - 0.5) * 0.06;
          bump = 128 + (pseudoNoise(x * 1.2, y * 1.2, 2) - 0.5) * 18;
        }
      } else if (u < 0.5 && v >= 0.5) {
        // Bottom-left: Athletic tank top knit fabric
        const weave = ((x % 3 === 0 ? 1 : 0) + (y % 3 === 0 ? 1 : 0)) * 7;
        rough = 0.88 + (pseudoNoise(x * 0.7, y * 0.7, 5) - 0.5) * 0.05;
        bump = 120 + weave + (pseudoNoise(x * 0.9, y * 0.9, 6) - 0.5) * 14;
      } else if (u >= 0.5 && v >= 0.75) {
        // Bottom-right: Teeth (0.5..0.75), body skin swatch (0.75..0.875, 0.75..0.875), hair swatch
        if (u < 0.75) {
          rough = 0.28; // teeth / inner mouth enamel sheen
          bump = 128;
        } else if (u < 0.875 && v < 0.875) {
          // Body/arms/legs skin swatch: natural realistic satin-matte skin
          rough = 0.60 + (pseudoNoise(x * 0.9, y * 0.9, 7) - 0.5) * 0.06;
          bump = 128 + (pseudoNoise(x * 1.3, y * 1.3, 8) - 0.5) * 20;
        } else {
          rough = 0.66;
          bump = 128 + (pseudoNoise(x * 0.5, y * 1.8, 9) - 0.5) * 32;
        }
      } else if (isFemale) {
        // Female top-right layout: pants (v < 0.5), eye (u < 0.75, v 0.5..0.75), sneakers (u >= 0.75, v 0.5..0.75)
        if (v < 0.5) {
          rough = 0.86 + (pseudoNoise(x * 0.8, y * 0.8, 10) - 0.5) * 0.05;
          bump = 124 + (((x + y) % 4 === 0) ? 8 : 0);
        } else if (u < 0.75) {
          rough = 0.09; // glossy wet cornea
          bump = 128;
        } else {
          rough = 0.66 + (pseudoNoise(x * 0.9, y * 0.9, 11) - 0.5) * 0.08;
          bump = 128 + (pseudoNoise(x * 1.1, y * 1.1, 12) - 0.5) * 26;
        }
      } else {
        // Male top-right layout: pants (u < 0.75, v < 0.25), eye (u >= 0.75, v < 0.25), sneakers (v 0.25..0.75)
        if (v < 0.25) {
          if (u >= 0.75) {
            rough = 0.09; // glossy wet cornea
            bump = 128;
          } else {
            rough = 0.86 + (pseudoNoise(x * 0.8, y * 0.8, 10) - 0.5) * 0.05;
            bump = 124 + (((x + y) % 4 === 0) ? 8 : 0);
          }
        } else {
          rough = 0.68 + (pseudoNoise(x * 0.9, y * 0.9, 11) - 0.5) * 0.08;
          bump = 128 + (pseudoNoise(x * 1.1, y * 1.1, 12) - 0.5) * 26;
        }
      }

      const rv = Math.max(12, Math.min(255, Math.round(rough * 255)));
      const bv = Math.max(0, Math.min(255, Math.round(bump)));
      rData[idx] = rv;
      rData[idx + 1] = rv;
      rData[idx + 2] = rv;
      rData[idx + 3] = 255;

      bData[idx] = bv;
      bData[idx + 1] = bv;
      bData[idx + 2] = bv;
      bData[idx + 3] = 255;
    }
  }

  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.flipY = false;
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.flipY = false;
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.needsUpdate = true;

  const bundle = { roughnessMap, bumpMap };
  PBR_MAP_CACHE.set(key, bundle);
  return bundle;
}

/**
 * Generates a soft feathered radial glow texture for subtle anatomical muscle surface overlays.
 */
let _muscleGlowTex = null;
export function getMuscleGlowTexture() {
  if (_muscleGlowTex || typeof document === 'undefined') return _muscleGlowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.48)');
  grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _muscleGlowTex = tex;
  return tex;
}

function getOrCreateAtlasTexture(origImg, gender, skinTone, outfitColor) {
  // Key by WeakMap identity of the source image object so male and female atlases can never cross-contaminate
  const key = `${getSourceImgId(origImg)}|${gender}|${skinTone || ''}|${outfitColor || ''}`;
  const cached = ATLAS_TEX_CACHE.get(key);
  if (cached) return cached;

  const tex = createCustomizedAtlasTexture(origImg, skinTone, outfitColor);
  if (!tex) return null;

  tex.anisotropy = 4;
  if (ATLAS_TEX_CACHE.size >= MAX_ATLAS_CACHE) {
    const oldestKey = ATLAS_TEX_CACHE.keys().next().value;
    const oldestTex = ATLAS_TEX_CACHE.get(oldestKey);
    ATLAS_TEX_CACHE.delete(oldestKey);
    try {
      oldestTex?.dispose?.();
    } catch {
      // ignore disposal error
    }
  }
  ATLAS_TEX_CACHE.set(key, tex);
  return tex;
}

/**
 * Upgrades cloned Digital Twin meshes from `KHR_materials_unlit` (`MeshBasicMaterial`)
 * to realistic lit `MeshStandardMaterial` with shadows, region-aware roughness, and micro-bump.
 * Never mutates the shared cached GLTF asset.
 */
export function upgradeDigitalTwinMaterials(root, gender = 'male', skinTone = '#d8a17d', outfitColor = '') {
  if (!root) return;
  const pbrMaps = getRegionPBRMaps(gender);

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const origImg =
      obj.material.userData?.__origImage || obj.material.map?.image || null;
    const origMap = obj.material.userData?.__origMap || obj.material.map || null;

    if (!obj.userData.__twinPbrMat) {
      const upgraded = new THREE.MeshStandardMaterial({
        name: `${obj.material.name || 'TwinAvatar'}_PBR`,
        color: new THREE.Color('#ffffff'),
        map: origMap,
        roughness: 1.0,
        metalness: 0.0,
        roughnessMap: pbrMaps.roughnessMap || null,
        bumpMap: pbrMaps.bumpMap || null,
        bumpScale: 0.0024,
        envMapIntensity: 0.45,
        side: obj.material.side ?? THREE.FrontSide,
      });
      upgraded.userData = {
        __isTwinClonedMaterial: true,
        __origImage: origImg,
        __origMap: origMap,
      };
      obj.material = upgraded;
      obj.userData.__twinPbrMat = true;
    }

    const mat = obj.material;
    const targetImg = mat.userData?.__origImage;
    if (targetImg) {
      const cacheKey = `${getSourceImgId(targetImg)}|${gender}|${skinTone || ''}|${outfitColor || ''}`;
      if (mat.userData.__twinTexKey !== cacheKey) {
        const nextMap = getOrCreateAtlasTexture(targetImg, gender, skinTone, outfitColor);
        if (nextMap) {
          mat.map = nextMap;
          mat.userData.__twinTexKey = cacheKey;
          mat.needsUpdate = true;
        }
      }
    }
  });
}

export function disposeDigitalTwinClonedMaterials(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.isMesh && obj.material?.userData?.__isTwinClonedMaterial) {
      try {
        obj.material.dispose();
      } catch {
        // ignore disposal errors on unmount
      }
    }
  });
}
