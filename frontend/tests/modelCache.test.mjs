import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearWorkoutModelCache,
  getModelEntrySnapshot,
  loadWorkoutModel,
  preloadWorkoutModel,
  retryWorkoutModel,
  subscribeModelState,
} from '../src/utils/modelCache.js';
import { captureHumanoidRig } from '../src/utils/humanRigAnimator.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

function withBrowserPolyfills(fn) {
  const origSelf = globalThis.self;
  const origBitmap = globalThis.createImageBitmap;
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 512, height: 512, close() {} });
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      globalThis.self = origSelf;
      globalThis.createImageBitmap = origBitmap;
    });
}

test('Optimized human_male.glb and human_female.glb stay under 1 MiB and parse with all 20 rig bones intact', async () => {
  await withBrowserPolyfills(async () => {
    const modelsDir = path.resolve(process.cwd(), 'public/models');
    for (const file of ['human_male.glb', 'human_female.glb']) {
      const buf = fs.readFileSync(path.join(modelsDir, file));
      assert.ok(buf.byteLength < 1024 * 1024, `Expected ${file} < 1 MiB, got ${buf.byteLength}`);
      assert.equal(buf.toString('utf8', 0, 4), 'glTF', `${file} must have valid glTF header`);

      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      const gltf = await new Promise((resolve, reject) => {
        new GLTFLoader().parse(ab, '', resolve, reject);
      });
      const rig = captureHumanoidRig(gltf.scene);
      assert.equal(Object.keys(rig.bones).length, 20, `Expected 20 rig bones in ${file}`);
      const skinned = gltf.scene.getObjectByProperty('isSkinnedMesh', true);
      assert.ok(skinned?.skeleton, `Expected SkinnedMesh skeleton in ${file}`);
      assert.equal(
        skinned.skeleton.boneInverses.length,
        skinned.skeleton.bones.length,
        `Expected matching boneInverses count in ${file}`
      );
      assert.ok(
        skinned.skeleton.boneInverses.every((m) => m.elements.every(Number.isFinite) && Math.abs(m.determinant()) > 1e-6),
        `Expected valid invertible MAT4 inverseBindMatrices in ${file}`
      );
    }
  });
});

test('modelCache deduplicates concurrent loads, reports byte progress, caches completed GLB, and recovers on retry', async () => {
  await withBrowserPolyfills(async () => {
    clearWorkoutModelCache();
    const glbBuf = fs.readFileSync(path.resolve(process.cwd(), 'public/models/human_male.glb'));
    const origFetch = globalThis.fetch;

    let fetchCount = 0;
    let shouldFail = false;

    globalThis.fetch = async (inputUrl) => {
      if (String(inputUrl).startsWith('blob:')) {
        return origFetch(inputUrl);
      }
      fetchCount += 1;
      if (shouldFail) {
        return {
          ok: false,
          status: 404,
          statusText: 'Not Found',
          headers: new Headers(),
        };
      }
      const mid = Math.floor(glbBuf.length / 2);
      const chunks = [
        new Uint8Array(glbBuf.buffer, glbBuf.byteOffset, mid),
        new Uint8Array(glbBuf.buffer, glbBuf.byteOffset + mid, glbBuf.length - mid),
      ];
      let idx = 0;
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers({ 'content-length': String(glbBuf.length) }),
        body: {
          getReader() {
            return {
              async read() {
                if (idx >= chunks.length) return { done: true, value: undefined };
                return { done: false, value: chunks[idx++] };
              },
            };
          },
        },
      };
    };

    try {
      const progressEvents = [];
      const unsub = subscribeModelState('male', (st) => {
        progressEvents.push(`${st.status}:${st.progress}`);
      });

      // 1. Concurrent calls trigger only ONE fetch
      const [g1, g2, g3] = await Promise.all([
        loadWorkoutModel('male'),
        loadWorkoutModel('male'),
        loadWorkoutModel('male'),
      ]);
      assert.equal(fetchCount, 1);
      assert.strictEqual(g1, g2);
      assert.strictEqual(g2, g3);
      assert.ok(progressEvents.some((e) => e === 'ready:100'));

      // 2. Subsequent reopen/preload reuses cache with 0 fetches
      await preloadWorkoutModel('male');
      assert.equal(fetchCount, 1);
      assert.equal(getModelEntrySnapshot('male').status, 'ready');
      unsub();

      // 3. Simulated 404 sets error cleanly and retry recovers
      clearWorkoutModelCache('male');
      shouldFail = true;
      await assert.rejects(() => loadWorkoutModel('male'), /404/);
      assert.equal(getModelEntrySnapshot('male').status, 'error');

      shouldFail = false;
      const recovered = await retryWorkoutModel('male');
      assert.ok(recovered?.scene);
      assert.equal(getModelEntrySnapshot('male').status, 'ready');
      assert.equal(fetchCount, 3);
    } finally {
      globalThis.fetch = origFetch;
      clearWorkoutModelCache();
    }
  });
});
