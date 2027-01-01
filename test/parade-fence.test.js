import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildParkDetails } from '../public/wildlife-models.js';
import { PREHISTORIC_PARADE, RIDES, paradeFenceBlocks } from '../public/activities.js';
import { createParadeFence } from '../public/parade-fence.js';

test('parade safety fence has one gate that latches shut for entry while the ride operates', async () => {
  const [wasmBinary, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const details = buildParkDetails(await createRuntime({ wasmBinary }), script);
  const { x, z, halfWidth } = PREHISTORIC_PARADE, front = z + halfWidth;
  for (const parts of [details.paradeFence, undefined]) {
    const scene = new THREE.Scene(), fence = createParadeFence(scene, parts);
    // Nothing static may stand in the 4 m gateway below head height.
    for (const [group, , px, py, pz] of (parts ?? []).filter(part => part[0] === 0 || part[0] === 3)) {
      if (Math.abs(pz - halfWidth) < 0.2 && py < 2) assert.ok(Math.abs(px) >= 2, `group ${group} blocks the gate at ${px}`);
    }
    const leafTips = () => {
      scene.updateMatrixWorld(true);
      return fence.leaves.map((leaf, i) => leaf.localToWorld(new THREE.Vector3(i ? -2 : 2, 0, 0)));
    };
    fence.update(0, 'loading');
    assert.ok(leafTips().every(tip => tip.z > front + 1.9), 'open leaves swing outwards');
    fence.update(5, 'running');
    assert.ok(leafTips().every(tip => Math.abs(tip.z - front) < 1e-6 && Math.abs(tip.x - x) < 1e-6));
  }
  const outside = { x, z: front + 0.2 }, inside = { x, z: front - 0.2 };
  assert.equal(paradeFenceBlocks(outside, inside, 'loading'), false);
  assert.equal(paradeFenceBlocks(outside, inside, 'running'), true);
  assert.equal(paradeFenceBlocks(inside, outside, 'running'), false);
  assert.equal(paradeFenceBlocks({ x: x + 5, z: front + 0.2 }, { x: x + 5, z: front - 0.2 }, 'loading'), true);
  assert.equal(paradeFenceBlocks({ x: x - halfWidth - 0.2, z }, { x: x - halfWidth + 0.2, z }, 'loading'), true);
  assert.equal(paradeFenceBlocks(outside, { x: RIDES.carousel.x, z: RIDES.carousel.z }, 'running'), false);
});
