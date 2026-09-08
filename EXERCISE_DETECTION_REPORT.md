# FitTrack AI - AI Camera Workout Detection & Form Analysis Report

This document details the real-time MediaPipe Pose landmark estimation, biomechanical angle calculations, 8-state camera lifecycle flow, and form validation state machines for all 15 supported exercises in **FitTrack AI**.

---

## 📊 Summary Table: Exercise Capability Overview

| Exercise | Rep Detection | Form Detection | Invalid Rep Detection | Key Landmarks Used | Primary Joint Angle |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **1. Squat** | ✅ | ✅ | ✅ | Hips, Knees, Ankles, Shoulders | Hip-Knee-Ankle Flexion |
| **2. Push-up** | ✅ | ✅ | ✅ | Shoulders, Elbows, Wrists, Hips, Ankles | Shoulder-Elbow-Wrist & Spine Alignment |
| **3. Lunge** | ✅ | ✅ | ✅ | Hips, Knees, Ankles, Shoulders | Knee Flexion & Torso Incline |
| **4. Bicep Curl** | ✅ | ✅ | ✅ | Shoulders, Elbows, Wrists, Hips | Elbow Flexion & Torso-Elbow Flaring |
| **5. Hammer Curl** | ✅ | ✅ | ✅ | Shoulders, Elbows, Wrists, Hips | Neutral Elbow Flexion & Shoulder Stability |
| **6. Shoulder Press** | ✅ | ✅ | ✅ | Shoulders, Elbows, Wrists | Left/Right Overhead Extension Symmetry |
| **7. Lateral Raise** | ✅ | ✅ | ✅ | Hips, Shoulders, Elbows | Shoulder Abduction Angle |
| **8. Tricep Dip** | ✅ | ✅ | ✅ | Shoulders, Elbows, Wrists, Hips | Elbow Flexion & Extension Lockout |
| **9. Plank** | ✅ | ✅ | ✅ | Shoulders, Hips, Ankles | Spine Alignment & Active Hold Timer |
| **10. Sit-up** | ✅ | ✅ | ✅ | Shoulders, Hips, Knees | Trunk Flexion Angle |
| **11. Crunch** | ✅ | ✅ | ✅ | Shoulders, Hips, Knees | Upper Trunk Flexion Angle |
| **12. Leg Raise** | ✅ | ✅ | ✅ | Shoulders, Hips, Knees, Ankles | Hip-Leg Flexion & Knee Straightness |
| **13. Jumping Jack** | ✅ | ✅ | ✅ | Wrists, Shoulders, Ankles | Wrist Height & Ankle Abduction Distance |
| **14. Mountain Climber** | ✅ | ✅ | ✅ | Hips, Knees, Shoulders, Ankles | Knee-Hip Drive & Plank Spine Alignment |
| **15. Burpee** | ✅ | ✅ | ✅ | Shoulders, Hips, Knees, Ankles | Multi-Stage Height & Plank Transition |

---

## 🏋️ Detailed Exercise Biomechanical Specifications

### 1. Squat
- **Landmarks Used**: Left/Right Hip (23,24), Knee (25,26), Ankle (27,28), Shoulder (11,12)
- **Angles Calculated**: Knee Flexion (Hip-Knee-Ankle), Torso Lean (Shoulder-Hip-Knee)
- **Movement Stages**: `START` → `MOVING` → `PEAK_ROM` → `RETURNING` → `START`
- **Valid Rep Rule**: Knee angle drops below 115° (`PEAK_ROM`) and returns above 148° without excessive forward torso lean.
- **Invalid Form Rule**: Torso angle < 60° (excessive forward lean) or knee flexion < 60° (excessive joint strain).
- **Feedback Messages**:
  - English: *"Go lower safely! Avoid knee strain."* / *"Keep your back straight! Do not lean forward."*
  - Marathi: *"सुरक्षितपणे खाली जा! गुडघ्यांवर ताण टाळा."* / *"पाठीचा कणा सरळ ठेवा! पुढे झुकू नका."*
  - Hindi: *"सुरक्षित रूप से नीचे जाएं! घुटनों पर दबाव से बचें।"* / *"अपनी पीठ सीधी रखें! आगे न झुकें।"*

