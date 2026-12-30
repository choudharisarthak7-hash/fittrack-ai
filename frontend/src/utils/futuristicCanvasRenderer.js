/**
 * Procedural 60fps futuristic AI fitness background renderer.
 * Draws a deep midnight-navy cosmos with volumetric neon lighting sweeps,
 * a receding 3D perspective cyber grid, layered energy waves, holographic
 * HUD orbital rings, and a connected neural particle network.
 */

const PALETTE = [
  { r: 34, g: 211, b: 238 }, // Cyan (#22d3ee)
  { r: 59, g: 130, b: 246 }, // Electric blue (#3b82f6)
  { r: 168, g: 85, b: 247 }, // Neon purple (#a855f7)
  { r: 56, g: 189, b: 248 }, // Sky glow (#38bdf8)
];

function seededUnit(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createParticleField(count = 44) {
  const total = Math.max(8, Math.min(80, Math.floor(count)));
  const particles = [];
  for (let i = 0; i < total; i += 1) {
    const u1 = seededUnit(i + 1);
    const u2 = seededUnit(i * 3 + 7);
    const u3 = seededUnit(i * 5 + 13);
    const u4 = seededUnit(i * 7 + 19);
    particles.push({
      xNorm: u1,
      yNorm: u2,
      vx: (u3 - 0.5) * 0.022,
      vy: -(0.008 + u4 * 0.018),
      radius: 1.4 + u3 * 2.2,
      phase: u1 * Math.PI * 2,
      colorIdx: i % PALETTE.length,
    });
  }
  return particles;
}

export function stepParticleField(particles, dtSec = 0.016) {
  const dt = Math.max(0, Math.min(0.05, dtSec));
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    p.xNorm += p.vx * dt;
    p.yNorm += p.vy * dt;
    if (p.yNorm < -0.04) p.yNorm = 1.04;
    if (p.yNorm > 1.04) p.yNorm = -0.04;
    if (p.xNorm < -0.04) p.xNorm = 1.04;
    if (p.xNorm > 1.04) p.xNorm = -0.04;
  }
}

