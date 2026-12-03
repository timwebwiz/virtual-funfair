import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createNewsletterHandler, createNewsletterService, notificationConfig, openNotificationStore, unsubscribeToken } from '../newsletters.js';
import { facebookConfig, publishFacebook, publishNotice, resolveDelivery } from '../notification-publisher.js';

const config = {
  origin: 'https://park.example', from: 'Park <updates@park.example>',
  postalAddress: 'Park mailing address', secret: '0123456789abcdef0123456789abcdef'
};
const notice = {
  id: 'summer-show', type: 'event', title: 'Summer show', description: 'Meet us at the stage.',
  start: '2026-07-03T13:00:00-06:00', end: '2026-07-03T14:00:00-06:00'
};
function store(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'funfair-notifications-'));
  const db = openNotificationStore(dir);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  return db;
}

test('subscriptions require confirmation, expire, and can be unsubscribed', async t => {
  const db = store(t), sent = [];
  let now = 100000;
  const service = createNewsletterService({ db, config, mailer: { sendMail: async mail => sent.push(mail) }, now: () => now });
  await service.subscribe(' Visitor@Example.com ');
  assert.equal(sent[0].to, 'visitor@example.com');
  const token = /#confirm=([a-f0-9]+)/.exec(sent[0].text)[1];
  assert.equal(db.prepare('SELECT confirmed FROM subscribers').get().confirmed, 0);
  assert.equal(service.confirm('invalid'), false);
  assert.equal(service.confirm(token), true);
  assert.equal(service.confirm(token), false);
  assert.equal(db.prepare('SELECT confirmed FROM subscribers').get().confirmed, 1);
  assert.equal(service.unsubscribe('1.' + '0'.repeat(64)), false);
  assert.equal(service.unsubscribe(unsubscribeToken(1, config.secret)), true);
  assert.equal(service.unsubscribe(unsubscribeToken(1, config.secret)), false);
  await service.subscribe('visitor@example.com');
  const expired = /#confirm=([a-f0-9]+)/.exec(sent[1].text)[1];
  now += 24 * 60 * 60 * 1000;
  assert.equal(service.confirm(expired), false);
  assert.equal(db.prepare('SELECT confirmed FROM subscribers').get().confirmed, 0);
});

