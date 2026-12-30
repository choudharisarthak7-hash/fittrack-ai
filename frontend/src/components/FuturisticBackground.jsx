import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import {
  BACKGROUND_VIDEO_SRC,
  PARTICLE_SPECS,
  VARIANT_PRESETS,
  detectLowPowerEnvironment,
  resolveBackgroundMode,
  resolveBackgroundVariant,
  shouldUseStaticFallback,
} from '../utils/backgroundConfig';
import {
  createParticleField,
  renderFuturisticFrame,
  stepParticleField,
} from '../utils/futuristicCanvasRenderer';

const PARTICLE_COLORS = {
  cyan: 'bg-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.85)]',
  blue: 'bg-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.85)]',
  purple: 'bg-purple-400 shadow-[0_0_12px_rgba(168,85,247,0.8)]',
};

const FuturisticBackgroundInner = () => {
  const { pathname } = useLocation();
  const { isDark } = useTheme();
  const variantKey = resolveBackgroundVariant(pathname);
  const preset = VARIANT_PRESETS[variantKey] || VARIANT_PRESETS.dashboard;

  const canvasRef = useRef(null);
  const particlesRef = useRef(null);

  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const env = useMemo(() => detectLowPowerEnvironment(), []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (e) => setPrefersReducedMotion(Boolean(e.matches));
    setPrefersReducedMotion(Boolean(mq.matches));
    if (mq.addEventListener) {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  const fallbackStatus = shouldUseStaticFallback({
    prefersReducedMotion,
    saveData: env.saveData,
    lowMemory: env.lowMemory,
    videoError,
  });

  const bgMode = resolveBackgroundMode({
    prefersReducedMotion,
    saveData: env.saveData,
    lowMemory: env.lowMemory,
    videoReady,
    videoError,
    canvasAnimated: preset.canvasAnimated,
  });

  // Live 60fps procedural AI futuristic canvas engine (runs immediately even without .mp4)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    if (!particlesRef.current) {
      particlesRef.current = createParticleField(env.isCompactScreen || env.lowMemory ? 22 : 44);
    }

    let width = 0;
    let height = 0;
    let dpr = 1;

    const syncSize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, env.lowMemory ? 1 : 1.75);
      width = Math.max(320, window.innerWidth);
      height = Math.max(320, window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize();
    window.addEventListener('resize', syncSize);

    const drawStatic = () => {
      renderFuturisticFrame(ctx, width, height, 4.2, particlesRef.current, {
        variant: variantKey,
        showHolGrid: preset.showHolGrid,
        showRings: preset.showRings,
      });
    };

    if (prefersReducedMotion || !preset.canvasAnimated || (videoReady && !videoError)) {
      drawStatic();
      return () => window.removeEventListener('resize', syncSize);
    }

    let rafId = null;
    let startTime = performance.now();
    let prevTime = startTime;

    const tick = (now) => {
      if (!document.hidden) {
        const dt = Math.min((now - prevTime) / 1000, 0.05);
        const elapsed = (now - startTime) / 1000;
        stepParticleField(particlesRef.current, dt);
        renderFuturisticFrame(ctx, width, height, elapsed, particlesRef.current, {
          variant: variantKey,
          showHolGrid: preset.showHolGrid,
          showRings: preset.showRings,
        });
      }
      prevTime = now;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', syncSize);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [
    variantKey,
    preset.canvasAnimated,
    preset.showHolGrid,
    preset.showRings,
    prefersReducedMotion,
    videoReady,
    videoError,
    env.isCompactScreen,
    env.lowMemory,
  ]);

  const activeParticles = useMemo(() => {
    if (!preset.showParticles || prefersReducedMotion) return [];
    return env.isCompactScreen ? PARTICLE_SPECS.slice(0, 5) : PARTICLE_SPECS;
  }, [preset.showParticles, prefersReducedMotion, env.isCompactScreen]);

  const effectiveVideoOpacity =
    !fallbackStatus.useStaticFallback && videoReady ? preset.videoOpacity : 0;

  // Keep Project A's crisp Light theme untouched; show subtle futuristic canvas only in Dark mode.
  if (!isDark) {
    return null;
  }

  return (
    <div
      data-testid="futuristic-background"
      data-bg-variant={variantKey}
      data-bg-mode={bgMode}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none bg-[#020617] opacity-70"
    >
      {/* Procedural 60fps Futuristic AI Technology Animation Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="futuristic-bg-canvas"
        style={{ opacity: videoReady && !videoError ? 0.28 : preset.canvasOpacity }}
        className="absolute inset-0 w-full h-full block transition-opacity duration-500"
      />

      {/* Optional Persistent External Background Video (renders on top cleanly if provided) */}
      {!fallbackStatus.useStaticFallback && (
        <video
          data-testid="futuristic-bg-video"
          src={BACKGROUND_VIDEO_SRC}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          width="100%"
          height="100%"
          onLoadedData={() => setVideoReady(true)}
          onCanPlay={() => setVideoReady(true)}
          onError={() => {
            setVideoError(true);
            setVideoReady(false);
          }}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: effectiveVideoOpacity,
          }}
          className="absolute inset-0 transition-opacity duration-700"
        />
      )}

      {/* Subtle Ambient Electric Blue & Purple Lighting Orbs */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{ opacity: preset.orbOpacity }}
      >
        <div
          className={`absolute -top-32 -left-24 w-[480px] h-[480px] rounded-full bg-cyan-500/20 blur-[125px] ${
            prefersReducedMotion ? '' : 'futuristic-aura-pulse'
          }`}
        />
        <div
          className={`absolute top-1/4 -right-28 w-[460px] h-[460px] rounded-full bg-blue-600/20 blur-[130px] ${
            prefersReducedMotion ? '' : 'futuristic-aura-pulse'
          }`}
          style={{ animationDelay: '3s' }}
        />
        <div
          className={`absolute -bottom-28 left-1/3 w-[440px] h-[440px] rounded-full bg-purple-600/20 blur-[125px] ${
            prefersReducedMotion ? '' : 'futuristic-aura-pulse'
          }`}
          style={{ animationDelay: '6s' }}
        />
      </div>

      {/* Futuristic CSS Micro-Particles Overlay */}
      {activeParticles.length > 0 && (
        <div className="absolute inset-0 overflow-hidden">
          {activeParticles.map((p) => (
            <span
              key={p.id}
              className={`futuristic-particle absolute rounded-full ${PARTICLE_COLORS[p.color] || PARTICLE_COLORS.cyan}`}
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size}px`,
                height: `${p.size}px`,
                animationDelay: p.delay,
                animationDuration: p.duration,
              }}
            />
          ))}
        </div>
      )}

      {/* Route-Aware Dark Readability Scrim */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{ background: preset.scrimStyle }}
      />
    </div>
  );
};

export const FuturisticBackground = memo(FuturisticBackgroundInner);
export default FuturisticBackground;
