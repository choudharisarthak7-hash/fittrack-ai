import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Dumbbell,
  LogIn,
  Menu,
  Salad,
  ScanLine,
  Sparkles,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const WELCOME_VIDEO_SRC = '/assets/welcome-presenter.mp4';
const INTRO_DURATION_MS = 11000;

const VERTEX_SHADER_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * vec2(0.5, -0.5) + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVideoTex;
uniform sampler2D uMaskTex;
uniform vec2 uVideoSize;
uniform vec4 uRect;
uniform float uTime;

vec4 cubicWeight(float x) {
  float x2 = x * x;
  float x3 = x2 * x;
  vec4 w;
  w.x = -0.5 * x3 + x2 - 0.5 * x;
  w.y =  1.5 * x3 - 2.5 * x2 + 1.0;
  w.z = -1.5 * x3 + 2.0 * x2 + 0.5 * x;
  w.w =  0.5 * x3 - 0.5 * x2;
  return w;
}

vec3 sampleBicubic(sampler2D tex, vec2 uv, vec2 texSize) {
  vec2 coord = uv * texSize - 0.5;
  vec2 f = fract(coord);
  vec2 base = (floor(coord) + 0.5) / texSize;
  vec2 inv = 1.0 / texSize;

  vec4 wx = cubicWeight(f.x);
  vec4 wy = cubicWeight(f.y);

  vec3 col = vec3(0.0);
  for (int j = -1; j <= 2; j++) {
    float weightY = (j == -1) ? wy.x : (j == 0 ? wy.y : (j == 1 ? wy.z : wy.w));
    vec3 rowCol = vec3(0.0);
    for (int i = -1; i <= 2; i++) {
      float weightX = (i == -1) ? wx.x : (i == 0 ? wx.y : (i == 1 ? wx.z : wx.w));
      vec2 sampleUv = clamp(base + vec2(float(i), float(j)) * inv, vec2(0.001), vec2(0.999));
      rowCol += texture2D(tex, sampleUv).rgb * weightX;
    }
    col += rowCol * weightY;
  }
  return clamp(col, 0.0, 1.0);
}

vec3 studioBackdrop(vec2 uv, float t) {
  vec3 topCol = vec3(0.016, 0.027, 0.067);
  vec3 midCol = vec3(0.031, 0.071, 0.161);
  vec3 botCol = vec3(0.012, 0.020, 0.047);

  vec3 bg = mix(topCol, midCol, smoothstep(0.0, 0.55, uv.y));
  bg = mix(bg, botCol, smoothstep(0.55, 1.0, uv.y));

  float pulse = 0.22 + sin(t * 1.2) * 0.025;
  float blueDist = length((uv - vec2(0.5, 0.42)) * vec2(1.0, 0.9));
  bg += vec3(0.23, 0.51, 0.96) * smoothstep(0.58, 0.0, blueDist) * pulse;

  float purpleDist = length((uv - vec2(0.68, 0.25)) * vec2(1.0, 1.0));
  bg += vec3(0.54, 0.36, 0.96) * smoothstep(0.48, 0.0, purpleDist) * 0.14;

  // Horizon floor glow & studio spot
  float horizonY = 0.87;
  if (uv.y >= horizonY) {
    float floorT = smoothstep(horizonY, 1.0, uv.y);
    bg = mix(vec3(0.035, 0.068, 0.145), botCol, floorT);
  }
  float lineMask = exp(-abs(uv.y - horizonY) * 260.0) * smoothstep(0.05, 0.5, uv.x) * smoothstep(0.95, 0.5, uv.x);
  bg += mix(vec3(0.22, 0.74, 0.97), vec3(0.55, 0.36, 0.96), uv.x) * lineMask * 0.52;

  float spotDist = length(vec2((uv.x - 0.5) * 1.4, (uv.y - 0.875) * 14.0));
  bg += vec3(0.23, 0.51, 0.96) * smoothstep(0.65, 0.0, spotDist) * 0.25;
  return bg;
}