### 2. Push-up
- **Landmarks Used**: Shoulder (11,12), Elbow (13,14), Wrist (15,16), Hip (23,24), Ankle (27,28)
- **Angles Calculated**: Elbow Flexion (Shoulder-Elbow-Wrist), Body Spine Alignment (Shoulder-Hip-Ankle)
- **Movement Stages**: `START` → `MOVING` → `PEAK_ROM` → `RETURNING` → `START`
- **Valid Rep Rule**: Elbow angle drops below 115° and returns above 142° with body spine alignment maintained between 140°–210°.
- **Invalid Form Rule**: Spine sagging (< 140°) or hips raised too high (> 210°).
- **Feedback Messages**: *"Keep your back straight! Engage your core."* / *"Lower your hips! Keep body straight."*

### 3. Lunge
- **Landmarks Used**: Hip (23,24), Knee (25,26), Ankle (27,28), Shoulder (11,12)
- **Angles Calculated**: Front/Rear Knee Flexion, Torso Angle
- **Movement Stages**: `START` → `MOVING` → `PEAK_ROM` → `RETURNING` → `START`
- **Valid Rep Rule**: Lead knee angle drops below 115° and returns above 145° while keeping torso upright (> 125°).
- **Invalid Form Rule**: Torso leaning forward excessively (< 125°).
- **Feedback Messages**: *"Step deeper into the lunge!"* / *"Keep your torso upright!"*

### 4. Bicep Curl & 5. Hammer Curl
- **Landmarks Used**: Shoulder (11,12), Elbow (13,14), Wrist (15,16), Hip (23,24)
- **Angles Calculated**: Elbow Flexion (Shoulder-Elbow-Wrist), Torso-Elbow Flaring (Shoulder-Elbow-Hip)
- **Movement Stages**: `START` → `MOVING` → `PEAK_ROM` → `RETURNING` → `START`
- **Valid Rep Rule**: Elbow flexes below 85° and extends past 135° while elbows remain pinned to sides (torso-elbow angle < 40°).
- **Invalid Form Rule**: Torso-elbow angle > 40° (elbow flaring or body swinging).
- **Feedback Messages**: *"Keep your elbows pinned to your ribs!"* / *"Avoid swinging shoulders."*

### 6. Shoulder Press
- **Landmarks Used**: Left/Right Shoulder, Elbow, Wrist
- **Angles Calculated**: Left and Right Elbow Flexion
- **Movement Stages**: `START` → `PRESSING` → `PEAK_ROM` → `LOWERING` → `START`
- **Valid Rep Rule**: Both elbows press overhead above 145° with symmetry difference < 25°.
- **Invalid Form Rule**: Asymmetrical arm press (> 25° difference between left and right arm).
- **Feedback Messages**: *"Press both arms evenly!"* / *"Press fully overhead!"*

### 7. Lateral Raise
- **Landmarks Used**: Hip, Shoulder, Elbow
- **Angles Calculated**: Shoulder Abduction Angle (Hip-Shoulder-Elbow)
- **Movement Stages**: `START` → `RAISING` → `PEAK_ROM` → `LOWERING` → `START`
- **Valid Rep Rule**: Arms abduct past 70° up to 110° and return below 35°.
- **Invalid Form Rule**: Arms raised excessively above shoulder line (> 110°).
- **Feedback Messages**: *"Do not raise arms above shoulder height!"* / *"Raise arms to shoulder level!"*

### 8. Tricep Dip
- **Landmarks Used**: Shoulder, Elbow, Wrist
- **Angles Calculated**: Elbow Flexion
- **Movement Stages**: `START` → `LOWERING` → `PEAK_ROM` → `EXTENDING` → `START`
- **Valid Rep Rule**: Elbow flexes below 115° and extends past 145°.
- **Invalid Form Rule**: Incomplete lower or incomplete extension at top.
- **Feedback Messages**: *"Lower your body deeper into dip!"* / *"Extend arms fully at top!"*

