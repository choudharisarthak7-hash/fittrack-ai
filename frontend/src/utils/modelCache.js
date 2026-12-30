import { useCallback, useEffect, useState } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const WORKOUT_MODEL_PATHS = {
  male: '/models/human_male.glb?v=opt2',
  female: '/models/human_female.glb?v=opt2',
};

const modelRegistry = new Map();
const modelListeners = new Map();
let sharedLoader = null;

function getSharedLoader() {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
  }
  return sharedLoader;
}

export function resolveModelUrl(genderOrUrl = 'male') {
  if (typeof genderOrUrl === 'string' && genderOrUrl.includes('/')) {
    return genderOrUrl;
  }
  return genderOrUrl === 'female' ? WORKOUT_MODEL_PATHS.female : WORKOUT_MODEL_PATHS.male;
}

function getDefaultEntry(url) {
  return {
    url,
    status: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
    progress: 0,
    loadedBytes: 0,
    totalBytes: 0,
    gltf: null,
    error: null,
    loadTimeMs: 0,
    promise: null,
  };
}

function notifyListeners(url) {
  const entry = modelRegistry.get(url) || getDefaultEntry(url);
  const subs = modelListeners.get(url);
  if (!subs) return;
  const snapshot = {
    url: entry.url,
    status: entry.status,
    progress: entry.progress,
    loadedBytes: entry.loadedBytes,
    totalBytes: entry.totalBytes,
    gltf: entry.gltf,
    error: entry.error,
    loadTimeMs: entry.loadTimeMs,
  };
  subs.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // ignore subscriber render errors
    }
  });
}

export function getModelEntrySnapshot(genderOrUrl = 'male') {
  const url = resolveModelUrl(genderOrUrl);
  const entry = modelRegistry.get(url) || getDefaultEntry(url);
  return {
    url: entry.url,
    status: entry.status,
    progress: entry.progress,
    loadedBytes: entry.loadedBytes,
    totalBytes: entry.totalBytes,
    gltf: entry.gltf,
    error: entry.error,
    loadTimeMs: entry.loadTimeMs,
  };
}

export function subscribeModelState(genderOrUrl, callback) {
  const url = resolveModelUrl(genderOrUrl);
  if (!modelListeners.has(url)) {
    modelListeners.set(url, new Set());
  }
  const set = modelListeners.get(url);
  set.add(callback);
  return () => {
    set.delete(callback);
    if (set.size === 0) modelListeners.delete(url);
  };
}

async function fetchWithProgress(url, onProgress) {
  const res = await fetch(url, { cache: 'default' });
  if (!res.ok) {
    throw new Error(`Failed to fetch 3D model (${res.status} ${res.statusText || 'Error'})`);
  }

  const contentLengthHeader = res.headers?.get?.('content-length');
  const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) || 0 : 0;

  if (!res.body || typeof res.body.getReader !== 'function') {
    const ab = await res.arrayBuffer();
    onProgress?.(92, ab.byteLength, totalBytes || ab.byteLength);
    return ab;
  }

  const reader = res.body.getReader();
  const chunks = [];
  let loadedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength) {
      chunks.push(value);
      loadedBytes += value.byteLength;
      const pct = totalBytes > 0
        ? Math.min(92, Math.round((loadedBytes / totalBytes) * 92))
        : Math.min(85, 15 + Math.round((loadedBytes / (900 * 1024)) * 70));
      onProgress?.(pct, loadedBytes, totalBytes);
    }
  }

  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
}

function parseGlbArrayBuffer(arrayBuffer, url) {
  const loader = getSharedLoader();
  const resourcePath = url.slice(0, url.lastIndexOf('/') + 1);
  return new Promise((resolve, reject) => {
    loader.parse(
      arrayBuffer,
      resourcePath,
      (gltf) => resolve(gltf),
      (err) => reject(err instanceof Error ? err : new Error(String(err || 'GLB parse failed')))
    );
  });
}

