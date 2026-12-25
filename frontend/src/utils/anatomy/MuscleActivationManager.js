import * as THREE from 'three';
import { MUSCLE_COLOR_RGB, expandWithSurfaceProxies } from './MuscleMappingRegistry.js';

/**
 * MuscleActivationManager
 *
 * Manages the 2048x8 palette DataTexture used by all layers of human-muscle-rig.
 * Recolors individual anatomical structures in real time directly inside the palette texture:
 *  - Zero mesh cloning or shader hacks
 *  - Zero floating red spheres or detached overlays
 *  - Exact anatomical deformation during skeletal animation
 *  - Preserves baked ambient occlusion & inter-muscle crease shading along texture V axis
 */
export class MuscleActivationManager {
  constructor(meta) {
    this.meta = meta;
    this.palette = meta.palette;
    const { width, height, cells, rows, cellPixels, shadeMin, isolateShadeMin } = this.palette;
    this.width = width;
    this.height = height;
    this.cells = cells;
    this.rows = rows;
    this.cellPixels = cellPixels;
    this.shadeMin = shadeMin ?? 0.42;
    this.isolateShadeMin = isolateShadeMin ?? 0.72;

    this.structuresById = new Map();
    this.structuresByCell = new Map();
    for (const s of meta.structures) {
      this.structuresById.set(s.id, s);
      this.structuresByCell.set(s.cell, s);
    }

    this.layersByCell = new Array(cells).fill('muscles');
    for (const layer of meta.layers || []) {
      const [start, end] = layer.cells || [0, -1];
      for (let c = start; c <= end && c < cells; c++) {
        this.layersByCell[c] = layer.id;
      }
    }

    this.data = new Uint8Array(width * height * 4);
    this.veilData = new Uint8Array(width * height * 4);
    this.texture = this.#createTexture(this.data);
    this.veilTexture = this.#createTexture(this.veilData);

    // Current smoothed RGB state per cell (for silky activation transitions)
    this.currentRgb = new Float32Array(cells * 3);
    this.currentAlpha = new Uint8Array(cells).fill(255);
    this.currentFloor = new Float32Array(cells).fill(this.shadeMin);

    this.resetPalette(true);
  }

  #createTexture(buffer) {
    const tex = new THREE.DataTexture(buffer, this.width, this.height, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  getDefaultColorForCell(cell) {
    const layerId = this.layersByCell[cell];
    if (layerId === 'bones') return MUSCLE_COLOR_RGB.bone;
    if (layerId === 'connective') return MUSCLE_COLOR_RGB.connective;
    if (layerId === 'shell') return MUSCLE_COLOR_RGB.shell;
    return MUSCLE_COLOR_RGB.inactive;
  }

  #writeCell(cell, r, g, b, alpha = 255, floor = this.shadeMin) {
    const cr = Math.max(0, Math.min(255, r));
    const cg = Math.max(0, Math.min(255, g));
    const cb = Math.max(0, Math.min(255, b));

    for (let row = 0; row < this.rows; row++) {
      const f = floor + (1 - floor) * (row / Math.max(1, this.rows - 1));
      const rr = Math.round(cr * f);
      const rg = Math.round(cg * f);
      const rb = Math.round(cb * f);
      const rowBase = row * this.width;
      const cellStart = cell * this.cellPixels;
      for (let p = 0; p < this.cellPixels; p++) {
        const i = (rowBase + cellStart + p) * 4;
        this.data[i] = rr;
        this.data[i + 1] = rg;
        this.data[i + 2] = rb;
        this.data[i + 3] = alpha;

        // Veil texture stays opaque neutral gray everywhere for smooth X-ray pass
        const def = this.getDefaultColorForCell(cell);
        this.veilData[i] = Math.round(def[0] * f);
        this.veilData[i + 1] = Math.round(def[1] * f);
        this.veilData[i + 2] = Math.round(def[2] * f);
        this.veilData[i + 3] = 255;
      }
    }
  }

  resetPalette(immediate = true) {
    for (let c = 0; c < this.cells; c++) {
      const [dr, dg, db] = this.getDefaultColorForCell(c);
      if (immediate) {
        this.currentRgb[c * 3] = dr;
        this.currentRgb[c * 3 + 1] = dg;
        this.currentRgb[c * 3 + 2] = db;
        this.currentAlpha[c] = 255;
        this.currentFloor[c] = this.shadeMin;
        this.#writeCell(c, dr, dg, db, 255, this.shadeMin);
      }
    }
    this.texture.needsUpdate = true;
    this.veilTexture.needsUpdate = true;
  }

