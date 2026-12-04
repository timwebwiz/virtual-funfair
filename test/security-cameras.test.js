import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World } from '../npc.js';
import { FACILITIES, MEGASAURUS, RIDE_PERIMETERS } from '../public/activities.js';
import { createParkCameras, renderCameraView } from '../public/park-cameras.js';
import { dronePosition, isPrivateArea, SECURITY_CAMERAS, SECURITY_DRONE_ROUTE, surveillanceCovers } from '../public/security-layout.js';

test('virtual cameras cover every ride and follow their moving seats', () => {
  const scene = new THREE.Scene();
  const wheel = new THREE.Group(), carousel = new THREE.Group();
  scene.add(wheel, carousel);
  wheel.position.set(MEGASAURUS.x, MEGASAURUS.height, MEGASAURUS.z); carousel.position.set(22, 0, -26);
  const cabins = [new THREE.Group(), new THREE.Group()], horses = [new THREE.Group(), new THREE.Group()];
  cabins.forEach((seat, i) => { seat.position.x = 3 + i; wheel.add(seat); });
  horses.forEach((seat, i) => { seat.position.x = 3 + i; carousel.add(seat); });
  const cameras = createParkCameras(scene, cabins, horses, 1.5);
  assert.equal(cameras.views.filter(view => view.id === 'carousel-overview').length, 1);
  for (const id of ['wheel-forward', 'wheel-passenger', 'carousel-forward', 'carousel-passenger', 'carousel-overview', 'drone']) {
    assert.ok(cameras.views.find(view => view.id === id), id);
  }
  for (const seat of [...cabins, ...horses]) {
    assert.ok(seat.getObjectByName('rideCamera:forward'));
    assert.ok(seat.getObjectByName('rideCamera:passenger'));
  }
  const forward = cameras.views.find(view => view.id === 'wheel-forward').camera;
  assert.ok(forward.getWorldDirection(new THREE.Vector3()).z > 0.9);
  const passenger = cameras.views.find(view => view.id === 'wheel-passenger').camera;
  assert.ok(passenger.getWorldDirection(new THREE.Vector3()).z < -0.8);
  assert.ok(forward.position.z > -0.25);
  assert.ok(passenger.position.z < 1.8);
  const before = forward.getWorldPosition(new THREE.Vector3());
  wheel.rotation.z = Math.PI / 2;
  assert.ok(forward.getWorldPosition(new THREE.Vector3()).distanceTo(before) > 1);
  cameras.setDrone({ x: 0, z: 12 });
  assert.equal(cameras.drone.position.z, 12);
  cameras.resize(2);
  assert.ok(cameras.views.every(view => view.camera.aspect === 2));
});

test('camera placements and simulated surveillance exclude restroom areas', () => {
  const restroom = FACILITIES.find(f => f.id === 'restroom');
  assert.equal(isPrivateArea(restroom), true);
  for (const point of SECURITY_CAMERAS) assert.equal(isPrivateArea(point), false);
  for (let time = 0; time < 100; time++) {
    const drone = dronePosition(time);
    assert.equal(isPrivateArea(drone), false);
    assert.ok(drone.z >= SECURITY_DRONE_ROUTE.north && drone.z <= SECURITY_DRONE_ROUTE.south);
    assert.equal(surveillanceCovers(restroom, drone), false);
  }
  for (const ride of RIDE_PERIMETERS) assert.equal(surveillanceCovers(ride, dronePosition(0)), true);
});

test('webcam renders hide people at or approaching the restroom and restore visibility on failure', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const restroom = FACILITIES.find(f => f.id === 'restroom');
  const person = new THREE.Group(), approaching = new THREE.Group(), publicPerson = new THREE.Group();
  person.position.set(restroom.x, 0, restroom.z);
  approaching.position.set(20, 0, 20);
  approaching.userData.tx = restroom.x; approaching.userData.tz = restroom.z;
  publicPerson.position.set(0, 0, -40);
  const people = [person, approaching, publicPerson];
  assert.throws(() => renderCameraView({ render() {
    assert.equal(person.visible, false);
    assert.equal(approaching.visible, false);
    assert.equal(publicPerson.visible, true);
    throw new Error('render failed');
  } }, scene, camera, people), /render failed/);
  assert.ok(people.every(p => p.visible));
});

test('server drone and camera coverage report public incidents without reporting private areas', () => {
  const restroom = FACILITIES.find(f => f.id === 'restroom');
  const players = new Map([
    [1, { id: 1, name: 'Public', x: MEGASAURUS.x, z: MEGASAURUS.z, down: true, reported: false }],
    [2, { id: 2, name: 'Private', x: restroom.x, z: restroom.z, down: true, reported: false }]
  ]);
  const radio = [], world = new World(players, msg => radio.push(msg));
  world.surveillanceScan();
  assert.equal(players.get(1).reported, true);
  assert.equal(players.get(2).reported, false);
  assert.ok(world.incidents.some(incident => incident.ref?.e === players.get(1)));
  assert.ok(!world.incidents.some(incident => incident.ref?.e === players.get(2)));
  assert.ok(radio.some(message => message.from === 'Security monitoring'));
  assert.deepEqual(world.snapshot().securityDrone, { x: world.drone.x, z: world.drone.z });
  const hidden = world.npcs.filter(npc => npc.duty === 'plainclothes');
  assert.equal(hidden.length, 2);
  for (const officer of hidden) {
    const rosterEntry = world.roster().find(npc => npc.id === officer.id);
    assert.equal(rosterEntry.role, 'visitor');
    assert.equal(rosterEntry.duty, null);
  }
});
