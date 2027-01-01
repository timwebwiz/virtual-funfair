import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildParkDetails } from '../public/wildlife-models.js';
import { PREHISTORIC_PARADE, RIDES, RIDE_CAPACITY, withinPrehistoricParade } from '../public/activities.js';
import { createPrehistoricParade } from '../public/prehistoric-parade.js';
import { createParkAudio } from '../public/park-audio.js';
import { findPath } from '../nav.js';
import { advanceParadeAngle, createParadeClock, paradeTravel, PARADE_CYCLE_SECONDS, PARADE_MAX_SPEED, PARADE_RAMP_SECONDS } from '../public/parade-motion.js';
import { MIDWAY_LINKS } from '../public/midway-layout.js';
import { PARK_BRAND } from '../public/park-brand.js';
import { World } from '../npc.js';

test('scripted carousel provides sixteen rideable dinosaur seats with synchronized poles and arms', async () => {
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
  for (const [species, count] of [['stegosaurus', 6], ['triceratops', 5], ['sauropod', 5]]) {
    assert.ok(details[species].length > 10);
    assert.equal(scene.getObjectsByProperty('name', species).length, count);
    const surface = details[`${species}Detail`].filter(part => part[0] === 0);
    assert.ok(surface.length > 100);
    assert.ok(surface.some(part => part[2] < -0.5) && surface.some(part => part[2] > 0.5));
  }
  assert.equal(scene.getObjectsByProperty('name', 'paradeFoliageDetail').length, 4);
  assert.ok(scene.getObjectByName('paradeIslandDetail'));
  assert.ok(details.paradeFoliageDetail.length > 50);
  assert.ok(details.paradeIslandDetail.length > 10);
  assert.equal(scene.getObjectsByProperty('name', 'fallenLogBench').length, 0);
  assert.equal(parade.seats.length, 16);
  assert.equal(parade.seats.length, RIDE_CAPACITY.carousel);
  assert.equal(parade.restraints.length, 16);
  assert.equal(scene.getObjectByName('paradeNonSlipDeck').material.color.getHexString(), '3e8b37');
  const deckTop = 0.24;
  scene.updateMatrixWorld(true);
  for (const seat of parade.seats) {
    const position = seat.getWorldPosition(new THREE.Vector3());
    assert.ok(withinPrehistoricParade(position.x, position.z));
    assert.equal(parade.restraints[parade.seats.indexOf(seat)].parent, seat);
    const saddle = seat.getObjectByName('paradeSaddle');
    assert.ok(Math.abs(seat.position.y + saddle.position.y + saddle.geometry.parameters.height / 2 - deckTop - 0.9144) < 0.00001);
    const pole = seat.getObjectByName('paradeSeatPole'), arm = seat.getObjectByName('paradeSeatArm');
    assert.ok(pole && arm && pole.position.z > 0);
    const dinosaur = seat.children.find(child => ['stegosaurus', 'triceratops', 'sauropod'].includes(child.name));
    const skin = dinosaur.getObjectByName('paradeSkin');
    assert.ok(skin.children.every(mesh => mesh.isInstancedMesh));
    assert.equal(skin.children.reduce((sum, mesh) => sum + mesh.count, 0), details[`${dinosaur.name}Detail`].filter(part => part[0] === 0).length);
    if (dinosaur.name === 'stegosaurus') {
      const plates = dinosaur.getObjectByName('paradePlates').children[0];
      assert.equal(plates.geometry.type, 'OctahedronGeometry');
      assert.equal(plates.count, 18);
    }
    if (dinosaur.name === 'triceratops') assert.equal(dinosaur.getObjectByName('paradeHorns').children[0].geometry.type, 'ConeGeometry');
    const neck = dinosaur.children[12];
    assert.ok(Math.abs(pole.position.x - neck.position.x * dinosaur.scale.x) < neck.scale.x * dinosaur.scale.x);
    assert.ok(Math.abs(pole.position.z - neck.position.z * dinosaur.scale.z) < neck.scale.z * dinosaur.scale.z);
    const poleTop = pole.localToWorld(new THREE.Vector3(0, pole.geometry.parameters.height / 2, 0));
    const armHalf = new THREE.Vector3(0, arm.geometry.parameters.height / 2, 0);
    const armStart = arm.localToWorld(armHalf.clone().negate());
    const armEnd = arm.localToWorld(armHalf);
    assert.ok(poleTop.distanceTo(armStart) < 0.00001);
    assert.ok(Math.hypot(armEnd.x - PREHISTORIC_PARADE.x, armEnd.z - PREHISTORIC_PARADE.z) < 0.001);
    assert.ok(Math.abs(armEnd.y - scene.getObjectByName('paradeArmHub').getWorldPosition(new THREE.Vector3()).y) < 0.01);
  }
  const before = parade.seats[0].position.y;
  parade.update(1.9, PREHISTORIC_PARADE, true, 1, false, 3);
  parade.carousel.rotation.y = 1;
  parade.update(2, PREHISTORIC_PARADE, true, 1, false, 3.1);
  assert.notEqual(parade.seats[0].position.y, before);
  assert.ok(parade.seats.some(seat => seat.position.y > seat.userData.baseY));
  assert.ok(parade.seats.some(seat => seat.position.y < seat.userData.baseY));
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
  for (const elapsed of [0, 3, 7, 10, 14]) {
    parade.carousel.rotation.y = -paradeTravel(elapsed);
    parade.update(elapsed, PREHISTORIC_PARADE, true, 1, false, elapsed);
    scene.updateMatrixWorld(true);
    for (let i = 0; i < parade.seats.length; i++) {
      const seat = parade.seats[i], next = parade.seats[(i + 1) % parade.seats.length];
      const model = item => item.children.find(child => ['stegosaurus', 'triceratops', 'sauropod'].includes(child.name));
      const boxes = model(next).children.map(child => new THREE.Box3().setFromObject(child));
      for (const mesh of model(seat).children) {
        const bounds = new THREE.Box3().setFromObject(mesh);
        assert.ok(boxes.every(box => !box.intersectsBox(bounds)), 'neighboring dinosaurs overlap');
      }
      const pole = seat.getObjectByName('paradeSeatPole'), arm = seat.getObjectByName('paradeSeatArm');
      const poleTop = pole.localToWorld(new THREE.Vector3(0, pole.geometry.parameters.height / 2, 0));
      const armStart = arm.localToWorld(new THREE.Vector3(0, -arm.geometry.parameters.height / 2, 0));
      assert.ok(poleTop.distanceTo(armStart) < 0.00001);
    }
  }
  for (const seat of parade.seats) seat.position.y = seat.userData.baseY - 0.2286;
  scene.updateMatrixWorld(true);
  for (const seat of parade.seats) {
    const dinosaur = seat.children.find(child => ['stegosaurus', 'triceratops', 'sauropod'].includes(child.name));
    assert.ok(new THREE.Box3().setFromObject(dinosaur).min.y >= parade.carousel.position.y + deckTop - 0.001);
  }
});

