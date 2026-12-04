import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../npc.js';
import { STATIONS } from '../nav.js';

test('human NPCs have detailed avatar descriptors for the shared avatar builder', () => {
  const world = new World(new Map(), () => {});
  const people = world.roster().filter(npc => npc.role !== 'ambulance');

  assert.ok(people.length > 0);
  for (const { look } of people) {
    for (const feature of ['eyes', 'hairStyle', 'glasses', 'skullShape', 'chinShape', 'eyeSize', 'nose', 'earShape', 'faceFeature', 'walkStyle']) {
      assert.ok(feature in look, `NPC appearance is missing ${feature}`);
    }
  }
});

test('NPC snapshots expose the same mood, activity, and gesture inputs used by avatar animation', () => {
  const world = new World(new Map(), () => {});
  const visitor = world.npcs.find(npc => npc.role === 'visitor');
  visitor.state = 'talk';
  visitor.mood = 'nervous';

  const state = world.snapshot().n.find(npc => npc.id === visitor.id);
  assert.equal(state.mo, 'nervous');
  assert.equal(state.g, 'wave');

  visitor.state = 'treat';
  const treating = world.snapshot().n.find(npc => npc.id === visitor.id);
  assert.equal(treating.ac, 'kneel');
});

test('each first-aid station has a stocked kit and an assigned medic', () => {
  const world = new World(new Map(), () => {});
  assert.equal(world.stations.length, STATIONS.length);
  for (const [index, station] of STATIONS.entries()) {
    const medic = world.npcs.find(npc => npc.role === 'medic' && npc.duty === 'station' && npc.station === index);
    assert.ok(medic, `${station.name} should have a stationed medic`);
    assert.ok(medic.kit > 0);
    assert.ok(world.stations[index].supplies > 0);
  }
});

test('ride dispatch waits for two different operators to check all occupied restraints', () => {
  const world = new World(new Map(), () => {});
  const ride = world.rides.wheel;
  const rider = { id: 1, name: 'Guest', ride: 'wheel', rideSeat: 0 };
  world.players.set(rider.id, rider);
  ride.timer = 0;

  world.rideOperations(0.1);
  assert.equal(ride.phase, 'checking');
  world.rideOperations(1);
  assert.equal(ride.phase, 'checking');
  assert.equal(ride.checks.length, 1);
  world.rideOperations(1);

  assert.equal(ride.phase, 'running');
  assert.equal(ride.cycle, 1);
  assert.equal(ride.checks.length, 2);
  assert.notEqual(ride.checks[0].operatorId, ride.checks[1].operatorId);
  assert.equal(rider.restraintLocked, true);
  assert.deepEqual(rider.restraintChecks, ride.checks.map(check => check.operatorId));
  assert.deepEqual(ride.checks.map(check => check.seats), [[0], [0]]);
  assert.deepEqual(world.snapshot().ops.wheel.checks, ride.checks.map(check => check.operatorName));
  assert.deepEqual(world.snapshot().ops.wheel.lockedSeats, [0]);
});

test('dispatch repeats both checks if any occupied restraint loses its lock between operators', () => {
  const world = new World(new Map(), () => {});
  const ride = world.rides.wheel, rider = { id: 1, name: 'Guest', ride: 'wheel', rideSeat: 0 };
  world.players.set(rider.id, rider); ride.timer = 0;
  world.rideOperations(0.1);
  world.rideOperations(1);
  rider.restraintLocked = false;
  world.rideOperations(1);
  assert.equal(ride.phase, 'checking');
  assert.equal(ride.cycle, 0);
  assert.equal(ride.checks.length, 0);

  world.rideOperations(1);
  world.rideOperations(1);
  assert.equal(ride.phase, 'running');
  assert.equal(ride.cycle, 1);
});

