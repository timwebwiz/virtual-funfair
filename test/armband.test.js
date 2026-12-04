import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ArmbandState, demoPulseFor, recommendation, wellnessRecommendation } from '../public/armband.js';
import { RIDES, FACILITIES } from '../public/activities.js';

test('player stats and park controls are contained in the armband', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const start = html.indexOf('<div id="armband"');
  const end = html.indexOf('<div id="challenge"', start);
  assert.ok(start !== -1 && end > start);
  const armband = html.slice(start, end);
  for (const id of ['vitals', 'voiceControls', 'parkAudioControls', 'webcamsPanel', 'webcamsButton', 'webcamsClose', 'activityPanel']) {
    assert.equal(html.split(`id="${id}"`).length - 1, 1, `${id} must be unique`);
    assert.ok(armband.includes(`id="${id}"`), `${id} must be inside the armband`);
  }
  for (const action of ['sit', 'wheel', 'carousel', 'observe', 'paradeWave', 'tourStart', 'workshopStart', 'securityCheckpoint']) {
    assert.ok(armband.includes(`data-activity="${action}"`));
  }
});

test('demo purchases deduct credits only when affordable and persist in history', () => {
  const state = new ArmbandState({ balance: 3 });
  assert.match(state.buy('snack'), /purchased/);
  assert.equal(state.balance, 0);
  assert.match(state.buy('drink'), /Not enough/);
  assert.match(state.buy('unknown'), /Unknown/);
  assert.equal(state.history.length, 1);
  const restored = new ArmbandState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.balance, 0);
  assert.deepEqual(restored.history, state.history);
});

test('hunt stamps require proximity and are awarded once across reloads', () => {
  const state = new ArmbandState();
  assert.equal(state.visit({ x: 0, z: 0 }), false);
  assert.equal(state.visit(RIDES.wheel), true);
  assert.equal(state.visit(RIDES.wheel), false);
  const restored = new ArmbandState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.visit(RIDES.wheel), false);
  restored.visit(RIDES.carousel);
  restored.visit(FACILITIES.find(f => f.id === 'game'));
  assert.equal(restored.stamps.length, 3);
});

test('recommendations prioritize needs and avoid recommending closed rides', () => {
  const base = { needs: { food: 100, water: 100, rest: 100 }, interest: 'thrill', faults: [1, 0], favorite: 'wheel' };
  assert.match(recommendation(base), /Prehistoric Parade/);
  assert.match(recommendation({ ...base, needs: { ...base.needs, water: 10 } }), /Drinks/);
  assert.match(recommendation({ ...base, interest: 'games' }), /game/i);
  assert.match(recommendation({ ...base, favorite: 'bumblebee', faults: [1, 1, 1, 1, 1] }), /All rides are closed/);
  assert.match(recommendation({ ...base, favorite: 'bumblebee', faults: [1, 1, 1, 0, 1] }), /Web Slinger/);
  assert.match(recommendation({ ...base, favorite: 'bumblebee', faults: [1, 1, 1, 1, 0] }), /Tea Party/);
  assert.match(recommendation({ ...base, favorite: 'wheel', faults: [1, 1, 0] }), /Flight of the Bumblebee/);
});

test('local group membership is bounded and ignores blank or duplicate names', () => {
  const state = new ArmbandState();
  assert.equal(state.addMember('  Sam  '), true);
  assert.equal(state.addMember('Sam'), false);
  assert.equal(state.addMember(' '), false);
  for (let i = 0; i < 7; i++) assert.equal(state.addMember(`Member ${i}`), true);
  assert.equal(state.addMember('Extra'), false);
});

test('itinerary editing, ordering, sharing, feedback and conflict alternatives survive reload', () => {
  const state = new ArmbandState();
  state.addMember('Sam');
  assert.equal(state.saveActivity({ title: 'Ride', start: '10:00', duration: 60 }), true);
  assert.equal(state.saveActivity({ title: 'Lunch', start: '10:30', duration: 30 }), true);
  const [ride, lunch] = state.itinerary;
  assert.deepEqual(state.conflicts(ride.id).map(x => x.title), ['Lunch']);
  assert.deepEqual(state.conflicts(ride.id, true), []);
  assert.deepEqual(state.alternatives(lunch.id), ['11:00', '11:15', '09:30']);
  assert.equal(state.feedback(ride.id, 'Sam', 'Try later'), false);
  ride.shared = true;
  assert.equal(state.feedback(ride.id, 'Sam', 'Try later'), true);
  assert.equal(state.feedback(ride.id, 'Unknown', 'No'), false);
  assert.equal(state.saveActivity({ title: 'Ride updated', start: '23:45', duration: 30 }, ride.id), false);
  assert.equal(state.saveActivity({ title: 'Ride updated', start: '09:00', duration: 30 }, ride.id), true);
  assert.equal(state.moveActivity(lunch.id, -1), true);
  assert.equal(state.moveActivity(lunch.id, -1), false);
  const restored = new ArmbandState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored.itinerary.map(x => x.title), ['Lunch', 'Ride updated']);
  assert.deepEqual(restored.itinerary[1].feedback, [{ member: 'Sam', text: 'Try later' }]);
  assert.equal(restored.itinerary[1].shared, true);
  restored.itinerary = restored.itinerary.filter(x => x.id !== ride.id);
  assert.equal(restored.itinerary.length, 1);
});

