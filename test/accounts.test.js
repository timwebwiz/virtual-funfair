import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import Stripe from 'stripe';
import { createAccounts } from '../accounts.js';
import { createWalletStore } from '../wallet-store.js';

const origin = 'http://localhost:3000';
const webhookSecret = 'whsec_mock_for_local_tests';
const stripeSdk = new Stripe('sk_test_mock');

test('account sessions, sync authorization and verified idempotent purchases', async t => {
  const dir = `./test/.account-data-${process.pid}`;
  const checkoutCalls = [];
  const stripe = { webhooks: stripeSdk.webhooks, checkout: { sessions: { create: async options => { checkoutCalls.push(options); return { id: `cs_test_${checkoutCalls.length}`, url: 'https://checkout.stripe.com/mock' }; } } } };
  const accounts = createAccounts({ dataDir: dir, publicOrigin: origin, stripeKey: 'sk_test_mock', webhookSecret, stripe });
  const server = http.createServer((req, res) => accounts.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); accounts.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function api(route, { method = 'GET', body, cookie, requestOrigin = origin, signature } = {}) {
    const headers = { origin: requestOrigin };
    if (cookie) headers.cookie = cookie;
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (signature) headers['stripe-signature'] = signature;
    const response = await fetch(base + route, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0], rawCookie: response.headers.get('set-cookie') };
  }
  assert.equal((await api('/api/me')).status, 401);
  assert.equal((await api('/api/register', { method: 'POST', requestOrigin: 'https://evil.example', body: {} })).status, 403);
  assert.equal((await api('/api/register', { method: 'POST', body: { email: 'bad', password: 'short' } })).status, 400);
  const alice = await api('/api/register', { method: 'POST', body: { email: 'Alice@example.com', password: 'long password' } });
  assert.equal(alice.status, 200); assert.match(alice.rawCookie, /HttpOnly; SameSite=Lax/);
  assert.equal((await api('/api/login', { method: 'POST', body: { email: 'alice@example.com', password: 'incorrect password' } })).data.error, 'Invalid email or password');
  const bob = await api('/api/register', { method: 'POST', body: { email: 'bob@example.com', password: 'long password' } });
  const bobPasses = await api('/api/me', { cookie: bob.cookie });
  assert.deepEqual(bobPasses.data.wallets, { armband: { tokens: 400, tickets: 250 }, account: { tokens: 0, tickets: 0 } });
  assert.deepEqual([bobPasses.data.balance, bobPasses.data.ticketBalance], [400, 250]);
  assert.deepEqual(bobPasses.data.passes, { full: 1, area: 1, active: [] });
  const rider = await api('/api/register', { method: 'POST', body: { email: 'rider@example.com', password: 'long password' } });
  const riderId = accounts.userIdFromRequest({ headers: { cookie: rider.cookie } });
  const riderSession = accounts.sessionFromRequest({ headers: { cookie: rider.cookie } });
  assert.throws(() => accounts.debitTickets(riderId, null, 'wheel'), /session required/i);
  assert.throws(() => accounts.debitTickets(riderId, riderSession, 'unknown'), /invalid ride/i);
  for (let remaining = 245; remaining >= 0; remaining -= 5)
    assert.equal(accounts.debitTickets(riderId, riderSession, 'wheel'), remaining);
  assert.equal(accounts.debitTickets(riderId, riderSession, 'wheel'), null);
  const riderAccount = (await api('/api/me', { cookie: rider.cookie })).data;
  assert.equal(riderAccount.ticketBalance, 0);
  assert.equal(riderAccount.purchases.filter(p => p.operation === 'ride' && p.subject === 'wheel').length, 50);
  assert.deepEqual(riderAccount.alerts.low, ['tickets']);
  assert.equal((await api('/api/passes/purchase', { method: 'POST', cookie: rider.cookie, body: { email: 'rider@example.com', kind: 'full', currency: 'tickets' } })).status, 400);
  assert.equal((await api('/api/passes/travel', { method: 'POST', cookie: bob.cookie, body: { email: 'bob@example.com', area: 'beachside' } })).data.pass.kind, 'area');
  assert.equal((await api('/api/passes/travel', { method: 'POST', cookie: bob.cookie, body: { email: 'bob@example.com', area: 'downtown' } })).data.pass.kind, 'full');
  const passDb = new DatabaseSync(`${dir}/funfair.sqlite`);
  passDb.prepare('UPDATE park_passes SET expires_at=? WHERE user_id=2').run(Date.now() - 1);
  passDb.close();
  assert.equal((await api('/api/passes/travel', { method: 'POST', cookie: bob.cookie, body: { email: 'bob@example.com', area: 'midway' } })).status, 403);
  assert.equal((await api('/api/state', { method: 'PUT', body: { revision: 0, state: {} } })).status, 401);
  const first = await api('/api/state', { method: 'PUT', cookie: alice.cookie, body: { email: 'alice@example.com', revision: 0, state: { favorite: 'carousel', avatarMood: 'excited', balance: 99999, wallet: { tokens: 999 }, history: ['first'] } } });
  assert.equal(first.status, 200); assert.equal(first.data.revision, 1); assert.equal(first.data.state.balance, undefined); assert.equal(first.data.state.wallet, undefined); assert.equal(first.data.state.avatarMood, 'excited');
  assert.equal((await api('/api/state', { method: 'PUT', cookie: alice.cookie, body: { email: 'alice@example.com', revision: 0, state: {} } })).status, 409);
  assert.equal((await api('/api/state', { method: 'PUT', cookie: bob.cookie, body: { email: 'alice@example.com', revision: 0, state: {} } })).data.accountChanged, true);
  assert.equal((await api('/api/me', { cookie: bob.cookie })).data.state, null);
  assert.equal((await api('/api/me', { cookie: alice.cookie })).data.state.favorite, 'carousel');
  assert.equal((await api('/api/me', { cookie: alice.cookie })).data.state.avatarMood, 'excited');
  assert.equal((await api('/api/state', { method: 'PUT', cookie: alice.cookie, body: { email: 'alice@example.com', revision: 1, state: { history: ['x'.repeat(140000)] } } })).status, 400);
  assert.equal((await api('/api/checkout', { method: 'POST' })).status, 401);
  assert.equal((await api('/api/checkout', { method: 'POST', cookie: bob.cookie, body: { email: 'alice@example.com' } })).status, 409);
  assert.equal((await api('/api/checkout', { method: 'POST', cookie: alice.cookie, body: { email: 'alice@example.com', sku: 'toString' } })).status, 400);
  assert.equal((await api('/api/checkout', { method: 'POST', cookie: alice.cookie, body: { email: 'alice@example.com' } })).status, 200);
  assert.equal(checkoutCalls[0].line_items[0].price_data.unit_amount, 500);
  const session = { id: 'cs_test_1', payment_status: 'paid', mode: 'payment', amount_total: 500, currency: 'usd', livemode: false, metadata: checkoutCalls[0].metadata };
  const webhook = async (event, signed = true) => {
    const body = JSON.stringify(event);
    const signature = signed ? stripeSdk.webhooks.generateTestHeaderString({ payload: body, secret: webhookSecret }) : 'invalid';
    return api('/api/stripe/webhook', { method: 'POST', body, signature });
  };
  const event = { id: 'evt_1', type: 'checkout.session.completed', data: { object: session } };
  assert.equal((await webhook(event, false)).status, 400);
  assert.equal((await webhook({ ...event, data: { object: { ...session, amount_total: 1 } } })).status, 400);
  assert.equal((await webhook({ ...event, data: { object: { ...session, metadata: { ...session.metadata, user_id: '999' } } } })).status, 400);
  const aliceWallets = async () => (await api('/api/me', { cookie: alice.cookie })).data.wallets;
  assert.equal((await aliceWallets()).account.tokens, 0);
  assert.equal((await webhook({ ...event, data: { object: { ...session, payment_status: 'unpaid' } } })).status, 200);
  assert.equal((await aliceWallets()).account.tokens, 0);
  const paid = { ...event, id: 'evt_paid' };
  assert.equal((await webhook(paid)).status, 200);
  assert.equal((await webhook(paid)).status, 200);
  assert.equal((await webhook({ ...paid, id: 'evt_paid_again' })).status, 200);
  const checkoutHistory = (await api('/api/me', { cookie: alice.cookie })).data.purchases.filter(p => p.operation === 'checkout');
  assert.equal(checkoutHistory.length, 1);
  assert.equal(checkoutHistory[0].paidCents, 500);
  assert.equal((await api('/api/me', { cookie: bob.cookie })).data.purchases.length, 0);
  // Purchased packs arrive in the account wallet, not on the armband.
  assert.deepEqual([(await aliceWallets()).account.tokens, (await aliceWallets()).armband.tokens], [400, 400]);
  assert.equal((await api('/api/me', { cookie: bob.cookie })).data.balance, 400);
  await api('/api/checkout', { method: 'POST', cookie: alice.cookie, body: { email: 'alice@example.com' } });
  const secondSession = { ...session, id: 'cs_test_2' };
  assert.equal((await webhook({ ...paid, data: { object: secondSession } })).status, 200);
  assert.equal((await aliceWallets()).account.tokens, 400);
  assert.equal((await webhook({ id: 'evt_async', type: 'checkout.session.async_payment_succeeded', data: { object: secondSession } })).status, 200);
  assert.equal((await aliceWallets()).account.tokens, 800);
  const bundles = [
    { sku: 'tickets_50_usd_500', price: 500, quantity: 50 },
    { sku: 'tickets_120_usd_1000', price: 1000, quantity: 120 },
    { sku: 'tickets_250_usd_2000', price: 2000, quantity: 250 }
  ];
  let totalTickets = 0;
  for (const [i, bundle] of bundles.entries()) {
    const checkout = await api('/api/checkout', { method: 'POST', cookie: alice.cookie, body: { email: 'alice@example.com', sku: bundle.sku, amount: 1, quantity: 999 } });
    assert.equal(checkout.status, 200);
    const call = checkoutCalls[i + 2], product = call.line_items[0];
    assert.equal(product.price_data.unit_amount, bundle.price);
    assert.equal(product.quantity, 1);
    const ticketSession = { ...session, id: `cs_test_${i + 3}`, amount_total: bundle.price, metadata: call.metadata };
    const ticketEvent = { id: `evt_ticket_${i}`, type: 'checkout.session.completed', data: { object: ticketSession } };
    assert.equal((await webhook(ticketEvent, false)).status, 400);
    assert.equal((await webhook({ ...ticketEvent, data: { object: { ...ticketSession, amount_total: 1 } } })).status, 400);
    assert.equal((await webhook({ ...ticketEvent, data: { object: { ...ticketSession, metadata: { ...ticketSession.metadata, sku: 'tokens_400_usd_500' } } } })).status, 400);
    assert.equal((await webhook({ ...ticketEvent, data: { object: { ...ticketSession, payment_status: 'unpaid' } } })).status, 200);
    assert.equal((await aliceWallets()).account.tickets, totalTickets);
    const paidTicket = { ...ticketEvent, id: `evt_ticket_paid_${i}` };
    assert.equal((await webhook(paidTicket)).status, 200);
    assert.equal((await webhook(paidTicket)).status, 200);
    assert.equal((await webhook({ ...paidTicket, id: `evt_ticket_replay_${i}` })).status, 200);
    totalTickets += bundle.quantity;
    const wallet = (await api('/api/me', { cookie: alice.cookie })).data;
    assert.equal(wallet.wallets.account.tickets, totalTickets);
    assert.equal(wallet.ticketBalance, 250);
    assert.equal(wallet.balance, 400);
    assert.equal((await api('/api/me', { cookie: bob.cookie })).data.ticketBalance, 250);
  }
  const areaPass = await api('/api/passes/purchase', { method: 'POST', cookie: alice.cookie, body: { email: 'alice@example.com', kind: 'area', area: 'winter-wonderland', currency: 'tokens' } });
  assert.equal(areaPass.status, 200);
  assert.equal(areaPass.data.balance, 320);
  assert.equal(areaPass.data.passes.area, 2);
  const areaVisit = await api('/api/passes/travel', { method: 'POST', cookie: alice.cookie, body: { email: 'alice@example.com', area: 'winter-wonderland' } });
  assert.equal(areaVisit.data.pass.kind, 'area');
  assert.equal(areaVisit.data.passes.area, 1);
  assert.equal(areaVisit.data.passes.active[0].area, 'winter-wonderland');
  const fullPass = await api('/api/passes/purchase', { method: 'POST', cookie: alice.cookie, body: { email: 'alice@example.com', kind: 'full', currency: 'tickets' } });
  assert.equal(fullPass.status, 200);
  assert.equal(fullPass.data.ticketBalance, 230);
  assert.equal(fullPass.data.passes.full, 2);
  assert.equal((await api('/api/passes/purchase', { method: 'POST', cookie: alice.cookie, body: { email: 'bob@example.com', kind: 'full', currency: 'tickets' } })).status, 409);
  for (const attraction of ['wheel', 'carousel', 'game', 'sport', 'climb']) {
    assert.equal(accounts.recordDailyAttraction(1, attraction), true);
  }
  assert.equal(accounts.recordDailyAttraction(1, 'wheel'), false);
  assert.equal(accounts.recordDailyAttraction(1, 'unknown'), false);
  assert.equal(accounts.recordDailyCreativeActivity(1, 'dance'), true);
  assert.equal(accounts.recordDailyCreativeActivity(1, 'dance'), true);
  const daily = (await api('/api/me', { cookie: alice.cookie })).data;
  assert.deepEqual([daily.balance, daily.wallets.account.tokens], [320, 840]);
  assert.deepEqual(daily.dailyRewards.attractions, { visited: 5, required: 5, awarded: true });
  assert.equal(daily.dailyRewards.creative.awarded, true);
  assert.equal((await api('/api/wallet/exchange', { method: 'POST', cookie: bob.cookie, body: { email: 'bob@example.com', tickets: 1.5 } })).status, 400);
  assert.equal((await api('/api/wallet/exchange', { method: 'POST', cookie: bob.cookie, body: { email: 'bob@example.com', tickets: 51 } })).status, 400);
  const exchange = await api('/api/wallet/exchange', { method: 'POST', cookie: alice.cookie, body: { email: 'alice@example.com', tickets: 2 } });
  assert.equal(exchange.status, 200);
  assert.equal(exchange.data.balance, 304);
  assert.equal(exchange.data.ticketBalance, 232);
  assert.ok(exchange.data.purchases.some(p => p.operation === 'exchange' && p.amount === 16));
  assert.ok(exchange.data.purchases.some(p => p.operation === 'pass' && p.subject === 'area:winter-wonderland'));

  const send = (route, body, who = alice, email = 'alice@example.com', method = 'POST') => api(route, { method, cookie: who.cookie, body: { email, ...body } });
  const move = { currency: 'tokens', amount: 100, from: 'account', to: 'armband', requestId: 'transfer-request-0001' };
  assert.equal((await api('/api/wallet/transfer', { method: 'POST', body: move })).status, 401);
  assert.equal((await send('/api/wallet/transfer', move, bob)).status, 409);
  assert.equal((await send('/api/wallet/transfer', move, bob, 'bob@example.com')).status, 400, 'an empty account cannot send');
  for (const bad of [{ amount: -1 }, { amount: 1.5 }, { to: 'account' }, { currency: 'gold' }, { requestId: 'short' }, { amount: 100000 }]) {
    assert.equal((await send('/api/wallet/transfer', { ...move, requestId: 'transfer-request-bad1', ...bad })).status, 400, JSON.stringify(bad));
  }
  const moved = await send('/api/wallet/transfer', move);
  assert.equal(moved.status, 200);
  assert.deepEqual([moved.data.balance, moved.data.wallets.account.tokens], [404, 740]);
  const repeated = await send('/api/wallet/transfer', move);
  assert.deepEqual([repeated.data.receipt, repeated.data.balance], [moved.data.receipt, 404]);
  assert.equal((await send('/api/wallet/transfer', { ...move, amount: 5 })).status, 409);
  const back = await send('/api/wallet/transfer', { ...move, from: 'armband', to: 'account', amount: 404, requestId: 'transfer-request-0002' });
  assert.deepEqual([back.data.balance, back.data.wallets.account.tokens], [0, 1144]);
  assert.deepEqual(back.data.alerts.low, ['tokens']);

  const prefs = { tokensLow: 0, ticketsLow: 300, method: 'visual', enabled: true };
  assert.equal((await send('/api/wallet/preferences', { ...prefs, method: 'smell' }, alice, 'alice@example.com', 'PUT')).status, 400);
  assert.deepEqual((await send('/api/wallet/preferences', prefs, alice, 'alice@example.com', 'PUT')).data.alerts.low, ['tickets']);

  assert.equal((await send('/api/disputes', { receipt: moved.data.receipt, message: 'Not mine' }, bob, 'bob@example.com')).status, 404);
  const query = await send('/api/disputes', { receipt: moved.data.receipt, message: 'Please check' });
  assert.equal(query.status, 200);
  assert.equal((await send('/api/disputes', { receipt: moved.data.receipt, message: 'Again' })).status, 409);
  const adminDb = new DatabaseSync(`${dir}/funfair.sqlite`);
  const admin = createWalletStore(adminDb);
  admin.resolveDispute(query.data.id, 'resolved', 'Refunded', { currency: 'tokens', amount: 10 });
  assert.throws(() => admin.resolveDispute(query.data.id, 'resolved', 'Twice', { currency: 'tokens', amount: 10 }), /No open dispute/);
  assert.ok(admin.auditLog(1).some(entry => entry.event === 'transfer' && entry.outcome === 'failed'));
  admin.setPolicy({ tokensLow: 50, ticketsLow: 15, enabled: false });
  const managed = (await api('/api/me', { cookie: alice.cookie })).data;
  assert.equal(managed.wallets.account.tokens, 1154);
  assert.equal(managed.disputes[0].status, 'resolved');
  assert.deepEqual(managed.alerts.low, [], 'central management can switch alerts off');
  adminDb.close();
  assert.equal((await api('/api/logout', { method: 'POST', cookie: alice.cookie })).status, 200);
  assert.equal((await api('/api/me', { cookie: alice.cookie })).status, 401);
  const login = await api('/api/login', { method: 'POST', body: { email: 'alice@example.com', password: 'long password' } });
  assert.equal(login.status, 200);
  const db = new DatabaseSync(`${dir}/funfair.sqlite`);
  assert.notEqual(db.prepare('SELECT password_hash FROM users WHERE email=?').get('alice@example.com').password_hash, 'long password');
  assert.notEqual(db.prepare('SELECT token_hash FROM sessions WHERE user_id=1').get().token_hash, login.cookie.split('=')[1]);
  db.exec('UPDATE sessions SET expires=0'); db.close();
  assert.equal((await api('/api/me', { cookie: login.cookie })).status, 401);
  let limited;
  for (let i = 0; i < 21; i++) limited = await api('/api/login', { method: 'POST', body: { email: 'bad', password: 'short' } });
  assert.equal(limited.status, 429);
});