test('newsletter HTTP API validates origins and never confirms by GET', async t => {
  const db = store(t), sent = [];
  const handler = createNewsletterHandler({ db, config, mailer: { sendMail: async mail => sent.push(mail) } });
  const server = http.createServer(async (req, res) => {
    if (!await handler(req, res)) { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (route, body, origin = config.origin) => fetch(base + route, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  assert.equal((await request('/api/newsletter/subscribe', { email: 'a@example.com' }, 'https://evil.example')).status, 403);
  assert.equal((await request('/api/newsletter/subscribe', { email: 'bad' })).status, 400);
  assert.equal((await request('/api/newsletter/subscribe', { email: 'a@example.com,attacker@example.com' })).status, 400);
  assert.equal((await request('/api/newsletter/subscribe', { email: 'a@example.com' })).status, 200);
  const token = /#confirm=([a-f0-9]+)/.exec(sent[0].text)[1];
  assert.equal((await fetch(base + '/api/newsletter/confirm?token=' + token)).status, 403);
  assert.equal(db.prepare('SELECT confirmed FROM subscribers').get().confirmed, 0);
  assert.equal((await request('/api/newsletter/confirm', { token })).status, 200);
  assert.equal((await request('/api/newsletter/unsubscribe', { token: unsubscribeToken(1, config.secret) })).status, 200);
  for (let i = 0; i < 2; i++) assert.equal((await request('/api/newsletter/subscribe', { email: 'a@example.com' })).status, 200);
  assert.equal((await request('/api/newsletter/subscribe', { email: 'a@example.com' })).status, 429);
});

test('email publication snapshots confirmed subscribers and holds uncertain deliveries', async t => {
  const db = store(t);
  db.prepare('INSERT INTO subscribers(email,confirmed) VALUES (?,?)').run('one@example.com', 1);
  db.prepare('INSERT INTO subscribers(email,confirmed) VALUES (?,?)').run('two@example.com', 1);
  db.prepare('INSERT INTO subscribers(email,confirmed) VALUES (?,?)').run('pending@example.com', 0);
  const sent = [];
  let fail = true;
  const mailer = { async sendMail(mail) {
    sent.push(mail);
    if (mail.to === 'two@example.com' && fail) throw new Error('connection lost');
  } };
  let result = await publishNotice({ db, notice, channel: 'email', config, mailer });
  assert.deepEqual(result.map(r => [r.recipient, r.status]), [[1, 'sent'], [2, 'uncertain']]);
  assert.match(sent[0].text, /Unsubscribe: https:\/\/park\.example\/subscription\.html#unsubscribe=/);
  assert.match(sent[0].text, /8:00 am–7:00 pm/);
  db.prepare('INSERT INTO subscribers(email,confirmed) VALUES (?,?)').run('late@example.com', 1);
  fail = false;
  result = await publishNotice({ db, notice, channel: 'email', config, mailer });
  assert.equal(sent.length, 2);
  assert.equal(result.length, 2);
});

test('operators can resolve and retry only uncertain deliveries', async t => {
  const db = store(t);
  db.prepare('INSERT INTO subscribers(email,confirmed) VALUES (?,?)').run('one@example.com', 1);
  let count = 0;
  const mailer = { async sendMail() { count++; if (count === 1) throw new Error('unknown'); } };
  await publishNotice({ db, notice, channel: 'email', config, mailer });
  resolveDelivery(db, notice.id, 'email', 1, 'retry');
  assert.equal((await publishNotice({ db, notice, channel: 'email', config, mailer }))[0].status, 'sent');
  assert.equal(count, 2);
  assert.throws(() => resolveDelivery(db, notice.id, 'email', 1, 'retry'), /No unresolved/);
  await assert.rejects(publishNotice({ db, notice: { ...notice, title: 'Changed' }, channel: 'email', config, mailer }), /new notice ID/);
  await assert.rejects(publishNotice({ db, notice: { ...notice, title: 'Changed' }, channel: 'facebook', facebook: {} }), /new notice ID/);
});

test('a subscriber who unsubscribes during a batch is skipped', async t => {
  const db = store(t);
  db.prepare('INSERT INTO subscribers(email,confirmed) VALUES (?,1)').run('one@example.com');
  db.prepare('INSERT INTO subscribers(email,confirmed) VALUES (?,1)').run('two@example.com');
  const sent = [];
  const mailer = { async sendMail(mail) {
    sent.push(mail.to);
    db.prepare('UPDATE subscribers SET confirmed=0 WHERE id=2').run();
  } };
  const result = await publishNotice({ db, notice, channel: 'email', config, mailer });
  assert.deepEqual(sent, ['one@example.com']);
  assert.deepEqual(result.map(row => row.status), ['sent', 'skipped']);
});

test('Facebook Page publishing uses authorized POST and avoids automatic duplicate retries', async t => {
  const db = store(t);
  const facebook = { pageId: '12345', token: 'test-token', version: 'v27.0' };
  let calls = 0;
  const fetcher = async (url, options) => {
    calls++;
    assert.equal(url, 'https://graph.facebook.com/v27.0/12345/feed');
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.match(options.body.get('message'), /Summer show/);
    return { ok: true, async json() { return { id: '123_456' }; } };
  };
  assert.equal((await publishNotice({ db, notice, channel: 'facebook', facebook, fetcher }))[0].status, 'sent');
  await publishNotice({ db, notice, channel: 'facebook', facebook, fetcher });
  assert.equal(calls, 1);
  await assert.rejects(publishFacebook(facebook, 'message', async () => ({ ok: false, status: 403 })), /403/);
});

test('Facebook network errors remain unresolved until an operator intervenes', async t => {
  const db = store(t);
  const facebook = { pageId: '12345', token: 'test-token', version: 'v27.0' };
  let calls = 0;
  const fetcher = async () => { calls++; throw new Error('connection lost'); };
  assert.equal((await publishNotice({ db, notice, channel: 'facebook', facebook, fetcher }))[0].status, 'uncertain');
  await publishNotice({ db, notice, channel: 'facebook', facebook, fetcher });
  assert.equal(calls, 1);
  resolveDelivery(db, notice.id, 'facebook', 0, 'sent');
  assert.equal((await publishNotice({ db, notice, channel: 'facebook', facebook, fetcher }))[0].status, 'sent');
});

test('production configuration requires TLS-ready settings and valid Facebook credentials', () => {
  assert.throws(() => notificationConfig({}), /missing/);
  const env = {
    PUBLIC_ORIGIN: 'https://park.example', SMTP_HOST: 'smtp.example', SMTP_PORT: '587',
    SMTP_USER: 'user', SMTP_PASSWORD: 'password', SMTP_FROM: 'updates@park.example',
    SMTP_POSTAL_ADDRESS: 'Postal address', UNSUBSCRIBE_SECRET: '0123456789abcdef0123456789abcdef'
  };
  assert.equal(notificationConfig(env).port, 587);
  assert.throws(() => notificationConfig({ ...env, PUBLIC_ORIGIN: 'http://park.example' }), /HTTPS/);
  assert.throws(() => facebookConfig({ FACEBOOK_PAGE_ID: 'not-a-number', FACEBOOK_PAGE_ACCESS_TOKEN: 'token' }), /required/);
});
