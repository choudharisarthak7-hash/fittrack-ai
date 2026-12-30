import * as THREE from 'three';

const SKIN_PRESET_BASE = { r: 215, g: 145, b: 110 };

const SOURCE_IMAGE_IDS = new WeakMap();
let nextImageId = 1;
const GLOBAL_CUSTOM_TEXTURE_CACHE = new Map();
const MAX_GLOBAL_TEX_CACHE = 10;

function getSourceImageCacheId(img) {
  if (!img || typeof img !== 'object') return 'unknown';
  let id = SOURCE_IMAGE_IDS.get(img);
  if (!id) {
    id = nextImageId++;
    SOURCE_IMAGE_IDS.set(img, id);
  }
  return `${id}_${img.naturalWidth || img.width || 0}x${img.naturalHeight || img.height || 0}`;
}

function hexToRgb(hex) {
  const clean = String(hex || '#eab696').replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { ...SKIN_PRESET_BASE };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Checks whether an RGB pixel in the ReadyPlayerMe top-left head quadrant belongs to skin
 * (rather than eyes, brows, hair, or lips) so facial shading stays completely natural.
 */
function isFaceSkinPixel(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < 85) return false; // Hair, pupils, eyelashes
  if (r - g > 55 && g < 115) return false; // Strong red lipstick
  const isWarm = r > g && r >= b;
  const sat = max > 0 ? (max - min) / max : 0;
  return isWarm && sat >= 0.14 && sat <= 0.68;
}

/**
 * Clones the original ReadyPlayerMe diffuse atlas onto an HTMLCanvasElement and recolors:
 *  1) Body skin swatch region (u: 0.75..0.875, v: 0.75..0.875)
 *  2) Face/neck skin pixels in top-left quadrant (u: 0..0.5, v: 0..0.5) preserving contours
 *  3) Optional sleeveless tank top region (u: 0..0.5, v: 0.5..1.0) preserving fabric folds
 */
