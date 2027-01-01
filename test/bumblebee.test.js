import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildParkDetails } from '../public/wildlife-models.js';
import { BUMBLEBEE, RIDES, RIDE_BARRIERS, RIDE_CAPACITY, withinBumblebee } from '../public/activities.js';
import { bumblebeeMotion, createBumblebee, createBumblebeeClock } from '../public/bumblebee.js';
import { blockedPoint, findPath } from '../nav.js';
import { World } from '../npc.js';
import { createMegasaurusCabin } from '../public/megasaurus.js';
import { createPrehistoricParade } from '../public/prehistoric-parade.js';

test('bumblebee cars and spring flowers use AngelScript and provide separated seats', async () => {
  const [wasmBinary, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const details = buildParkDetails(await createRuntime({ wasmBinary }), script);
  const scene = new THREE.Scene(), ride = createBumblebee(scene, details);
  assert.equal(details.beeMotion.length, 101);
  assert.equal(ride.cars.length, BUMBLEBEE.cars);
  assert.equal(ride.seats.length, RIDE_CAPACITY.bumblebee);
  assert.equal(scene.getObjectsByProperty('name', 'beeCarSculpture').length, 3);
  assert.equal(scene.getObjectsByProperty('name', 'springFlower').length, 12);
  assert.equal(scene.getObjectsByProperty('name', 'bumblebeeGlowFlower').length, 12);
  assert.equal(ride.lanterns.length, 2);
  assert.ok(ride.restraints.every(restraint => restraint.userData.indicator));
  const rim = scene.getObjectByName('bumblebeeGlowRim');
  ride.updateLighting(1);
  const dayGlow = rim.material.emissiveIntensity, dayLight = ride.lanterns[0].intensity;
  ride.updateLighting(0);
  assert.ok(rim.material.emissiveIntensity > dayGlow);
  assert.ok(ride.lanterns[0].intensity > dayLight);
  const surfaces = [
    scene.getObjectByName('bumblebeeNonSlipDeck'),
    ...scene.getObjectsByProperty('name', 'bumblebeeNonSlipCarFloor'),
    createMegasaurusCabin(details.wheelCabin).cabin.getObjectByName('megasaurusNonSlipFloor'),
    createPrehistoricParade(new THREE.Scene(), details).carousel.getObjectByName('paradeNonSlipDeck')
  ];
  assert.equal(surfaces.length, 6);
  assert.ok(surfaces.every(surface => surface?.material.map && surface.material.roughness === 1));
  for (const elapsed of [0, 12, 24, 36, 48]) {
    ride.update(elapsed, 2, true);
    scene.updateMatrixWorld(true);
    const positions = ride.seats.map(seat => seat.getWorldPosition(new THREE.Vector3()));
    assert.ok(positions.every(p => withinBumblebee(p.x, p.z)));
    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        assert.ok(positions[i].distanceTo(positions[j]) > 0.8);
      }
    }
  }
  assert.equal(blockedPoint(RIDES.bumblebee.x, RIDES.bumblebee.z, 0.3), false);
  assert.equal(RIDE_BARRIERS.filter(barrier => barrier.ride === 'bumblebee').length, 5);
  assert.equal(blockedPoint(BUMBLEBEE.x - BUMBLEBEE.halfWidth, BUMBLEBEE.z, 0), true);
  assert.equal(findPath(16, 17, RIDES.bumblebee.x, RIDES.bumblebee.z, 0.3).snapped, false);

  for (let i = 1; i < 100; i++) {
    const time = i * BUMBLEBEE.cycleSeconds / 100, h = 0.0001;
    const before = bumblebeeMotion(time - h, 1, details.beeMotion);
    const at = bumblebeeMotion(time, 1, details.beeMotion);
    const after = bumblebeeMotion(time + h, 1, details.beeMotion);
    assert.ok(Math.abs((at.angle - before.angle) / h - (after.angle - at.angle) / h) < 0.001);
    assert.ok(Math.abs((at.radius - before.radius) / h - (after.radius - at.radius) / h) < 0.001);
    assert.ok(Math.abs(at.angle - bumblebeeMotion(time, 1).angle) < 0.00004);
  }
});

test('snapshot correction advances smoothly and freezes on emergency stop', () => {
  const clock = createBumblebeeClock();
  clock.sync({ phase: 'running', cycle: 1, elapsed: 12 });
  assert.equal(clock.advance(0), 12);
  const before = clock.advance(0.1);
  clock.sync({ phase: 'running', cycle: 1, elapsed: 11.5 });
  const after = clock.advance(0.1);
  assert.ok(after > before && after - before <= 0.125);
  clock.sync({ phase: 'running', cycle: 1, elapsed: 13 });
  assert.ok(clock.advance(0.1) - after <= 0.1250001);
  clock.sync({ phase: 'stopped', cycle: 1 });
  const stopped = clock.advance(0);
  assert.equal(clock.advance(1), stopped);
  clock.sync({ phase: 'running', cycle: 2, elapsed: 2 });
  assert.equal(clock.advance(0), 2);
  clock.sync({ phase: 'unloading', cycle: 2 });
  assert.equal(clock.advance(0), BUMBLEBEE.cycleSeconds);
  clock.sync({ phase: 'loading', cycle: 2 });
  assert.equal(clock.advance(0), 0);
});

test('cycle starts and ends at rest, moves outward and varies independently', () => {
  const start = bumblebeeMotion(0), middle = bumblebeeMotion(24), end = bumblebeeMotion(48);
  assert.equal(start.radius, 3.7);
  assert.ok(middle.radius > start.radius + 2);
  assert.ok(Math.abs(end.radius - start.radius) < 1e-10);
  assert.ok(Math.abs(end.angle - 12 * Math.PI) < 1e-10);
  assert.ok(middle.spins[0] !== middle.spins[1]);
  assert.notDeepEqual(bumblebeeMotion(12, 1), bumblebeeMotion(12, 2));
  assert.ok(bumblebeeMotion(0.01).speed < 0.00001);
  assert.ok(bumblebeeMotion(47.99).speed < 0.00001);
});

test('bumblebee participates in shared ride dispatch and snapshot state', () => {
  const players = new Map([[1, { id: 1, name: 'Rider', ride: 'bumblebee', rideSeat: 8 }]]);
  const world = new World(players, () => {});
  const ride = world.rides.bumblebee;
  assert.equal(world.npcs.filter(n => n.rideKey === 'bumblebee').length, 2);
  world.rideOperations(0.1);
  world.rideOperations(1);
  world.rideOperations(1);
  assert.equal(ride.phase, 'running');
  world.rideOperations(2);
  const snapshot = world.maintSnapshot();
  assert.equal(snapshot.ops.bumblebee.elapsed, 2);
  assert.deepEqual(snapshot.ops.bumblebee.lockedSeats, [8]);
  world.emergencyRideStop('bumblebee', players.get(1));
  assert.equal(world.maintSnapshot().r[2], 1);
});
