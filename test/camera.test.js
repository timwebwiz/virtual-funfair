import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildCameraSettings } from '../public/wildlife-models.js';
import { CAMERA_FALLBACK, activeView, cameraSpec, sanitizeCamera, showName } from '../public/camera-settings.js';

test('AngelScript camera settings match the JavaScript fallback', async () => {
  const [script, wasmBinary] = await Promise.all([
    readFile(new URL('../public/camera.as', import.meta.url), 'utf8'),
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url))
  ]);
  assert.deepEqual(buildCameraSettings(await createRuntime({ wasmBinary }), script), CAMERA_FALLBACK);
});

test('saved camera preferences are clamped and invalid values reset', () => {
  const settings = sanitizeCamera({ mode: 'first', fov: 500, sensitivity: -1, distance: 'far', invertY: 'yes' }, cameraSpec());
  assert.deepEqual(settings, { mode: 'first', fov: 100, sensitivity: 0.25, distance: 8, invertX: false, invertY: false, levelHorizon: false });
});

test('rides and games default to first person without changing the saved view', () => {
  assert.equal(activeView('third', true, null), 'first');
  assert.equal(activeView('third', true, 'third'), 'third');
  assert.equal(activeView('third', false, null), 'third');
});

test('names show only for nearby, interacting or grouped characters', () => {
  const far = { distance: 30, grouped: false, now: 1000, near: 8 };
  assert.equal(showName(far), false);
  assert.equal(showName({ ...far, distance: 5 }), true);
  assert.equal(showName({ ...far, revealedUntil: 2000 }), true);
  assert.equal(showName({ ...far, revealedUntil: 500 }), false);
  assert.equal(showName({ ...far, grouped: true }), true);
});