export function createCustomizedAtlasTexture(sourceImage, skinHex, outfitHex) {
  if (!sourceImage || typeof document === 'undefined') return null;

  const w = sourceImage.naturalWidth || sourceImage.width || 0;
  const h = sourceImage.naturalHeight || sourceImage.height || 0;
  if (!w || !h) return null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(sourceImage, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    const targetSkin = hexToRgb(skinHex || '#eab696');
    const targetOutfit = outfitHex ? hexToRgb(outfitHex) : null;

    const halfW = Math.floor(w * 0.5);
    const halfH = Math.floor(h * 0.5);
    const swatchX0 = Math.floor(w * 0.75);
    const swatchX1 = Math.floor(w * 0.875);
    const swatchY0 = Math.floor(h * 0.75);
    const swatchY1 = Math.floor(h * 0.875);

    const baseLum =
      0.299 * SKIN_PRESET_BASE.r + 0.587 * SKIN_PRESET_BASE.g + 0.114 * SKIN_PRESET_BASE.b;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        // 1) Solid body/arm/leg skin swatch square (bottom-right)
        if (x >= swatchX0 && x <= swatchX1 && y >= swatchY0 && y <= swatchY1) {
          const shade = (0.299 * r + 0.587 * g + 0.114 * b) / baseLum;
          const factor = Math.max(0.75, Math.min(1.18, shade));
          data[idx] = clampByte(targetSkin.r * factor);
          data[idx + 1] = clampByte(targetSkin.g * factor);
          data[idx + 2] = clampByte(targetSkin.b * factor);
          continue;
        }

        // 2) Face, ears, and neck skin in top-left quadrant (preserving contours & features)
        if (x < halfW && y < halfH && y > Math.floor(h * 0.08)) {
          if (isFaceSkinPixel(r, g, b)) {
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const relShade = Math.max(0.55, Math.min(1.25, lum / baseLum));
            data[idx] = clampByte(targetSkin.r * relShade * 0.88 + r * 0.12);
            data[idx + 1] = clampByte(targetSkin.g * relShade * 0.88 + g * 0.12);
            data[idx + 2] = clampByte(targetSkin.b * relShade * 0.88 + b * 0.12);
          }
          continue;
        }

        // 3) Optional tank-top athletic shirt fabric tint (bottom-left quadrant, below logo/collar)
        if (targetOutfit && x < halfW && y >= Math.floor(h * 0.54)) {
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          if (max > 22 && max - min < 42) {
            const fabricShade = Math.max(0.28, Math.min(1.15, (0.299 * r + 0.587 * g + 0.114 * b) / 145));
            data[idx] = clampByte(targetOutfit.r * fabricShade);
            data[idx + 1] = clampByte(targetOutfit.g * fabricShade);
            data[idx + 2] = clampByte(targetOutfit.b * fabricShade);
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = false; // glTF textures have flipY=false
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Applies realistic human skin material properties (no metalness, no plastic/robotic gloss)
 * and preserves the customized skin & outfit canvas texture.
 */
export function configureHumanMaterials(root, skinTone, outfitColor, cacheRef) {
  if (!root) return;

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    obj.castShadow = false;
    obj.receiveShadow = true;

    // Isolate cloned mesh material once per character clone so multi-box / multi-viewer instances stay independent
    if (!obj.userData.__isolatedMat && typeof obj.material.clone === 'function') {
      const clonedMat = obj.material.clone();
      clonedMat.userData = { ...(obj.material.userData || {}), __isClonedMaterial: true };
      obj.material = clonedMat;
      obj.userData.__isolatedMat = true;
    }

    const mat = obj.material;
    mat.metalness = 0.0;
    mat.roughness = 0.82;
    mat.envMapIntensity = 0.28;

    // Preserve original atlas image once
    if (mat.map && !mat.userData.__origImage) {
      mat.userData.__origImage = mat.map.image;
      mat.userData.__origMap = mat.map;
    }

    const origImg = mat.userData.__origImage;
    if (origImg) {
      const cacheKey = `${getSourceImageCacheId(origImg)}|${skinTone || ''}|${outfitColor || ''}`;
      if (mat.userData.__lastCacheKey !== cacheKey) {
        let customTex = cacheRef?.current?.[cacheKey] || GLOBAL_CUSTOM_TEXTURE_CACHE.get(cacheKey);
        if (!customTex) {
          customTex = createCustomizedAtlasTexture(origImg, skinTone, outfitColor);
          if (customTex) {
            if (GLOBAL_CUSTOM_TEXTURE_CACHE.size >= MAX_GLOBAL_TEX_CACHE) {
              const oldestKey = GLOBAL_CUSTOM_TEXTURE_CACHE.keys().next().value;
              const oldestTex = GLOBAL_CUSTOM_TEXTURE_CACHE.get(oldestKey);
              GLOBAL_CUSTOM_TEXTURE_CACHE.delete(oldestKey);
              try {
                oldestTex?.dispose?.();
              } catch {
                // ignore disposal error
              }
            }
            GLOBAL_CUSTOM_TEXTURE_CACHE.set(cacheKey, customTex);
          }
        }
        if (customTex) {
          if (cacheRef?.current) cacheRef.current[cacheKey] = customTex;
          mat.map = customTex;
        }
        mat.userData.__lastCacheKey = cacheKey;
        mat.needsUpdate = true;
      }
    }
  });
}

/**
 * Applies anatomical body preset proportions (Lean / Athletic / Muscular) across skeleton bones,
 * keeping Y bone length intact and inversely compensating Head/Hand/Foot scales so extremities never stretch.
 */
export function applyBodyPresetToBones(bones, bodyPreset = 'athletic', customScale = null) {
  if (!bones) return;

  const basePreset =
    bodyPreset === 'lean'
      ? {
          torsoW: 0.91,
          torsoD: 0.91,
          chestW: 0.92,
          chestD: 0.92,
          armW: 0.88,
          thighW: 0.90,
          calfW: 0.91,
        }
      : bodyPreset === 'muscular'
      ? {
          torsoW: 1.07,
          torsoD: 1.06,
          chestW: 1.15,
          chestD: 1.11,
          armW: 1.18,
          thighW: 1.16,
          calfW: 1.12,
        }
      : {
          torsoW: 1.0,
          torsoD: 1.0,
          chestW: 1.02,
          chestD: 1.01,
          armW: 1.02,
          thighW: 1.02,
          calfW: 1.01,
        };

  // Blend in optional user-provided proportions conservatively so anatomy never distorts
  const blend = (baseVal, scaleVal, min = 0.84, max = 1.24) => {
    if (typeof scaleVal !== 'number' || !Number.isFinite(scaleVal)) return baseVal;
    const blended = baseVal * (0.45 + 0.55 * scaleVal);
    return Math.max(min, Math.min(max, blended));
  };

  const preset = customScale
    ? {
        torsoW: blend(basePreset.torsoW, customScale.waist_scale),
        torsoD: blend(basePreset.torsoD, customScale.waist_scale),
        chestW: blend(basePreset.chestW, customScale.chest_scale),
        chestD: blend(basePreset.chestD, customScale.chest_scale),
        armW: blend(basePreset.armW, customScale.arm_scale),
        thighW: blend(basePreset.thighW, customScale.thigh_scale),
        calfW: blend(basePreset.calfW, customScale.calf_scale),
      }
    : basePreset;

  const setXZ = (name, w, d = w) => {
    const b = bones[name];
    if (b) b.scale.set(w, 1.0, d);
  };

  setXZ('Spine', preset.torsoW, preset.torsoD);
  setXZ('Spine1', 1.0, 1.0); // Inherits torso scale cleanly from Spine without double-compounding
  setXZ('Spine2', preset.chestW / preset.torsoW, preset.chestD / preset.torsoD);

  // Compensate Neck/Head against Spine2 world scale so head stays exact 1:1 human
  setXZ('Neck', 1 / preset.chestW, 1 / preset.chestD);
  setXZ('Head', 1.0, 1.0);

  // Arms & hands
  setXZ('LeftArm', preset.armW / preset.chestW, preset.armW / preset.chestD);
  setXZ('RightArm', preset.armW / preset.chestW, preset.armW / preset.chestD);
  setXZ('LeftForeArm', 1.0, 1.0);
  setXZ('RightForeArm', 1.0, 1.0);
  setXZ('LeftHand', 1 / preset.armW, 1 / preset.armW);
  setXZ('RightHand', 1 / preset.armW, 1 / preset.armW);

  // Thighs, calves & feet
  setXZ('LeftUpLeg', preset.thighW, preset.thighW);
  setXZ('RightUpLeg', preset.thighW, preset.thighW);
  setXZ('LeftLeg', preset.calfW / preset.thighW, preset.calfW / preset.thighW);
  setXZ('RightLeg', preset.calfW / preset.thighW, preset.calfW / preset.thighW);
  setXZ('LeftFoot', 1 / preset.calfW, 1 / preset.calfW);
  setXZ('RightFoot', 1 / preset.calfW, 1 / preset.calfW);
}
