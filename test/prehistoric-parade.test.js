import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildParkDetails } from '../public/wildlife-models.js';
import { PREHISTORIC_PARADE, RIDES, withinPrehistoricParade } from '../public/activities.js';
import { createPrehistoricParade } from '../public/prehistoric-parade.js';
import { createParkAudio } from '../public/park-audio.js';
import { findPath } from '../nav.js';
import { paradeTravel, PARADE_CYCLE_SECONDS, PARADE_MAX_SPEED, PARADE_RAMP_SECONDS } from '../public/parade-motion.js';
import { MIDWAY_LINKS } from '../public/midway-layout.js';
import { PARK_BRAND } from '../public/park-brand.js';
import { World } from '../npc.js';

test('scripted prehistoric carousel provides rideable dinosaurs and log benches', async () => {
  const [wasmBinary, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const details = buildParkDetails(await createRuntime({ wasmBinary }), script);
  const scene = new THREE.Scene(), calls = [], rustles = [];
  const parade = createPrehistoricParade(scene, details, (...args) => calls.push(args), (...args) => rustles.push(args));
  assert.ok(scene.getObjectByName('scriptedParadePlatform'));
  assert.equal(scene.getObjectsByProperty('name', 'paradeFoliage').length, 4);
  assert.ok(scene.getObjectByName('toweringSauropod'));
  for (const species of ['stegosaurus', 'triceratops', 'sauropod']) {
    assert.ok(details[species].length > 10);
    assert.equal(scene.getObjectsByProperty('name', species).length, 2);
  }
  assert.equal(scene.getObjectsByProperty('name', 'fallenLogBench').length, 2);
  assert.equal(parade.seats.length, 8);
  assert.equal(parade.restraints.length, 8);
  scene.updateMatrixWorld(true);
  for (const seat of parade.seats) {
    const position = seat.getWorldPosition(new THREE.Vector3());
    assert.ok(withinPrehistoricParade(position.x, position.z));
    assert.equal(parade.restraints[parade.seats.indexOf(seat)].parent, seat);
  }
  const logHeight = parade.seats[6].position.y, before = parade.seats[0].position.y;
  parade.update(1.9, PREHISTORIC_PARADE, true, 1);
  parade.carousel.rotation.y = 1;
  parade.update(2, PREHISTORIC_PARADE, true, 1);
  assert.notEqual(parade.seats[0].position.y, before);
  assert.equal(parade.seats[6].position.y, logHeight);
  assert.equal(calls.length, 1);
  assert.equal(rustles.length, 1);
  const glow = scene.getObjectByName('paradeGlowRim');
  const daylightGlow = glow.material.emissiveIntensity;
  parade.update(3, { x: 0, z: 0 }, false, 0);
  assert.ok(glow.material.emissiveIntensity > daylightGlow);
  assert.ok(scene.getObjectsByProperty('name', 'paradeGlowFossil').length >= 16);
  assert.equal(scene.getObjectsByProperty('name', 'paradeLantern').length, 2);
  assert.equal(calls.length, 1);
  assert.equal(rustles.length, 1);
  const dapple = parade.carousel.children.find(child => child.material?.transparent && child.material?.opacity === 0);
  assert.ok(dapple);
  assert.equal(findPath(17, -10, RIDES.carousel.x, RIDES.carousel.z, 0.3).snapped, false);
});

test('carousel accelerates and brakes smoothly, with cam motion tied to rotation', () => {
  const delta = 0.001;
  const velocity = t => (paradeTravel(t + delta) - paradeTravel(t)) / delta;
  assert.ok(velocity(0) < 0.001);
  assert.ok(Math.abs(velocity(PARADE_RAMP_SECONDS + 1) - PARADE_MAX_SPEED) < 0.001);
  assert.ok(velocity(PARADE_CYCLE_SECONDS - delta) < 0.001);
  assert.equal(paradeTravel(PARADE_CYCLE_SECONDS + 2), paradeTravel(PARADE_CYCLE_SECONDS));
  const world = new World(new Map(), () => {});
  const ride = world.rides.carousel;
  ride.phase = 'running'; ride.timer = ride.cycleSeconds;
  world.rideOperations = dt => { ride.timer = Math.max(0, ride.timer - dt); if (!ride.timer) ride.phase = 'unloading'; };
  for (let i = 0; i < 140; i++) world.update(0.1);
  assert.ok(Math.abs(world.rideAngles[1] - paradeTravel(PARADE_CYCLE_SECONDS)) < 0.001);
});

test('park music selects the ride melody only near the carousel', async () => {
  const frequencies = [];
  const context = {
    state: 'running', currentTime: 1, destination: {},
    createOscillator: () => ({ frequency: { setValueAtTime(value) { frequencies.push(value); } }, connect() {}, start() {}, stop() {} }),
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} })
  };
  const previousSet = globalThis.setInterval, previousClear = globalThis.clearInterval;
  let tick;
  globalThis.setInterval = fn => { tick = fn; return 1; };
  globalThis.clearInterval = () => {};
  const audio = createParkAudio(context);
  try {
    await audio.setMusicEnabled(true);
    tick();
    assert.equal(frequencies.at(-1), 392);
    audio.updateParadeMusic(0);
    tick();
    assert.equal(frequencies.at(-1), 261.63);
    audio.updateParadeMusic(30);
    tick();
    assert.equal(frequencies.at(-1), 587);
  } finally {
    audio.dispose();
    globalThis.setInterval = previousSet;
    globalThis.clearInterval = previousClear;
  }
});

