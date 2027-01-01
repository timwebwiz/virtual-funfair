import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildParkDetails } from '../public/wildlife-models.js';
import { WEB_SLINGER, RIDES, RIDE_CAPACITY, RIDE_BARRIERS, withinWebSlinger } from '../public/activities.js';
import { createWebSlinger, webSlingerMotion } from '../public/web-slinger.js';
import { createParkAudio } from '../public/park-audio.js';
import { PARK_AREAS } from '../public/park-passes.js';
import { heightAt } from '../public/terrain.js';
import { blockedPoint, findPath } from '../nav.js';
import { World } from '../npc.js';

test('AngelScript models and motion create a navigable, synchronized spider ride', async () => {
  const [wasmBinary, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const details = buildParkDetails(await createRuntime({ wasmBinary }), script);
  const scene = new THREE.Scene(), ride = createWebSlinger(scene, details);
  assert.equal(ride.arms.length, 8);
  assert.equal(ride.cars.length, 8);
  assert.equal(ride.seats.length, RIDE_CAPACITY.webSlinger);
  assert.ok(ride.restraints.every(bar => bar.userData.indicator));
  assert.equal(scene.getObjectsByProperty('name', 'webSlingerSpiderArm').length, 8);
  assert.equal(scene.getObjectsByProperty('name', 'webSlingerOvalCar').length, 8);
  assert.ok(scene.getObjectByName('webSlingerNonSlipDeck').material.map);
  assert.ok(scene.getObjectByName('webSlingerSilk'));
  assert.equal(ride.spiders.length, 4);
  assert.equal(ride.shadows.length, 6);

  const start = webSlingerMotion(0, 1, details.spiderMotion);
  const end = webSlingerMotion(WEB_SLINGER.cycleSeconds, 1, details.spiderMotion);
  assert.equal(start.speed, 0);
  assert.equal(end.speed, 0);
  assert.ok(Math.abs(end.angle - 24 * Math.PI) < 1e-8);
  assert.ok(webSlingerMotion(28, 1, details.spiderMotion).speed > 0.99);
  assert.notDeepEqual(webSlingerMotion(15, 1, details.spiderMotion), webSlingerMotion(15, 2, details.spiderMotion));
  for (let elapsed = 0; elapsed <= WEB_SLINGER.cycleSeconds; elapsed += 0.5) {
    ride.update(elapsed, 2);
    scene.updateMatrixWorld(true);
    const positions = ride.seats.map(seat => seat.getWorldPosition(new THREE.Vector3()));
    assert.ok(positions.every(p => withinWebSlinger(p.x, p.z) && p.y > 0.35));
    assert.ok(positions.every(p => PARK_AREAS.filter(a => a.id !== 'midway').every(a => Math.hypot(p.x - a.x, p.z - a.z) > a.radius)));
    for (let i = 0; i < positions.length; i++) for (let j = i + 1; j < positions.length; j++)
      assert.ok(positions[i].distanceTo(positions[j]) > 0.8);
  }
  ride.update(14, 2);
  assert.notEqual(ride.arms[0].rotation.z, ride.arms[1].rotation.z);
  assert.notEqual(ride.cars[0].rotation.y, ride.cars[1].rotation.y);
  ride.updateTheme(1, RIDES.webSlinger, 1, false);
  const spiderAngle = ride.spiders[0].rotation.y, shadowPosition = ride.shadows[0].position.clone(), dayLight = ride.lamps[0].intensity;
  assert.notEqual(spiderAngle, 0);
  ride.updateTheme(2, RIDES.webSlinger, 0, false);
  assert.ok(!ride.shadows[0].position.equals(shadowPosition));
  assert.ok(ride.lamps[0].intensity > dayLight);
  ride.updateTheme(2, RIDES.webSlinger, 0, true);
  assert.equal(ride.spiders[0].rotation.y, 0);
  assert.equal(heightAt(WEB_SLINGER.x, WEB_SLINGER.z), 0);
  assert.equal(blockedPoint(RIDES.webSlinger.x, RIDES.webSlinger.z, 0.3), false);
  assert.equal(findPath(-4.5, -10, RIDES.webSlinger.x, RIDES.webSlinger.z, 0.3).snapped, false);
  assert.equal(RIDE_BARRIERS.filter(barrier => barrier.ride === 'webSlinger').length, 5);
  assert.equal(createWebSlinger(new THREE.Scene()).seats.length, RIDE_CAPACITY.webSlinger);
});

test('hub and car angular displacements run at the faster rates throughout the same cycle', () => {
  for (const elapsed of [5, 14, 28, 42, WEB_SLINGER.cycleSeconds]) {
    const u = elapsed / WEB_SLINGER.cycleSeconds, travel = u ** 3 * (10 + u * (-15 + 6 * u));
    const speed = 16 * u ** 2 * (1 - u) ** 2, motion = webSlingerMotion(elapsed, 2);
    assert.ok(Math.abs(motion.angle - 2 * Math.PI * 12 * travel) < 1e-10);
    motion.spins.forEach((spin, i) => {
      const previous = 2 * Math.PI * (2 + i % 3) * travel +
        speed * 0.75 * Math.sin(2 * Math.PI * (2 + i % 3) * u + 2 * 1.31 + i);
      assert.ok(Math.abs(spin - 4 * previous) < 1e-10);
    });
  }
});

test('Web Slinger uses shared operator checks, cycle snapshots and emergency stop', () => {
  const player = { id: 1, name: 'Rider', ride: 'webSlinger', rideSeat: 8 };
  const world = new World(new Map([[1, player]]), () => {});
  assert.equal(world.npcs.filter(n => n.rideKey === 'webSlinger').length, 2);
  world.rideOperations(0.1);
  world.rideOperations(1);
  world.rideOperations(1);
  assert.equal(world.rides.webSlinger.phase, 'running');
  world.rideOperations(2);
  assert.equal(world.maintSnapshot().ops.webSlinger.elapsed, 2);
  assert.deepEqual(world.maintSnapshot().ops.webSlinger.lockedSeats, [8]);
  world.emergencyRideStop('webSlinger', player);
  assert.equal(world.maintSnapshot().r[3], 1);
});

test('insect ambience is opt-in, distance-limited and stops scheduling when disabled', async () => {
  const intervals = new Map(), previousSet = globalThis.setInterval, previousClear = globalThis.clearInterval;
  let nextId = 0, notes = 0;
  globalThis.setInterval = fn => { intervals.set(++nextId, fn); return nextId; };
  globalThis.clearInterval = id => intervals.delete(id);
  const context = {
    state: 'running', currentTime: 1, destination: {},
    createOscillator() { notes++; return { frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; },
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  };
  const audio = createParkAudio(context);
  try {
    audio.updateSpiderAudio(0);
    assert.equal(notes, 0);
    await audio.setEffectsEnabled(true);
    const tick = [...intervals.values()][1], initial = notes;
    tick();
    assert.equal(notes, initial + 3);
    audio.updateSpiderAudio(28);
    tick();
    assert.equal(notes, initial + 3);
    await audio.setEffectsEnabled(false);
    assert.equal(intervals.size, 0);
  } finally {
    audio.dispose();
    globalThis.setInterval = previousSet;
    globalThis.clearInterval = previousClear;
  }
});