/**
 * Loads and caches a GLB model once across the entire application, exposing real progress.
 */
export function loadWorkoutModel(genderOrUrl = 'male', { forceRetry = false } = {}) {
  const url = resolveModelUrl(genderOrUrl);
  const existing = modelRegistry.get(url);

  if (!forceRetry && existing) {
    if (existing.status === 'ready' && existing.gltf) {
      return Promise.resolve(existing.gltf);
    }
    if (existing.status === 'loading' && existing.promise) {
      return existing.promise;
    }
    if (existing.status === 'error') {
      return Promise.reject(existing.error || new Error('3D model failed to load'));
    }
  }

  const t0 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  const entry = {
    ...getDefaultEntry(url),
    status: 'loading',
    progress: 5,
  };
  modelRegistry.set(url, entry);
  notifyListeners(url);

  const loadPromise = (async () => {
    try {
      const arrayBuffer = await fetchWithProgress(url, (pct, loadedBytes, totalBytes) => {
        const cur = modelRegistry.get(url);
        if (!cur || cur.promise !== loadPromise) return;
        cur.progress = pct;
        cur.loadedBytes = loadedBytes;
        cur.totalBytes = totalBytes;
        notifyListeners(url);
      });

      const curBeforeParse = modelRegistry.get(url);
      if (curBeforeParse && curBeforeParse.promise === loadPromise) {
        curBeforeParse.progress = 95;
        notifyListeners(url);
      }

      const gltf = await parseGlbArrayBuffer(arrayBuffer, url);
      const t1 = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      const elapsed = Math.max(1, Math.round(t1 - t0));

      const doneEntry = {
        url,
        status: 'ready',
        progress: 100,
        loadedBytes: arrayBuffer.byteLength,
        totalBytes: arrayBuffer.byteLength,
        gltf,
        error: null,
        loadTimeMs: elapsed,
        promise: null,
      };
      modelRegistry.set(url, doneEntry);
      notifyListeners(url);
      return gltf;
    } catch (err) {
      const errorObj = err instanceof Error ? err : new Error('Failed to load 3D model');
      const errEntry = {
        ...getDefaultEntry(url),
        status: 'error',
        progress: 0,
        error: errorObj,
        promise: null,
      };
      modelRegistry.set(url, errEntry);
      notifyListeners(url);
      throw errorObj;
    }
  })();

  entry.promise = loadPromise;
  return loadPromise;
}

export function preloadWorkoutModel(genderOrUrl = 'male') {
  if (typeof fetch !== 'function') return Promise.resolve(null);
  return loadWorkoutModel(genderOrUrl).catch(() => null);
}

export function retryWorkoutModel(genderOrUrl = 'male') {
  return loadWorkoutModel(genderOrUrl, { forceRetry: true }).catch(() => null);
}

export function clearWorkoutModelCache(genderOrUrl = null) {
  if (genderOrUrl) {
    const url = resolveModelUrl(genderOrUrl);
    modelRegistry.delete(url);
    notifyListeners(url);
    return;
  }
  const urls = Array.from(modelRegistry.keys());
  modelRegistry.clear();
  urls.forEach(notifyListeners);
}

export function useWorkoutModel(genderOrUrl = 'male') {
  const url = resolveModelUrl(genderOrUrl);
  const [state, setState] = useState(() => getModelEntrySnapshot(url));

  useEffect(() => {
    setState(getModelEntrySnapshot(url));
    const unsub = subscribeModelState(url, setState);
    const snap = getModelEntrySnapshot(url);
    if (snap.status === 'idle') {
      loadWorkoutModel(url).catch(() => {});
    }
    return unsub;
  }, [url]);

  const retry = useCallback(() => {
    return loadWorkoutModel(url, { forceRetry: true }).catch(() => null);
  }, [url]);

  return {
    ...state,
    retry,
  };
}
