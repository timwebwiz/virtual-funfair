import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../npc.js';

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
