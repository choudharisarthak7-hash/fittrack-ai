# FitTrack AI — Frontend (with 3D Anatomical Exercise Visualization)

React + Vite frontend for **FitTrack AI**, enhanced with a real **BodyParts3D / human-muscle-rig** (CC BY 4.0) 3D anatomical exercise animation and muscle-activation visualization system across **37 exercises** (including dedicated **Biceps Curl** and **Barbell Squat** animations with realistic dumbbells and Olympic barbell).

All existing routes, authentication flows, dashboard, workout catalog, AI Camera pose analysis, rep replay, diet & nutrition tools, reminders, smartwatches/wearables, multilingual UI, and theme switching are preserved.

---

## Prerequisites

- **Node.js** 18+ (20+ recommended)
- **npm**
- A WebGL2-capable desktop or mobile browser

> **Note:** The backend API server is not included in this frontend archive. Set `VITE_BACKEND_URL` if your backend runs on a URL other than `http://localhost:8000` (see `vite.config.js`).

---

## Installation & Commands

```bash
# Install dependencies
npm install

# Start development server (default http://localhost:5173)
npm run dev

# Run unit & biomechanics test suite (96 tests)
npm test

# Build for production (outputs to dist/)
npm run build

# Preview production build locally
npm run preview
```

---

## 3D Anatomical Exercise System

Navigate to **Exercise 3D** (`/exercise-3d`) in the sidebar, click **View 3D Guide** on any workout/exercise card, or open `/exercise-3d?exercise=Biceps%20Curl` / `/exercise-3d?exercise=Barbell%20Squat`.

### Features
- **Real Anatomical Models (Male & Female):** Full-body `human-muscle-rig` v1.1.1 GLB meshes (261 named muscles, bones, tendons & fasciae on a 76-joint skeleton, ~1.55 MB meshopt-compressed each).
- **Exact Muscle-Surface Highlighting:** Runtime `2048×8` palette `DataTexture` coloring actual deforming muscle geometry (with baked AO/striation shading and full `meta.patches[]` surface coverage) — no floating overlays:
  - **Primary Muscles:** `#FF3038` (bright red)
  - **Secondary / Assisting Muscles:** `#B83F46` (muted red)
  - **Stabilizers:** subtle rose-gray
  - **Inactive Surface:** neutral anatomical gray
  - *Illustrative muscle-role guide only — not measured EMG activity.*
- **Realistic Equipment Synchronization:**
  - **Biceps Curl / Dumbbell Exercises:** Hex rubber dumbbells with knurled steel handles anchored directly inside `palm_r` / `palm_l` anatomical grip frames with curled fingers.
  - **Barbell Squat:** Olympic barbell with knurled grip zones, rotating sleeves, and bumper plates anchored to the posterior upper-trapezius shelf behind `spine_05`, with two-bone arm IK locking both hands onto the bar across both male and female skeletons.
- **Interactive Controls:**
  - Play / Pause, Restart, Timeline Scrubber, Quick Phase Jump (`Start` / `Peak` / `Return`)
  - Playback Speed (`0.5×`, `0.75×`, `1×`, `1.25×`, `1.5×`)
  - Orbit & Zoom + Camera Presets (`3/4`, `Front`, `Back`, `Left`, `Right`) with automatic portrait mobile framing
  - Primary / Secondary muscle highlight toggles
  - Male / Female anatomical model switcher
  - Surface / X-Ray layer toggle (revealing deep muscles such as `brachialis`, `vastus_intermedius`, and skeletal anatomy)
  - Hover / click any muscle to inspect its English name, Latin anatomical name, and Left/Right side
  - Optional cycle-based repetition counter

### Architecture

| Responsibility | Module |
|---|---|
| Anatomical Rig Solver (76 joints, drivers, limits, ease joints) | `src/utils/anatomy/anatomicalRigSolver.js` |
| Muscle Mapping Registry (37 exercises, L/R twins, ID validation) | `src/utils/anatomy/MuscleMappingRegistry.js` |
| Muscle Activation Manager (palette `DataTexture` & patches) | `src/utils/anatomy/MuscleActivationManager.js` |
| Exercise Motion Catalog (data separated from renderer) | `src/utils/anatomy/exerciseMotionCatalog.js` |
| Exercise Animation Controller (`AnimationMixer`, IK, cycles) | `src/utils/anatomy/ExerciseAnimationController.js` |
| Equipment Controller (dumbbells, barbell, mat, bench, wall) | `src/utils/anatomy/EquipmentController.jsx` |
| Anatomical Model Component (cached GLB loader, X-Ray, picking) | `src/components/anatomy/AnatomicalModel.jsx` |
| Camera Controller (damped presets + OrbitControls + mobile scale) | `src/components/anatomy/CameraController.jsx` |
| Exercise Information Panel | `src/components/anatomy/ExerciseInformationPanel.jsx` |
| Interactive 3D Viewer | `src/components/anatomy/Exercise3DViewer.jsx` |

---

## Asset Licensing & Attribution

The anatomical GLB models and metadata in `public/models/anatomy/` are licensed under **CC BY 4.0** (full notice in `public/models/anatomy/human-muscle-rig.NOTICE.md`):

> human-muscle-rig © 2026 Robin Neubauer, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Adapted from BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (https://dbarchive.biosciencedbc.jp/en/bodyparts3d/).

The FitTrack AI application code and remaining repository assets remain under their existing terms.
