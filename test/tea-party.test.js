import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import WebSocket from 'ws';
import * as THREE from 'three';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildParkDetails } from '../public/wildlife-models.js';
import { TEA_PARTY, RIDES, RIDE_CAPACITY, withinTeaParty } from '../public/activities.js';
import { createTeaParty, teaPlatformAngle } from '../public/tea-party.js';
import { findPath, blockedPoint } from '../nav.js';
import { World } from '../npc.js';
import { TEA_PARTY_LINKS, linkPoint } from '../public/midway-layout.js';

test('Tea Party has AngelScript cups, themed figures, separated seats and an accessible entrance', async () => {
  const [wasmBinary, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const details = buildParkDetails(await createRuntime({ wasmBinary }), script);
  const scene = new THREE.Scene(), ride = createTeaParty(scene, details);
  assert.equal(ride.cups.length, TEA_PARTY.cars);
  assert.equal(ride.seats.length, RIDE_CAPACITY.teaParty);
  assert.equal(scene.getObjectsByProperty('name', 'teaPartyCup').length, TEA_PARTY.cars);
  assert.equal(scene.getObjectsByProperty('name', 'teaPartySaucer').length, TEA_PARTY.cars);
  for (const name of ['teaPartyChester', 'teaPartyHatter', 'teaPartyAlice']) assert.ok(scene.getObjectByName(name).children.length > 3);
  assert.ok(scene.getObjectByName('teaPartyTeapot').children.length > 3);
  assert.ok(ride.restraints.every(restraint => restraint.userData.indicator));
  assert.equal(teaPlatformAngle(0, details.beeMotion), 0);
  assert.ok(Math.abs(teaPlatformAngle(TEA_PARTY.cycleSeconds, details.beeMotion) - 16 * Math.PI) < 1e-8);
  for (let time = 0; time <= TEA_PARTY.cycleSeconds; time += 1) {
    ride.update(time, [time, -time, time / 2, 0]);
    scene.updateMatrixWorld(true);
    const positions = ride.seats.map(seat => seat.getWorldPosition(new THREE.Vector3()));
    assert.ok(positions.every(p => withinTeaParty(p.x, p.z)));
    for (let i = 0; i < positions.length; i++) for (let j = i + 1; j < positions.length; j++)
      assert.ok(positions[i].distanceTo(positions[j]) > 0.8);
  }
  assert.equal(blockedPoint(RIDES.teaParty.x, RIDES.teaParty.z, 0.3), false);
  assert.equal(findPath(4.5, -48, RIDES.teaParty.x, RIDES.teaParty.z, 0.3).snapped, false);
  for (const link of TEA_PARTY_LINKS) {
    for (let i = 0; i <= 50; i++) {
      const point = linkPoint(link, i / 50);
      const before = linkPoint(link, Math.max(0, i / 50 - 0.00001));
      const after = linkPoint(link, Math.min(1, i / 50 + 0.00001));
      const dx = after.x - before.x, dz = after.z - before.z, length = Math.hypot(dx, dz);
      for (const side of [-1, 0, 1]) {
        assert.equal(blockedPoint(point.x - side * dz / length * link.width / 2, point.z + side * dx / length * link.width / 2, 0.3), false);
      }
    }
  }
  for (const model of [ride, createTeaParty(new THREE.Scene())]) {
    assert.equal(model.seats.length, RIDE_CAPACITY.teaParty);
    assert.equal(model.doors.length, TEA_PARTY.cars);
    for (const cup of model.cups) {
      assert.ok(cup.getObjectByName('teaPartySaucer').material.color.equals(cup.getObjectByName('teaPartyCup').material.color));
    }
    for (const door of model.doors) {
      const panel = door.getObjectByName('teaPartyEntrancePanel');
      assert.ok(panel && panel.geometry.parameters.phiLength < Math.PI);
      assert.ok(door.rotation.y < -1);
      const shell = door.parent.getObjectByName('teaPartyCup');
      assert.ok(shell.geometry.parameters.phiLength < Math.PI * 2);
      const outerEdge = new THREE.Vector3(Math.sin(0.6) * 1.3, 1.45, Math.cos(0.6) * 1.3);
      const openEdge = door.localToWorld(outerEdge.clone().sub(door.position));
      door.rotation.y = 0;
      const closedEdge = door.localToWorld(outerEdge.clone().sub(door.position));
      assert.ok(openEdge.distanceTo(closedEdge) > 1, 'door swings clear of its closed position');
      door.rotation.y = -Math.PI / 2;
    }
    model.update(0, [], 'checking', 1);
    assert.ok(model.doors.every(door => door.rotation.y === 0));
    model.update(0, [], 'running', 1);
    assert.ok(model.doors.every(door => door.rotation.y === 0));
    model.update(0, [], 'unloading', 1);
    assert.ok(model.doors.every(door => door.rotation.y === -Math.PI / 2));
  }
});

test('shared cup controls average inputs, remain independent and stop on timeout or emergency', () => {
  const now = Date.now();
  const players = new Map([
    [1, { id: 1, name: 'One', ride: 'teaParty', rideSeat: 0, teaSteer: 1, teaSteerAt: now }],
    [2, { id: 2, name: 'Two', ride: 'teaParty', rideSeat: 1, teaSteer: -1, teaSteerAt: now }],
    [3, { id: 3, name: 'Three', ride: 'teaParty', rideSeat: 4, teaSteer: -1, teaSteerAt: now }]
  ]);
  const world = new World(players, () => {});
  const ride = world.rides.teaParty;
  assert.equal(world.npcs.filter(n => n.rideKey === 'teaParty').length, 2);
  world.rideOperations(0.1); world.rideOperations(2); world.rideOperations(2);
  assert.equal(ride.phase, 'running');
  world.rideOperations(0.1);
  assert.equal(ride.cups[0].speed, 0);
  assert.ok(ride.cups[1].speed < 0);
  players.get(2).teaSteer = 0;
  world.rideOperations(0.1);
  assert.ok(ride.cups[0].speed > 0 && ride.cups[0].speed < 1.4);
  const snapshot = world.maintSnapshot().ops.teaParty;
  assert.equal(snapshot.cups.length, TEA_PARTY.cars);
  assert.deepEqual(snapshot.lockedSeats, [0, 1, 4]);
  players.forEach(p => { p.teaSteerAt = now - 1000; });
  const oldSpeed = ride.cups[0].speed;
  world.rideOperations(0.1);
  assert.ok(ride.cups[0].speed < oldSpeed);
  world.emergencyRideStop('teaParty', players.get(1));
  world.rideOperations(0.1);
  assert.ok(ride.cups.every(cup => cup.speed === 0));
  assert.equal(world.maintSnapshot().r[4], 1);
});

function nextMessage(socket, predicate, timeout = 12000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('message', onMessage); reject(new Error('Timed out waiting for Tea Party message')); }, timeout);
    const onMessage = data => {
      const message = JSON.parse(data);
      if (!predicate(message)) return;
      clearTimeout(timer); socket.off('message', onMessage); resolve(message);
    };
    socket.on('message', onMessage);
  });
}

