import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import WebSocket from 'ws';
import { createAccounts } from '../accounts.js';
import { openModeration } from '../moderation.js';

const origin = 'http://localhost:3000';

test('deletion expires open checkouts, revokes sessions and de-identifies retained records', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'funfair-deletion-'));
  const sessions = new Map();
  let delayCreation = false, creationStarted, releaseCreation;
  const stripe = { checkout: { sessions: {
    create: async () => {
      if (delayCreation) { creationStarted(); await new Promise(resolve => { releaseCreation = resolve; }); }
      const id = `cs_${sessions.size + 1}`; sessions.set(id, { status: 'open' }); return { id, url: 'https://checkout.stripe.com/test' };
    },
    retrieve: async id => sessions.get(id),
    expire: async id => { sessions.set(id, { status: 'expired' }); }
  } } };
  const accounts = createAccounts({ dataDir: dir, publicOrigin: origin, stripeKey: 'sk_test_mock', webhookSecret: 'whsec_mock', stripe });
  const moderation = openModeration(dir);
  const server = http.createServer((req, res) => accounts.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); moderation.close(); accounts.close(); await rm(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function api(route, body, cookie) {
    const response = await fetch(base + route, { method: body === undefined ? 'GET' : 'POST',
      headers: { origin, ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  const email = 'player@example.com', password = 'a long account password';
  const cookie = (await api('/api/register', { email, password })).cookie;
  const secondSession = await api('/api/login', { email, password });
  const userId = accounts.userIdFromRequest({ headers: { cookie } });
  const session = accounts.sessionFromRequest({ headers: { cookie } });
  assert.equal(accounts.debitTickets(userId, session, 'wheel'), 245);
  moderation.action(userId, 'warning', 'A private warning');
  moderation.report(userId, { userId, name: 'Player name' }, 'A private report');
  assert.equal((await api('/api/checkout', { email }, cookie)).status, 200);
  assert.equal((await api('/api/account/delete', { email, confirmation: 'no' }, cookie)).status, 400);
  assert.equal((await api('/api/account/delete', { email: 'other@example.com', confirmation: 'DELETE' }, cookie)).status, 409);
  sessions.set('cs_1', { status: 'complete', payment_status: 'unpaid' });
  assert.equal((await api('/api/account/delete', { email, confirmation: 'DELETE' }, cookie)).status, 503);
  assert.equal((await api('/api/me', undefined, cookie)).status, 200);
  sessions.set('cs_1', { status: 'open' });
  delayCreation = true;
  const started = new Promise(resolve => { creationStarted = resolve; });
  const checkout = api('/api/checkout', { email }, cookie);
  await started;
  const deletion = api('/api/account/delete', { email, confirmation: 'DELETE' }, cookie);
  let deletionCompleted = false;
  deletion.then(() => { deletionCompleted = true; });
  await new Promise(resolve => setTimeout(resolve, 100));
  const completedBeforeCheckout = deletionCompleted;
  releaseCreation();
  assert.equal((await checkout).status, 200);
  assert.equal((await deletion).status, 200);
  assert.equal(completedBeforeCheckout, false);
  assert.equal(sessions.get('cs_1').status, 'expired');
  assert.equal(sessions.get('cs_2').status, 'expired');
  assert.equal((await api('/api/me', undefined, cookie)).status, 401);
  assert.throws(() => accounts.debitTickets(userId, session, 'wheel'), /session required/i);
  assert.equal((await api('/api/me', undefined, secondSession.cookie)).status, 401);
  assert.equal((await api('/api/login', { email, password })).status, 401);
  const db = new DatabaseSync(path.join(dir, 'funfair.sqlite'));
  try {
    assert.notEqual(db.prepare('SELECT email FROM users WHERE id=?').get(userId).email, email);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM checkout_sessions WHERE user_id=?').get(userId).n, 2);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wallet_credits WHERE user_id=?').get(userId).n, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM wallet_debit_details').get().n, 0);
    assert.equal(db.prepare('SELECT reason FROM moderation_actions WHERE user_id=?').get(userId).reason, '[redacted after account deletion]');
    assert.deepEqual({ ...db.prepare('SELECT subject_name,description FROM moderation_reports WHERE reporter_id=?').get(userId) }, { subject_name: null, description: '[redacted after account deletion]' });
  } finally { db.close(); }
});

test('deleting an account disconnects an active park session', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'funfair-delete-ws-'));
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', DATA_DIR: dir, PUBLIC_ORIGIN: origin }, stdio: ['ignore', 'pipe', 'pipe'] });
  let ws;
  t.after(async () => {
    ws?.terminate();
    if (server.exitCode === null) { server.kill(); await once(server, 'exit'); }
    await rm(dir, { recursive: true, force: true });
  });
  const [output] = await once(server.stdout, 'data');
  const port = /localhost:(\d+)/.exec(String(output))?.[1];
  assert.ok(port);
  const base = `http://127.0.0.1:${port}`;
  const email = 'player@example.com', password = 'long account password';
  const request = (route, body, cookie) => fetch(base + route, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
  const registered = await request('/api/register', { email, password });
  const cookie = registered.headers.get('set-cookie').split(';')[0];
  ws = new WebSocket(`ws://127.0.0.1:${port}`, { headers: { origin, cookie } });
  await once(ws, 'open');
  const welcome = new Promise(resolve => ws.on('message', data => { if (JSON.parse(data).t === 'welcome') resolve(); }));
  ws.send(JSON.stringify({ t: 'join', name: 'Player' }));
  await welcome;
  const closed = once(ws, 'close');
  assert.equal((await request('/api/account/delete', { email, confirmation: 'DELETE' }, cookie)).status, 200);
  await Promise.race([closed, new Promise((_, reject) => setTimeout(() => reject(new Error('Deleted account connection remained open')), 3000))]);
});
