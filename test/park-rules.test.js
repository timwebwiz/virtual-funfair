import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import WebSocket from 'ws';
import { PARK_RULES, showParkRules } from '../public/park-rules.js';
import { openModeration } from '../moderation.js';
import { World } from '../npc.js';

function nextMessage(socket, type) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('message', onMessage); reject(new Error(`Timed out waiting for ${type}`)); }, 5000);
    const onMessage = data => {
      const message = JSON.parse(data);
      if (message.t !== type) return;
      clearTimeout(timer); socket.off('message', onMessage); resolve(message);
    };
    socket.on('message', onMessage);
  });
}

test('rules share a single source across disclosures', () => {
  const lists = [{}, {}];
  for (const list of lists) list.replaceChildren = (...items) => { list.items = items; };
  const root = { querySelectorAll: () => lists, createElement: () => ({}) };
  showParkRules(root);
  assert.equal(PARK_RULES.length, 10);
  for (const list of lists) assert.deepEqual(list.items.map(item => item.textContent), PARK_RULES);
});

test('a full litter pool does not register a player litter action', () => {
  const world = new World(new Map(), () => {});
  while (world.dropLitter(0, 0)) {}
  assert.equal(world.playerAction({ x: 0, z: 0 }, 'litter'), null);
});

test('reports, warnings and human-reviewed restrictions use verified accounts', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'funfair-moderation-'));
  const origin = 'http://localhost:3000';
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, DATA_DIR: dir, PUBLIC_ORIGIN: origin, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let store;
  const sockets = [];
  t.after(async () => {
    sockets.forEach(socket => socket.terminate());
    store?.close();
    if (server.exitCode === null) { server.kill(); await once(server, 'exit'); }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const [output] = await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(([code]) => { throw new Error(`Server failed to start: ${code}`); })
  ]);
  const port = Number(String(output).match(/localhost:(\d+)/)?.[1]);
  assert.ok(port);
  const base = `http://127.0.0.1:${port}`;
  const register = await fetch(`${base}/api/register`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'rider@example.com', password: 'a long password' }) });
  assert.equal(register.status, 200);
  const cookie = register.headers.get('set-cookie').split(';')[0];
  const connect = async cookieValue => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}`, cookieValue ? { headers: { cookie: cookieValue } } : {});
    sockets.push(socket); await once(socket, 'open'); return socket;
  };
  const rider = await connect(cookie);
  let next = nextMessage(rider, 'welcome');
  rider.send(JSON.stringify({ t: 'join', name: 'Rider' }));
  const riderId = (await next).id;
  store = openModeration(dir);
  next = nextMessage(rider, 'note');
  rider.send(JSON.stringify({ t: 'account-logout' }));
  assert.match((await next).text, /sign out/i);
  next = nextMessage(rider, 'note');
  rider.send(JSON.stringify({ t: 'act', a: 'litter' }));
  assert.match((await next).text, /do not litter/i);
  rider.send(JSON.stringify({ t: 'act', a: 'litter' }));
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(store.actions(1).length, 1, 'litter cooldown must not create another warning');

  const guest = await connect();
  next = nextMessage(guest, 'welcome');
  guest.send(JSON.stringify({ t: 'join', name: 'Guest' }));
  await next;
  next = nextMessage(guest, 'report-result');
  guest.send(JSON.stringify({ t: 'report', subject: riderId, description: 'Please review this behavior.' }));
  assert.match((await next).text, /saved/i);
  assert.equal(store.reports()[0].subject_id, 1);
  assert.equal(store.reports()[0].reporter_id, null);
  store.review(store.reports()[0].id);
  assert.equal(store.reports().length, 0);

  const expires = Date.now() + 60000;
  const suspension = Number(store.action(1, 'suspension', 'Reviewed report', expires));
  assert.equal(store.restriction(1).kind, 'suspension');
  assert.equal(store.restriction(1, expires), undefined);
  next = nextMessage(rider, 'moderation');
  assert.match((await next).text, /suspended/i);
  store.lift(suspension);
  const ban = Number(store.action(1, 'ban', 'Reviewed escalation'));
  const denied = await connect(cookie);
  next = nextMessage(denied, 'moderation');
  denied.send(JSON.stringify({ t: 'join', name: 'Rider' }));
  assert.match((await next).text, /banned/i);
  const ticketResponse = await fetch(`${base}/api/park-ticket`, { method: 'POST', headers: { cookie, origin } });
  assert.equal(ticketResponse.status, 200);
  const { ticket } = await ticketResponse.json();
  next = nextMessage(guest, 'moderation');
  guest.send(JSON.stringify({ t: 'account-auth', ticket }));
  assert.match((await next).text, /banned/i);
  assert.equal((await fetch(`${base}/api/moderation`, { method: 'POST', headers: { cookie, origin } })).status, 404);
  assert.equal((await fetch(`${base}/moderate.js`)).status, 404);
  store.lift(ban);
  const allowed = await connect(cookie);
  next = nextMessage(allowed, 'welcome');
  allowed.send(JSON.stringify({ t: 'join', name: 'Rider' }));
  assert.equal((await next).t, 'welcome');
  const freshGuest = await connect();
  next = nextMessage(freshGuest, 'welcome');
  freshGuest.send(JSON.stringify({ t: 'join', name: 'Guest' }));
  await next;
  const ticket2 = await (await fetch(`${base}/api/park-ticket`, { method: 'POST', headers: { cookie, origin } })).json();
  next = nextMessage(freshGuest, 'note');
  freshGuest.send(JSON.stringify({ t: 'account-auth', ticket: ticket2.ticket }));
  assert.match((await next).text, /warning/i);
  next = nextMessage(freshGuest, 'note');
  freshGuest.send(JSON.stringify({ t: 'account-auth', ticket: ticket2.ticket }));
  assert.match((await next).text, /verification failed/i, 'tickets are single-use');
  const secondBan = Number(store.action(1, 'ban', 'Reviewed again'));
  next = nextMessage(freshGuest, 'moderation');
  assert.match((await next).text, /banned/i, 'a guest who signs in is bound to the verified account');
  store.lift(secondBan);
});