test('notification preferences, simulated delivery and aggregate experiment persist', () => {
  const state = new ArmbandState(), now = Date.UTC(2026, 0, 1, 12);
  state.experiment = true;
  state.notificationPrefs.destination = 'mobile-app';
  state.notificationPrefs.limit = 2;
  assert.equal(state.notify('park', 'normal', 'One', now), true);
  assert.equal(state.notify('park', 'high', 'Two', now), true);
  assert.equal(state.notify('park', 'high', 'Three', now), false);
  assert.equal(state.inbox[0].destination, 'mobile-app');
  assert.equal(state.openNotification(0), true);
  assert.equal(state.openNotification(0), false);
  assert.deepEqual(state.notificationStats, { standard: { delivered: 0, opened: 0, suppressed: 0 }, A: { delivered: 1, opened: 0, suppressed: 1 }, B: { delivered: 1, opened: 1, suppressed: 0 } });
  const restored = new ArmbandState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored.notificationStats, state.notificationStats);
  assert.equal(restored.notify('park', 'high', 'Tomorrow', now + 86400000), true);
  restored.notificationPrefs.categories.park = false;
  assert.equal(restored.notify('park', 'high', 'Disabled', now + 86400000), false);
  restored.notificationPrefs.categories.park = true;
  restored.notificationPrefs.priority = 'high';
  assert.equal(restored.notify('park', 'normal', 'Low priority', now + 86400000), false);
  restored.notificationPrefs.muted = true;
  assert.equal(restored.notify('park', 'high', 'Muted', now + 86400000), false);
  restored.notificationPrefs.muted = false;
  restored.notificationPrefs.snoozeUntil = now + 90000000;
  assert.equal(restored.notify('park', 'high', 'Snoozed', now + 86400000), false);
  restored.notificationPrefs.snoozeUntil = 0;
  restored.notificationPrefs.context = 'quiet';
  restored.notificationPrefs.priority = 'low';
  assert.equal(restored.notify('park', 'normal', 'Quiet', now + 86400000), false);
  assert.equal(restored.notify('park', 'high', 'Urgent demo', now + 86400000), true);
});

test('wellness estimates are opt-in, goal-aware and reset daily', () => {
  const state = new ArmbandState(), now = Date.now();
  assert.equal(state.recordWellnessMovement(15, 10, now), null);
  state.setWellnessEnabled(true);
  assert.equal(state.setWellnessGoal('steps', 100), true);
  assert.equal(state.setWellnessGoal('calories', 10), true);
  assert.equal(state.setWellnessGoal('activeMinutes', 1), true);
  assert.equal(state.setWellnessGoal('steps', 1), false);
  assert.deepEqual(state.recordWellnessMovement(15, 10, now), []);
  assert.deepEqual(state.recordWellnessMovement(60, 10, now), ['steps']);

  const milestones = [];
  for (let i = 0; i < 8; i++) milestones.push(...state.recordWellnessMovement(60, 10, now));
  assert.deepEqual([...new Set(milestones)].sort(), ['activeMinutes', 'calories']);
  assert.equal(state.wellness.steps, 740);
  assert.equal(state.wellness.activeSeconds, 100);
  assert.equal(state.recordWellnessMovement(1000, 1, now), null);
  assert.equal(state.notify('wellness', 'normal', 'Goal reached', now), true);
  const restored = new ArmbandState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.wellness.steps, 740);
  assert.equal(restored.wellness.goals.steps, 100);

  const tomorrow = now + 86400000;
  assert.deepEqual(restored.recordWellnessMovement(0, 1, tomorrow), []);
  assert.equal(restored.wellness.steps, 0);
  assert.equal(restored.wellness.activeSeconds, 0);
  assert.deepEqual(restored.wellness.completedGoals, []);
});

test('wellness feedback uses avatar state and labels pulse as an estimate', () => {
  assert.equal(demoPulseFor(4), 132);
  assert.equal(demoPulseFor(0), 72);
  assert.match(wellnessRecommendation({ water: 20, rest: 100, activeMinutes: 0 }), /avatar.*water meter/i);
  assert.match(wellnessRecommendation({ water: 100, rest: 100, activeMinutes: 30 }), /virtual rest break/i);
});

test('fractional active time survives local-state restoration', () => {
  const state = new ArmbandState();
  state.setWellnessEnabled(true);
  state.recordWellnessMovement(5, 2.5);
  const restored = new ArmbandState(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.wellness.activeSeconds, 2.5);
});

test('avatar mood is validated and included in synchronized armband state', () => {
  const state = new ArmbandState({ avatarMood: 'excited' });
  assert.equal(state.avatarMood, 'excited');
  assert.equal(new ArmbandState(JSON.parse(JSON.stringify(state))).avatarMood, 'excited');
  assert.equal(new ArmbandState({ avatarMood: 'not-a-mood' }).avatarMood, 'happy');
});