test('Tea Party boards multiple players and synchronizes valid steering over WebSocket', async t => {
  const listener = createServer();
  listener.listen(0, '127.0.0.1'); await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const dir = await mkdtemp(path.join(os.tmpdir(), 'funfair-tea-'));
  const origin = 'http://localhost:3000', base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), PUBLIC_ORIGIN: origin, DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { if (server.exitCode === null) { server.kill(); await once(server, 'exit'); } await rm(dir, { recursive: true, force: true }); });
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw new Error('Server did not start'); })]);
  const cookies = [];
  for (const email of ['one@example.com', 'two@example.com']) {
    const response = await fetch(`${base}/api/register`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'long password' }) });
    assert.equal(response.status, 200);
    const cookie = response.headers.get('set-cookie').split(';')[0];
    const pass = await fetch(`${base}/api/passes/travel`, { method: 'POST', headers: { origin, cookie, 'content-type': 'application/json' }, body: JSON.stringify({ email, area: 'midway' }) });
    assert.equal(pass.status, 200);
    cookies.push(cookie);
  }
  const sockets = cookies.map(cookie => new WebSocket(`ws://127.0.0.1:${port}`, { headers: { origin, cookie } }));
  t.after(() => sockets.forEach(socket => socket.terminate()));
  await Promise.all(sockets.map(socket => once(socket, 'open')));
  for (const [i, socket] of sockets.entries()) {
    const welcome = nextMessage(socket, m => m.t === 'welcome');
    socket.send(JSON.stringify({ t: 'join', name: `Rider ${i}` }));
    await welcome;
    const area = nextMessage(socket, m => m.t === 'area' && m.area === 'midway');
    socket.send(JSON.stringify({ t: 'area', area: 'midway' }));
    await area;
    socket.send(JSON.stringify({ t: 'move', x: RIDES.teaParty.x, z: RIDES.teaParty.z }));
    const boarding = nextMessage(socket, m => m.t === 'ride' && m.ride === 'teaParty');
    socket.send(JSON.stringify({ t: 'ride', ride: 'teaParty' }));
    const result = await boarding;
    assert.equal(result.seat, i);
    assert.equal(result.ticketCost, RIDES.teaParty.ticketCost);
  }
  await nextMessage(sockets[0], m => m.t === 'npcs' && m.ops?.teaParty?.phase === 'running');
  sockets[0].send(JSON.stringify({ t: 'tea-steer', value: 100 }));
  const rejected = await nextMessage(sockets[1], m => m.t === 'npcs' && m.ops?.teaParty?.phase === 'running');
  assert.equal(rejected.ops.teaParty.cups[0].speed, 0);
  sockets[0].send(JSON.stringify({ t: 'tea-steer', value: 1 }));
  const moved = await nextMessage(sockets[1], m => m.t === 'npcs' && m.ops?.teaParty?.cups[0].speed > 0);
  assert.ok(moved.ops.teaParty.cups[0].speed <= 2.8);
  assert.equal(moved.ops.teaParty.cups[1].speed, 0);
  const ejected = nextMessage(sockets[1], m => m.t === 'ride' && m.ride === null);
  sockets[0].send(JSON.stringify({ t: 'ride-emergency', ride: 'teaParty' }));
  assert.equal((await ejected).x, RIDES.teaParty.x);
});