test('ride remains held if two distinct operators are unavailable', () => {
  const world = new World(new Map(), () => {});
  const ride = world.rides.carousel;
  world.players.set(1, { id: 1, name: 'Guest', ride: 'carousel', rideSeat: 0 });
  ride.phase = 'checking';
  ride.checkIndex = 0;
  ride.checks = [{ operatorId: -1, operatorName: 'First Operator' }];
  ride.timer = 0;
  world.npcs.filter(npc => npc.rideKey === 'carousel').forEach(npc => { npc.down = true; });

  world.rideOperations(10);

  assert.equal(ride.phase, 'checking');
  assert.equal(ride.cycle, 0);
});

test('all rides require available operators and stop if staffing is lost during a cycle', () => {
  const events = [];
  const world = new World(new Map(), event => events.push(event));
  for (const ride of Object.values(world.rides)) {
    const operators = world.availableRideOperators(ride.key);
    assert.equal(operators.length, 2, ride.key);
    assert.notEqual(operators[0].id, operators[1].id);
    const rider = { id: 100, name: 'Guest', ride: ride.key, rideSeat: 0 };
    world.players.set(rider.id, rider);
    operators[0].down = true;
    assert.equal(world.maintSnapshot().ops[ride.key].staffed, false);
    ride.timer = 0;
    world.rideOperations(10);
    assert.equal(ride.phase, 'loading');
    assert.equal(ride.cycle, 0);
    operators[0].down = false;
    assert.equal(world.maintSnapshot().ops[ride.key].staffed, true);
    world.rideOperations(0.1);
    world.rideOperations(1);
    world.rideOperations(1);
    assert.equal(ride.phase, 'running');
    operators[0].down = true;
    world.rideOperations(0.1);
    assert.equal(ride.phase, 'stopped');
    assert.equal(ride.state, 'fault');
    assert.ok(events.some(event => event.text?.includes(`${ride.name} is stopping because two operators`)));
    world.players.delete(rider.id);
  }
});

test('assistance requests do not claim an operator was notified when none is available', () => {
  const events = [];
  const world = new World(new Map(), event => events.push(event));
  world.availableRideOperators('wheel').forEach(operator => { operator.down = true; });
  assert.equal(world.requestRideAssistance('wheel', { name: 'Guest', x: 0, z: 0 }), false);
  assert.ok(events.some(event => /No operator is currently available/.test(event.text)));
});

test('rides close for scheduled maintenance inspections and safety drills', () => {
  const events = [];
  const world = new World(new Map(), message => events.push(message));
  const ride = world.rides.wheel;
  ride.cycle = 3; ride.phase = 'unloading'; ride.timer = 0;
  world.rideOperations(0.1);
  assert.equal(ride.phase, 'inspection');

  world.rideOperations(0.1);
  const inspector = world.npcs.find(npc => npc.id === ride.inspectionTechId);
  assert.ok(inspector);
  Object.assign(inspector, { x: ride.x + 4, z: ride.z + 2, arrived: true, snapped: false });
  world.rideOperations(0.1);
  assert.equal(ride.inspectionStarted, true);
  world.rideOperations(6);
  assert.equal(ride.phase, 'loading');
  assert.ok(events.some(message => /scheduled inspection complete/i.test(message.text)));

  ride.cycle = 5; ride.phase = 'unloading'; ride.timer = 0;
  world.rideOperations(0.1);
  assert.equal(ride.phase, 'drill');
  assert.ok(events.some(message => /safety drill/i.test(message.text)));
  const responders = world.npcs.filter(npc => npc.duty === 'response');
  assert.equal(responders.length, 2);
  world.dispatch();
  const drillIncident = world.incidents.find(incident => incident.drill);
  assert.equal(drillIncident.units.length, 2);
  assert.ok(drillIncident.units.every(npc => npc.duty === 'response'));
  assert.ok(events.some(message => /Emergency Response Team/i.test(message.from)));
  world.rideOperations(4);
  assert.equal(ride.phase, 'loading');
});
