/**
 * Normalizes a compact `[x, y, z, vis]` or object `{x, y, z, visibility}` landmark cleanly.
 */
export function unpackLandmarkPoint(pt) {
  if (!pt) return { x: 0, y: 0, z: 0, visibility: 0 };
  if (Array.isArray(pt)) {
    return { x: pt[0] ?? 0, y: pt[1] ?? 0, z: pt[2] ?? 0, visibility: pt[3] ?? 1 };
  }
  return {
    x: pt.x ?? 0,
    y: pt.y ?? 0,
    z: pt.z ?? 0,
    visibility: pt.visibility ?? 1,
  };
}

/**
 * Synchronizes recorded MediaPipe skeleton landmarks & telemetry to an exact replay timestamp (ms).
 * Never invents fake body positions: interpolates only between two adjacent recorded frames
 * within 260ms, or falls back to the nearest recorded snapshot.
 */
export function findSyncedFrameAtTime(timeline, timeMs) {
  if (!Array.isArray(timeline) || timeline.length === 0) return null;

  const clampedMs = Math.max(0, timeMs);
  if (clampedMs <= timeline[0].t_ms) {
    const f = timeline[0];
    return {
      ...f,
      landmarks: Array.isArray(f.landmarks) ? f.landmarks.map(unpackLandmarkPoint) : [],
    };
  }
  const last = timeline[timeline.length - 1];
  if (clampedMs >= last.t_ms) {
    return {
      ...last,
      landmarks: Array.isArray(last.landmarks) ? last.landmarks.map(unpackLandmarkPoint) : [],
    };
  }

  let lo = 0;
  let hi = timeline.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (timeline[mid].t_ms === clampedMs) {
      const f = timeline[mid];
      return {
        ...f,
        landmarks: Array.isArray(f.landmarks) ? f.landmarks.map(unpackLandmarkPoint) : [],
      };
    }
    if (timeline[mid].t_ms < clampedMs) lo = mid + 1;
    else hi = mid - 1;
  }

  const idxA = Math.max(0, hi);
  const idxB = Math.min(timeline.length - 1, lo);
  const frameA = timeline[idxA];
  const frameB = timeline[idxB];
  const span = frameB.t_ms - frameA.t_ms;
  const alpha = span > 0 ? Math.max(0, Math.min(1, (clampedMs - frameA.t_ms) / span)) : 0;
  const nearest = alpha < 0.5 ? frameA : frameB;

  const lmsA = Array.isArray(frameA.landmarks) ? frameA.landmarks : [];
  const lmsB = Array.isArray(frameB.landmarks) ? frameB.landmarks : [];

  let syncedLandmarks = [];
  if (span <= 260 && lmsA.length >= 29 && lmsB.length >= 29) {
    syncedLandmarks = lmsA.map((rawA, i) => {
      const a = unpackLandmarkPoint(rawA);
      const b = unpackLandmarkPoint(lmsB[i]);
      if (a.visibility < 0.3 || b.visibility < 0.3) {
        return alpha < 0.5 ? a : b;
      }
      return {
        x: a.x + (b.x - a.x) * alpha,
        y: a.y + (b.y - a.y) * alpha,
        z: a.z + (b.z - a.z) * alpha,
        visibility: a.visibility + (b.visibility - a.visibility) * alpha,
      };
    });
  } else {
    syncedLandmarks = (Array.isArray(nearest.landmarks) ? nearest.landmarks : []).map(
      unpackLandmarkPoint
    );
  }

  return {
    ...nearest,
    landmarks: syncedLandmarks,
  };
}