test('live keys need explicit opt-in and origins must be canonical', () => {
  assert.throws(() => createAccounts({ dataDir: './test/unused-data', publicOrigin: origin, stripeKey: 'sk_live_mock' }), /opt-in|ALLOW_STRIPE_LIVE/);
  assert.throws(() => createAccounts({ dataDir: './test/unused-data', publicOrigin: `${origin}/` }), /PUBLIC_ORIGIN/);
});

test('pre-existing token checkout can complete after ticket upgrade', async t => {
  const dir = `./test/.legacy-account-data-${process.pid}`;
  fs.mkdirSync(dir);
  const db = new DatabaseSync(`${dir}/funfair.sqlite`);
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE checkout_sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id));
    INSERT INTO users VALUES (1, 'legacy@example.com', 'salt', 'hash');
    INSERT INTO checkout_sessions VALUES ('cs_legacy', 1);`);
  db.close();
  const accounts = createAccounts({ dataDir: dir, publicOrigin: origin, stripeKey: 'sk_test_mock', webhookSecret, stripe: { webhooks: stripeSdk.webhooks } });
  const server = http.createServer((req, res) => accounts.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); accounts.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const body = JSON.stringify({ id: 'evt_legacy', type: 'checkout.session.completed', data: { object: {
    id: 'cs_legacy', payment_status: 'paid', mode: 'payment', amount_total: 500, currency: 'usd', livemode: false,
    metadata: { sku: 'tokens_200_usd_500', user_id: '1' }
  } } });
  const signature = stripeSdk.webhooks.generateTestHeaderString({ payload: body, secret: webhookSecret });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/stripe/webhook`, { method: 'POST', headers: { 'stripe-signature': signature }, body });
  assert.equal(response.status, 200);
  const upgraded = new DatabaseSync(`${dir}/funfair.sqlite`);
  assert.equal(upgraded.prepare('SELECT tokens FROM token_ledger WHERE session_id=?').get('cs_legacy').tokens, 200);
  assert.equal(upgraded.prepare('SELECT COUNT(*) AS count FROM ticket_ledger').get().count, 0);
  upgraded.close();
});

