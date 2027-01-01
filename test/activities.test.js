import test from 'node:test';
import assert from 'node:assert/strict';
import { Needs, FACILITIES, RIDES, RIDE_APPROACHES, MEGASAURUS, PREHISTORIC_PARADE, LADDER, nearLadder, nearbyFacility, inRidePerimeter, nearRideEntrance, onRideApproach, isWetFooting, scoreTiming, withinMegasaurusRide, withinPrehistoricParade } from '../public/activities.js';
import { Vitals } from '../public/playerstate.js';
import { buildAvatar, animateAvatar } from '../public/avatar.js';
import { World } from '../npc.js';
import { blockedPoint, findPath, front, isBlocked, STATIONS } from '../nav.js';
import { Crates } from '../stockroom.js';

test('needs decay, affect stamina, and are restored by care and rest', () => {
  const needs = new Needs();
  needs.update(600, '');
  assert.equal(needs.food, 0);
  assert.equal(needs.water, 0);
  assert.ok(needs.health < 100);
  const tired = new Vitals(), rested = new Vitals();
  tired.stamina = rested.stamina = 50;
  const stats = { drain: 10, regen: 10 };
  tired.update(1, { moving: false, staminaFactor: needs.staminaFactor }, stats);
  rested.update(1, { moving: false }, stats);
  assert.ok(tired.stamina < rested.stamina);
  needs.complete('eat'); needs.complete('drink'); needs.complete('restroom');
  assert.equal(needs.food, 45);
  assert.equal(needs.water, 55);
  assert.equal(needs.comfort, 100);
  const before = needs.rest;
  needs.update(20, 'sleep');
  assert.ok(needs.rest > before);
  assert.ok(needs.staminaFactor > 0.4);
});

test('resting recovers stamina faster and sleep visibly closes eyes', () => {
  const standing = new Vitals(), sleeping = new Vitals();
  standing.stamina = sleeping.stamina = 40;
  const stats = { drain: 10, regen: 10 };
  standing.update(1, { moving: false }, stats);
  sleeping.update(1, { moving: false, activity: 'sleep' }, stats);
  assert.ok(sleeping.stamina > standing.stamina);
  const model = buildAvatar({});
  animateAvatar(model, 1, { activity: 'sleep' });
  assert.ok(model.getObjectsByProperty('name', 'sleepLid').every(l => l.visible));
  assert.equal(model.getObjectByName('body').rotation.x, Math.PI / 2);
  animateAvatar(model, 2, {});
  assert.ok(model.getObjectsByProperty('name', 'sleepLid').every(l => !l.visible));
  assert.equal(model.getObjectByName('body').rotation.x, 0);
});

test('facilities require proximity and challenges score player timing', () => {
  const food = FACILITIES.find(f => f.id === 'food');
  assert.equal(nearbyFacility('food', food), true);
  assert.equal(nearbyFacility('food', { x: food.x + 3, z: food.z }), false);
  assert.equal(nearbyFacility('missing', food), false);
  assert.equal(scoreTiming(0), false);
  assert.equal(scoreTiming(Math.PI / 6), true);
});

test('climbing frame has accessible bounds and there is no pool', () => {
  assert.ok(nearLadder(LADDER));
  assert.equal(nearLadder({ x: LADDER.x + LADDER.range + 0.1, z: LADDER.z }), false);
  assert.equal(isBlocked(32, 30), false);
});

