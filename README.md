# FitTrack AI – Advanced AI Fitness & Health Tracking Platform

FitTrack AI is a full-stack, AI-powered web platform designed for diploma computer engineering final-year projects. It features real-time browser MediaPipe pose landmarking, movement-based state machine rep counting, Three.js 3D humanoid exercise guides, Web Speech API voice coach, and a FastAPI backend with JWT authentication.

---

## 🌟 Key Features

1. **AI Pose Camera & Rep Counter**:
   - MediaPipe Pose landmark detection pipeline via Browser MediaDevices API.
   - Dynamic real-time skeleton overlay with color-coded posture feedback (Green = correct form, Red = form warning).
   - Strict movement state machines (`START` -> `MOVING` -> `PEAK_ROM` -> `RETURNING` -> `REP_COMPLETE`) for 15 exercises:
     - *Squat, Push-up, Lunge, Bicep Curl, Hammer Curl, Shoulder Press, Lateral Raise, Tricep Dip, Plank, Sit-up, Crunch, Leg Raise, Jumping Jack, Mountain Climber, Burpee*.
   - Anti-cheat rep counter (No timers, random numbers, or button fakes).
   - Real-time mathematical Form Score calculation (0–100 scale).

2. **Camera Position Verification**:
   - Validates user distance, camera angle, centering, full body visibility, and landmark confidence.
   - Throttled audio/visual instructions with 2–3s cooldown to avoid frame spamming.
   - Automatic state transition to **"POSITION READY"**.

3. **Realistic 3D Exercise Guides**:
   - Three.js / React Three Fiber humanoid models rendered inside a rounded panel.
   - Side-by-side 3-figure kinematic sequence ([FIGURE 1 - START] → [FIGURE 2 - MIDDLE] → [FIGURE 3 - END]).
   - Includes target muscles, breathing tips, correct posture, and common mistakes.

4. **Web Speech API Voice Coach**:
   - Spoken notifications for position readiness, rep counts ("One", "Two"...), form corrections ("Keep your back straight"), and workout completion.

5. **Goal-Oriented Fitness Categories**:
   - Separate workouts, diets, and exercise plans for:
     - *Weight Gain*
     - *Weight Loss*
     - *Muscle Building*
     - *General Workout*

6. **Interactive Dashboard & Analytics**:
   - Greeting, Goal badge, Weight, BMI indicator, Daily Water (+250ml quick log), Sleep tracker, Calories tracker, Streak counter, XP gamification bar, Achievements, Recharts weekly progress chart, and AI recommendations.

---

## 🚀 Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Lucide React Icons, Recharts, Three.js, `@react-three/fiber`, `@react-three/drei`.
- **AI Camera & Math**: MediaPipe Pose Landmarker, Browser MediaDevices API, 3D/2D Joint Angle Trigonometry.
- **Voice**: Web Speech API (`window.speechSynthesis`).
- **Backend**: Python 3.12, FastAPI, Uvicorn, SQLAlchemy (SQLite default, PostgreSQL-ready), Pydantic v2, JWT Auth, PBKDF2/Bcrypt password hashing.

---

## ⚙️ Quick Start

### 1. Launch FastAPI Backend:
```bash
cd backend
python -m uvicorn app.main:app --reload --port 8000
```
*Backend API runs at: `http://localhost:8000`*

### 2. Launch Vite Frontend:
```bash
cd frontend
npm run dev
```
*Frontend Web App runs at: `http://localhost:5173`*

Or double-click `run_backend.bat` and `run_frontend.bat` on Windows.

## Local setup and verification

### Frontend

```bash
cd frontend
npm ci
npm run dev
```

Run the automated frontend checks:

```bash
npm test
```

The 3D animation checks require the Three.js dependency installed by `npm ci`.

### Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```

For production, set a long random `SECRET_KEY`, `ENVIRONMENT=production`, and `CORS_ORIGINS` to the exact frontend origin(s). Do not commit `.env`, `backend/vapid_keys.json`, or private VAPID keys. Push delivery requires the `pywebpush` dependency; the API remains usable without push delivery in local/test environments.

Run backend tests from the backend directory:

```bash
pytest -q
```
