import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Pose } from '@mediapipe/pose';
import { CameraHUD } from '../components/CameraHUD';
import { SkeletonOverlay } from '../components/SkeletonOverlay';
import { BadRepReplayModal } from '../components/BadRepReplayModal';
import {
  checkPositionReadiness,
  analyzePose,
  calculateLandmarkConfidence
} from '../utils/poseAnalyzer';
import { voiceCoach } from '../utils/voiceCoach';
import { voiceAssistant } from '../utils/voiceAssistant';
import { useLanguage, TRANSLATIONS } from '../utils/i18n';
import { AlertCircle, Octagon, Camera, RefreshCw } from 'lucide-react';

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
  const repFrameBufferRef = useRef([]);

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

  // Bad Rep Replay States
  const [lastBadRep, setLastBadRep] = useState(null);
  const [badRepsList, setBadRepsList] = useState([]);
  const [activeReplayRep, setActiveReplayRep] = useState(null);
  const [isReplayModalOpen, setIsReplayModalOpen] = useState(false);

  // Voice Assistant States
  const [isAssistantListening, setIsAssistantListening] = useState(false);
  const [speechBubble, setSpeechBubble] = useState(null);

  // Synchronization Refs for React Closures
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

  const lastBadRepRef = useRef(lastBadRep);
  lastBadRepRef.current = lastBadRep;

  const formScoreRef = useRef(formScore);
  formScoreRef.current = formScore;

  const isFormCorrectRef = useRef(isFormCorrect);
  isFormCorrectRef.current = isFormCorrect;

  const instructionRef = useRef(instruction);
  instructionRef.current = instruction;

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

  const getTargetAngleForExercise = (ex) => {
    const name = (ex || '').toLowerCase();
    if (name.includes('squat') || name.includes('push') || name.includes('lunge') || name.includes('dip') || name.includes('burpee') || name.includes('raise')) return 90;
    if (name.includes('curl')) return 85;
    if (name.includes('press')) return 145;
    if (name.includes('plank')) return 180;
    return 90;
  };

  useEffect(() => {
    voiceCoach.initAudio();
    startCameraPipeline();
    voiceCoach.speakWorkoutStart(exerciseName, language);

    return () => {
      stopCameraPipeline();
      voiceAssistant.stopListening();
    };
  }, [exerciseName, language]);

  const startCameraPipeline = async () => {
    voiceCoach.initAudio();
    updateCameraState('CAMERA_STARTING');
    setStatusLabel(t('camera_starting'));
    setInstruction(t('camera_starting'));
    setCameraError('');

    try {
      let stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        });
      } catch (e1) {
        console.warn('Ideal video constraints failed, trying fallback video constraints...', e1);
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      if (videoRef.current) {
        const video = videoRef.current;
        video.srcObject = stream;

        let initialized = false;
        const onVideoReady = () => {
          if (initialized) return;
          initialized = true;
          video.play().catch((e) => console.warn('Video play catch:', e));
          updateCameraState('DETECTING_PERSON');
          setStatusLabel(t('detecting_person'));
          setInstruction(t('please_stand_in_frame'));
          initMediaPipePose();
        };

        if (video.readyState >= 1) {
          onVideoReady();
        } else {
          video.onloadedmetadata = onVideoReady;
          video.onloadeddata = onVideoReady;
        }
      }
    } catch (err) {
      console.error('Camera Access Error:', err);
      updateCameraState('CAMERA_OFF');
      setCameraError(
        err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError'
          ? t('camera_perm_denied')
          : err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError'
          ? t('camera_not_found')
          : err.name === 'NotReadableError' || err.name === 'TrackStartError'
          ? t('camera_in_use')
          : t('camera_permission_required')
      );
    }
  };

  const initMediaPipePose = () => {
    try {
      const PoseClass = Pose || (typeof window !== 'undefined' && window.Pose);
      if (!PoseClass) {
        console.warn('MediaPipe Pose class missing');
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
        if (now - lastTime > 40) {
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

    setLandmarks(lms);

    if (cameraStateRef.current === 'EXERCISE_ACTIVE') {
      if (repFrameBufferRef.current.length > 120) {
        repFrameBufferRef.current.shift();
      }
      repFrameBufferRef.current.push(lms);
    }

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

      setFormScore(analysis.formScore);
      setStatusLabel(t(analysis.statusLabel) || t('exercise_active'));
      
      const warnMsg = analysis.warning ? t(analysis.warning) : null;
      const instMsg = analysis.instruction ? t(analysis.instruction) : (warnMsg || t('correct_form'));
      
      setWarning(warnMsg);
      setInstruction(instMsg);
      setIsFormCorrect(analysis.isFormCorrect);

      if (analysis.repCompleted) {
        if (analysis.repValid) {
          handleValidRep();
        } else {
          handleInvalidRep(analysis, warnMsg, instMsg);
        }
      } else if (!analysis.isFormCorrect && analysis.warning) {
        voiceCoach.speakFormWarning(instMsg, languageRef.current);
        voiceCoach.playAlertSound();
        voiceEventRef.current = `WARN: ${analysis.warning}`;
        alertEventRef.current = "FORM_ALERT_SOUND";
      }
    }
  };

  const handleValidRep = () => {
    repFrameBufferRef.current = [];
    setReps((prevReps) => {
      const nextReps = prevReps + 1;
      repsRef.current = nextReps;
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
    const repNum = repsRef.current + invalidRepsRef.current + 1;
    const reasonText = warnMsg || instMsg || t('invalid_rep_default_reason');
    
    const badRepObj = {
      repNumber: repNum,
      exercise: exerciseNameRef.current,
      reason: reasonText,
      frames: [...repFrameBufferRef.current],
      jointAngle: Math.round(mainAngleRef.current),
      targetAngle: getTargetAngleForExercise(exerciseNameRef.current),
      timestamp: Date.now()
    };

    repFrameBufferRef.current = [];
    setLastBadRep(badRepObj);
    setBadRepsList((prev) => [...prev, badRepObj]);

    setInvalidReps((prev) => {
      const nextInvalid = prev + 1;
      invalidRepsRef.current = nextInvalid;
      return nextInvalid;
    });

    voiceCoach.playAlertSound();
    voiceCoach.speakFormWarning(`${t('invalid_rep_spoken')} ${repNum}. ${reasonText}`, languageRef.current);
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

  const handleOpenBadRepReplay = (repObj) => {
    setActiveReplayRep(repObj || lastBadRep);
    setIsReplayModalOpen(true);
  };

  const handleVoiceIntent = (intent, userText) => {
    const lang = languageRef.current;
    const remaining = Math.max(0, targetRepsRef.current - repsRef.current);
    let aiText = "";

    if (intent === 'REPS_LEFT') {
      if (lang === 'hi') {
        aiText = `आपके ${remaining} रेप्स बाकी हैं।`;
      } else if (lang === 'mr') {
        aiText = `तुमचे ${remaining} रेप्स बाकी आहेत.`;
      } else {
        aiText = `You have ${remaining} reps remaining out of ${targetRepsRef.current}.`;
      }
    } else if (intent === 'WHY_INVALID') {
      const bad = lastBadRepRef.current;
      if (bad) {
        if (lang === 'hi') {
          aiText = `आपका पिछला रेप रिजेक्ट हुआ: ${bad.reason}। आपका एंगल ${bad.jointAngle} डिग्री था।`;
        } else if (lang === 'mr') {
          aiText = `तुमचा शेवटचा रेप चुकीचा होता: ${bad.reason}.`;
        } else {
          aiText = `Your last ${bad.exercise} rep was rejected because ${bad.reason}. Joint angle reached ${bad.jointAngle} degrees instead of ${bad.targetAngle} degrees.`;
        }
      } else {
        aiText = lang === 'hi' ? "आपका कोई बैड रेप नहीं मिला।" : (lang === 'mr' ? "तुमचा कोणताही चुकीचा रेप नाही." : "Great job! You don't have any invalid reps recorded yet.");
      }
    } else if (intent === 'FORM_CHECK') {
      if (isFormCorrectRef.current) {
        aiText = lang === 'hi' ? `आपकी फॉर्म बहुत अच्छी है (${formScoreRef.current}%)। ऐसे ही करते रहें!` : (lang === 'mr' ? `तुमची फॉर्म उत्तम आहे (${formScoreRef.current}%).` : `Your form is excellent (${formScoreRef.current}%). Keep your posture locked and back straight!`);
      } else {
        aiText = `${t('form_warning_prefix')}: ${instructionRef.current}`;
      }
    } else if (intent === 'STOP_WORKOUT') {
      aiText = lang === 'hi' ? "वर्कआउट रोका जा रहा है।" : (lang === 'mr' ? "वर्कआउट थांबवले आहे." : "Okay. Stopping your workout session now.");
      handleWorkoutComplete(repsRef.current, invalidRepsRef.current, formScoreRef.current);
    } else if (intent === 'PAUSE_WORKOUT') {
      aiText = t('pausing_workout');
      togglePause();
    } else if (intent === 'RESUME_WORKOUT') {
      aiText = t('resuming_workout');
      togglePause();
    } else if (intent === 'REPLAY_BAD_REP') {
      if (lastBadRepRef.current) {
        aiText = t('opening_replay');
        handleOpenBadRepReplay(lastBadRepRef.current);
      } else {
        aiText = t('no_bad_rep_replay');
      }
    }

    if (aiText) {
      setSpeechBubble({ userText, aiText });
      voiceCoach.speak(aiText, true, lang);
      setTimeout(() => {
        setSpeechBubble(null);
      }, 7000);
    }
  };

  const toggleAssistant = () => {
    setIsAssistantListening((prev) => {
      const next = !prev;
      if (next) {
        voiceAssistant.startListening(languageRef.current, handleVoiceIntent);
      } else {
        voiceAssistant.stopListening();
      }
      return next;
    });
  };

  return (
    <div ref={containerRef} className="relative w-full h-[calc(100vh-100px)] min-h-[500px] bg-slate-950 rounded-3xl overflow-hidden border border-slate-800 shadow-2xl flex items-center justify-center">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="absolute inset-0 w-full h-full object-cover transform -scale-x-100 opacity-90"
      />

      {cameraError && (
        <div className="absolute inset-0 z-40 bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center space-y-4 pointer-events-auto">
          <div className="w-16 h-16 rounded-3xl bg-rose-950/80 text-rose-400 border border-rose-800 flex items-center justify-center shadow-xl">
            <Camera className="w-8 h-8" />
          </div>
          <div className="space-y-1 max-w-md">
            <h3 className="text-xl font-black text-white">{t('camera_access_required')}</h3>
            <p className="text-xs text-rose-300 font-semibold">{cameraError}</p>
          </div>
          <button
            onClick={startCameraPipeline}
            className="px-6 py-3 rounded-2xl bg-cyan-600 hover:bg-cyan-500 text-white font-extrabold text-xs shadow-lg shadow-cyan-600/30 transition flex items-center gap-2 active:scale-95"
          >
            <RefreshCw className="w-4 h-4" />
            <span>{t('retry_camera_access')}</span>
          </button>
        </div>
      )}

      <SkeletonOverlay
        landmarks={landmarks}
        exerciseName={exerciseName}
        isFormCorrect={isFormCorrect}
      />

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
        lastBadRep={lastBadRep}
        onReplayBadRep={handleOpenBadRepReplay}
        isAssistantListening={isAssistantListening}
        onToggleAssistant={toggleAssistant}
        speechBubble={speechBubble}
        onTogglePause={togglePause}
        onStop={() => navigate('/workouts')}
        onEndTaskClick={() => setShowEndTaskModal(true)}
        onToggleFullscreen={toggleFullscreen}
        onToggleVoice={toggleVoice}
      />

      <BadRepReplayModal
        badRep={activeReplayRep}
        isOpen={isReplayModalOpen}
        onClose={() => setIsReplayModalOpen(false)}
      />

      {showEndTaskModal && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 pointer-events-auto">
          <div className="glass-card max-w-md w-full p-6 rounded-3xl border border-slate-800 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-950 text-rose-400 border border-rose-800 flex items-center justify-center mx-auto">
              <Octagon className="w-6 h-6 fill-rose-500/20" />
            </div>
            <h3 className="text-xl font-black text-white">{t('end_task')}</h3>
            <p className="text-xs text-slate-300">{t('end_task_confirm_question')}</p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setShowEndTaskModal(false)}
                className="py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition"
              >
                {t('cancel')}
              </button>
              <button
                onClick={handleConfirmEndTask}
                className="py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow-lg shadow-rose-600/30 transition"
              >
                {t('confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
