import test from 'node:test';
import assert from 'node:assert/strict';
import { Needs, FACILITIES, RIDES, POOL, LADDER, inPool, nearLadder, nearbyFacility, inRidePerimeter, nearRideEntrance, scoreTiming } from '../public/activities.js';
import { Vitals } from '../public/playerstate.js';
import { buildAvatar, animateAvatar } from '../public/avatar.js';
import { World } from '../npc.js';
import { isBlocked } from '../nav.js';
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

test('pool and climbing frame have distinct accessible bounds', () => {
  assert.ok(inPool(POOL));
  assert.equal(inPool({ x: POOL.x + POOL.radius, z: POOL.z }), false);
  assert.ok(nearLadder(LADDER));
  assert.equal(nearLadder({ x: LADDER.x + LADDER.range + 0.1, z: LADDER.z }), false);
  assert.equal(inPool(LADDER), false);
  assert.equal(isBlocked(POOL.x, POOL.z), true);
  const crates = new Crates(), crate = crates.list[0];
  const player = { x: POOL.x + POOL.radius, z: POOL.z };
  crate.x = player.x; crate.z = player.z;
  assert.equal(crates.push(player, crate.id, POOL.x + POOL.radius - 0.5, POOL.z), null);
});

test('ride barricades block service areas while keeping boarding gates open', () => {
  assert.equal(isBlocked(-42, -30), true);
  assert.equal(isBlocked(30 - 8.5, -20), true);
  assert.equal(isBlocked(RIDES.wheel.x, RIDES.wheel.z), false);
  assert.equal(isBlocked(RIDES.carousel.x, RIDES.carousel.z), false);
  assert.equal(inRidePerimeter({ x: -30, z: -26 }), true);
  assert.equal(nearRideEntrance(RIDES.wheel), true);
  assert.equal(nearRideEntrance({ x: -30, z: -26 }), false);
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