test('foliage effects are opt-in, distance limited and stop on mute', async () => {
  const sources = [];
  const context = {
    state: 'running', currentTime: 1, sampleRate: 100,
    destination: {},
    createBuffer: () => ({ getChannelData: () => new Float32Array(120) }),
    createBufferSource: () => {
      const source = { connect() {}, start() {}, stops: [], stop(time) { this.stops.push(time); } };
      sources.push(source);
      return source;
    },
    createBiquadFilter: () => ({ frequency: {}, connect() {} }),
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
    createOscillator: () => ({ frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} })
  };
  const audio = createParkAudio(context);
  audio.playFoliageRustle(0);
  assert.equal(sources.length, 0);
  await audio.setEffectsEnabled(true);
  audio.playFoliageRustle(28);
  assert.equal(sources.length, 0);
  audio.playFoliageRustle(4);
  assert.equal(sources.length, 1);
  await audio.setEffectsEnabled(false);
  assert.equal(sources[0].stops.at(-1), context.currentTime);
  audio.dispose();
});

test('walkways join end to end with curved turns and the ride gets a park-colored tented top', async () => {
  const paradeLinks = MIDWAY_LINKS.slice(3, 6);
  assert.equal(paradeLinks.filter(link => link.curve).length, 1);
  paradeLinks.slice(1).forEach((link, i) => {
    assert.deepEqual(link.from, paradeLinks[i].to);
  });
  const last = paradeLinks.at(-1).to;
  assert.equal(last.x, PREHISTORIC_PARADE.x);
  assert.ok(Math.abs(Math.hypot(last.x - PREHISTORIC_PARADE.x, last.z - PREHISTORIC_PARADE.z) - PREHISTORIC_PARADE.radius) < 1e-9);
  // Walkway edge tangents match at each turn: straight, arc and straight share a direction.
  const turn = paradeLinks[1].curve;
  assert.equal(paradeLinks[0].to.z, turn.z + turn.radius);
  assert.equal(paradeLinks[2].from.x, turn.x + turn.radius);

  const [wasmBinary, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const details = buildParkDetails(await createRuntime({ wasmBinary }), script);
  const scene = new THREE.Scene();
  const parade = createPrehistoricParade(scene, details);
  const tent = scene.getObjectByName('paradeTent');
  assert.equal(tent, parade.tent);
  const colors = new Set(tent.children.map(child => child.material.color.getHexString()));
  for (const color of [PARK_BRAND.maroon, PARK_BRAND.gold, PARK_BRAND.black]) assert.ok(colors.has(color.slice(1)));
  assert.equal(details.paradeTent.filter(part => part[0] === 1).length, 12);
  assert.equal(details.paradeTent.filter(part => part[0] === 2).length, 12);
  assert.ok(scene.getObjectByName('paradeTentGlow'));

  for (const ride of [parade, createPrehistoricParade(new THREE.Scene(), null)]) {
    assert.equal(ride.tent.parent, ride.carousel);
    assert.deepEqual(ride.tent.position.toArray(), [0, 0, 0]);
    const roofs = ride.tent.children.filter(child => child.geometry.type === 'ConeGeometry');
    const valances = ride.tent.children.filter(child => child.geometry.type === 'CylinderGeometry' && child.geometry.parameters.openEnded);
    const poles = ride.tent.children.filter(child => child.geometry.type === 'CylinderGeometry' && !child.geometry.parameters.openEnded);
    assert.equal(roofs.length, 12);
    assert.equal(valances.length, 12);
    assert.equal(poles.length, 12);
    for (const panels of [roofs, valances]) {
      panels.sort((a, b) => a.geometry.parameters.thetaStart - b.geometry.parameters.thetaStart);
      panels.forEach((panel, i) => {
        const p = panel.geometry.parameters;
        assert.ok(Math.abs((p.radius ?? p.radiusTop) - 10.4) < 0.001);
        assert.ok(Math.abs(p.thetaStart - i * Math.PI / 6) < 0.00001);
        assert.ok(Math.abs(p.thetaLength - Math.PI / 6) < 0.00001);
        assert.ok(p.radialSegments > 1);
      });
    }
    for (const pole of poles) {
      assert.ok(Math.abs(Math.hypot(pole.position.x, pole.position.z) - 10.4) < 0.001);
      assert.equal(pole.position.y + pole.geometry.parameters.height / 2, 7.5);
    }
    ride.carousel.updateMatrixWorld(true);
    const before = poles[0].getWorldPosition(new THREE.Vector3()).sub(ride.carousel.position);
    ride.carousel.rotation.y = Math.PI / 2;
    ride.carousel.updateMatrixWorld(true);
    const after = poles[0].getWorldPosition(new THREE.Vector3()).sub(ride.carousel.position);
    assert.ok(after.distanceTo(before.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)) < 1e-6);
  }
});
