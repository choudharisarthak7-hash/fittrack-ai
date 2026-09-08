import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Pose } from '@mediapipe/pose';
import { CameraHUD } from '../components/CameraHUD';
import { SkeletonOverlay } from '../components/SkeletonOverlay';
import {
  checkPositionReadiness,
  analyzePose,
  calculateLandmarkConfidence
} from '../utils/poseAnalyzer';
import { voiceCoach } from '../utils/voiceCoach';
import { useLanguage } from '../utils/i18n';
import { AlertCircle, Octagon } from 'lucide-react';

export const AICameraWorkout = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { language, t } = useLanguage();

  const selectedExercise = searchParams.get('exercise') || searchParams.get('workout') || 'Squat';
  const exerciseName = selectedExercise.replace(/Workout|Blast|Sculptor|MetCon|Shredder|Power|Crusher/g, '').trim() || 'Squat';

  // Component Refs
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const poseEngineRef = useRef(null);
  const animationFrameRef = useRef(null);
  const poseStateRef = useRef({});
  const stableFramesRef = useRef(0);

  // States
  const [cameraState, setCameraState] = useState('CAMERA_OFF');
  const [cameraError, setCameraError] = useState('');
  const [landmarks, setLandmarks] = useState(null);
  const [reps, setReps] = useState(0);
  const [invalidReps, setInvalidReps] = useState(0);
  const [targetReps, setTargetReps] = useState(12);
  const [formScore, setFormScore] = useState(95);
  const [statusLabel, setStatusLabel] = useState(t('camera_starting'));
  const [instruction, setInstruction] = useState(t('please_stand_in_frame'));
  const [warning, setWarning] = useState(null);
  const [isFormCorrect, setIsFormCorrect] = useState(true);
  const [confidence, setConfidence] = useState(0);

  const [isPaused, setIsPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isVoiceOn, setIsVoiceOn] = useState(true);
  const [showEndTaskModal, setShowEndTaskModal] = useState(false);

  // Synchronization Refs for React Closure Fix (Ensures MediaPipe callback sees fresh state)
  const cameraStateRef = useRef(cameraState);
  cameraStateRef.current = cameraState;

  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;

  const showEndTaskModalRef = useRef(showEndTaskModal);
  showEndTaskModalRef.current = showEndTaskModal;

  const exerciseNameRef = useRef(exerciseName);
  exerciseNameRef.current = exerciseName;

  const languageRef = useRef(language);
  languageRef.current = language;

  const targetRepsRef = useRef(targetReps);
  targetRepsRef.current = targetReps;

  const repsRef = useRef(reps);
  repsRef.current = reps;

  const invalidRepsRef = useRef(invalidReps);
  invalidRepsRef.current = invalidReps;

  // Debug Panel Tracking Refs
  const mainAngleRef = useRef(0);
  const hipAngleRef = useRef(0);
  const movementStateRef = useRef('START');
  const lastEventRef = useRef('Camera starting...');
  const voiceEventRef = useRef('NONE');
  const alertEventRef = useRef('NONE');
  const analyzerRunningRef = useRef(false);
  const formErrorRef = useRef('NONE');
  const repCompletedRef = useRef(false);
  const repValidRef = useRef(false);

  const updateCameraState = (newState) => {
    cameraStateRef.current = newState;
    setCameraState(newState);
  };

  useEffect(() => {
    voiceCoach.initAudio();
    startCameraPipeline();
    voiceCoach.speakWorkoutStart(exerciseName, language);

    return () => {
      stopCameraPipeline();
    };
  }, [exerciseName, language]);

  const startCameraPipeline = async () => {
    voiceCoach.initAudio();
    updateCameraState('CAMERA_STARTING');
    setStatusLabel(t('camera_starting'));
    setInstruction(t('camera_starting'));
    setCameraError('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current.play();
          updateCameraState('DETECTING_PERSON');
          setStatusLabel(t('detecting_person'));
          setInstruction(t('please_stand_in_frame'));
          initMediaPipePose();
        };
      }
    } catch (err) {
      console.error('Camera Access Error:', err);
      updateCameraState('CAMERA_OFF');
      setCameraError(t('camera_permission_required'));
    }
  };

  const initMediaPipePose = () => {
    try {
      const PoseClass = Pose || window.Pose;
      if (!PoseClass) {
        setCameraError(t('camera_permission_required'));
        return;
      }

      const pose = new PoseClass({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
      });

      pose.setOptions({
        modelComplexity: 1,
        smoothLandmarks: true,
        enableSegmentation: false,
        minDetectionConfidence: 0.4,
        minTrackingConfidence: 0.4
      });

      pose.onResults(onPoseResults);
      poseEngineRef.current = pose;
      startFrameLoop();
    } catch (err) {
      console.error('Failed to initialize MediaPipe Pose landmarker', err);
      setCameraError(t('camera_permission_required'));
    }
  };

  const stopCameraPipeline = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject;
      stream.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    if (poseEngineRef.current) {
      try {
        poseEngineRef.current.close();
      } catch (e) {}
    }
    updateCameraState('CAMERA_OFF');
  };

  // Continuous frame loop reading fresh refs
  const startFrameLoop = () => {
    let lastTime = 0;

    const processFrame = async (now) => {
      if (
        videoRef.current &&
        videoRef.current.readyState >= 2 &&
        !isPausedRef.current &&
        cameraStateRef.current !== 'WORKOUT_COMPLETED' &&
        !showEndTaskModalRef.current
      ) {
        if (now - lastTime > 40) { // ~25 FPS frame rate
          lastTime = now;
          if (poseEngineRef.current) {
            try {
              await poseEngineRef.current.send({ image: videoRef.current });
            } catch (e) {
              console.warn('Frame processing error', e);
            }
          }
        }
      }
      animationFrameRef.current = requestAnimationFrame(processFrame);
    };

    animationFrameRef.current = requestAnimationFrame(processFrame);
  };

  /**
   * MediaPipe OnResults Callback - STRICT REAL LANDMARKS ONLY
   */
  const onPoseResults = (results) => {
    if (!results || !results.poseLandmarks || results.poseLandmarks.length < 25) {
      handleNoPersonDetected();
      return;
    }

    const lms = results.poseLandmarks;
    const realConfidence = calculateLandmarkConfidence(lms, exerciseNameRef.current);
    setConfidence(realConfidence);

    if (realConfidence < 30) {
      handleNoPersonDetected();
      return;
    }

    // Identical real landmarks sent to SkeletonOverlay
    setLandmarks(lms);

    // 1. Position Verification
    const posCheck = checkPositionReadiness(lms, exerciseNameRef.current);

    if (!posCheck.isReady) {
      stableFramesRef.current = 0;
      analyzerRunningRef.current = false;

      if (cameraStateRef.current !== 'EXERCISE_ACTIVE') {
        updateCameraState('CHECKING_POSITION');
        setStatusLabel(t('checking_position'));
        setInstruction(t(posCheck.instruction));
        setWarning(t(posCheck.instruction));
        setIsFormCorrect(false);
        lastEventRef.current = posCheck.instruction;

        if (posCheck.shouldSpeak) {
          voiceCoach.speakFormWarning(t(posCheck.instruction), languageRef.current);
          voiceCoach.playAlertSound();
          voiceEventRef.current = posCheck.instruction;
          alertEventRef.current = "POSITION_ALERT";
        }
        return;
      }
    }

    // Accumulate consecutive stable frames
    stableFramesRef.current += 1;

    if (
      stableFramesRef.current < 5 &&
      cameraStateRef.current !== 'EXERCISE_ACTIVE' &&
      cameraStateRef.current !== 'POSITION_READY'
    ) {
      updateCameraState('CHECKING_POSITION');
      setStatusLabel(t('verifying_stability'));
      setInstruction(t('verifying_stability'));
      setWarning(null);
      lastEventRef.current = 'verifying_stability';
      return;
    }

    // 2. Transition to POSITION_READY
    if (cameraStateRef.current === 'CHECKING_POSITION' || cameraStateRef.current === 'DETECTING_PERSON') {
      updateCameraState('POSITION_READY');
      setStatusLabel(t('position_ready'));
      setInstruction(t('position_ready'));
      setWarning(null);
      lastEventRef.current = 'position_ready';
      voiceCoach.speakPositionReady(languageRef.current);
      voiceEventRef.current = "POSITION_READY";

      setTimeout(() => {
        updateCameraState('EXERCISE_ACTIVE');
        setStatusLabel(t('exercise_active'));
      }, 600);
      return;
    }

    // 3. EXERCISE ACTIVE - Run Pose State Machine Rep Counter & Form Analyzer
    if (cameraStateRef.current === 'EXERCISE_ACTIVE' || cameraStateRef.current === 'POSITION_READY') {
      analyzerRunningRef.current = true;
      const analysis = analyzePose(lms, exerciseNameRef.current, poseStateRef.current);
      poseStateRef.current = analysis.newState;

      mainAngleRef.current = analysis.mainAngle || analysis.newState?.lastAngle || 0;
      hipAngleRef.current = analysis.angles?.hip || 0;
      movementStateRef.current = analysis.phase || analysis.newState?.stage || 'START';
      repCompletedRef.current = analysis.repCompleted;
      repValidRef.current = analysis.repValid;
      formErrorRef.current = analysis.form?.errors?.[0] || 'NONE';

      // Full logging pipeline
      console.log("[POSE]", { detected: analysis.detected, confidence: analysis.confidence });
      console.log("[MOVEMENT]", { phase: analysis.phase, movementDetected: analysis.movementDetected });
      console.log("[FORM]", analysis.form);
      console.log("[REP]", { repCompleted: analysis.repCompleted, repValid: analysis.repValid });

      setFormScore(analysis.formScore);
      setStatusLabel(t(analysis.statusLabel) || t('exercise_active'));
      
      const warnMsg = analysis.warning ? t(analysis.warning) : null;
      const instMsg = analysis.instruction ? t(analysis.instruction) : (warnMsg || t('correct_form'));
      
      setWarning(warnMsg);
      setInstruction(instMsg);
      setIsFormCorrect(analysis.isFormCorrect);

      // Dedicated Rep Completion Handling
      if (analysis.repCompleted) {
        if (analysis.repValid) {
          handleValidRep();
        } else {
          handleInvalidRep(analysis, warnMsg, instMsg);
        }
      } else if (!analysis.isFormCorrect && analysis.warning) {
        // Continuous posture warning during active rep
        voiceCoach.speakFormWarning(instMsg, languageRef.current);
        voiceCoach.playAlertSound();
        voiceEventRef.current = `WARN: ${analysis.warning}`;
        alertEventRef.current = "FORM_ALERT_SOUND";
      }
    }
  };

  const handleValidRep = () => {
    setReps((prevReps) => {
      const nextReps = prevReps + 1;
      repsRef.current = nextReps;
      console.log("[VOICE] Rep Counted:", nextReps);
      voiceCoach.speakRep(nextReps, languageRef.current);
      voiceEventRef.current = `REP_COUNT: ${nextReps}`;
      alertEventRef.current = "NONE";
      lastEventRef.current = `VALID_REP_${nextReps}`;

      if (nextReps >= targetRepsRef.current) {
        handleWorkoutComplete(nextReps, invalidRepsRef.current, formScore);
      }
      return nextReps;
    });
  };

  const handleInvalidRep = (analysis, warnMsg, instMsg) => {
    setInvalidReps((prev) => {
      const nextInvalid = prev + 1;
      invalidRepsRef.current = nextInvalid;
      return nextInvalid;
    });

    console.log("[ALERT] Alert Sound Played for Invalid Rep");
    voiceCoach.playAlertSound();
    alertEventRef.current = "INVALID_REP_ALERT";

    console.log("[VOICE] Form Instruction Spoken:", instMsg);
    voiceCoach.speakFormWarning(instMsg, languageRef.current);
    voiceEventRef.current = `INSTRUCTION: ${analysis.warning || 'INVALID_REP'}`;

    lastEventRef.current = `INVALID_REP_${invalidRepsRef.current + 1}`;
  };

  const handleNoPersonDetected = () => {
    setLandmarks(null);
    setConfidence(0);
    stableFramesRef.current = 0;
    analyzerRunningRef.current = false;
    setIsFormCorrect(false);
    lastEventRef.current = 'person_not_detected';
    repCompletedRef.current = false;
    repValidRef.current = false;

    if (cameraStateRef.current !== 'PAUSED' && cameraStateRef.current !== 'WORKOUT_COMPLETED') {
      updateCameraState('DETECTING_PERSON');
      setStatusLabel(t('person_not_detected'));
      setInstruction(t('please_stand_in_frame'));
      setWarning(t('person_not_detected'));
      voiceCoach.speakFormWarning(t('please_stand_in_frame'), languageRef.current);
    }
  };

  const handleWorkoutComplete = async (totalValidReps, totalInvalidReps, finalFormScore) => {
    updateCameraState('WORKOUT_COMPLETED');
    setStatusLabel(t('workout_completed'));
    voiceCoach.speakWorkoutComplete(languageRef.current);
    try {
      await axios.post('/api/workouts/log', {
        workout_name: `${exerciseName} Session`,
        goal: 'AI Camera Workout',
        duration_seconds: 300,
        total_reps: totalValidReps,
        avg_form_score: finalFormScore,
        calories_burned: Math.round(totalValidReps * 8.5)
      });
    } catch (err) {
      console.error('Failed to log workout completion', err);
    }
    setTimeout(() => {
      navigate('/dashboard');
    }, 2500);
  };

  const handleConfirmEndTask = () => {
    setShowEndTaskModal(false);
    handleWorkoutComplete(repsRef.current, invalidRepsRef.current, formScore);
  };

  const togglePause = () => {
    setIsPaused((prev) => {
      const next = !prev;
      if (next) {
        updateCameraState('PAUSED');
        setStatusLabel(t('workout_paused'));
        voiceCoach.speakWorkoutPause(languageRef.current);
      } else {
        updateCameraState('EXERCISE_ACTIVE');
        setStatusLabel(t('exercise_active'));
      }
      return next;
    });
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(console.error);
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(console.error);
    }
  };

  const toggleVoice = () => {
    setIsVoiceOn((prev) => {
      const next = !prev;
      voiceCoach.toggleVoice(next);
      return next;
    });
  };

  return (
    <div ref={containerRef} className="relative w-full h-[calc(100vh-100px)] min-h-[500px] bg-slate-950 rounded-3xl overflow-hidden border border-slate-800 shadow-2xl flex items-center justify-center">
      {/* Video Stream Element */}
      <video
        ref={videoRef}
        playsInline
        muted
        className="w-full h-full object-cover transform -scale-x-100"
      />

      {/* Mirrored Real Skeleton Overlay */}
      <SkeletonOverlay
        landmarks={landmarks}
        width={containerRef.current?.clientWidth || 1280}
        height={containerRef.current?.clientHeight || 720}
        isFormCorrect={isFormCorrect}
      />

      {/* 🔍 DETAILED DEVELOPER DEBUG PANEL (Requirement 19) */}
      <div className="absolute top-4 left-4 z-20 bg-slate-900/95 backdrop-blur-md border border-cyan-500/40 rounded-2xl p-3 text-[10px] font-mono text-cyan-300 shadow-2xl space-y-1 max-w-[270px]">
        <div className="flex items-center justify-between border-b border-cyan-500/20 pb-1 mb-1">
          <span className="font-extrabold text-cyan-400">🔍 PIPELINE DEBUG HUD</span>
          <span className={`w-2 h-2 rounded-full ${landmarks ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'}`} />
        </div>
        <div>POSE DETECTED: <span className={landmarks ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>{landmarks ? "YES" : "NO"}</span></div>
        <div>LANDMARKS: <span className="text-white font-bold">{landmarks ? landmarks.length : 0}</span></div>
        <div>CONFIDENCE: <span className="text-white font-bold">{confidence}%</span></div>
        <div>POSITION READY: <span className={cameraState === 'POSITION_READY' || cameraState === 'EXERCISE_ACTIVE' ? "text-emerald-400 font-bold" : "text-amber-400"}>{cameraState === 'POSITION_READY' || cameraState === 'EXERCISE_ACTIVE' ? "YES" : "NO"}</span></div>
        <div className="pt-0.5 border-t border-slate-800">EXERCISE: <span className="text-amber-300 font-bold">{exerciseName}</span></div>
        <div>PHASE: <span className="text-purple-300 font-bold">{movementStateRef.current}</span></div>
        <div>MOVEMENT: <span className={movementStateRef.current !== 'START' ? "text-emerald-400 font-bold" : "text-slate-400"}>{movementStateRef.current !== 'START' ? "YES" : "NO"}</span></div>
        <div>KNEE ANGLE: <span className="text-cyan-200 font-bold">{mainAngleRef.current}°</span></div>
        <div>HIP ANGLE: <span className="text-cyan-200 font-bold">{hipAngleRef.current}°</span></div>
        <div className="pt-0.5 border-t border-slate-800">FORM: <span className={isFormCorrect ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>{isFormCorrect ? "VALID" : "INVALID"}</span></div>
        <div>FORM SCORE: <span className="text-white font-bold">{formScore}</span></div>
        <div className="truncate">ERROR: <span className="text-rose-300 font-bold">{formErrorRef.current}</span></div>
        <div className="pt-0.5 border-t border-slate-800">REP COMPLETED: <span className={repCompletedRef.current ? "text-emerald-400 font-bold" : "text-slate-400"}>{repCompletedRef.current ? "YES" : "NO"}</span></div>
        <div>REP VALID: <span className={repValidRef.current ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>{repValidRef.current ? "YES" : "NO"}</span></div>
        <div className="pt-0.5 border-t border-slate-800 text-xs">VALID REPS: <span className="text-emerald-400 font-extrabold">{reps}</span></div>
        <div className="text-xs">INVALID REPS: <span className="text-rose-400 font-extrabold">{invalidReps}</span></div>
        <div className="truncate text-slate-400 text-[9px] pt-0.5 border-t border-slate-800">VOICE: {voiceEventRef.current}</div>
        <div className="truncate text-slate-400 text-[9px]">ALERT: {alertEventRef.current}</div>
      </div>

      {/* Camera HUD Controls */}
      <CameraHUD
        exerciseName={exerciseName}
        reps={reps}
        invalidReps={invalidReps}
        targetReps={targetReps}
        formScore={formScore}
        statusLabel={statusLabel}
        instruction={instruction}
        warning={warning}
        confidence={confidence}
        isPaused={isPaused}
        isFullscreen={isFullscreen}
        isVoiceOn={isVoiceOn}
        onTogglePause={togglePause}
        onStop={() => handleWorkoutComplete(reps, invalidReps, formScore)}
        onEndTaskClick={() => setShowEndTaskModal(true)}
        onToggleFullscreen={toggleFullscreen}
        onToggleVoice={toggleVoice}
      />

      {/* 🛑 END TASK CONFIRMATION MODAL */}
      {showEndTaskModal && (
        <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-6 z-40">
          <div className="max-w-md w-full bg-slate-900 border border-slate-700/80 rounded-3xl p-6 shadow-2xl space-y-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center mx-auto">
              <Octagon className="w-8 h-8 fill-rose-500 text-slate-900" />
            </div>

            <div>
              <h3 className="text-xl font-extrabold text-white">{t('end_task_title')}</h3>
              <p className="text-sm font-semibold text-slate-300 mt-2">
                {t('end_task_confirm_question')}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={() => setShowEndTaskModal(false)}
                className="flex-1 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-extrabold text-xs transition border border-slate-700"
              >
                {t('continue_workout')}
              </button>

              <button
                onClick={handleConfirmEndTask}
                className="flex-1 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-lg shadow-rose-600/30 transition flex items-center justify-center gap-1.5"
              >
                <span>🛑 {t('end_task')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Camera error popup */}
      {cameraError && (
        <div className="absolute inset-0 bg-slate-950/90 flex items-center justify-center p-6 z-30">
          <div className="max-w-md text-center space-y-4">
            <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
            <h3 className="text-xl font-bold text-white">{t('camera_permission_required')}</h3>
            <p className="text-sm text-slate-300">{cameraError}</p>
            <button
              onClick={startCameraPipeline}
              className="px-6 py-3 rounded-xl bg-cyan-600 text-white font-bold text-sm shadow-lg"
            >
              {t('retry')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