void main() {
  vec3 bg = studioBackdrop(vUv, uTime);
  vec2 vidUv = (vUv - uRect.xy) / uRect.zw;

  if (vidUv.x < 0.0 || vidUv.x > 1.0 || vidUv.y < 0.0 || vidUv.y > 1.0) {
    gl_FragColor = vec4(bg, 1.0);
    return;
  }

  vec3 center = sampleBicubic(uVideoTex, vidUv, uVideoSize);

  // Subtle edge-aware unsharp mask for crisp 4K detail without halo artifacts
  vec2 px = 1.0 / uVideoSize;
  vec3 n1 = texture2D(uVideoTex, clamp(vidUv + vec2( px.x,  0.0), 0.001, 0.999)).rgb;
  vec3 n2 = texture2D(uVideoTex, clamp(vidUv + vec2(-px.x,  0.0), 0.001, 0.999)).rgb;
  vec3 n3 = texture2D(uVideoTex, clamp(vidUv + vec2( 0.0,  px.y), 0.001, 0.999)).rgb;
  vec3 n4 = texture2D(uVideoTex, clamp(vidUv + vec2( 0.0, -px.y), 0.001, 0.999)).rgb;
  vec3 blur = (n1 + n2 + n3 + n4) * 0.25;
  vec3 detail = clamp(center - blur, vec3(-0.14), vec3(0.14));
  vec3 crisp = clamp(center + detail * 0.85, 0.0, 1.0);

  // Subtle studio contrast clarity
  crisp = clamp((crisp - 0.5) * 1.05 + 0.5, 0.0, 1.0);

  // Smooth multi-tap matte sampling with 1px bright studio-spill removal (interior body untouched)
  float m0 = texture2D(uMaskTex, vidUv).r;
  float m1 = texture2D(uMaskTex, clamp(vidUv + vec2( px.x * 1.1,  0.0), 0.001, 0.999)).r;
  float m2 = texture2D(uMaskTex, clamp(vidUv + vec2(-px.x * 1.1,  0.0), 0.001, 0.999)).r;
  float m3 = texture2D(uMaskTex, clamp(vidUv + vec2( 0.0,  px.y * 1.1), 0.001, 0.999)).r;
  float m4 = texture2D(uMaskTex, clamp(vidUv + vec2( 0.0, -px.y * 1.1), 0.001, 0.999)).r;
  float mMin = min(m0, min(min(m1, m2), min(m3, m4)));
  float mAvg = (m0 * 2.0 + m1 + m2 + m3 + m4) / 6.0;
  float alpha = smoothstep(0.22, 0.95, mAvg);

  // Neutral-bright 1px outer studio rim suppression only on pixels touching the keyed wall
  float borderZone = 1.0 - smoothstep(0.25, 0.99, mMin);
  float cMax = max(crisp.r, max(crisp.g, crisp.b));
  float cMin = min(crisp.r, min(crisp.g, crisp.b));
  float pixLum = (crisp.r + crisp.g + crisp.b) * 0.3333;
  float neutralBright = smoothstep(0.45, 0.72, pixLum) * smoothstep(0.24, 0.04, cMax - cMin);
  alpha *= (1.0 - borderZone * neutralBright * 0.88);
  crisp = mix(crisp, bg, borderZone * smoothstep(0.48, 0.85, pixLum) * 0.55);

  gl_FragColor = vec4(mix(bg, crisp, alpha), 1.0);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl, vertSrc, fragSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vs || !fs) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

const FEATURE_CARDS = [
  {
    id: 'ai-trainer',
    title: 'AI Workout Trainer',
    accent: 'from-blue-500/20 to-cyan-500/15 border-blue-400/30 text-blue-400',
    glow: 'hover:border-blue-400/50 hover:shadow-[0_12px_40px_rgba(59,130,246,0.16)]',
    Icon: ScanLine,
    items: [
      'Real-time exercise tracking',
      'Posture correction',
      'Repetition counting',
    ],
  },
  {
    id: 'smart-diet',
    title: 'Smart Diet Planner',
    accent: 'from-cyan-500/20 to-indigo-500/15 border-cyan-400/30 text-cyan-400',
    glow: 'hover:border-cyan-400/50 hover:shadow-[0_12px_40px_rgba(6,182,212,0.16)]',
    Icon: Salad,
    items: [
      'Personalized diet plans',
      'Nutrition tracking',
      'Meal recommendations',
    ],
  },
  {
    id: 'personalized-fitness',
    title: 'Personalized Fitness',
    accent: 'from-purple-500/20 to-blue-500/15 border-purple-400/30 text-purple-400',
    glow: 'hover:border-purple-400/50 hover:shadow-[0_12px_40px_rgba(139,92,246,0.16)]',
    Icon: Dumbbell,
    items: [
      'Weight Gain',
      'Weight Loss',
      'Muscle Building',
      'General Fitness',
    ],
  },
  {
    id: 'progress-analytics',
    title: 'Progress Analytics',
    accent: 'from-indigo-500/20 to-purple-500/15 border-indigo-400/30 text-indigo-400',
    glow: 'hover:border-indigo-400/50 hover:shadow-[0_12px_40px_rgba(99,102,241,0.16)]',
    Icon: BarChart3,
    items: [
      'Workout history',
      'Fitness progress',
      'Performance insights',
    ],
  },
];

const PLATFORM_PILLARS = [
  {
    id: 'guidance',
    title: 'Smart Workout Guidance',
    description: 'Structured routines adapted to each goal with guided sets, reps, and weekly schedules.',
    Icon: Dumbbell,
    accent: 'text-blue-400 bg-blue-500/10 border-blue-400/25',
  },
  {
    id: 'nutrition',
    title: 'Personalized Nutrition',
    description: 'Balanced calorie targets, macro splits, and meal plans tailored to dietary preferences.',
    Icon: Salad,
    accent: 'text-cyan-400 bg-cyan-500/10 border-cyan-400/25',
  },
  {
    id: 'analysis',
    title: 'AI-Powered Exercise Analysis',
    description: 'Camera-based joint detection for accurate repetition counting and posture feedback.',
    Icon: Cpu,
    accent: 'text-purple-400 bg-purple-500/10 border-purple-400/25',
  },
  {
    id: 'tracking',
    title: 'Fitness Progress Tracking',
    description: 'Clear workout logs, consistency streaks, and measurable performance trends over time.',
    Icon: TrendingUp,
    accent: 'text-indigo-400 bg-indigo-500/10 border-indigo-400/25',
  },
];

