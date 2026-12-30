export const BACKGROUND_VIDEO_SRC = '/assets/fittrack-ai-background.mp4';

/**
 * Route-aware intensity presets keep the persistent background mounted once
 * across route transitions without obstructing workouts or hurting readability.
 */
export const VARIANT_PRESETS = {
  welcome: {
    id: 'welcome',
    videoOpacity: 0.78,
    canvasOpacity: 1,
    canvasAnimated: true,
    scrimStyle:
      'radial-gradient(circle at 50% 45%, rgba(6, 182, 212, 0.10), transparent 62%), linear-gradient(180deg, rgba(2, 6, 23, 0.12) 0%, rgba(2, 6, 23, 0.24) 60%, rgba(2, 6, 23, 0.50) 100%)',
    orbOpacity: 1,
    showHolGrid: true,
    showRings: true,
    showParticles: true,
  },
  auth: {
    id: 'auth',
    videoOpacity: 0.62,
    canvasOpacity: 0.94,
    canvasAnimated: true,
    scrimStyle:
      'radial-gradient(circle at 50% 45%, rgba(14, 165, 233, 0.12), transparent 62%), linear-gradient(180deg, rgba(2, 6, 23, 0.34) 0%, rgba(2, 6, 23, 0.68) 100%)',
    orbOpacity: 0.85,
    showHolGrid: true,
    showRings: true,
    showParticles: true,
  },
  dashboard: {
    id: 'dashboard',
    videoOpacity: 0.45,
    canvasOpacity: 0.72,
    canvasAnimated: true,
    scrimStyle:
      'linear-gradient(180deg, rgba(2, 6, 23, 0.44) 0%, rgba(2, 6, 23, 0.62) 100%)',
    orbOpacity: 0.72,
    showHolGrid: true,
    showRings: false,
    showParticles: true,
  },
  workout: {
    id: 'workout',
    videoOpacity: 0.16,
    canvasOpacity: 0.18,
    canvasAnimated: false,
    scrimStyle:
      'linear-gradient(180deg, rgba(2, 6, 23, 0.88) 0%, rgba(2, 6, 23, 0.94) 100%)',
    orbOpacity: 0.25,
    showHolGrid: false,
    showRings: false,
    showParticles: false,
  },
};

export function resolveBackgroundVariant(pathname = '/') {
  const path = String(pathname || '/').toLowerCase();
  if (path === '/' || path.startsWith('/welcome')) {
    return 'welcome';
  }
  if (path.startsWith('/login') || path.startsWith('/register')) {
    return 'auth';
  }
  if (path.startsWith('/ai-trainer') || path.startsWith('/workouts/')) {
    return 'workout';
  }
  return 'dashboard';
}

export function shouldUseStaticFallback({
  prefersReducedMotion = false,
  saveData = false,
  lowMemory = false,
  videoError = false,
} = {}) {
  if (prefersReducedMotion) {
    return { useStaticFallback: true, reason: 'reduced-motion' };
  }
  if (saveData || lowMemory) {
    return { useStaticFallback: true, reason: 'low-power' };
  }
  if (videoError) {
    return { useStaticFallback: true, reason: 'video-error' };
  }
  return { useStaticFallback: false, reason: 'none' };
}

export function resolveBackgroundMode({
  prefersReducedMotion = false,
  saveData = false,
  lowMemory = false,
  videoReady = false,
  videoError = false,
  canvasAnimated = true,
} = {}) {
  if (prefersReducedMotion) {
    return 'reduced-motion-static';
  }
  if (videoReady && !videoError && !saveData && !lowMemory) {
    return 'video-active';
  }
  if (!canvasAnimated) {
    return 'procedural-static';
  }
  return 'procedural-active';
}

export function detectLowPowerEnvironment() {
  if (typeof navigator === 'undefined') {
    return { saveData: false, lowMemory: false, isCompactScreen: false };
  }
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const saveData = Boolean(connection && connection.saveData);
  const lowMemory =
    typeof navigator.deviceMemory === 'number' && navigator.deviceMemory > 0 && navigator.deviceMemory <= 2;
  const isCompactScreen = typeof window !== 'undefined' ? window.innerWidth < 768 : false;

  return { saveData, lowMemory, isCompactScreen };
}

export const PARTICLE_SPECS = [
  { id: 'p1', left: '8%', top: '20%', size: 4, color: 'cyan', delay: '0s', duration: '11s' },
  { id: 'p2', left: '19%', top: '72%', size: 3, color: 'blue', delay: '1.5s', duration: '13s' },
  { id: 'p3', left: '34%', top: '34%', size: 5, color: 'purple', delay: '0.8s', duration: '15s' },
  { id: 'p4', left: '48%', top: '82%', size: 3, color: 'cyan', delay: '2.4s', duration: '12s' },
  { id: 'p5', left: '61%', top: '16%', size: 4, color: 'blue', delay: '1.1s', duration: '14s' },
  { id: 'p6', left: '74%', top: '58%', size: 5, color: 'cyan', delay: '3.2s', duration: '11s' },
  { id: 'p7', left: '86%', top: '28%', size: 3, color: 'purple', delay: '0.4s', duration: '16s' },
  { id: 'p8', left: '91%', top: '76%', size: 4, color: 'blue', delay: '2.1s', duration: '13s' },
  { id: 'p9', left: '27%', top: '52%', size: 3, color: 'cyan', delay: '4.0s', duration: '14s' },
  { id: 'p10', left: '66%', top: '86%', size: 4, color: 'purple', delay: '2.9s', duration: '12s' },
];