test('OAuth providers can be linked without matching email addresses', async t => {
  const dir = `./test/.oauth-account-data-${process.pid}`;
  const profiles = {
    'https://graph.microsoft.com/oidc/userinfo': { sub: 'microsoft-player-1', name: 'Microsoft Player' },
    'https://openidconnect.googleapis.com/v1/userinfo': { sub: 'google-player-1', name: 'Park Player' },
    'https://graph.facebook.com/v27.0/me?fields=id,name': { id: 'facebook-player-1', name: 'Facebook Player' },
    'https://id.twitch.tv/oauth2/userinfo': { sub: 'twitch-player-1', name: 'Twitch Player' }
  };
  const accounts = createAccounts({
    dataDir: dir,
    publicOrigin: origin,
    oauthConfig: {
      microsoft: { clientId: 'microsoft-client', clientSecret: 'microsoft-secret' },
      google: { clientId: 'google-client', clientSecret: 'google-secret' },
      facebook: { clientId: 'facebook-client', clientSecret: 'facebook-secret' },
      twitch: { clientId: 'twitch-client', clientSecret: 'twitch-secret' }
    },
    oauthFetch: async (url, options) => {
      if (url.endsWith('/token') || url === 'https://graph.facebook.com/v27.0/oauth/access_token') {
        assert.equal(options.method, 'POST');
        if (!url.includes('facebook.com')) assert.ok(new URLSearchParams(options.body).get('code_verifier'));
        return Response.json({ access_token: 'provider-access-token' });
      }
      assert.equal(options.headers.Authorization, 'Bearer provider-access-token');
      if (url === 'https://id.twitch.tv/oauth2/userinfo') assert.equal(options.headers['Client-Id'], 'twitch-client');
      return Response.json(profiles[url]);
    }
  });
  const server = http.createServer((req, res) => accounts.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); accounts.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const invalidCallback = await fetch(`${base}/auth/google/callback?code=mock-code&state=${'a'.repeat(64)}`, { redirect: 'manual' });
  assert.equal(new URL(invalidCallback.headers.get('location')).searchParams.get('auth'), 'failed');
  async function post(route, body, cookie) {
    const response = await fetch(base + route, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body)
    });
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  async function authorize(provider, cookie) {
    const start = await fetch(`${base}/auth/${provider}${cookie ? '/link' : ''}`, {
      redirect: 'manual',
      headers: cookie ? { cookie } : {}
    });
    assert.equal(start.status, 302);
    const authorizeUrl = new URL(start.headers.get('location'));
    const state = authorizeUrl.searchParams.get('state');
    if (provider !== 'facebook') assert.ok(authorizeUrl.searchParams.get('code_challenge'));
    const stateCookie = start.headers.getSetCookie().find(value => value.startsWith('vf_oauth_state=')).split(';')[0];
    const callback = await fetch(`${base}/auth/${provider}/callback?code=mock-code&state=${state}`, {
      redirect: 'manual',
      headers: { cookie: [cookie, stateCookie].filter(Boolean).join('; ') }
    });
    assert.equal(callback.status, 303);
    return { result: new URL(callback.headers.get('location')).searchParams.get('auth'), cookie: callback.headers.getSetCookie().find(value => value.startsWith('vf_session='))?.split(';')[0] || cookie };
  }
  assert.deepEqual((await (await fetch(`${base}/api/providers`)).json()).providers, ['microsoft', 'google', 'facebook', 'twitch']);
  const registered = await post('/api/register', { email: 'player@example.com', password: 'long password' });
  const linked = await authorize('google', registered.cookie);
  assert.equal(linked.result, 'linked');
  const me = await fetch(`${base}/api/me`, { headers: { cookie: registered.cookie } });
  assert.equal((await me.json()).email, 'player@example.com');
  await post('/api/logout', {}, registered.cookie);
  const googleLogin = await authorize('google');
  assert.equal(googleLogin.result, 'success');
  const linkedLogin = await fetch(`${base}/api/me`, { headers: { cookie: googleLogin.cookie } });
  assert.equal((await linkedLogin.json()).email, 'player@example.com');
  const facebookLogin = await authorize('facebook');
  assert.equal(facebookLogin.result, 'success');
  const socialMe = await fetch(`${base}/api/me`, { headers: { cookie: facebookLogin.cookie } });
  const socialAccount = await socialMe.json();
  assert.match(socialAccount.email, /^social-account-/);
  assert.equal(socialAccount.accountLabel, 'Facebook Player account');
  assert.equal(socialAccount.balance, 400);
  const socialState = await fetch(`${base}/api/state`, {
    method: 'PUT',
    headers: { origin, 'content-type': 'application/json', cookie: facebookLogin.cookie },
    body: JSON.stringify({ email: socialAccount.email, revision: 0, state: { favorite: 'carousel' } })
  });
  assert.equal(socialState.status, 200);
  const microsoftLogin = await authorize('microsoft');
  assert.equal(microsoftLogin.result, 'success');
  const twitchLogin = await authorize('twitch');
  assert.equal(twitchLogin.result, 'success');
});