  /**
   * Maps a UV `u` coordinate from a raycast hit back to the exact anatomical structure metadata.
   */
  getStructureAtU(u) {
    if (!Number.isFinite(u)) return null;
    const cell = Math.max(0, Math.min(this.cells - 1, Math.floor(u * this.cells)));
    return this.structuresByCell.get(cell) || null;
  }

  /**
   * Updates every cell's color smoothly for the current exercise phase & user toggles.
   *
   * @param {Object} params
   * @param {string[]} params.primaryIds
   * @param {string[]} params.secondaryIds
   * @param {string[]} params.stabilizerIds
   * @param {boolean} params.showPrimary
   * @param {boolean} params.showSecondary
   * @param {number|Record<string, number>} params.primaryIntensity - 0..1 scalar or per-side { left, right }
   * @param {number|Record<string, number>} params.secondaryIntensity - 0..1 scalar or per-side { left, right }
   * @param {string|null} params.selectedStructureId - clicked structure highlight
   * @param {'normal'|'xray'|'isolate'} params.displayMode
   * @param {number} params.lerpAlpha - 1 for instant, ~0.18 for smooth transition
   */
  update({
    primaryIds = [],
    secondaryIds = [],
    stabilizerIds = [],
    showPrimary = true,
    showSecondary = true,
    primaryIntensity = 1.0,
    secondaryIntensity = 0.85,
    selectedStructureId = null,
    displayMode = 'normal',
    lerpAlpha = 1.0,
  } = {}) {
    const includeSurface = displayMode === 'normal';
    const pExpanded = showPrimary ? expandWithSurfaceProxies(primaryIds, this.meta, includeSurface) : [];
    const sExpanded = showSecondary ? expandWithSurfaceProxies(secondaryIds, this.meta, includeSurface) : [];
    const stExpanded = showSecondary ? expandWithSurfaceProxies(stabilizerIds, this.meta, includeSurface) : [];

    const roleByCell = new Map();
    const intensityByCell = new Map();

    const getIntensity = (spec, id) => {
      if (typeof spec === 'number') return THREE.MathUtils.clamp(spec, 0, 1);
      if (spec && typeof spec === 'object') {
        if (id.endsWith('_r')) return THREE.MathUtils.clamp(spec.right ?? 1, 0, 1);
        if (id.endsWith('_l')) return THREE.MathUtils.clamp(spec.left ?? 1, 0, 1);
        return THREE.MathUtils.clamp(spec.midline ?? Math.max(spec.left ?? 0, spec.right ?? 0), 0, 1);
      }
      return 1;
    };

    const assign = (ids, role, intensitySpec) => {
      for (const id of ids) {
        const s = this.structuresById.get(id);
        if (!s) continue;
        // Never overwrite higher role (primary > secondary > stabilizer)
        if (!roleByCell.has(s.cell)) {
          roleByCell.set(s.cell, role);
          intensityByCell.set(s.cell, getIntensity(intensitySpec, id));
        }
      }
    };

    assign(pExpanded, 'primary', primaryIntensity);
    assign(sExpanded, 'secondary', secondaryIntensity);
    assign(stExpanded, 'stabilizer', typeof secondaryIntensity === 'number' ? secondaryIntensity * 0.65 : secondaryIntensity);

    // Apply human-muscle-rig patch cells so carved windows over deep muscles
    // (quads, gluteus maximus, pectorals, traps, adductors, etc.) stay seamlessly
    // painted with their covering superficial muscle's color in normal surface view!
    if (Array.isArray(this.meta.patches) && displayMode === 'normal') {
      const rank = { primary: 3, secondary: 2, stabilizer: 1 };
      for (const patch of this.meta.patches) {
        if (patch.variants && !patch.variants.includes('full')) continue;
        const covering = this.structuresById.get(patch.covering);
        let bestRole = covering ? roleByCell.get(covering.cell) : undefined;
        let bestIntensity = covering ? intensityByCell.get(covering.cell) : 0;

        // If any deep structure under this patch has a strictly higher active role
        // (e.g. vastus_intermedius or deep_spinal_muscles), let it show subtly too
        if (Array.isArray(patch.deep)) {
          for (const deepId of patch.deep) {
            const ds = this.structuresById.get(deepId);
            if (!ds) continue;
            const dRole = roleByCell.get(ds.cell);
            if (dRole && (!bestRole || rank[dRole] > rank[bestRole])) {
              bestRole = dRole;
              bestIntensity = intensityByCell.get(ds.cell) ?? 1.0;
            }
          }
        }

        if (bestRole && !roleByCell.has(patch.cell)) {
          roleByCell.set(patch.cell, bestRole);
          intensityByCell.set(patch.cell, bestIntensity ?? 1.0);
        }
      }
    }

    const selectedCell = selectedStructureId ? this.structuresById.get(selectedStructureId)?.cell : undefined;
    const isCutout = displayMode === 'xray' || displayMode === 'isolate';
    let dirty = false;

    for (let c = 0; c < this.cells; c++) {
      const layer = this.layersByCell[c];
      const base = this.getDefaultColorForCell(c);
      const role = roleByCell.get(c);
      const inten = intensityByCell.get(c) ?? 1.0;

      let tr = base[0];
      let tg = base[1];
      let tb = base[2];
      let alpha = 255;
      let floor = this.shadeMin;

      if (c === selectedCell) {
        tr = 56; tg = 189; tb = 248; // subtle cyan inspection highlight on click
        floor = isCutout ? this.isolateShadeMin : 0.56;
      } else if (role === 'primary') {
        const pr = MUSCLE_COLOR_RGB.primary;
        // Scales cleanly from neutral gray (inten=0) to vivid #FF3038 (inten=1)
        const mix = THREE.MathUtils.clamp(inten, 0, 1);
        tr = base[0] + (pr[0] - base[0]) * mix;
        tg = base[1] + (pr[1] - base[1]) * mix;
        tb = base[2] + (pr[2] - base[2]) * mix;
        floor = isCutout ? this.isolateShadeMin : 0.48 + 0.12 * mix;
      } else if (role === 'secondary') {
        const sr = MUSCLE_COLOR_RGB.secondary;
        const mix = THREE.MathUtils.clamp(inten, 0, 1) * 0.92;
        tr = base[0] + (sr[0] - base[0]) * mix;
        tg = base[1] + (sr[1] - base[1]) * mix;
        tb = base[2] + (sr[2] - base[2]) * mix;
        floor = isCutout ? this.isolateShadeMin : 0.44 + 0.06 * mix;
      } else if (role === 'stabilizer') {
        const st = MUSCLE_COLOR_RGB.stabilizer;
        // Keep stabilizers subtle so primary #FF3038 movers stand out unmistakably
        const mix = 0.16 + 0.16 * THREE.MathUtils.clamp(inten, 0, 1);
        tr = base[0] + (st[0] - base[0]) * mix;
        tg = base[1] + (st[1] - base[1]) * mix;
        tb = base[2] + (st[2] - base[2]) * mix;
        floor = isCutout ? this.isolateShadeMin : this.shadeMin;
      } else if (isCutout && layer !== 'bones') {
        alpha = 0;
      }

      const idx = c * 3;
      const nr = this.currentRgb[idx] + (tr - this.currentRgb[idx]) * lerpAlpha;
      const ng = this.currentRgb[idx + 1] + (tg - this.currentRgb[idx + 1]) * lerpAlpha;
      const nb = this.currentRgb[idx + 2] + (tb - this.currentRgb[idx + 2]) * lerpAlpha;

      const changed =
        Math.abs(nr - this.currentRgb[idx]) > 0.25 ||
        Math.abs(ng - this.currentRgb[idx + 1]) > 0.25 ||
        Math.abs(nb - this.currentRgb[idx + 2]) > 0.25 ||
        alpha !== this.currentAlpha[c] ||
        Math.abs(floor - this.currentFloor[c]) > 0.005;

      if (changed) {
        this.currentRgb[idx] = nr;
        this.currentRgb[idx + 1] = ng;
        this.currentRgb[idx + 2] = nb;
        this.currentAlpha[c] = alpha;
        this.currentFloor[c] = floor;
        this.#writeCell(c, nr, ng, nb, alpha, floor);
        dirty = true;
      }
    }

    if (dirty) {
      this.texture.needsUpdate = true;
    }
  }

  dispose() {
    this.texture.dispose();
    this.veilTexture.dispose();
  }
}