test('carousel seat motion is phased, bounded, smooth and identical for synchronized clients', () => {
  const first = createPrehistoricParade(new THREE.Scene(), null);
  const second = createPrehistoricParade(new THREE.Scene(), null);
  assert.equal(first.seats.length, 16);
  assert.equal(first.carousel.getObjectsByProperty('name', 'paradeSeatPole').length, 16);
  assert.equal(first.carousel.getObjectsByProperty('name', 'paradeSeatArm').length, 16);
  let minimum = Infinity, maximum = -Infinity, last = first.seats.map(seat => seat.position.y);
  for (let t = 0; t <= PARADE_CYCLE_SECONDS; t += 0.02) {
    const angle = -paradeTravel(t);
    for (const ride of [first, second]) {
      ride.carousel.rotation.y = angle;
      ride.update(t, PREHISTORIC_PARADE, true, 1, false, t);
    }
    first.seats.forEach((seat, i) => {
      const offset = seat.position.y - seat.userData.baseY;
      minimum = Math.min(minimum, offset); maximum = Math.max(maximum, offset);
      assert.ok(Math.abs(offset) <= 0.228601);
      assert.ok(Math.abs(seat.position.y - last[i]) < 0.01);
      assert.ok(Math.abs(seat.position.y - second.seats[i].position.y) < 1e-10);
      last[i] = seat.position.y;
    });
  }
  assert.ok(minimum < -0.228 && maximum > 0.228);
  assert.ok(Math.abs(maximum - minimum - 0.4572) < 0.001);
  first.update(15, PREHISTORIC_PARADE, false, 1, false, PARADE_CYCLE_SECONDS);
  assert.ok(first.seats.every(seat => Math.abs(seat.position.y - seat.userData.baseY) < 1e-9));
  first.update(16, PREHISTORIC_PARADE, true, 1, true, 5);
  assert.ok(first.seats.every(seat => Math.abs(seat.position.y - seat.userData.baseY) < 1e-9));
});

test('carousel accelerates and brakes smoothly, with cam motion tied to rotation', () => {
  const delta = 0.001;
  const velocity = t => (paradeTravel(t + delta) - paradeTravel(t)) / delta;
  assert.ok(velocity(0) < 0.001);
  assert.ok(Math.abs(velocity(PARADE_RAMP_SECONDS + 1) - PARADE_MAX_SPEED) < 0.001);
  assert.ok(velocity(PARADE_CYCLE_SECONDS - delta) < 0.001);
  assert.equal(paradeTravel(PARADE_CYCLE_SECONDS + 2), paradeTravel(PARADE_CYCLE_SECONDS));
  const clock = createParadeClock();
  clock.sync({ phase: 'running', cycle: 1, elapsed: 4 });
  assert.equal(clock.advance(0), 4);
  clock.sync({ phase: 'running', cycle: 1, elapsed: 3 });
  const corrected = clock.advance(0.1);
  assert.ok(corrected > 4 && corrected < 4.1);
  clock.sync({ phase: 'stopped', cycle: 1 });
  assert.equal(clock.advance(2), corrected);
  clock.sync({ phase: 'running', cycle: 2, elapsed: 0.5 });
  assert.equal(clock.advance(0), 0.5);
  const world = new World(new Map(), () => {});
  const ride = world.rides.carousel;
  ride.phase = 'running'; ride.timer = ride.cycleSeconds;
  world.rideOperations = dt => { ride.timer = Math.max(0, ride.timer - dt); if (!ride.timer) ride.phase = 'unloading'; };
  let previous = 0;
  for (let i = 0; i < 140; i++) {
    world.update(0.1);
    assert.ok(world.rideAngles[1] <= previous + 1e-10);
    previous = world.rideAngles[1];
  }
  assert.ok(Math.abs(world.rideAngles[1] + paradeTravel(PARADE_CYCLE_SECONDS)) < 0.001);
  const east = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), world.rideAngles[1] / 6);
  assert.ok(east.z > 0, 'clockwise as seen from above');
  for (const target of [-1, 0, 1, Math.PI - 0.01, -Math.PI + 0.01]) {
    assert.ok(advanceParadeAngle(0, target, 0.02, 0.1) <= 0, 'snapshot correction must not reverse the ride');
    assert.ok(advanceParadeAngle(0, target, 0, 0.1) <= 0);
  }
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