### 9. Plank
- **Landmarks Used**: Shoulder, Hip, Ankle
- **Angles Calculated**: Spine Alignment Angle (Shoulder-Hip-Ankle)
- **Movement Stages**: `HOLD` (Continuous)
- **Valid Rep Rule**: Alignment angle maintained between 145° and 200°. Active hold timer ticks **only** while correct alignment is maintained.
- **Invalid Form Rule**: Hips sagging (< 145°) or hips too high (> 200°).
- **Feedback Messages**: *"Sagging hips detected! Lift your core."* / *"Lower your hips! Align body straight."*

### 10. Sit-up & 11. Crunch
- **Landmarks Used**: Shoulder, Hip, Knee
- **Angles Calculated**: Trunk Flexion Angle (Shoulder-Hip-Knee)
- **Movement Stages**: `START` → `RISING` → `PEAK_ROM` → `LOWERING` → `START`
- **Valid Rep Rule**: Sit-up trunk angle flexes below 95°; Crunch flexes below 110°.
- **Invalid Form Rule**: Incomplete trunk flexion or non-controlled lowering.
- **Feedback Messages**: *"Come up higher into full sit-up!"* / *"Lift your shoulders higher off floor!"*

### 12. Leg Raise
- **Landmarks Used**: Shoulder, Hip, Knee, Ankle
- **Angles Calculated**: Hip Flexion Angle (Shoulder-Hip-Ankle), Knee Extension Angle (Hip-Knee-Ankle)
- **Movement Stages**: `START` → `RAISING` → `PEAK_ROM` → `LOWERING` → `START`
- **Valid Rep Rule**: Legs raise past 120° hip flexion while knees remain straight (> 135°).
- **Invalid Form Rule**: Knees bending (< 135°) while raising legs.
- **Feedback Messages**: *"Keep your legs straighter!"* / *"Raise your legs higher!"*

### 13. Jumping Jack
- **Landmarks Used**: Wrists, Shoulders, Ankles
- **Angles Calculated**: Wrist Overhead Y-Coordinate, Ankle Spread Distance
- **Movement Stages**: `START` → `OPEN` → `PEAK_ROM` → `CLOSED` → `START`
- **Valid Rep Rule**: Wrists rise above shoulders (Y-coord) AND ankles spread past 0.15 relative frame distance.
- **Invalid Form Rule**: Arms not reaching overhead or feet not spreading wide.
- **Feedback Messages**: *"Raise your arms fully overhead!"* / *"Open your legs wider!"*

### 14. Mountain Climber
- **Landmarks Used**: Hips, Knees, Shoulders, Ankles
- **Angles Calculated**: Knee-Hip Vertical Distance, Plank Spine Alignment
- **Movement Stages**: `LEFT` → `RIGHT` (Alternating)
- **Valid Rep Rule**: Alternating knee drives closer than 0.22 distance to hips while plank alignment is kept > 135°.
- **Invalid Form Rule**: Hips raised high or spine sagging (< 135°).
- **Feedback Messages**: *"Keep your body straight in plank position!"* / *"Drive your knee closer to your chest!"*

### 15. Burpee
- **Landmarks Used**: Shoulder, Hip, Knee, Ankle
- **Angles Calculated**: Shoulder-Hip Relative Height Difference
- **Movement Stages**: `START` → `SQUAT_DOWN` → `PLANK` → `STAND_JUMP` → `START`
- **Valid Rep Rule**: Transition from standing to plank height diff (< 0.22) and back to standing (> 0.28).
- **Invalid Form Rule**: Incomplete plank drop or skipping full stand.
- **Feedback Messages**: *"Complete full plank and stand sequence!"*

---

## 🔒 Security & Data Preservation
- All authentication, user models, backend APIs, JWT encryption, SQLite storage, 3D guides, and water/sleep/diet pages remain **100% functional and intact**.
