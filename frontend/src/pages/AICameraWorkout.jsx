import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import * as mpPose from '@mediapipe/pose';
import { CameraHUD } from '../components/CameraHUD';
import { SkeletonOverlay } from '../components/SkeletonOverlay';
import { WearableCameraWidget } from '../components/WearableCameraWidget';
import {
  checkPositionReadiness,
  analyzePose,
  calculateLandmarkConfidence,
  smoothLandmarksAdaptive,
  smoothLandmarksForDisplay,
  resolveExerciseSpec,
  getCameraViewCompatibility,
  resetPositionReadinessState,
  ALL_SUPPORTED_EXERCISES,
} from '../utils/poseAnalyzer';
import { voiceCoach } from '../utils/voiceCoach';
import { createWorkoutEventManager } from '../utils/workoutEventManager';
import { RepRollingRecorder } from '../utils/repRecorder';
import {
  useLanguage,
  translate,
  getLocalizedViewGuidance,
} from '../utils/i18n';
import {
  createValidationTracker,
  recordValidationFrame,
  finalizeValidationReport,
  formatValidationMarkdown,
} from '../utils/videoValidationReport';
import { AlertCircle, Octagon, Upload, Play, Download, RotateCcw, CheckCircle2, Flame, Trophy, Film, Calendar, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const EXERCISE_MET_ESTIMATES = {
  Burpee: 8.5,
  'High Knees': 8.0,
  'Mountain Climber': 8.0,
  'Jumping Jack': 7.5,
  Squat: 5.5,
  Lunge: 5.5,
  'Push-up': 5.8,
  'Tricep Dip': 5.2,
  'Marching in Place': 4.0,
  Plank: 3.5,
  'Wall Sit': 3.8,
  'Glute Bridge': 3.8,
  Crunch: 3.8,
  'Sit-up': 4.2,
  'Bicycle Crunch': 4.8,
  'Russian Twist': 4.5,
  'Leg Raise': 4.0,
  'Bicep Curl': 3.5,
  'Hammer Curl': 3.5,
  'Tricep Extension': 3.5,
  'Shoulder Press': 4.2,
  'Lateral Raise': 3.5,
  'Front Raise': 3.5,
  'Calf Raise': 3.5,
  'Arm Circles': 2.8,
  'Shoulder Warm-up': 2.5,
};

function estimateSessionCalories(exerciseName, durationSec, validReps, userWeightKg) {
  const met = EXERCISE_MET_ESTIMATES[exerciseName] || 4.8;
  const weight = Number(userWeightKg) > 30 ? Number(userWeightKg) : 70;
  // Blend active duration MET calculation gently scaled by completed rep work
  const hours = Math.max(15, durationSec) / 3600;
  const metKcal = met * weight * hours;
  const repFloor = validReps * 0.35;
  return Math.max(1, Math.round(Math.max(metKcal, repFloor)));
}

export const AICameraWorkout = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { language, t } = useLanguage();

  const initialQueryExercise = searchParams.get('exercise') || searchParams.get('workout') || 'Squat';
  const initialMode = searchParams.get('mode') === 'video' ? 'video' : 'camera';
  const workoutId = searchParams.get('workoutId');
  const initialResolved = resolveExerciseSpec(initialQueryExercise).id;

  const [exerciseName, setExerciseName] = useState(initialResolved);
  const [routineExercises, setRoutineExercises] = useState(ALL_SUPPORTED_EXERCISES);
  const [cameraViewMode, setCameraViewMode] = useState('front');
  const [inputMode, setInputMode] = useState(initialMode);

  // DOM & Engine Refs
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const skeletonRef = useRef(null);
  const poseEngineRef = useRef(null);
  const loopHandleRef = useRef({ type: null, id: null });

  // Processing Synchronization Refs
  const isProcessingFrameRef = useRef(false);
  const lastVideoTimeRef = useRef(-1);
  const frameCaptureStartRef = useRef(0);
  const landmarkFilterRef = useRef({ prev: null, missingCounts: {} });
  const displayFilterRef = useRef({ prev: null, missingCounts: {} });
  const poseStateRef = useRef({});
  const calibrationRef = useRef(null);
  const stableFramesRef = useRef(0);
  const lostTrackingFramesRef = useRef(0);
  const cameraSessionIdRef = useRef(0);
  const poseInitPromiseRef = useRef(null);

  // Telemetry & Session Refs
  const fpsCounterRef = useRef({
    frames: 0,
    cameraFrames: 0,
    renderFrames: 0,
    inferSumMs: 0,
    inferSamples: 0,
    renderSumMs: 0,
    droppedFrames: 0,
    slowStreak: 0,
    lastWindowMs: performance.now(),
  });
  const modelComplexityRef = useRef(0);
  const lastHudSyncMsRef = useRef(0);
  const workoutStartMsRef = useRef(Date.now());
  const formScoreAggRef = useRef({ sum: 0, count: 0 });
  const repHistoryRef = useRef([]);
  const repRecorderRef = useRef(new RepRollingRecorder());
  const positionTimeoutRef = useRef(null);

  // Video Validation Refs & State
  const validationTrackerRef = useRef(null);
  const videoObjectUrlRef = useRef(null);
  const [videoFileName, setVideoFileName] = useState('');
  const [expectedVideoReps, setExpectedVideoReps] = useState('');
  const [expectedVideoFault, setExpectedVideoFault] = useState('');
  const [videoReport, setVideoReport] = useState(null);
  const [isRunningVideoTest, setIsRunningVideoTest] = useState(false);

  // States
  const [cameraState, setCameraState] = useState('CAMERA_OFF');
  const [cameraError, setCameraError] = useState('');
  const [hasPose, setHasPose] = useState(false);
  const [landmarkCount, setLandmarkCount] = useState(0);
  const [reps, setReps] = useState(0);
  const [incorrectReps, setIncorrectReps] = useState(0);
  const [incompleteReps, setIncompleteReps] = useState(0);
  const queryTargetReps = Math.max(1, Math.min(50, Number(searchParams.get('reps')) || 12));
  const queryTargetSets = Math.max(1, Math.min(6, Number(searchParams.get('sets')) || 1));
  const [targetReps] = useState(queryTargetReps);
  const [targetSets] = useState(queryTargetSets);
  const [sessionReport, setSessionReport] = useState(null);
  const [formScore, setFormScore] = useState(95);
  const [statusLabel, setStatusLabel] = useState(t('camera_starting'));
  const [statusLevel, setStatusLevel] = useState('green');
  const [instruction, setInstruction] = useState(t('please_stand_in_frame'));
  const [warning, setWarning] = useState(null);
  const [errorJoints, setErrorJoints] = useState([]);
  const [isFormCorrect, setIsFormCorrect] = useState(true);
  const [confidence, setConfidence] = useState(0);
  const [fps, setFps] = useState(0);
  const [latencyMs, setLatencyMs] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [cameraPositionStatus, setCameraPositionStatus] = useState('NO_PERSON');
  const [recommendedView, setRecommendedView] = useState(resolveExerciseSpec(initialResolved).recommendedView);
  const [viewCompatibility, setViewCompatibility] = useState(() =>
    getCameraViewCompatibility(initialResolved, 'front')
  );
  const [viewGuidance, setViewGuidance] = useState(
    getLocalizedViewGuidance(
      resolveExerciseSpec(initialResolved).recommendedView,
      resolveExerciseSpec(initialResolved).viewGuidance,
      language
    )
  );
  const [isCalibrated, setIsCalibrated] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState(() => voiceCoach.getVoiceStatus(language));
  const [audioTelemetry, setAudioTelemetry] = useState(() => voiceCoach.getAudioTelemetry(language));
  const [showDebug, setShowDebug] = useState(false);
  const [debugAngles, setDebugAngles] = useState({ main: 0, elbow: 0, knee: 0, hip: 0, shoulder: 0, trunkLean: 0 });
  const [landmarkStatus, setLandmarkStatus] = useState({});
  const [repDecisionLog, setRepDecisionLog] = useState([]);
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const restTimerRef = useRef(null);

  const [isPaused, setIsPaused] = useState(false);
  const [completedWorkoutId, setCompletedWorkoutId] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isVoiceOn, setIsVoiceOn] = useState(true);
  const [showEndTaskModal, setShowEndTaskModal] = useState(false);

  // Synchronization Refs for MediaPipe callback
  const cameraStateRef = useRef(cameraState);
  cameraStateRef.current = cameraState;

  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;

  const showEndTaskModalRef = useRef(showEndTaskModal);
  showEndTaskModalRef.current = showEndTaskModal;

  const exerciseNameRef = useRef(exerciseName);
  exerciseNameRef.current = exerciseName;

  const cameraViewModeRef = useRef(cameraViewMode);
  cameraViewModeRef.current = cameraViewMode;

  const inputModeRef = useRef(inputMode);
  inputModeRef.current = inputMode;

  const languageRef = useRef(language);
  languageRef.current = language;

  const tLive = (key, vars) => translate(languageRef.current, key, vars);

  const targetRepsRef = useRef(targetReps);
  targetRepsRef.current = targetReps;

  const repsRef = useRef(reps);
  repsRef.current = reps;

  const incorrectRepsRef = useRef(incorrectReps);
  incorrectRepsRef.current = incorrectReps;

  const incompleteRepsRef = useRef(incompleteReps);
  incompleteRepsRef.current = incompleteReps;

  // Debug Panel Tracking Refs
  const mainAngleRef = useRef(0);
  const hipAngleRef = useRef(0);
  const movementStateRef = useRef('WAITING');
  const voiceEventRef = useRef('NONE');
  const formErrorRef = useRef('NONE');
  const eventManagerRef = useRef(createWorkoutEventManager());
  const stickyFeedbackRef = useRef({
    untilMs: 0,
    warning: null,
    instruction: null,
    statusLevel: 'green',
    statusLabel: '',
    errorJoints: [],
    formScore: 95,
  });
  const lastNoPersonSpeechRef = useRef(0);
  const lastAlertBeepMsRef = useRef(0);
  const lastAlertFaultKeyRef = useRef('');
  const lastWarnKeyRef = useRef(null);
  const lastInstKeyRef = useRef('correct_form_msg');

  const updateCameraState = (newState) => {
    cameraStateRef.current = newState;
    setCameraState(newState);
  };

  // Load workout routine exercises if launched from a workout plan
  useEffect(() => {
    if (!workoutId) return;
    axios
      .get(`/api/workouts/${encodeURIComponent(workoutId)}`)
      .then((res) => {
        const exNames = (res.data?.exercises || []).map((e) => resolveExerciseSpec(e.name).id);
        const merged = Array.from(new Set([...exNames, ...ALL_SUPPORTED_EXERCISES]));
        setRoutineExercises(merged);
        if (!searchParams.get('exercise') && exNames[0]) {
          handleSelectExercise(exNames[0]);
        }
      })
      .catch(() => {});
  }, [workoutId]);

  useEffect(() => {
    voiceCoach.setLanguage(language);
    eventManagerRef.current.setLanguage(language);
    setVoiceStatus(voiceCoach.getVoiceStatus(language));
    const spec = resolveExerciseSpec(exerciseNameRef.current);
    const localizedGuide = getLocalizedViewGuidance(spec.recommendedView, spec.viewGuidance, language);
    setViewGuidance(localizedGuide);
    if (cameraStateRef.current === 'EXERCISE_ACTIVE') {
      setStatusLabel(translate(language, 'exercise_active'));
      setWarning(lastWarnKeyRef.current ? translate(language, lastWarnKeyRef.current) : null);
      setInstruction(translate(language, lastInstKeyRef.current || 'correct_form_msg'));
    } else if (cameraStateRef.current === 'PAUSED') {
      setStatusLabel(translate(language, 'workout_paused'));
    } else if (cameraStateRef.current === 'CAMERA_OFF' || cameraStateRef.current === 'DETECTING_PERSON') {
      setStatusLabel(translate(language, cameraStateRef.current === 'CAMERA_OFF' ? 'camera_starting' : 'detecting_person'));
      setInstruction(localizedGuide);
    }
  }, [language]);

  useEffect(() => {
    const unsub = voiceCoach.subscribeVoiceStatus((st) => {
      setVoiceStatus(st);
      setAudioTelemetry(voiceCoach.getAudioTelemetry(languageRef.current));
    });
    return unsub;
  }, []);

  // Workout timer (ticks every second while active)
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        cameraStateRef.current !== 'PAUSED' &&
        cameraStateRef.current !== 'WORKOUT_COMPLETED' &&
        cameraStateRef.current !== 'CAMERA_OFF' &&
        (inputModeRef.current === 'camera' || isRunningVideoTest)
      ) {
        setElapsedSeconds((prev) => prev + 1);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isRunningVideoTest]);

  useEffect(() => {
    workoutStartMsRef.current = Date.now();
    voiceCoach.initAudio();
    voiceCoach.setLanguage(languageRef.current);

    if (initialMode === 'camera') {
      startCameraPipeline();
      voiceCoach.speakWorkoutStart(exerciseNameRef.current, languageRef.current);
    }

    const handleGlobalUnlock = () => {
      voiceCoach.unlockFromGesture();
    };
    window.addEventListener('pointerdown', handleGlobalUnlock, { passive: true });
    window.addEventListener('keydown', handleGlobalUnlock, { passive: true });
    window.addEventListener('touchstart', handleGlobalUnlock, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleGlobalUnlock);
      window.removeEventListener('keydown', handleGlobalUnlock);
      window.removeEventListener('touchstart', handleGlobalUnlock);
      if (restTimerRef.current) clearInterval(restTimerRef.current);
      if (videoObjectUrlRef.current) URL.revokeObjectURL(videoObjectUrlRef.current);
      stopCameraPipeline();
    };
  }, []);

  const resetSessionCounters = () => {
    poseStateRef.current = {};
    landmarkFilterRef.current = { prev: null, missingCounts: {} };
    displayFilterRef.current = { prev: null, missingCounts: {} };
    calibrationRef.current = null;
    stableFramesRef.current = 0;
    lostTrackingFramesRef.current = 0;
    formScoreAggRef.current = { sum: 0, count: 0 };
    repHistoryRef.current = [];
    repRecorderRef.current.reset();
    workoutStartMsRef.current = Date.now();
    repsRef.current = 0;
    incorrectRepsRef.current = 0;
    incompleteRepsRef.current = 0;
    setReps(0);
    setIncorrectReps(0);
    setIncompleteReps(0);
    setElapsedSeconds(0);
    setIsCalibrated(false);
    setErrorJoints([]);
    setWarning(null);
    setDebugAngles({ main: 0, elbow: 0, knee: 0, hip: 0, shoulder: 0, trunkLean: 0 });
    setLandmarkStatus({});
    setRepDecisionLog([]);
    movementStateRef.current = 'WAITING';
    formErrorRef.current = 'NONE';
    eventManagerRef.current.resetSession(exerciseNameRef.current, languageRef.current);
    voiceCoach.resetQueue();
    stickyFeedbackRef.current = {
      untilMs: 0,
      warning: null,
      instruction: null,
      statusLevel: 'green',
      statusLabel: '',
      errorJoints: [],
      formScore: 95,
    };
    lastNoPersonSpeechRef.current = 0;
    lastAlertBeepMsRef.current = 0;
    lastAlertFaultKeyRef.current = '';
    lastWarnKeyRef.current = null;
    lastInstKeyRef.current = 'correct_form_msg';
    resetPositionReadinessState();
  };

  const handleSelectExercise = (nextName) => {
    voiceCoach.unlockFromGesture();
    const prevExercise = exerciseNameRef.current;
    const spec = resolveExerciseSpec(nextName);
    const hadActivity = repsRef.current > 0 || incorrectRepsRef.current > 0;

    setExerciseName(spec.id);
    exerciseNameRef.current = spec.id;
    resetSessionCounters();
    eventManagerRef.current.resetSession(spec.id, languageRef.current);
    setRecommendedView(spec.recommendedView);
    const compat = getCameraViewCompatibility(spec.id, cameraViewModeRef.current);
    setViewCompatibility(compat);
    const localizedGuide = getLocalizedViewGuidance(spec.recommendedView, spec.viewGuidance, languageRef.current);
    setViewGuidance(localizedGuide);
    setInstruction(localizedGuide);
    if (cameraStateRef.current === 'EXERCISE_ACTIVE') {
      updateCameraState('CHECKING_POSITION');
      setCameraPositionStatus('NO_PERSON');
    }
    voiceCoach.clearWarningOnCorrect();
    if (hadActivity && prevExercise !== spec.id) {
      voiceCoach.speakExerciseEnd(prevExercise, languageRef.current);
    }
    voiceCoach.speakWorkoutStart(spec.id, languageRef.current);
  };

  const handleChangeCameraViewMode = (nextMode) => {
    voiceCoach.unlockFromGesture();
    setCameraViewMode(nextMode);
    cameraViewModeRef.current = nextMode;
    poseStateRef.current = {};
    stableFramesRef.current = 0;
    const compat = getCameraViewCompatibility(exerciseNameRef.current, nextMode);
    setViewCompatibility(compat);
    if (cameraStateRef.current === 'EXERCISE_ACTIVE') {
      updateCameraState('CHECKING_POSITION');
    }
  };

  const handleStartRestTimer = (seconds = 30) => {
    voiceCoach.unlockFromGesture();
    if (restTimerRef.current) {
      clearInterval(restTimerRef.current);
      restTimerRef.current = null;
    }
    if (restSecondsLeft > 0) {
      setRestSecondsLeft(0);
      return;
    }
    setRestSecondsLeft(seconds);
    voiceCoach.speakRestStart(seconds, languageRef.current);
    restTimerRef.current = setInterval(() => {
      setRestSecondsLeft((prev) => {
        const next = prev - 1;
        if (next === 10) {
          voiceCoach.speakRest10s(languageRef.current);
        } else if (next <= 0) {
          clearInterval(restTimerRef.current);
          restTimerRef.current = null;
          voiceCoach.speakRestComplete(languageRef.current);
          return 0;
        }
        return next;
      });
    }, 1000);
  };

  const handleCalibrateStart = () => {
    voiceCoach.unlockFromGesture();
    const currentAngle = mainAngleRef.current;
    if (currentAngle > 0) {
      calibrationRef.current = { startAngle: currentAngle };
      setIsCalibrated(true);
      poseStateRef.current = {};
    }
  };

  const startCameraPipeline = async () => {
    const sessionId = ++cameraSessionIdRef.current;
    voiceCoach.initAudio();
    lastHudSyncMsRef.current = 0;
    fpsCounterRef.current.lastWindowMs = performance.now();
    setConfidence(0);
    setHasPose(false);
    setLandmarkCount(0);
    updateCameraState('CAMERA_STARTING');
    setStatusLabel(t('camera_starting'));
    setInstruction(t('camera_starting'));
    setCameraError('');

    // Pre-warm MediaPipe WASM and Lite Pose model in parallel with webcam startup
    if (!poseEngineRef.current) {
      initMediaPipePose(false);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (sessionId !== cameraSessionIdRef.current || !videoRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const videoEl = videoRef.current;
      let metadataStarted = false;
      const beginVideoTracking = async () => {
        if (metadataStarted || sessionId !== cameraSessionIdRef.current || !videoRef.current) return;
        metadataStarted = true;
        try {
          await videoEl.play();
        } catch (playErr) {
          console.warn('Video autoplay warning:', playErr);
        }
        if (sessionId !== cameraSessionIdRef.current) return;
        updateCameraState('DETECTING_PERSON');
        setStatusLabel(tLive('detecting_person'));
        setInstruction(tLive('please_stand_in_frame'));
        if (poseInitPromiseRef.current) {
          try {
            await poseInitPromiseRef.current;
          } catch (_) {}
        }
        if (sessionId !== cameraSessionIdRef.current) return;
        initMediaPipePose(true);
      };

      videoEl.srcObject = stream;
      videoEl.onloadedmetadata = beginVideoTracking;
      if (videoEl.readyState >= 1) {
        beginVideoTracking();
      }
    } catch (err) {
      if (sessionId !== cameraSessionIdRef.current) return;
      console.error('Camera Access Error:', err);
      updateCameraState('CAMERA_OFF');
      setCameraError(tLive('camera_permission_required'));
    }
  };

  const initMediaPipePose = (startLoopImmediately = true) => {
    try {
      if (poseEngineRef.current) {
        poseEngineRef.current.onResults(onPoseResults);
        if (startLoopImmediately) {
          startSynchronizedFrameLoop();
        }
        return;
      }

      const PoseClass =
        mpPose?.Pose ||
        mpPose?.default?.Pose ||
        (typeof window !== 'undefined' ? window.Pose : null);
      if (!PoseClass) {
        setCameraError(tLive('camera_permission_required'));
        return;
      }

      const pose = new PoseClass({
        locateFile: (file) => `/mediapipe/pose/${file}`,
      });

      pose.setOptions({
        modelComplexity: 0,
        smoothLandmarks: false,
        enableSegmentation: false,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      modelComplexityRef.current = 0;

      pose.onResults(onPoseResults);
      poseEngineRef.current = pose;
      if (typeof pose.initialize === 'function') {
        poseInitPromiseRef.current = Promise.resolve(pose.initialize()).catch((err) => {
          console.warn('MediaPipe pre-initialization fallback:', err);
        });
      } else {
        poseInitPromiseRef.current = Promise.resolve();
      }
      if (startLoopImmediately) {
        startSynchronizedFrameLoop();
      }
    } catch (err) {
      console.error('Failed to initialize MediaPipe Pose landmarker', err);
      setCameraError(tLive('camera_permission_required'));
    }
  };

  const stopCameraPipeline = () => {
    cameraSessionIdRef.current += 1;
    poseInitPromiseRef.current = null;
    if (positionTimeoutRef.current) {
      clearTimeout(positionTimeoutRef.current);
      positionTimeoutRef.current = null;
    }
    const { type, id } = loopHandleRef.current;
    if (id !== null) {
      if (type === 'rvfc' && videoRef.current?.cancelVideoFrameCallback) {
        try {
          videoRef.current.cancelVideoFrameCallback(id);
        } catch (e) {}
      } else if (type === 'raf') {
        cancelAnimationFrame(id);
      }
      loopHandleRef.current = { type: null, id: null };
    }
    if (videoRef.current) {
      if (videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject;
        stream.getTracks().forEach((track) => track.stop());
        videoRef.current.srcObject = null;
      }
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
    }
    if (poseEngineRef.current) {
      try {
        poseEngineRef.current.close();
      } catch (e) {}
      poseEngineRef.current = null;
    }
    isProcessingFrameRef.current = false;
    lastVideoTimeRef.current = -1;
    skeletonRef.current?.clear();
    updateCameraState('CAMERA_OFF');
  };

  const startSynchronizedFrameLoop = () => {
    const video = videoRef.current;
    if (!video) return;

    const submitLatestFrame = (videoFrameTimeOverride = null) => {
      const activeVideo = videoRef.current;
      if (
        !activeVideo ||
        activeVideo.readyState < 2 ||
        !poseEngineRef.current ||
        isPausedRef.current ||
        cameraStateRef.current === 'WORKOUT_COMPLETED' ||
        showEndTaskModalRef.current
      ) {
        return;
      }

      if (inputModeRef.current === 'video' && (activeVideo.paused || activeVideo.ended)) {
        return;
      }

      const currentVideoTime =
        typeof videoFrameTimeOverride === 'number' ? videoFrameTimeOverride : activeVideo.currentTime;
      const isDuplicateVideoFrame =
        inputModeRef.current === 'video' && currentVideoTime === lastVideoTimeRef.current;
      if (isDuplicateVideoFrame) {
        return;
      }

      fpsCounterRef.current.cameraFrames += 1;

      if (isProcessingFrameRef.current) {
        // Skip stale intermediate frames while MediaPipe is busy so only the freshest frame runs
        fpsCounterRef.current.droppedFrames += 1;
        return;
      }

      isProcessingFrameRef.current = true;
      lastVideoTimeRef.current = currentVideoTime;
      frameCaptureStartRef.current = performance.now();

      Promise.resolve(poseEngineRef.current.send({ image: activeVideo }))
        .catch((e) => {
          console.warn('Frame processing error:', e);
        })
        .finally(() => {
          isProcessingFrameRef.current = false;
        });
    };

    if (typeof video.requestVideoFrameCallback === 'function') {
      const onVideoFrame = (_now, metadata) => {
        if (videoRef.current && cameraStateRef.current !== 'CAMERA_OFF') {
          // Schedule next camera frame immediately without waiting for MediaPipe inference to finish
          loopHandleRef.current = {
            type: 'rvfc',
            id: videoRef.current.requestVideoFrameCallback(onVideoFrame),
          };
        }
        submitLatestFrame(metadata?.mediaTime ?? null);
      };
      loopHandleRef.current = {
        type: 'rvfc',
        id: video.requestVideoFrameCallback(onVideoFrame),
      };
    } else {
      const onAnimationFrame = () => {
        if (cameraStateRef.current !== 'CAMERA_OFF') {
          loopHandleRef.current = {
            type: 'raf',
            id: requestAnimationFrame(onAnimationFrame),
          };
        }
        submitLatestFrame();
      };
      loopHandleRef.current = {
        type: 'raf',
        id: requestAnimationFrame(onAnimationFrame),
      };
    }
  };

  const onPoseResults = (results) => {
    const nowMs = performance.now();
    const frameLatency = Math.max(1, Math.round(nowMs - (frameCaptureStartRef.current || nowMs)));

    const fpsWin = fpsCounterRef.current;
    fpsWin.frames += 1;
    fpsWin.inferSumMs += frameLatency;
    fpsWin.inferSamples += 1;
    if (frameLatency >= 52) {
      fpsWin.slowStreak += 1;
    } else {
      fpsWin.slowStreak = 0;
    }

    // Automatically downshift MediaPipe complexity (1 -> 0) on constrained devices so live skeleton keeps up with motion
    if (
      inputModeRef.current === 'camera' &&
      modelComplexityRef.current === 1 &&
      fpsWin.slowStreak >= 10 &&
      poseEngineRef.current
    ) {
      try {
        poseEngineRef.current.setOptions({
          modelComplexity: 0,
          smoothLandmarks: false,
          enableSegmentation: false,
          minDetectionConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
        modelComplexityRef.current = 0;
        fpsWin.slowStreak = 0;
      } catch (_) {}
    }

    const elapsedWin = nowMs - fpsWin.lastWindowMs;
    let measuredFps = null;
    if (elapsedWin >= 500) {
      measuredFps = Math.round((fpsWin.frames * 1000) / elapsedWin);
      fpsWin.frames = 0;
      fpsWin.cameraFrames = 0;
      fpsWin.renderFrames = 0;
      fpsWin.inferSumMs = 0;
      fpsWin.inferSamples = 0;
      fpsWin.renderSumMs = 0;
      fpsWin.lastWindowMs = nowMs;
    }

    if (!results || !results.poseLandmarks || results.poseLandmarks.length < 29) {
      handleTemporaryOrFullTrackingLoss(frameLatency, measuredFps, 0, 0);
      return;
    }

    const { landmarks: smoothedLms, filterState } = smoothLandmarksAdaptive(
      results.poseLandmarks,
      landmarkFilterRef.current
    );
    landmarkFilterRef.current = filterState;

    const { landmarks: displayLms, filterState: nextDisplayFilter } = smoothLandmarksForDisplay(
      results.poseLandmarks,
      displayFilterRef.current
    );
    displayFilterRef.current = nextDisplayFilter;
    const visualLandmarks = displayLms || smoothedLms;

    const drawSyncedSkeleton = (opts) => {
      const renderMs = skeletonRef.current?.draw(visualLandmarks, opts) || 0;
      fpsCounterRef.current.renderFrames += 1;
      fpsCounterRef.current.renderSumMs += renderMs;
      return renderMs;
    };

    const realConfidence = calculateLandmarkConfidence(smoothedLms, exerciseNameRef.current);
    const isInSetupPhase = cameraStateRef.current !== 'EXERCISE_ACTIVE';
    if (realConfidence < (isInSetupPhase ? 20 : 45)) {
      handleTemporaryOrFullTrackingLoss(frameLatency, measuredFps, realConfidence, smoothedLms.length);
      return;
    }

    lostTrackingFramesRef.current = 0;
    const videoEl = videoRef.current;
    const videoW = videoEl?.videoWidth || 640;
    const videoH = videoEl?.videoHeight || 480;

    const viewOptions = {
      cameraView: cameraViewModeRef.current,
      detectView: cameraViewModeRef.current === 'auto',
    };

    // 1. Position, Camera Suitability & Exercise-Specific Landmark Readiness Verification
    const posCheck = checkPositionReadiness(smoothedLms, exerciseNameRef.current, viewOptions);

    if (!posCheck.isReady && cameraStateRef.current !== 'EXERCISE_ACTIVE') {
      stableFramesRef.current = 0;
      drawSyncedSkeleton({
        statusLevel: 'yellow',
        isFormCorrect: false,
        errorJoints: [],
        videoWidth: videoW,
        videoHeight: videoH,
      });

      updateCameraState('CHECKING_POSITION');
      if (nowMs - lastHudSyncMsRef.current >= 70 || measuredFps !== null) {
        lastHudSyncMsRef.current = nowMs;
        setHasPose(true);
        setLandmarkCount(smoothedLms.length);
        setConfidence(realConfidence);
        setLatencyMs(frameLatency);
        if (measuredFps !== null) setFps(measuredFps);
        setCameraPositionStatus('ADJUST_CAMERA');
        setRecommendedView(posCheck.recommendedView);
        if (posCheck.viewCompatibility) setViewCompatibility(posCheck.viewCompatibility);
        setViewGuidance(
          getLocalizedViewGuidance(posCheck.recommendedView, posCheck.viewGuidance, languageRef.current)
        );
        setStatusLabel(tLive('checking_position'));
        setStatusLevel('yellow');
        setWarning(tLive(posCheck.instruction));
        const instKey = posCheck.instruction === 'warn_front_view_required_side'
          ? 'warn_front_view_required_side_inst'
          : posCheck.instruction === 'warn_adjust_camera'
          ? 'warn_adjust_camera_inst'
          : posCheck.instruction;
        setInstruction(tLive(instKey));
        setErrorJoints([]);
        setIsFormCorrect(false);
      }

      if (posCheck.shouldSpeak) {
        const critEvent = eventManagerRef.current.emitFormWarning({
          exerciseName: exerciseNameRef.current,
          errorType: posCheck.instruction,
          instruction: tLive(posCheck.instruction),
          language: languageRef.current,
          critical: posCheck.instruction === 'warn_front_view_required_side',
        });
        const spoke = critEvent ? voiceCoach.handleWorkoutEvent(critEvent.event) : false;
        if (spoke || posCheck.instruction === 'warn_front_view_required_side') {
          voiceCoach.playAlertSound();
        }
        voiceEventRef.current = posCheck.instruction;
        if (inputModeRef.current === 'video' && validationTrackerRef.current && spoke) {
          recordValidationFrame(validationTrackerRef.current, { detected: true, confidence: realConfidence }, {
            text: tLive(posCheck.instruction),
            lang: languageRef.current,
            type: 'position',
          });
        }
      }
      return;
    }

    stableFramesRef.current += 1;

    const minStableFrames = inputModeRef.current === 'video' ? 2 : 4;
    if (
      stableFramesRef.current < minStableFrames &&
      cameraStateRef.current !== 'EXERCISE_ACTIVE' &&
      cameraStateRef.current !== 'POSITION_READY'
    ) {
      drawSyncedSkeleton({
        statusLevel: 'yellow',
        isFormCorrect: true,
        errorJoints: [],
        videoWidth: videoW,
        videoHeight: videoH,
      });
      updateCameraState('CHECKING_POSITION');
      setHasPose(true);
      setLandmarkCount(smoothedLms.length);
      setConfidence(realConfidence);
      setCameraPositionStatus('READY');
      setStatusLevel('yellow');
      setStatusLabel(tLive('verifying_stability'));
      setInstruction(tLive('verifying_stability'));
      setWarning(null);
      return;
    }

    // 2. Transition to POSITION_READY -> EXERCISE_ACTIVE
    if (cameraStateRef.current === 'CHECKING_POSITION' || cameraStateRef.current === 'DETECTING_PERSON') {
      drawSyncedSkeleton({
        statusLevel: 'green',
        isFormCorrect: true,
        errorJoints: [],
        videoWidth: videoW,
        videoHeight: videoH,
      });
      updateCameraState('POSITION_READY');
      setCameraPositionStatus('READY');
      setStatusLevel('green');
      setStatusLabel(tLive('position_ready'));
      setInstruction(tLive('position_ready'));
      setWarning(null);
      voiceCoach.speakPositionReady(languageRef.current);
      voiceEventRef.current = 'POSITION_READY';

      if (positionTimeoutRef.current) clearTimeout(positionTimeoutRef.current);
      const settleMs = inputModeRef.current === 'video' ? 50 : 250;
      positionTimeoutRef.current = setTimeout(() => {
        if (cameraStateRef.current === 'POSITION_READY') {
          updateCameraState('EXERCISE_ACTIVE');
          setStatusLabel(tLive('exercise_active'));
        }
      }, settleMs);
    }

    if (cameraStateRef.current !== 'EXERCISE_ACTIVE') {
      drawSyncedSkeleton({
        statusLevel: 'green',
        isFormCorrect: true,
        errorJoints: [],
        videoWidth: videoW,
        videoHeight: videoH,
      });
      setHasPose(true);
      setLandmarkCount(smoothedLms.length);
      setConfidence(realConfidence);
      setLatencyMs(frameLatency);
      if (measuredFps !== null) setFps(measuredFps);
      return;
    }

    // 3. EXERCISE ACTIVE - Universal Exercise Engine
    const analysis = analyzePose(smoothedLms, exerciseNameRef.current, poseStateRef.current, {
      calibration: calibrationRef.current,
      nowMs,
      ...viewOptions,
    });
    poseStateRef.current = analysis.newState;

    const warnMsg = analysis.warning ? tLive(analysis.warning) : null;
    const instMsg = analysis.instruction ? tLive(analysis.instruction) : warnMsg || tLive('correct_form_msg');
    const latchNowMs = Date.now();

    if (analysis.repCompleted) {
      if (analysis.repOutcome === 'CORRECT' || analysis.repValid) {
        stickyFeedbackRef.current = {
          untilMs: 0,
          warning: null,
          instruction: null,
          statusLevel: 'green',
          statusLabel: '',
          errorJoints: [],
          formScore: analysis.formScore,
        };
      } else {
        stickyFeedbackRef.current = {
          untilMs: latchNowMs + 2400,
          warning: warnMsg || tLive(analysis.repOutcome === 'INCOMPLETE' ? 'warn_full_rom' : 'wrong_posture'),
          instruction: instMsg || warnMsg || tLive('wrong_posture'),
          statusLevel: 'red',
          statusLabel: tLive('incorrect_form'),
          errorJoints: analysis.errorJoints || [],
          formScore: Math.min(analysis.formScore || 65, 68),
        };
      }
    } else if (analysis.statusLevel === 'red' && warnMsg) {
      stickyFeedbackRef.current = {
        untilMs: latchNowMs + 950,
        warning: warnMsg,
        instruction: instMsg,
        statusLevel: 'red',
        statusLabel: tLive('incorrect_form'),
        errorJoints: analysis.errorJoints || [],
        formScore: analysis.formScore,
      };
    }

    const useSticky = !analysis.repCompleted && latchNowMs < stickyFeedbackRef.current.untilMs && analysis.isFormCorrect;
    const effectiveStatusLevel = useSticky ? stickyFeedbackRef.current.statusLevel : analysis.statusLevel;
    const effectiveIsFormCorrect = useSticky ? false : analysis.isFormCorrect;
    const effectiveErrorJoints = useSticky ? stickyFeedbackRef.current.errorJoints : (analysis.errorJoints || []);

    drawSyncedSkeleton({
      statusLevel: effectiveStatusLevel,
      isFormCorrect: effectiveIsFormCorrect,
      errorJoints: effectiveErrorJoints,
      videoWidth: videoW,
      videoHeight: videoH,
    });

    mainAngleRef.current = analysis.mainAngle || 0;
    hipAngleRef.current = analysis.angles?.hip || 0;
    movementStateRef.current = analysis.phase || 'START_POSITION';
    formErrorRef.current = analysis.form?.errors?.[0] || 'NONE';

    if (analysis.detected && analysis.cameraPositionStatus === 'READY') {
      formScoreAggRef.current.sum += analysis.formScore;
      formScoreAggRef.current.count += 1;
    }

    // Record only during active workout execution (avoids unnecessary footage outside workout)
    if (cameraStateRef.current === 'EXERCISE_ACTIVE' && !isPausedRef.current) {
      repRecorderRef.current.recordFrame({
        videoEl: videoRef.current,
        nowMs,
        landmarks: smoothedLms,
        analysis,
      });
    }

    let voiceEventForReport = null;

    if (analysis.repCompleted) {
      repRecorderRef.current.onRepEvent({
        nowMs,
        exerciseName: exerciseNameRef.current,
        analysis,
      });
      const committed = eventManagerRef.current.commitRepetition(analysis, {
        language: languageRef.current,
        warningMsg: warnMsg || '',
        instructionMsg: instMsg || '',
        targetReps: targetRepsRef.current,
        frameTimestampMs: nowMs,
      });

      if (committed) {
        const spoke = applyCommittedRepEvent(committed, analysis);
        if (committed.event.status === 'CORRECT') {
          if (spoke) {
            voiceEventForReport = {
              text: voiceCoach.getRepNumberText(committed.event.repNumber, languageRef.current),
              lang: languageRef.current,
              type: 'valid_rep',
            };
          }
        } else {
          voiceEventForReport = {
            text: committed.event.instruction,
            lang: languageRef.current,
            type: committed.event.status === 'INCOMPLETE' ? 'incomplete_rep' : 'invalid_rep',
          };
        }
      }
    } else if (!analysis.isFormCorrect && analysis.warning) {
      const warnEvent = eventManagerRef.current.emitFormWarning({
        exerciseName: exerciseNameRef.current,
        errorType: analysis.warning,
        instruction: warnMsg || instMsg,
        language: languageRef.current,
      });
      const spoke = warnEvent ? voiceCoach.handleWorkoutEvent(warnEvent.event) : false;
      const nowWall = Date.now();
      if (
        analysis.statusLevel === 'red' &&
        (spoke ||
          (analysis.warning !== lastAlertFaultKeyRef.current && nowWall - lastAlertBeepMsRef.current > 2000) ||
          nowWall - lastAlertBeepMsRef.current > 3500)
      ) {
        lastAlertBeepMsRef.current = nowWall;
        lastAlertFaultKeyRef.current = analysis.warning;
        voiceCoach.playAlertSound();
      }
      voiceEventRef.current = `WARN: ${analysis.warning}`;
      if (spoke) {
        voiceEventForReport = {
          text: warnMsg || instMsg,
          lang: languageRef.current,
          type: 'form_warning',
        };
      }
    } else if (analysis.isFormCorrect && !analysis.warning && !useSticky) {
      lastAlertFaultKeyRef.current = '';
      voiceCoach.clearWarningOnCorrect();
    }

    if (inputModeRef.current === 'video' && validationTrackerRef.current) {
      recordValidationFrame(validationTrackerRef.current, analysis, voiceEventForReport);
    }

    const shouldSyncHud =
      analysis.repCompleted ||
      nowMs - lastHudSyncMsRef.current >= 70 ||
      measuredFps !== null;

    if (shouldSyncHud) {
      lastHudSyncMsRef.current = nowMs;
      setHasPose(true);
      setLandmarkCount(smoothedLms.length);
      setConfidence(realConfidence);
      setLatencyMs(frameLatency);
      if (measuredFps !== null) setFps(measuredFps);
      setCameraPositionStatus(analysis.cameraPositionStatus || 'READY');
      setRecommendedView(analysis.recommendedView || recommendedView);
      if (analysis.viewCompatibility) setViewCompatibility(analysis.viewCompatibility);
      setViewGuidance(
        getLocalizedViewGuidance(
          analysis.recommendedView || recommendedView,
          analysis.viewGuidance || viewGuidance,
          languageRef.current
        )
      );
      setFormScore(useSticky ? stickyFeedbackRef.current.formScore : analysis.formScore);
      setStatusLabel(
        useSticky
          ? stickyFeedbackRef.current.statusLabel
          : (tLive(analysis.statusLabel) || tLive('exercise_active'))
      );
      setStatusLevel(effectiveStatusLevel || 'green');
      lastWarnKeyRef.current = useSticky ? lastWarnKeyRef.current : (analysis.warning || null);
      lastInstKeyRef.current = useSticky ? lastInstKeyRef.current : (analysis.instruction || 'correct_form_msg');
      setWarning(useSticky ? stickyFeedbackRef.current.warning : warnMsg);
      setInstruction(useSticky ? stickyFeedbackRef.current.instruction : instMsg);
      setErrorJoints(effectiveErrorJoints);
      setIsFormCorrect(effectiveIsFormCorrect);
      setDebugAngles(analysis.angles || { main: 0, elbow: 0, knee: 0, hip: 0, shoulder: 0, trunkLean: 0 });
      setLandmarkStatus(analysis.landmarkStatus || {});
      setAudioTelemetry(voiceCoach.getAudioTelemetry(languageRef.current));
      if (analysis.repCompleted && analysis.repDecisionReason) {
        const localizedReason = analysis.repValid
          ? analysis.repDecisionReason
          : `${analysis.repOutcome || 'INCORRECT'}: ${warnMsg || instMsg || analysis.warning || 'Form fault'}`;
        setRepDecisionLog((prev) => [
          {
            id: Date.now() + Math.random(),
            valid: Boolean(analysis.repValid),
            text: localizedReason,
          },
          ...prev.slice(0, 7),
        ]);
      }
    }
  };

  const applyCommittedRepEvent = (committed, analysis) => {
    const { event, snapshot, encouragementEvent } = committed;

    // 1. Synchronously commit visual counters from the single authoritative snapshot
    repsRef.current = snapshot.correctReps;
    incorrectRepsRef.current = snapshot.incorrectReps;
    incompleteRepsRef.current = snapshot.incompleteReps;
    setReps(snapshot.correctReps);
    setIncorrectReps(snapshot.incorrectReps);
    setIncompleteReps(snapshot.incompleteReps);

    // 2. Append structured history entry linked to unique eventId
    repHistoryRef.current.push({
      event_id: event.eventId,
      rep_number: repHistoryRef.current.length + 1,
      exercise: event.exerciseName,
      outcome: event.status === 'CORRECT' ? 'VALID' : event.status,
      form_score: analysis.formScore,
      errors: event.status === 'CORRECT' ? [] : (analysis.repErrors || [event.errorType]),
      duration_ms: analysis.repDurationMs || 0,
      timestamp: event.timestamp,
    });

    // 3. Synchronously route the exact same event to the priority voice manager
    let spoke = false;
    if (event.status === 'CORRECT') {
      voiceCoach.clearWarningOnCorrect();
      spoke = voiceCoach.handleWorkoutEvent(event);
      if (encouragementEvent) {
        voiceCoach.handleWorkoutEvent(encouragementEvent);
      }
      voiceEventRef.current = `CORRECT_REP#${event.repNumber} (${event.eventId})`;

      if (inputModeRef.current === 'camera' && snapshot.correctReps >= targetRepsRef.current) {
        const avgScore =
          formScoreAggRef.current.count > 0
            ? Math.round(formScoreAggRef.current.sum / formScoreAggRef.current.count)
            : analysis.formScore;
        handleWorkoutComplete(snapshot.correctReps, snapshot.incorrectReps, avgScore);
      }
    } else {
      voiceCoach.playAlertSound();
      spoke = voiceCoach.handleWorkoutEvent(event);
      voiceEventRef.current = `${event.status}_REP#${event.repNumber}: ${event.errorType}`;
    }

    return spoke;
  };

  const handleTemporaryOrFullTrackingLoss = (
    frameLatency,
    measuredFps,
    detectedConfidence = 0,
    detectedLandmarkCount = 0
  ) => {
    lostTrackingFramesRef.current += 1;
    const hasPartialPose = detectedLandmarkCount >= 29 && detectedConfidence > 0;
    // Allow brief 1-5 frame temporary occlusion without destroying in-progress rep state
    if (lostTrackingFramesRef.current <= 5) {
      if (cameraStateRef.current !== 'EXERCISE_ACTIVE' || hasPartialPose) {
        setHasPose(hasPartialPose);
        setLandmarkCount(detectedLandmarkCount);
        setConfidence(detectedConfidence);
        setLatencyMs(frameLatency);
        if (measuredFps !== null) setFps(measuredFps);
      }
      if (inputModeRef.current === 'video' && validationTrackerRef.current) {
        recordValidationFrame(validationTrackerRef.current, { detected: false, confidence: detectedConfidence });
      }
      return;
    }

    // Extended grace window (frames 6..18): pause live tracking gracefully and clear stale skeleton,
    // while preserving in-progress poseStateRef so brief occlusions don't lose active rep progress.
    if (lostTrackingFramesRef.current <= 18 && cameraStateRef.current === 'EXERCISE_ACTIVE') {
      skeletonRef.current?.clear();
      if (poseStateRef.current) {
        poseStateRef.current = {
          ...poseStateRef.current,
          lastTickMs: performance.now(),
          concentricStallStartMs: 0,
          eccentricStallStartMs: 0,
        };
      }
      setHasPose(hasPartialPose);
      setLandmarkCount(detectedLandmarkCount);
      setConfidence(detectedConfidence);
      setLatencyMs(frameLatency);
      if (measuredFps !== null) setFps(measuredFps);
      setCameraPositionStatus(hasPartialPose ? 'ADJUST_CAMERA' : 'NO_PERSON');
      setStatusLabel(tLive(hasPartialPose ? 'checking_position' : 'position_lost'));
      setInstruction(tLive(hasPartialPose ? 'warn_adjust_camera_inst' : 'please_stand_in_frame'));
      if (inputModeRef.current === 'video' && validationTrackerRef.current) {
        recordValidationFrame(validationTrackerRef.current, { detected: false, confidence: detectedConfidence });
      }
      return;
    }

    if (lostTrackingFramesRef.current === 19 && cameraStateRef.current === 'EXERCISE_ACTIVE') {
      repRecorderRef.current.onRepEvent({
        nowMs: performance.now(),
        exerciseName: exerciseNameRef.current,
        analysis: null,
        interrupted: true,
      });
    }

    skeletonRef.current?.clear();
    landmarkFilterRef.current = { prev: null, missingCounts: {} };
    displayFilterRef.current = { prev: null, missingCounts: {} };
    poseStateRef.current = {};
    stableFramesRef.current = 0;

    setHasPose(hasPartialPose);
    setLandmarkCount(detectedLandmarkCount);
    setConfidence(detectedConfidence);
    setLatencyMs(frameLatency);
    if (measuredFps !== null) setFps(measuredFps);
    setCameraPositionStatus(hasPartialPose ? 'ADJUST_CAMERA' : 'NO_PERSON');
    setIsFormCorrect(false);
    setStatusLevel('yellow');
    setErrorJoints([]);

    if (cameraStateRef.current !== 'PAUSED' && cameraStateRef.current !== 'WORKOUT_COMPLETED') {
      if (hasPartialPose) {
        updateCameraState('CHECKING_POSITION');
        setStatusLabel(tLive('checking_position'));
        setInstruction(tLive('warn_adjust_camera_inst'));
        setWarning(tLive('warn_adjust_camera'));
      } else {
        updateCameraState('DETECTING_PERSON');
        setStatusLabel(tLive('person_not_detected'));
        setInstruction(tLive('please_stand_in_frame'));
        setWarning(tLive('person_not_detected'));
        if (Date.now() - lastNoPersonSpeechRef.current > 6000) {
          lastNoPersonSpeechRef.current = Date.now();
          voiceCoach.speak(tLive('please_stand_in_frame'), false, languageRef.current, false);
        }
      }
    }
  };

  const handleWorkoutComplete = async (totalCorrectReps, totalIncorrectReps, finalFormScore) => {
    if (cameraStateRef.current === 'WORKOUT_COMPLETED') return;
    if (restTimerRef.current) {
      clearInterval(restTimerRef.current);
      restTimerRef.current = null;
    }
    updateCameraState('WORKOUT_COMPLETED');
    setStatusLabel(tLive('workout_completed'));
    voiceCoach.speakWorkoutComplete(languageRef.current);

    const elapsedSec = Math.max(10, Math.round((Date.now() - workoutStartMsRef.current) / 1000));
    const avgScore =
      formScoreAggRef.current.count > 0
        ? Math.round(formScoreAggRef.current.sum / formScoreAggRef.current.count)
        : finalFormScore;

    // Video validation mode is for testing only — never log fake sessions into user's history
    if (inputModeRef.current === 'video') {
      return;
    }

    const estCalories = estimateSessionCalories(
      exerciseNameRef.current,
      elapsedSec,
      totalCorrectReps,
      user?.weight
    );

    const faultCounts = {};
    (repHistoryRef.current || []).forEach((r) => {
      if (r.error_type && r.error_type !== 'correct_form') {
        faultCounts[r.error_type] = (faultCounts[r.error_type] || 0) + 1;
      }
      (r.errors || []).forEach((e) => {
        if (e && e !== 'correct_form') faultCounts[e] = (faultCounts[e] || 0) + 1;
      });
    });
    const topFaults = Object.entries(faultCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k, count]) => ({ key: k, count, label: tLive(k) }));

    let loggedWorkoutId = null;
    try {
      const logRes = await axios.post('/api/workouts/log', {
        workout_name: `${exerciseNameRef.current} Session`,
        goal: user?.fitness_goal || 'AI Camera Workout',
        duration_seconds: elapsedSec,
        total_reps: totalCorrectReps,
        invalid_reps: totalIncorrectReps,
        incomplete_reps: incompleteRepsRef.current,
        avg_form_score: avgScore,
        calories_burned: estCalories,
        rep_history: repHistoryRef.current,
      });
      loggedWorkoutId = logRes.data?.id || null;
      if (loggedWorkoutId) setCompletedWorkoutId(loggedWorkoutId);

      if (loggedWorkoutId) {
        const clips = await repRecorderRef.current.flushAll(performance.now());
        for (const clip of clips) {
          const formData = new FormData();
          const { videoBlob, videoReadyPromise, ...meta } = clip;
          formData.append('metadata_json', JSON.stringify(meta));
          if (videoBlob) {
            formData.append('video', videoBlob, `rep_${clip.rep_number}.webm`);
          }
          await axios.post(`/api/rep-replay/sessions/${loggedWorkoutId}/reps`, formData);
        }
      }
    } catch (err) {
      console.error('Failed to log workout completion', err);
    }

    const suggestions = [];
    if (avgScore >= 88 && totalIncorrectReps === 0) {
      suggestions.push('Excellent control and alignment! Consider adding +2 reps or 1 extra set next session.');
    } else {
      if (incompleteRepsRef.current > 0) {
        suggestions.push('Slow down at the bottom of each repetition and complete full range of motion.');
      }
      if (totalIncorrectReps > 0) {
        suggestions.push('Focus on keeping your core braced and chest lifted before increasing rep speed.');
      }
      if (topFaults[0]) {
        suggestions.push(`Primary cue to review: ${topFaults[0].label}.`);
      }
    }

    setSessionReport({
      workoutId: loggedWorkoutId,
      exerciseName: exerciseNameRef.current,
      durationSec: elapsedSec,
      sets: targetSets,
      validReps: totalCorrectReps,
      invalidReps: totalIncorrectReps,
      incompleteReps: incompleteRepsRef.current,
      avgFormScore: avgScore,
      caloriesBurned: estCalories,
      topFaults,
      suggestions,
    });
  };

  const handleConfirmEndTask = () => {
    setShowEndTaskModal(false);
    handleWorkoutComplete(repsRef.current, incorrectRepsRef.current, formScore);
  };

  const togglePause = () => {
    voiceCoach.unlockFromGesture();
    setIsPaused((prev) => {
      const next = !prev;
      if (next) {
        updateCameraState('PAUSED');
        setStatusLabel(tLive('workout_paused'));
        voiceCoach.speakWorkoutPause(languageRef.current);
        if (inputModeRef.current === 'video' && videoRef.current) {
          videoRef.current.pause();
        }
      } else {
        updateCameraState('EXERCISE_ACTIVE');
        if (poseStateRef.current) {
          poseStateRef.current = {
            ...poseStateRef.current,
            lastTickMs: typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now(),
            concentricStallStartMs: 0,
            eccentricStallStartMs: 0,
          };
        }
        setStatusLabel(tLive('exercise_active'));
        voiceCoach.speakWorkoutResume(languageRef.current);
        if (inputModeRef.current === 'video' && videoRef.current) {
          videoRef.current.play();
        }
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
    voiceCoach.unlockFromGesture();
    setIsVoiceOn((prev) => {
      const next = !prev;
      voiceCoach.toggleVoice(next);
      return next;
    });
  };

  // === Recorded Video Validation Workflow Handlers ===
  const handleToggleInputMode = () => {
    voiceCoach.unlockFromGesture();
    if (inputMode === 'camera') {
      stopCameraPipeline();
      resetSessionCounters();
      setInputMode('video');
      inputModeRef.current = 'video';
      setVideoReport(null);
      setIsRunningVideoTest(false);
    } else {
      stopCameraPipeline();
      resetSessionCounters();
      setInputMode('camera');
      inputModeRef.current = 'camera';
      setVideoReport(null);
      setIsRunningVideoTest(false);
      startCameraPipeline();
    }
  };

  const handleVideoFileSelected = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    voiceCoach.unlockFromGesture();
    if (videoObjectUrlRef.current) {
      URL.revokeObjectURL(videoObjectUrlRef.current);
    }
    const url = URL.createObjectURL(file);
    videoObjectUrlRef.current = url;
    setVideoFileName(file.name);
    setVideoReport(null);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
      videoRef.current.src = url;
      videoRef.current.load();
    }
  };

  const handleRunVideoValidation = () => {
    if (!videoRef.current || !videoFileName) return;
    voiceCoach.unlockFromGesture();
    resetSessionCounters();
    setVideoReport(null);
    setIsRunningVideoTest(true);
    setIsPaused(false);
    isPausedRef.current = false;

    validationTrackerRef.current = createValidationTracker(
      exerciseNameRef.current,
      cameraViewModeRef.current,
      expectedVideoReps,
      expectedVideoFault
    );

    const videoEl = videoRef.current;
    videoEl.currentTime = 0;
    lastVideoTimeRef.current = -1;
    updateCameraState('DETECTING_PERSON');
    setStatusLabel(tLive('detecting_person'));

    videoEl.onended = () => {
      setIsRunningVideoTest(false);
      if (validationTrackerRef.current) {
        const finalReport = finalizeValidationReport(validationTrackerRef.current);
        setVideoReport(finalReport);
      }
      const { type, id } = loopHandleRef.current;
      if (id !== null) {
        if (type === 'rvfc' && videoEl.cancelVideoFrameCallback) {
          try {
            videoEl.cancelVideoFrameCallback(id);
          } catch (e) {}
        } else if (type === 'raf') {
          cancelAnimationFrame(id);
        }
        loopHandleRef.current = { type: null, id: null };
      }
    };

    if (!poseEngineRef.current) {
      initMediaPipePose();
    } else {
      startSynchronizedFrameLoop();
    }
    videoEl.play().catch((err) => console.warn('Video play error:', err));
  };

  const downloadValidationReport = (format = 'md') => {
    if (!videoReport) return;
    const content =
      format === 'json' ? JSON.stringify(videoReport, null, 2) : formatValidationMarkdown(videoReport);
    const blob = new Blob([content], { type: format === 'json' ? 'application/json' : 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fittrack-validation-${exerciseNameRef.current.toLowerCase().replace(/\s+/g, '-')}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      ref={containerRef}
      data-testid="ai-camera-skeleton-view"
      className="ft-force-dark relative w-full h-[calc(100dvh-82px)] sm:h-[calc(100vh-88px)] min-h-[520px] bg-slate-950 rounded-2xl sm:rounded-3xl overflow-hidden border border-slate-800 shadow-2xl"
    >
      <div className="relative w-full h-full overflow-hidden bg-slate-950">
        <video
          ref={videoRef}
          playsInline
          muted
          data-testid="ai-camera-video"
          className={`w-full h-full object-cover ${inputMode === 'camera' ? 'transform -scale-x-100' : ''}`}
        />

        <SkeletonOverlay
          ref={skeletonRef}
          isFormCorrect={isFormCorrect}
          statusLevel={statusLevel}
          errorJoints={errorJoints}
          mirrored={inputMode === 'camera'}
        />
      </div>

      {/* Developer Debugging Panel (Task 5) */}
      {showDebug && (inputMode !== 'video' || isRunningVideoTest) && (
        <div className="hidden sm:block sm:top-36 md:top-32 left-4 z-30 absolute bg-slate-950/92 backdrop-blur-md border border-cyan-500/40 rounded-2xl p-3 text-[10px] font-mono text-cyan-300 shadow-2xl space-y-1.5 w-[290px] max-h-[54vh] overflow-y-auto pointer-events-auto">
          <div className="flex items-center justify-between border-b border-cyan-500/20 pb-1">
            <span className="font-extrabold text-cyan-400">DEVELOPER DEBUG PANEL</span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  const res = voiceCoach.testAudioAndVoice(languageRef.current);
                  setAudioTelemetry(voiceCoach.getAudioTelemetry(languageRef.current));
                  voiceEventRef.current = `TEST(sound=${res.soundOk},voice=${res.voiceOk})`;
                }}
                className="px-1.5 py-0.5 rounded bg-cyan-600/30 hover:bg-cyan-500/40 border border-cyan-400/40 text-[9px] font-bold text-cyan-200"
                title="Test alert beep and voice warning"
              >
                Test Audio
              </button>
              <span className={`w-2 h-2 rounded-full ${hasPose ? 'bg-emerald-400' : 'bg-rose-500'}`} />
            </div>
          </div>

          <div>
            EXERCISE: <span className="text-white font-bold">{exerciseName}</span> ({cameraViewMode.toUpperCase()})
          </div>
          <div>
            POSE: <span className={hasPose ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>{hasPose ? 'LOCKED' : 'LOST'}</span> ({landmarkCount}/33 pts • {confidence}%)
          </div>
          <div>
            FPS / LATENCY: <span className="text-white font-bold">{fps} FPS</span> / <span className="text-cyan-200 font-bold">{latencyMs} ms</span>
          </div>

          <div className="pt-1 border-t border-slate-800">
            <div className="text-slate-400 font-bold mb-0.5">LANDMARK VISIBILITY</div>
            <div className="grid grid-cols-3 gap-x-2 gap-y-0.5 text-[9px]">
              {['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'].map((j) => {
                const st = landmarkStatus[j];
                return (
                  <div key={j} className={st?.fresh ? 'text-emerald-300' : 'text-amber-300'}>
                    {j.slice(0, 3).toUpperCase()}: {st?.vis ?? 0}%
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-1 border-t border-slate-800">
            <div className="text-slate-400 font-bold mb-0.5">JOINT ANGLES</div>
            <div className="grid grid-cols-3 gap-x-2 gap-y-0.5 text-[9px] text-cyan-200">
              <div>MAIN: {debugAngles.main ?? mainAngleRef.current}°</div>
              <div>ELB: {debugAngles.elbow ?? 0}°</div>
              <div>KNEE: {debugAngles.knee ?? 0}°</div>
              <div>HIP: {debugAngles.hip ?? hipAngleRef.current}°</div>
              <div>SHLD: {debugAngles.shoulder ?? 0}°</div>
              <div>LEAN: {debugAngles.trunkLean ?? 0}°</div>
            </div>
          </div>

          <div className="pt-1 border-t border-slate-800 space-y-0.5">
            <div>
              REP STATE: <span className="text-purple-300 font-bold">{movementStateRef.current}</span>
            </div>
            <div>
              FORM: <span className={isFormCorrect ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>{isFormCorrect ? 'CORRECT' : 'INCORRECT'}</span> ({formScore}%)
            </div>
            <div className="truncate">
              ERROR KEY: <span className="text-rose-300 font-bold">{formErrorRef.current}</span>
            </div>
            <div className="truncate text-slate-300">
              FEEDBACK: {warning || instruction}
            </div>
            <div>
              REPS: <span className="text-emerald-400 font-extrabold">{reps}</span> valid |{' '}
              <span className="text-rose-400 font-extrabold">{incorrectReps}</span> invalid |{' '}
              <span className="text-amber-300 font-extrabold">{incompleteReps}</span> partial
            </div>
          </div>

          <div className="pt-1 border-t border-slate-800 space-y-0.5 text-[9px]">
            <div className="truncate">
              VOICE ({language.toUpperCase()}): <span className="text-white font-bold">{audioTelemetry.lastVoiceStatus}</span>
              {audioTelemetry.lastSpokenText ? ` — "${audioTelemetry.lastSpokenText}"` : ''}
            </div>
            <div>
              SOUND ALERT: <span className="text-white font-bold">{audioTelemetry.lastSoundStatus}</span> (Ctx: {audioTelemetry.audioCtxState})
            </div>
          </div>

          <div className="pt-1 border-t border-slate-800">
            <div className="text-slate-400 font-bold mb-0.5">REP ACCEPT / REJECT LOG</div>
            {repDecisionLog.length === 0 ? (
              <div className="text-[9px] text-slate-500">No completed reps yet.</div>
            ) : (
              <div className="space-y-0.5 max-h-24 overflow-y-auto">
                {repDecisionLog.map((entry) => (
                  <div
                    key={entry.id}
                    className={`text-[9px] truncate ${entry.valid ? 'text-emerald-300' : 'text-rose-300'}`}
                    title={entry.text}
                  >
                    {entry.text}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Recorded Video Validation Control Overlay */}
      {inputMode === 'video' && !isRunningVideoTest && (
        <div className="absolute inset-0 z-30 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-xl w-full bg-slate-900 border border-slate-700 rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-white">Real-Video Validation Runner</h3>
              <button
                onClick={handleToggleInputMode}
                className="text-xs font-bold text-cyan-400 hover:text-cyan-300"
              >
                Back to Live Camera
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Load a real workout recording (.mp4 / .webm / .mov) to run it frame-by-frame through MediaPipe Pose,
              state-machine rep counting, form detection, and voice alerts.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-300 font-semibold">Exercise</span>
                <select
                  value={exerciseName}
                  onChange={(e) => handleSelectExercise(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  {routineExercises.map((ex) => (
                    <option key={ex} value={ex}>
                      {ex}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-300 font-semibold">Camera Angle Mode</span>
                <select
                  value={cameraViewMode}
                  onChange={(e) => handleChangeCameraViewMode(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  <option value="front">Front View</option>
                  <option value="side">Side / 45° View</option>
                  <option value="auto">Auto Detect</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-300 font-semibold">Expected Reps (Optional)</span>
                <input
                  type="number"
                  min="0"
                  value={expectedVideoReps}
                  onChange={(e) => setExpectedVideoReps(e.target.value)}
                  placeholder="e.g. 5"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-300 font-semibold">Expected Fault (Optional)</span>
                <input
                  type="text"
                  value={expectedVideoFault}
                  onChange={(e) => setExpectedVideoFault(e.target.value)}
                  placeholder="e.g. knee valgus / torso swing"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-cyan-300 flex items-center gap-2">
                <Upload className="w-4 h-4" />
                <span>{videoFileName || 'Choose Workout Video File'}</span>
                <input type="file" accept="video/*" onChange={handleVideoFileSelected} className="hidden" />
              </label>

              <button
                disabled={!videoFileName}
                onClick={handleRunVideoValidation}
                className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-extrabold text-xs flex items-center gap-2 transition"
              >
                <Play className="w-4 h-4" />
                <span>Run Video Validation</span>
              </button>
            </div>

            {videoReport && (
              <div className="bg-slate-950 border border-emerald-500/40 rounded-2xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Measured Validation Results
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => downloadValidationReport('md')}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 font-bold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> .md
                    </button>
                    <button
                      onClick={() => downloadValidationReport('json')}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 font-bold flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" /> .json
                    </button>
                    <button
                      onClick={handleRunVideoValidation}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Re-run
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-slate-900">
                    <div className="text-slate-400 text-[10px]">Valid Reps</div>
                    <div className="text-lg font-black text-emerald-400">{videoReport.validReps}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-900">
                    <div className="text-slate-400 text-[10px]">Invalid Reps</div>
                    <div className="text-lg font-black text-rose-400">{videoReport.invalidReps}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-900">
                    <div className="text-slate-400 text-[10px]">Incomplete</div>
                    <div className="text-lg font-black text-amber-300">{videoReport.incompleteReps}</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-900">
                    <div className="text-slate-400 text-[10px]">Avg Confidence</div>
                    <div className="text-lg font-black text-cyan-300">{videoReport.avgConfidence}%</div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-300">
                  Frames: {videoReport.detectedFrames}/{videoReport.totalFrames} detected ({videoReport.detectionRatePct}%) •
                  Voice alerts: {videoReport.voiceAlerts.length} •
                  Faults: {Object.keys(videoReport.faultCounts).join(', ') || 'None'}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Independent Smartwatch Health Widget Overlay */}
      <div className="pointer-events-none absolute top-32 sm:top-36 right-4 z-30">
        <WearableCameraWidget
          exerciseName={exerciseName}
          isPaused={isPaused}
          cameraState={cameraState}
          completedWorkoutId={completedWorkoutId}
          elapsedSeconds={elapsedSeconds}
        />
      </div>

      {/* Camera HUD Controls */}
      <CameraHUD
        exerciseName={exerciseName}
        availableExercises={routineExercises}
        onSelectExercise={handleSelectExercise}
        reps={reps}
        incorrectReps={incorrectReps}
        incompleteReps={incompleteReps}
        rejectedRepsLog={repDecisionLog.filter((item) => !item.valid)}
        repStateCategory={
          !hasPose || cameraPositionStatus !== 'READY'
            ? 'TRACKING_UNAVAILABLE'
            : repDecisionLog[0] && movementStateRef.current === 'VALID_REP'
            ? 'CORRECT_REPETITION'
            : repDecisionLog[0] && movementStateRef.current === 'INVALID_REP'
            ? 'INCORRECT_REPETITION'
            : movementStateRef.current === 'CONCENTRIC_PHASE' && incompleteReps > 0
            ? 'INCOMPLETE_REPETITION'
            : movementStateRef.current === 'WAITING' || movementStateRef.current === 'START_POSITION'
            ? 'MOVEMENT_NOT_DETECTED'
            : 'ACTIVE_MOVEMENT'
        }
        targetReps={targetReps}
        formScore={formScore}
        statusLabel={statusLabel}
        statusLevel={statusLevel}
        exercisePhase={movementStateRef.current}
        instruction={instruction}
        warning={warning}
        confidence={confidence}
        fps={fps}
        latencyMs={latencyMs}
        elapsedSeconds={elapsedSeconds}
        cameraPositionStatus={cameraPositionStatus}
        recommendedView={recommendedView}
        viewGuidance={viewGuidance}
        cameraViewMode={cameraViewMode}
        onChangeCameraViewMode={handleChangeCameraViewMode}
        viewCompatibility={viewCompatibility}
        isCalibrated={isCalibrated}
        onCalibrateStart={handleCalibrateStart}
        isPaused={isPaused}
        isFullscreen={isFullscreen}
        isVoiceOn={isVoiceOn}
        voiceStatus={voiceStatus}
        onUnlockVoice={() => voiceCoach.unlockFromGesture()}
        restSecondsLeft={restSecondsLeft}
        onStartRestTimer={handleStartRestTimer}
        onTogglePause={togglePause}
        onStop={() => setShowEndTaskModal(true)}
        onEndTaskClick={() => setShowEndTaskModal(true)}
        onToggleFullscreen={toggleFullscreen}
        onToggleVoice={toggleVoice}
        inputMode={inputMode}
        onToggleInputMode={handleToggleInputMode}
        showDebug={showDebug}
        onToggleDebug={() => setShowDebug((v) => !v)}
      />

      {/* End Task Confirmation Modal */}
      {showEndTaskModal && (
        <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-6 z-40">
          <div className="max-w-md w-full bg-slate-900 border border-slate-700/80 rounded-3xl p-6 shadow-2xl space-y-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center mx-auto">
              <Octagon className="w-8 h-8 fill-rose-500 text-slate-900" />
            </div>

            <div>
              <h3 className="text-xl font-extrabold text-white">{t('end_task_title')}</h3>
              <p className="text-sm font-semibold text-slate-300 mt-2">{t('end_task_confirm_question')}</p>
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
                <span>{t('end_task')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-Page Workout Performance Summary Report */}
      {sessionReport && (
        <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 z-50 overflow-y-auto">
          <div className="max-w-lg w-full bg-navy-900 border border-teal-500/40 rounded-3xl p-6 shadow-2xl space-y-5 text-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-500/20 text-teal-300 border border-teal-500/40 flex items-center justify-center">
                <Trophy className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-teal-400">Workout Report Saved</p>
                <h3 className="text-xl font-extrabold text-white">{sessionReport.exerciseName}</h3>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="p-3 rounded-2xl bg-slate-800/80">
                <div className="text-[10px] uppercase font-bold text-slate-400">Valid Reps</div>
                <div className="text-xl font-extrabold text-emerald-400">{sessionReport.validReps}</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-800/80">
                <div className="text-[10px] uppercase font-bold text-slate-400">Incorrect</div>
                <div className="text-xl font-extrabold text-rose-400">{sessionReport.invalidReps}</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-800/80">
                <div className="text-[10px] uppercase font-bold text-slate-400">Form Score</div>
                <div className="text-xl font-extrabold text-teal-300">{sessionReport.avgFormScore}%</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-800/80">
                <div className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-center gap-1">
                  <Flame className="w-3 h-3 text-amber-400" />
                  <span>Est. kcal</span>
                </div>
                <div className="text-xl font-extrabold text-amber-400">{sessionReport.caloriesBurned}</div>
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-300 bg-slate-800/60 rounded-xl px-3.5 py-2.5">
              <span>Duration: <strong>{Math.floor(sessionReport.durationSec / 60)}m {sessionReport.durationSec % 60}s</strong></span>
              <span>Sets: <strong>{sessionReport.sets}</strong></span>
              <span>Incomplete: <strong>{sessionReport.incompleteReps}</strong></span>
              <span className="text-amber-300 font-semibold">MET Estimate</span>
            </div>

            {sessionReport.suggestions.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-teal-950/40 border border-teal-800/50 space-y-1.5 text-xs">
                <p className="font-bold text-teal-300">Suggestions for Improvement</p>
                {sessionReport.suggestions.map((s, i) => (
                  <p key={i} className="text-slate-200">• {s}</p>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 pt-1">
              {sessionReport.workoutId && (
                <button
                  type="button"
                  onClick={() => navigate(`/rep-replay/${sessionReport.workoutId}`)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-teal-500 hover:bg-teal-400 text-navy-950 font-extrabold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <Film className="w-4 h-4" />
                  <span>View Rep Replay</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/weekly-schedule')}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Calendar className="w-4 h-4 text-purple-400" />
                <span>Schedule</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <LayoutDashboard className="w-4 h-4 text-teal-400" />
                <span>Dashboard</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Camera Error Popup */}
      {cameraError && inputMode === 'camera' && (
        <div className="absolute inset-0 bg-slate-950/90 flex items-center justify-center p-6 z-30">
          <div className="max-w-md text-center space-y-4">
            <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
            <h3 className="text-xl font-bold text-white">{t('camera_permission_required')}</h3>
            <p className="text-sm text-slate-300">{cameraError}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={startCameraPipeline}
                className="px-6 py-3 rounded-xl bg-cyan-600 text-white font-bold text-sm shadow-lg"
              >
                {t('retry')}
              </button>
              <button
                onClick={handleToggleInputMode}
                className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 font-bold text-sm"
              >
                {t('test_recorded_video')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
