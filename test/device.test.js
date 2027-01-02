import test from 'node:test';
import assert from 'node:assert/strict';
import { applyParkQuality, pollGamepad } from '../public/device.js';

test('standard Xbox and PlayStation gamepads provide movement and edge-triggered actions', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let pads = [];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => pads } });
  const makePad = (id, index) => ({
    id, index, connected: true, mapping: 'standard', axes: [0.1, -0.8, 0.6],
    buttons: Array.from({ length: 8 }, (_, i) => ({ pressed: i === 0 || i === 7 }))
  });

  try {
    pads = [makePad('Xbox', 0)];
    assert.deepEqual(pollGamepad(), { x: 0, y: -0.8, cam: 0.6, camY: 0, sprint: true, jump: true, grab: false, wave: false, emotes: false });
    assert.equal(pollGamepad().jump, false);
    pads = [];
    assert.equal(pollGamepad(), null);
    pads = [makePad('PlayStation', 1)];
    assert.equal(pollGamepad().jump, true);
    pads[0].buttons[0].pressed = false;
    assert.equal(pollGamepad().jump, false);
    pads[0].buttons[0].pressed = true;
    assert.equal(pollGamepad().jump, true);
    pads[0].mapping = '';
    assert.equal(pollGamepad(), null);
  } finally {
    pads = [];
    pollGamepad();
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else delete globalThis.navigator;
  }
});

test('reduced quality keeps park shadows while lowering shadow-map resolution', () => {
  const renderer = { setPixelRatio(value) { this.pixelRatio = value; } };
  const scene = { fog: { far: 120 } };
  let disposed = 0;
  const sun = {
    castShadow: true,
    shadow: { mapSize: { x: 4096, y: 4096, set(x, y) { this.x = x; this.y = y; } }, map: { dispose() { disposed++; } } }
  };
  applyParkQuality(renderer, scene, sun, 1, 2);
  assert.equal(sun.castShadow, true);
  assert.equal(sun.shadow.mapSize.x, 2048);
  assert.equal(disposed, 1);
  assert.equal(sun.shadow.map, null);
  sun.shadow.map = { dispose() { disposed++; } };
  applyParkQuality(renderer, scene, sun, 2, 2);
  assert.equal(sun.castShadow, true);
  assert.equal(sun.shadow.mapSize.x, 1024);
  assert.equal(disposed, 2);
  assert.equal(renderer.pixelRatio, 1);
  assert.equal(scene.fog.far, 90);
});