test('ride barricades block service areas while keeping boarding gates open', () => {
  assert.equal(isBlocked(MEGASAURUS.x - 11, MEGASAURUS.z), true);
  assert.equal(isBlocked(PREHISTORIC_PARADE.x - PREHISTORIC_PARADE.halfWidth, PREHISTORIC_PARADE.z), true);
  assert.equal(isBlocked(RIDES.wheel.x, RIDES.wheel.z), false);
  assert.equal(isBlocked(RIDES.carousel.x, RIDES.carousel.z), false);
  assert.equal(inRidePerimeter(MEGASAURUS), true);
  assert.equal(nearRideEntrance(RIDES.wheel), true);
  assert.equal(nearRideEntrance(MEGASAURUS), false);
  assert.equal(withinMegasaurusRide(MEGASAURUS.x + 7, MEGASAURUS.z - 7), true);
  assert.equal(withinMegasaurusRide(MEGASAURUS.x + 7, MEGASAURUS.z + 7), false);
  assert.equal(blockedPoint(MEGASAURUS.x + 2, MEGASAURUS.z + 2, 0), true);
  assert.equal(blockedPoint(MEGASAURUS.x + 2, MEGASAURUS.z - 2, 0), false);
  assert.ok(PREHISTORIC_PARADE.x > 0 && PREHISTORIC_PARADE.x > MEGASAURUS.x && PREHISTORIC_PARADE.z > MEGASAURUS.z);
  assert.equal(withinPrehistoricParade(PREHISTORIC_PARADE.x + PREHISTORIC_PARADE.seatRadius, PREHISTORIC_PARADE.z), true);
  assert.equal(withinPrehistoricParade(PREHISTORIC_PARADE.x + PREHISTORIC_PARADE.radius + 0.1, PREHISTORIC_PARADE.z), false);
});

test('every ride has a name, theme, theme color and five-ticket price', () => {
  assert.ok(Object.keys(RIDES).length > 0);
  for (const ride of Object.values(RIDES)) {
    assert.ok(ride.label);
    assert.ok(ride.theme);
    assert.match(ride.themeColor, /^#[0-9a-f]{6}$/i);
    assert.equal(ride.ticketCost, 5);
  }
});

test('rain traction protection is limited to ride boarding surfaces and ramps', () => {
  assert.deepEqual(RIDE_APPROACHES.map(approach => approach.ride), Object.keys(RIDES));
  for (const a of RIDE_APPROACHES) {
    for (const z of [a.z, a.z - a.depth / 2, a.z - a.depth - a.rampDepth / 2]) {
      assert.equal(onRideApproach(a.x, z), true);
      assert.equal(isWetFooting('rain', a.x, z), false);
    }
    assert.equal(onRideApproach(a.x + a.width / 2 + 0.01, a.z), false);
    assert.equal(isWetFooting('rain', a.x + a.width / 2 + 0.1, a.z), true);
    assert.equal(isWetFooting('clear', a.x + a.width / 2 + 0.1, a.z), false);
  }
});

test('first-aid stations are accessible through their wide front doorways', () => {
  for (const station of STATIONS) {
    const [outsideX, outsideZ] = front(station);
    const length = Math.hypot(station.x, station.z), inwardX = -station.x / length, inwardZ = -station.z / length;
    const insideX = station.x + inwardX * 1.2, insideZ = station.z + inwardZ * 1.2;
    const route = findPath(outsideX, outsideZ, insideX, insideZ, 0.3);
    assert.equal(route.snapped, false, `${station.name} doorway should be traversable`);
    const jambX = station.x + inwardX * 1.92 + station.z / length * 1.6;
    const jambZ = station.z + inwardZ * 1.92 - station.x / length * 1.6;
    assert.equal(blockedPoint(jambX, jambZ, 0), true);
  }
});

test('beckoning invites a nearby available visitor without redirecting busy NPCs', () => {
  const player = { id: 1, name: 'Guest', x: 0, z: 0 };
  const world = new World(new Map([[player.id, player]]), () => {});
  const visitor = world.npcs.find(n => n.role === 'visitor');
  const busy = world.npcs.find(n => n.role === 'security');
  Object.assign(visitor, { x: 8, z: 0, state: 'idle', cool: 0, down: false, sayT: 0 });
  Object.assign(busy, { x: 4, z: 0, state: 'respond' });
  world.npcs = [visitor, busy];
  world.beckon(player);
  assert.equal(visitor.state, 'beckon');
  assert.equal(busy.state, 'respond');
  for (let i = 0; i < 100 && visitor.state === 'beckon'; i++) { world.visitor(visitor, 0.1, [], false); world.move(visitor, 0.1); }
  assert.equal(visitor.state, 'talk');
  assert.ok(Math.hypot(visitor.x - player.x, visitor.z - player.z) < 3.2);
});