export function renderFuturisticFrame(ctx, width, height, elapsedSec, particles, options = {}) {
  if (!ctx || width <= 0 || height <= 0) return;

  const variant = options.variant || 'welcome';
  const showGrid = options.showHolGrid !== false;
  const showRings = options.showRings !== false;
  const maxLinkDist = Math.min(155, Math.max(95, width * 0.125));
  const horizonY = height * (variant === 'dashboard' ? 0.62 : 0.56);

  ctx.clearRect(0, 0, width, height);

  // 1. Deep Midnight Navy Base Gradient
  const baseGrad = ctx.createLinearGradient(0, 0, width * 0.65, height);
  baseGrad.addColorStop(0, '#020512');
  baseGrad.addColorStop(0.52, '#051029');
  baseGrad.addColorStop(1, '#030617');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Smoothly Moving Volumetric Neon Lighting Orbs (Cyan, Electric Blue, Purple)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const orb1X = width * (0.22 + Math.sin(elapsedSec * 0.35) * 0.11);
  const orb1Y = height * (0.26 + Math.cos(elapsedSec * 0.28) * 0.08);
  const orb1 = ctx.createRadialGradient(orb1X, orb1Y, 0, orb1X, orb1Y, width * 0.42);
  orb1.addColorStop(0, 'rgba(6, 182, 212, 0.24)');
  orb1.addColorStop(0.45, 'rgba(37, 99, 235, 0.10)');
  orb1.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, width, height);

  const orb2X = width * (0.76 + Math.cos(elapsedSec * 0.3) * 0.1);
  const orb2Y = height * (0.34 + Math.sin(elapsedSec * 0.33) * 0.09);
  const orb2 = ctx.createRadialGradient(orb2X, orb2Y, 0, orb2X, orb2Y, width * 0.4);
  orb2.addColorStop(0, 'rgba(139, 92, 246, 0.22)');
  orb2.addColorStop(0.45, 'rgba(59, 130, 246, 0.10)');
  orb2.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, width, height);

  // Diagonal futuristic energy beam sweep
  const sweepProgress = ((elapsedSec * 0.14) % 1.4) - 0.2;
  const beamX = width * sweepProgress;
  const beamGrad = ctx.createLinearGradient(beamX - 180, 0, beamX + 220, height);
  beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
  beamGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.08)');
  beamGrad.addColorStop(1, 'rgba(168, 85, 247, 0)');
  ctx.fillStyle = beamGrad;
  ctx.fillRect(0, 0, width, height);

  // 3. Receding 3D Perspective Cyber Horizon Grid
  if (showGrid) {
    const horizonGlow = ctx.createLinearGradient(0, horizonY - 26, 0, horizonY + 42);
    horizonGlow.addColorStop(0, 'rgba(34, 211, 238, 0)');
    horizonGlow.addColorStop(0.45, 'rgba(34, 211, 238, 0.22)');
    horizonGlow.addColorStop(0.6, 'rgba(139, 92, 246, 0.14)');
    horizonGlow.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, horizonY - 26, width, 68);

    const floorHeight = height - horizonY;
    const vanishX = width * 0.5 + Math.sin(elapsedSec * 0.22) * (width * 0.025);

    ctx.lineWidth = 1;
    const rayCount = 16;
    for (let i = -rayCount; i <= rayCount; i += 1) {
      const ratio = i / rayCount;
      const bottomX = vanishX + ratio * width * 1.45;
      const edgeFade = Math.max(0.06, 0.34 - Math.abs(ratio) * 0.25);
      ctx.strokeStyle = `rgba(34, 211, 238, ${edgeFade.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(vanishX, horizonY);
      ctx.lineTo(bottomX, height);
      ctx.stroke();
    }

    const rowCount = 12;
    const scrollPhase = (elapsedSec * 0.42) % 1;
    for (let r = 0; r < rowCount; r += 1) {
      const t = (r + scrollPhase) / rowCount;
      const depth = t * t * 0.9 + t * 0.1;
      const y = horizonY + depth * floorHeight;
      const alpha = Math.min(0.42, 0.05 + depth * 0.36);
      ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
  }

  // 4. Layered Neon Sinusoidal Energy Waves
  const waveSpecs = [
    { amp: 22, freq: 0.0052, speed: 1.15, offsetY: -6, width: 2.2, color: 'rgba(34, 211, 238, 0.46)', glow: 'rgba(34, 211, 238, 0.14)' },
    { amp: 16, freq: 0.0074, speed: -0.9, offsetY: 8, width: 1.6, color: 'rgba(96, 165, 250, 0.38)', glow: 'rgba(59, 130, 246, 0.12)' },
    { amp: 26, freq: 0.0041, speed: 0.68, offsetY: 18, width: 1.4, color: 'rgba(168, 85, 247, 0.32)', glow: 'rgba(168, 85, 247, 0.10)' },
  ];
  const stepX = Math.max(16, Math.floor(width / 48));
  for (let w = 0; w < waveSpecs.length; w += 1) {
    const wave = waveSpecs[w];
    const traceWave = () => {
      ctx.beginPath();
      for (let x = 0; x <= width + stepX; x += stepX) {
        const y =
          horizonY +
          wave.offsetY +
          Math.sin(x * wave.freq + elapsedSec * wave.speed) * wave.amp +
          Math.cos(x * wave.freq * 0.45 - elapsedSec * 0.6) * (wave.amp * 0.35);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    };
    ctx.strokeStyle = wave.glow;
    ctx.lineWidth = wave.width * 5;
    traceWave();
    ctx.stroke();

    ctx.strokeStyle = wave.color;
    ctx.lineWidth = wave.width;
    traceWave();
    ctx.stroke();
  }

  // 5. Futuristic Holographic HUD Orbital Scanner Rings
  if (showRings) {
    const ringX = variant === 'welcome' ? width * 0.5 : (width >= 768 ? width * 0.72 : width * 0.5);
    const ringY = variant === 'welcome' ? height * 0.48 : height * 0.44;
    const baseR = Math.min(width, height) * (variant === 'welcome' ? 0.42 : 0.24);

    ctx.save();
    ctx.translate(ringX, ringY);

    // Outer dashed cyan ring
    ctx.save();
    ctx.rotate(elapsedSec * 0.22);
    ctx.setLineDash([28, 16, 8, 16]);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Inner counter-rotating violet energy arc
    ctx.save();
    ctx.rotate(-elapsedSec * 0.32);
    ctx.setLineDash([42, 26]);
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.26)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Orbiting telemetry node on outer circle
    const orbAngle = elapsedSec * 0.75;
    const dotX = Math.cos(orbAngle) * baseR;
    const dotY = Math.sin(orbAngle) * baseR;
    const dotGlow = ctx.createRadialGradient(dotX, dotY, 0, dotX, dotY, 16);
    dotGlow.addColorStop(0, 'rgba(34, 211, 238, 0.9)');
    dotGlow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = dotGlow;
    ctx.beginPath();
    ctx.arc(dotX, dotY, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 6. Connected AI Neural Network & Glowing Rising Particles
  const coords = new Array(particles.length);
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    const wobble = Math.sin(elapsedSec * 1.4 + p.phase) * 8;
    const px = p.xNorm * width + wobble;
    const py = p.yNorm * height;
    coords[i] = { x: px, y: py, p };

    const c = PALETTE[p.colorIdx];
    const pulse = 0.65 + 0.35 * Math.sin(elapsedSec * 2.1 + p.phase);
    const haloRadius = p.radius * 5.2;
    const halo = ctx.createRadialGradient(px, py, 0, px, py, haloRadius);
    halo.addColorStop(0, `rgba(${c.r}, ${c.g}, ${c.b}, ${(0.72 * pulse).toFixed(3)})`);
    halo.addColorStop(0.35, `rgba(${c.r}, ${c.g}, ${c.b}, ${(0.22 * pulse).toFixed(3)})`);
    halo.addColorStop(1, `rgba(${c.r}, ${c.g}, ${c.b}, 0)`);

    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(px, py, haloRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(224, 242, 254, ${(0.85 * pulse).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, p.radius * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw neural constellation links between nearby particles
  ctx.lineWidth = 0.9;
  for (let i = 0; i < coords.length; i += 1) {
    const a = coords[i];
    for (let j = i + 1; j < coords.length; j += 1) {
      const b = coords[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist < maxLinkDist) {
        const lineAlpha = (1 - dist / maxLinkDist) * 0.24;
        ctx.strokeStyle = `rgba(56, 189, 248, ${lineAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}