/**
 * Renders the deep black/charcoal/navy backdrop with electric blue & purple ambient lighting behind the trainer.
 */
function drawHeroStudioBackdrop(ctx, w, h, timeSec) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#040711');
  bg.addColorStop(0.54, '#081229');
  bg.addColorStop(0.84, '#060c1d');
  bg.addColorStop(1, '#03050c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle electric blue core aura + purple top-right accent rim
  const pulse = 0.24 + Math.sin(timeSec * 1.2) * 0.03;
  const blueGlow = ctx.createRadialGradient(w * 0.5, h * 0.42, 16, w * 0.5, h * 0.42, Math.max(w, h) * 0.48);
  blueGlow.addColorStop(0, `rgba(59, 130, 246, ${pulse.toFixed(3)})`);
  blueGlow.addColorStop(0.45, 'rgba(6, 182, 212, 0.10)');
  blueGlow.addColorStop(1, 'rgba(4, 7, 17, 0)');
  ctx.fillStyle = blueGlow;
  ctx.fillRect(0, 0, w, h);

  const purpleGlow = ctx.createRadialGradient(w * 0.68, h * 0.26, 8, w * 0.68, h * 0.26, Math.max(w, h) * 0.42);
  purpleGlow.addColorStop(0, 'rgba(139, 92, 246, 0.16)');
  purpleGlow.addColorStop(0.6, 'rgba(79, 70, 229, 0.06)');
  purpleGlow.addColorStop(1, 'rgba(4, 7, 17, 0)');
  ctx.fillStyle = purpleGlow;
  ctx.fillRect(0, 0, w, h);

  const floorY = h * 0.87;
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
  floorGrad.addColorStop(0, 'rgba(10, 18, 38, 0.86)');
  floorGrad.addColorStop(1, 'rgba(3, 5, 12, 0.98)');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  const horizonLine = ctx.createLinearGradient(0, floorY, w, floorY);
  horizonLine.addColorStop(0, 'rgba(59, 130, 246, 0)');
  horizonLine.addColorStop(0.25, 'rgba(59, 130, 246, 0.35)');
  horizonLine.addColorStop(0.5, 'rgba(56, 189, 248, 0.62)');
  horizonLine.addColorStop(0.75, 'rgba(139, 92, 246, 0.35)');
  horizonLine.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.strokeStyle = horizonLine;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();

  const spot = ctx.createRadialGradient(w * 0.5, floorY + 5, 8, w * 0.5, floorY + 5, Math.min(w, h) * 0.34);
  spot.addColorStop(0, 'rgba(59, 130, 246, 0.28)');
  spot.addColorStop(0.55, 'rgba(139, 92, 246, 0.12)');
  spot.addColorStop(1, 'rgba(3, 5, 12, 0)');
  ctx.fillStyle = spot;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, floorY + 5, Math.min(w, h) * 0.3, 20, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Full-resolution connected-component studio matte:
 * Operates at native video resolution (e.g. 848x480) instead of downscaled blocks and protects
 * skin tones, highlights, eyes, teeth, chest logo, and shoes so zero edges of the presenter are eaten.
 */
function buildStudioMatteBuffer(sampleCtx, video, state) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const total = vw * vh;

  if (state.vw !== vw || state.vh !== vh) {
    state.vw = vw;
    state.vh = vh;
    state.sampleCanvas.width = vw;
    state.sampleCanvas.height = vh;
    state.isCandidate = new Uint8Array(total);
    state.compVisited = new Uint8Array(total);
    state.bgMask = new Uint8Array(total);
    state.queue = new Int32Array(total);
    state.compIndices = new Int32Array(total);
    state.maskBytes = new Uint8Array(total);
  }

  const { isCandidate, compVisited, bgMask, queue, compIndices, maskBytes } = state;

  sampleCtx.drawImage(video, 0, 0, vw, vh);
  const srcData = sampleCtx.getImageData(0, 0, vw, vh).data;

  bgMask.fill(0);
  compVisited.fill(0);

  for (let i = 0; i < total; i += 1) {
    const idx4 = i * 4;
    const r = srcData[idx4];
    const g = srcData[idx4 + 1];
    const b = srcData[idx4 + 2];
    const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const chroma = maxC - minC;
    const lum = (r + g + b) / 3;
    // Strictly bright neutral studio gray/white (preserves warm skin highlights & outfit edges)
    isCandidate[i] = chroma < 22 && lum > 168 ? 1 : 0;
  }

  for (let start = 0; start < total; start += 1) {
    if (!isCandidate[start] || compVisited[start]) continue;

    let head = 0;
    let tail = 0;
    let compLen = 0;
    let touchesBorder = false;
    let sumLum = 0;
    let sumX = 0;
    let sumY = 0;

    compVisited[start] = 1;
    queue[tail++] = start;

    while (head < tail) {
      const cur = queue[head++];
      compIndices[compLen++] = cur;
      const cx = cur % vw;
      const cy = (cur - cx) / vw;
      const cur4 = cur * 4;
      sumLum += (srcData[cur4] + srcData[cur4 + 1] + srcData[cur4 + 2]) / 3;
      sumX += cx;
      sumY += cy;
      if (cx === 0 || cx === vw - 1 || cy === 0 || cy === vh - 1) {
        touchesBorder = true;
      }

      if (cx > 0) {
        const n = cur - 1;
        if (isCandidate[n] && !compVisited[n]) {
          compVisited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (cx < vw - 1) {
        const n = cur + 1;
        if (isCandidate[n] && !compVisited[n]) {
          compVisited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (cy > 0) {
        const n = cur - vw;
        if (isCandidate[n] && !compVisited[n]) {
          compVisited[n] = 1;
          queue[tail++] = n;
        }
      }
      if (cy < vh - 1) {
        const n = cur + vw;
        if (isCandidate[n] && !compVisited[n]) {
          compVisited[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    const avgLum = sumLum / Math.max(1, compLen);
    const avgX = sumX / Math.max(1, compLen);
    const avgY = sumY / Math.max(1, compLen);
    const isOuterElbowGap =
      compLen >= 10 &&
      avgLum > 176 &&
      avgY > vh * 0.22 &&
      Math.abs(avgX - vw * 0.5) > vw * 0.06;
    const isLowerPocket = compLen >= 8 && avgLum > 176 && avgY > vh * 0.36;

    if (touchesBorder || compLen >= 90 || isOuterElbowGap || isLowerPocket) {
      for (let k = 0; k < compLen; k += 1) {
        bgMask[compIndices[k]] = 1;
      }
    }
  }

  for (let y = 0; y < vh; y += 1) {
    for (let x = 0; x < vw; x += 1) {
      const idx = y * vw + x;
      if (bgMask[idx]) {
        maskBytes[idx] = 0;
        continue;
      }

      let bgNeighbors = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= vh) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          if (nx < 0 || nx >= vw) continue;
          if (bgMask[ny * vw + nx]) bgNeighbors += 1;
        }
      }

      if (bgNeighbors === 0) {
        maskBytes[idx] = 255;
      } else {
        const idx4 = idx * 4;
        const r = srcData[idx4];
        const g = srcData[idx4 + 1];
        const b = srcData[idx4 + 2];
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        const lum = (r + g + b) / 3;
        // Only softly feather bright neutral studio spill; keep skin & clothing 100% solid
        if (chroma < 24 && lum > 152) {
          const edgeAlpha = Math.max(115, 255 - bgNeighbors * 24);
          maskBytes[idx] = Math.round(edgeAlpha);
        } else {
          maskBytes[idx] = 255;
        }
      }
    }
  }

  return maskBytes;
}

export const WelcomeIntro = () => {
  const navigate = useNavigate();
  const { user, updateUserProfile } = useAuth();

  const videoRef = useRef(null);
  const canvasRef = useRef(null);

  const [activeSection, setActiveSection] = useState('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [savingExit, setSavingExit] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [canvasFailed, setCanvasFailed] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(11);

  const userMutedRef = useRef(false);
  const userIdRef = useRef(user?.id);
  const updateProfileRef = useRef(updateUserProfile);
  useEffect(() => {
    userIdRef.current = user?.id;
    updateProfileRef.current = updateUserProfile;
  }, [user?.id, updateUserProfile]);

  const markIntroCompleted = async () => {
    sessionStorage.setItem('fittrack_visited_intro', '1');
    if (user?.id) {
      localStorage.setItem(`fittrack_intro_seen_${user.id}`, 'true');
    }
    sessionStorage.removeItem('fittrack_just_logged_in');
    try {
      await updateUserProfile({ intro_completed: true });
    } catch (e) {}
  };

  const handleGetStarted = async () => {
    if (savingExit) return;
    setSavingExit(true);
    setMobileMenuOpen(false);
    sessionStorage.setItem('fittrack_visited_intro', '1');
    if (user) {
      await markIntroCompleted();
      setSavingExit(false);
      navigate('/dashboard');
    } else {
      setSavingExit(false);
      navigate('/register');
    }
  };

  const handleLoginNav = () => {
    setMobileMenuOpen(false);
    sessionStorage.setItem('fittrack_visited_intro', '1');
    navigate('/login');
  };

  const scrollToSection = (sectionId) => {
    setActiveSection(sectionId);
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Highlight active navigation link cleanly while scrolling
  useEffect(() => {
    const sections = ['home', 'features', 'about']
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    if (!sections.length || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { threshold: [0.25, 0.5], rootMargin: '-80px 0px -30% 0px' }
    );

    sections.forEach((sec) => observer.observe(sec));
    return () => observer.disconnect();
  }, []);

  // Start unmuted playback when browser allows; smoothly fall back to muted until first gesture if blocked
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return undefined;

    let cancelled = false;
    const startAudioVideo = async () => {
      try {
        vid.muted = false;
        vid.volume = 1.0;
        await vid.play();
        if (!cancelled) setIsMuted(false);
      } catch (err) {
        if (!cancelled) {
          vid.muted = true;
          setIsMuted(true);
          vid.play().catch(() => {});
        }
      }
    };
    startAudioVideo();

    const unlockOnGesture = (e) => {
      if (cancelled || userMutedRef.current) return;
      if (e?.target?.closest?.('[data-audio-toggle]')) return;
      if (vid.muted) {
        vid.muted = false;
        vid.volume = 1.0;
        vid.play().catch(() => {});
        setIsMuted(false);
      }
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    };

    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture, { passive: true });

    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
      vid.pause();
    };
  }, []);

  const handleToggleAudio = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const nextMuted = !vid.muted;
    userMutedRef.current = nextMuted;
    vid.muted = nextMuted;
    if (!nextMuted) {
      vid.volume = 1.0;
      vid.play().catch(() => {});
    }
    setIsMuted(nextMuted);
  };

  // Open the Login page automatically once the 11-second introduction script completes
  useEffect(() => {
    const startAt = Date.now();
    const tickId = setInterval(() => {
      const elapsed = Date.now() - startAt;
      const remaining = Math.max(0, Math.ceil((INTRO_DURATION_MS - elapsed) / 1000));
      setSecondsLeft(remaining);
    }, 250);

    const redirectId = setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.pause();
      }
      sessionStorage.setItem('fittrack_visited_intro', '1');
      if (userIdRef.current) {
        localStorage.setItem(`fittrack_intro_seen_${userIdRef.current}`, 'true');
      }
      sessionStorage.removeItem('fittrack_just_logged_in');
      updateProfileRef.current?.({ intro_completed: true }).catch?.(() => {});
      navigate(userIdRef.current ? '/dashboard' : '/login', { replace: true });
    }, INTRO_DURATION_MS);

    return () => {
      clearInterval(tickId);
      clearTimeout(redirectId);
    };
  }, [navigate]);

  // Render ultra-sharp 4K-upscaled presenter via WebGL Catmull-Rom shader + full-res edge-safe matte
  useEffect(() => {
    if (canvasFailed || videoError) return undefined;
    const outCanvas = canvasRef.current;
    if (!outCanvas) return undefined;

    let rafId = null;
    let alive = true;
    let lastVideoTime = -1;

    const sampleCanvas = document.createElement('canvas');
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sampleCtx) {
      setCanvasFailed(true);
      return undefined;
    }

    const matteState = {
      vw: 0,
      vh: 0,
      sampleCanvas,
      isCandidate: null,
      compVisited: null,
      bgMask: null,
      queue: null,
      compIndices: null,
      maskBytes: null,
    };

    const gl =
      outCanvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' }) ||
      outCanvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'high-performance' });

    if (gl) {
      const program = createProgram(gl, VERTEX_SHADER_SRC, FRAGMENT_SHADER_SRC);
      if (program) {
        const quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          gl.STATIC_DRAW
        );

        const posLoc = gl.getAttribLocation(program, 'aPos');
        const uVideoTex = gl.getUniformLocation(program, 'uVideoTex');
        const uMaskTex = gl.getUniformLocation(program, 'uMaskTex');
        const uVideoSize = gl.getUniformLocation(program, 'uVideoSize');
        const uRect = gl.getUniformLocation(program, 'uRect');
        const uTime = gl.getUniformLocation(program, 'uTime');

        const makeTex = () => {
          const tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          return tex;
        };

        const videoTex = makeTex();
        const maskTex = makeTex();
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

        const renderWebGL = (now) => {
          if (!alive) return;
          const vid = videoRef.current;
          if (!vid || vid.readyState < 2 || !vid.videoWidth || !vid.videoHeight) {
            rafId = requestAnimationFrame(renderWebGL);
            return;
          }

          try {
            const rect = outCanvas.getBoundingClientRect();
            const scale4k = Math.max(window.devicePixelRatio || 1, 2.5);
            const targetW = Math.min(3840, Math.max(480, Math.round(rect.width * scale4k)));
            const targetH = Math.min(2160, Math.max(480, Math.round(rect.height * scale4k)));
            if (outCanvas.width !== targetW || outCanvas.height !== targetH) {
              outCanvas.width = targetW;
              outCanvas.height = targetH;
            }
            gl.viewport(0, 0, targetW, targetH);

            const vw = vid.videoWidth;
            const vh = vid.videoHeight;

            if (vid.currentTime !== lastVideoTime || matteState.vw !== vw) {
              lastVideoTime = vid.currentTime;
              const maskBytes = buildStudioMatteBuffer(sampleCtx, vid, matteState);

              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, videoTex);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, vid);

              gl.activeTexture(gl.TEXTURE1);
              gl.bindTexture(gl.TEXTURE_2D, maskTex);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, vw, vh, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, maskBytes);
            }

            const scale = Math.min(targetW / (vw * 0.46), targetH / vh) * 0.96;
            const drawW = vw * scale;
            const drawH = vh * scale;
            const dx = (targetW - drawW) / 2;
            const dy = (targetH - drawH) * 0.5;

            gl.useProgram(program);
            gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
            gl.enableVertexAttribArray(posLoc);
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

            gl.uniform1i(uVideoTex, 0);
            gl.uniform1i(uMaskTex, 1);
            gl.uniform2f(uVideoSize, vw, vh);
            gl.uniform4f(uRect, dx / targetW, dy / targetH, drawW / targetW, drawH / targetH);
            gl.uniform1f(uTime, now / 1000);

            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          } catch (err) {
            setCanvasFailed(true);
            return;
          }

          rafId = requestAnimationFrame(renderWebGL);
        };

        rafId = requestAnimationFrame(renderWebGL);

        return () => {
          alive = false;
          if (rafId) cancelAnimationFrame(rafId);
          gl.deleteTexture(videoTex);
          gl.deleteTexture(maskTex);
          gl.deleteBuffer(quadBuf);
          gl.deleteProgram(program);
        };
      }
    }

    // Fallback high-resolution Canvas 2D path if WebGL is unavailable
    const maskCanvas = document.createElement('canvas');
    const maskCtx = maskCanvas.getContext('2d');
    const fgCanvas = document.createElement('canvas');
    const fgCtx = fgCanvas.getContext('2d');
    const outCtx = outCanvas.getContext('2d');
    if (!maskCtx || !fgCtx || !outCtx) {
      setCanvasFailed(true);
      return undefined;
    }

    let maskImgData = null;

    const render2D = (now) => {
      if (!alive) return;
      const vid = videoRef.current;
      if (!vid || vid.readyState < 2 || !vid.videoWidth || !vid.videoHeight) {
        rafId = requestAnimationFrame(render2D);
        return;
      }

      try {
        const rect = outCanvas.getBoundingClientRect();
        const scale4k = Math.max(window.devicePixelRatio || 1, 2);
        const targetW = Math.min(3840, Math.max(480, Math.round(rect.width * scale4k)));
        const targetH = Math.min(2160, Math.max(480, Math.round(rect.height * scale4k)));
        if (outCanvas.width !== targetW || outCanvas.height !== targetH) {
          outCanvas.width = targetW;
          outCanvas.height = targetH;
        }

        const vw = vid.videoWidth;
        const vh = vid.videoHeight;
        if (vid.currentTime !== lastVideoTime || matteState.vw !== vw) {
          lastVideoTime = vid.currentTime;
          const maskBytes = buildStudioMatteBuffer(sampleCtx, vid, matteState);
          if (maskCanvas.width !== vw || maskCanvas.height !== vh) {
            maskCanvas.width = vw;
            maskCanvas.height = vh;
            fgCanvas.width = vw;
            fgCanvas.height = vh;
            maskImgData = maskCtx.createImageData(vw, vh);
          }
          const out = maskImgData.data;
          for (let i = 0; i < maskBytes.length; i += 1) {
            const i4 = i * 4;
            out[i4] = 255;
            out[i4 + 1] = 255;
            out[i4 + 2] = 255;
            out[i4 + 3] = maskBytes[i];
          }
          maskCtx.putImageData(maskImgData, 0, 0);

          fgCtx.clearRect(0, 0, vw, vh);
          fgCtx.globalCompositeOperation = 'source-over';
          fgCtx.drawImage(vid, 0, 0, vw, vh);
          fgCtx.globalCompositeOperation = 'destination-in';
          fgCtx.imageSmoothingEnabled = true;
          fgCtx.drawImage(maskCanvas, 0, 0, vw, vh);
          fgCtx.globalCompositeOperation = 'source-over';
        }

        drawHeroStudioBackdrop(outCtx, targetW, targetH, now / 1000);
        const scale = Math.min(targetW / (vw * 0.46), targetH / vh) * 0.96;
        const drawW = vw * scale;
        const drawH = vh * scale;
        const dx = (targetW - drawW) / 2;
        const dy = (targetH - drawH) * 0.5;
        outCtx.imageSmoothingEnabled = true;
        outCtx.imageSmoothingQuality = 'high';
        outCtx.drawImage(fgCanvas, dx, dy, drawW, drawH);
      } catch (err) {
        setCanvasFailed(true);
        return;
      }

      rafId = requestAnimationFrame(render2D);
    };

    rafId = requestAnimationFrame(render2D);
    return () => {
      alive = false;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [canvasFailed, videoError]);

  const navItems = [
    { id: 'home', label: 'Home' },
    { id: 'features', label: 'Features' },
    { id: 'about', label: 'About' },
  ];

  return (
    <div className="welcome-gradient-bg min-h-screen w-full overflow-x-hidden bg-gradient-to-br from-[#03050c] via-[#091124] to-[#050816] text-slate-100 relative">
      {/* Subtle Ambient Electric-Blue & Purple Glow Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="intro-ambient-orb absolute -top-28 -left-20 w-[440px] h-[440px] rounded-full bg-blue-600/15 blur-[130px]" />
        <div className="intro-ambient-orb absolute top-1/3 -right-24 w-[420px] h-[420px] rounded-full bg-purple-600/15 blur-[130px]" />
        <div className="intro-ambient-orb absolute -bottom-24 left-1/3 w-[380px] h-[380px] rounded-full bg-cyan-500/10 blur-[120px]" />
      </div>

      {/* SLEEK TRANSPARENT NAVIGATION BAR */}
      <header className="intro-enter-header sticky top-0 z-40 w-full bg-[#030612]/70 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Logo */}
          <button
            type="button"
            onClick={() => scrollToSection('home')}
            className="flex items-center gap-2.5 text-left focus:outline-none group"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-blue-500/30 group-hover:scale-105 transition">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg sm:text-xl font-black tracking-tight bg-gradient-to-r from-white via-blue-200 to-cyan-400 bg-clip-text text-transparent">
              FITTRACK AI
            </span>
          </button>

          {/* Desktop Navigation Links */}
          <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-1.5 bg-white/[0.03] border border-white/10 rounded-full p-1">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-4 py-1.5 rounded-full text-sm font-semibold transition-all duration-200 ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/30'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Desktop Login & Mobile Toggle */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleLoginNav}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-blue-400/50 text-sm font-bold text-slate-100 transition shadow-sm"
            >
              <LogIn className="w-4 h-4 text-blue-400" />
              <span>Login</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 rounded-xl bg-white/[0.06] border border-white/15 text-slate-200 hover:text-white transition"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#050917]/95 backdrop-blur-xl px-4 py-3 space-y-1.5">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`w-full text-left px-4 py-2.5 rounded-xl text-sm font-semibold transition ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-600/90 to-indigo-600/90 text-white'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleLoginNav}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600/20 border border-blue-400/35 text-sm font-bold text-blue-200 hover:bg-blue-600/30 transition"
            >
              <LogIn className="w-4 h-4" />
              <span>Login</span>
            </button>
          </div>
        )}
      </header>

      {/* HERO SECTION */}
      <section
        id="home"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 sm:pt-10 sm:pb-16 lg:py-12"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* LEFT SIDE */}
          <div className="lg:col-span-6 space-y-5 sm:space-y-6">
            <div className="intro-enter-hero inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-950/60 border border-blue-400/35 shadow-[0_0_25px_rgba(59,130,246,0.22)]">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-[11px] sm:text-xs font-extrabold tracking-widest uppercase text-blue-200">
                AI POWERED FITNESS PLATFORM
              </span>
            </div>

            <h1 className="intro-enter-hero text-3xl sm:text-5xl xl:text-[3.4rem] font-black tracking-tight leading-[1.08] text-white">
              TRANSFORM YOUR{' '}
              <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-indigo-400 bg-clip-text text-transparent">
                BODY.
              </span>
              <br />
              <span className="bg-gradient-to-r from-blue-400 via-purple-400 to-cyan-300 bg-clip-text text-transparent">
                ELEVATE
              </span>{' '}
              YOUR LIFE.
            </h1>

            <p className="intro-enter-sub text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl font-medium">
              Your personal AI fitness companion for smarter workouts, personalized nutrition and measurable results.
            </p>

            {/* Primary & Secondary Action Buttons */}
            <div className="intro-enter-panel flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={handleGetStarted}
                disabled={savingExit}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-500 hover:via-indigo-500 hover:to-purple-500 text-white font-extrabold text-sm sm:text-base shadow-[0_0_32px_rgba(59,130,246,0.42)] hover:shadow-[0_0_40px_rgba(99,102,241,0.6)] transition-all duration-200 disabled:opacity-60"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-blue-400/50 backdrop-blur-md text-slate-100 font-bold text-sm sm:text-base transition-all duration-200"
              >
                <span>Explore Features</span>
                <ChevronDown className="w-4 h-4 text-cyan-400" />
              </button>
            </div>

            {/* Trust Tagline & 11s Auto-Login Indicator */}
            <div className="intro-enter-panel pt-2 flex flex-wrap items-center gap-3 text-xs sm:text-sm font-semibold text-slate-400">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-gradient-to-r from-blue-400 to-purple-400" />
                <span>Train Smarter. Eat Better. Live Stronger.</span>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-950/60 border border-blue-400/25 text-[11px] font-mono text-blue-300">
                Opening Login in {secondsLeft}s
              </span>
            </div>
          </div>

          {/* RIGHT SIDE: Prominent Looping Muted Male AI Presenter Video */}
          <div className="intro-enter-stage lg:col-span-6 relative">
            {/* Soft Electric-Blue / Purple Ambient Halo Behind Presenter Container */}
            <div className="pointer-events-none absolute -inset-4 rounded-[2rem] bg-gradient-to-tr from-blue-600/20 via-purple-600/15 to-cyan-500/20 blur-2xl opacity-75" />

            <div className="relative h-[420px] sm:h-[520px] lg:h-[570px] w-full rounded-3xl bg-[#040711]/85 border border-blue-400/25 backdrop-blur-xl shadow-[0_20px_70px_rgba(37,99,235,0.22)] overflow-hidden flex items-center justify-center">
              {!videoError && (
                <video
                  ref={videoRef}
                  src={WELCOME_VIDEO_SRC}
                  autoPlay
                  loop
                  playsInline
                  controls={false}
                  preload="auto"
                  onLoadedMetadata={() => setVideoReady(true)}
                  onCanPlay={() => setVideoReady(true)}
                  onVolumeChange={(e) => setIsMuted(Boolean(e.currentTarget.muted))}
                  onError={() => {
                    setVideoError(true);
                    setVideoReady(true);
                  }}
                  className={
                    canvasFailed
                      ? 'w-full h-full object-contain pointer-events-none'
                      : 'sr-only'
                  }
                  aria-label="FitTrack AI Male Fitness Presenter Video"
                />
              )}

              {!canvasFailed && !videoError && (
                <canvas
                  ref={canvasRef}
                  onClick={() => {
                    if (isMuted) handleToggleAudio();
                  }}
                  className="w-full h-full block cursor-pointer"
                  aria-label="FitTrack AI Presenter Video Showcase"
                />
              )}

              {!videoError && (
                <button
                  type="button"
                  data-audio-toggle="true"
                  onClick={handleToggleAudio}
                  aria-label={isMuted ? 'Unmute introduction audio' : 'Mute introduction audio'}
                  className={`absolute bottom-3.5 right-3.5 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full backdrop-blur-md border text-xs font-bold shadow-lg transition ${
                    isMuted
                      ? 'bg-amber-500/20 border-amber-400/45 text-amber-200 hover:bg-amber-500/30'
                      : 'bg-slate-950/75 border-cyan-400/40 text-cyan-200 hover:bg-slate-900/90'
                  }`}
                >
                  {isMuted ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5 text-amber-300" />
                      <span>Tap to Unmute</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
                      <span>Sound On</span>
                    </>
                  )}
                </button>
              )}

              {videoError && (
                <div className="flex flex-col items-center justify-center p-6 text-center">
                  <AlertTriangle className="w-10 h-10 text-amber-400 mb-3" />
                  <p className="text-sm font-bold text-white">Presenter video could not be loaded.</p>
                </div>
              )}

              {!videoReady && !videoError && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2.5 bg-[#040711]/85 backdrop-blur-sm">
                  <div className="w-9 h-9 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs font-semibold text-blue-200">Loading AI Presenter...</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* FITNESS FEATURE HIGHLIGHTS SECTION */}
      <section
        id="features"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 border-t border-white/10"
      >
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12 space-y-3">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-xs font-bold uppercase tracking-widest text-cyan-300">
            Platform Highlights
          </span>
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
            Intelligent Tools Built for{' '}
            <span className="bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
              Every Goal
            </span>
          </h2>
          <p className="text-sm sm:text-base text-slate-400">
            AI computer vision, personalized programming, nutrition planning, and analytics united in one seamless experience.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
          {FEATURE_CARDS.map((card, idx) => {
            const Icon = card.Icon;
            return (
              <article
                key={card.id}
                style={{ animationDelay: `${0.06 * idx}s` }}
                className={`intro-enter-feature rounded-3xl p-6 bg-slate-900/55 backdrop-blur-xl border border-white/10 ${card.glow} hover:-translate-y-1 transition-all duration-300 flex flex-col`}
              >
                <div
                  className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${card.accent} border flex items-center justify-center mb-5 shadow-inner`}
                >
                  <Icon className="w-6 h-6" />
                </div>

                <h3 className="text-lg font-extrabold text-white mb-4 tracking-tight">
                  {card.title}
                </h3>

                <ul className="space-y-2.5 flex-1">
                  {card.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-slate-300">
                      <CheckCircle2 className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      {/* STATISTICS / CORE CAPABILITIES SECTION */}
      <section
        id="about"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 border-t border-white/10"
      >
        <div className="rounded-3xl bg-gradient-to-br from-slate-900/80 via-[#0a132c]/80 to-slate-950/90 border border-white/10 backdrop-blur-xl p-6 sm:p-10 shadow-2xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 sm:mb-10">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-widest text-purple-300">
                Why FitTrack AI
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white mt-1.5 tracking-tight">
                Engineered for Real-World Fitness Results
              </h2>
            </div>
            <p className="text-sm text-slate-400 max-w-md">
              Built around structured training, tailored diets, live pose detection, and consistent progress monitoring.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PLATFORM_PILLARS.map((pillar) => {
              const Icon = pillar.Icon;
              return (
                <div
                  key={pillar.id}
                  className="rounded-2xl p-5 bg-white/[0.03] hover:bg-white/[0.06] border border-white/10 hover:border-blue-400/30 transition-all duration-300"
                >
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-4 ${pillar.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-extrabold text-white mb-2">
                    {pillar.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SLEEK FOOTER */}
      <footer className="relative z-10 border-t border-white/10 bg-[#02040a]/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-600 to-cyan-400 flex items-center justify-center">
              <Activity className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm font-bold text-slate-200">
              FITTRACK AI — <span className="text-slate-400 font-medium">Train Smarter. Eat Better. Live Stronger.</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleLoginNav}
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-300 hover:text-white hover:bg-white/5 transition"
            >
              Login
            </button>
            <button
              type="button"
              onClick={handleGetStarted}
              disabled={savingExit}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-xs sm:text-sm font-extrabold text-white shadow-md shadow-blue-500/25 transition"
            >
              Get Started
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
