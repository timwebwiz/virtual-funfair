import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt as scryptCallback, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import Stripe from 'stripe';
import { ArmbandState } from './public/armband.js';
import { PARK_AREAS, PASS_DURATION_MS, PASS_PRICES } from './public/park-passes.js';

const scrypt = promisify(scryptCallback);
const hash = value => createHash('sha256').update(value).digest('hex');
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_BODY = 128 * 1024;
const PRODUCTS = {
  tokens_200_usd_500: { name: '200 virtual funfair tokens', amount: 500, kind: 'tokens', quantity: 200 },
  tickets_10_usd_500: { name: '10 virtual funfair tickets', amount: 500, kind: 'tickets', quantity: 10 },
  tickets_50_usd_2000: { name: '50 virtual funfair tickets', amount: 2000, kind: 'tickets', quantity: 50 },
  tickets_100_usd_3500: { name: '100 virtual funfair tickets', amount: 3500, kind: 'tickets', quantity: 100 }
};
const FIELDS = ['favorite', 'avatarMood', 'stamps', 'history', 'group', 'note', 'itinerary', 'notificationPrefs', 'notificationStats', 'notificationDay', 'notificationCount', 'experiment', 'notificationSequence', 'inbox', 'wellness'];

function cleanState(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid state');
  // Bound nested input before applying the armband's own field validation.
  const bound = (v, depth = 0) => {
    if (depth > 8) return null;
    if (typeof v === 'string') return v.slice(0, 500);
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    if (typeof v === 'boolean' || v === null) return v;
    if (Array.isArray(v)) return v.slice(0, 100).map(x => bound(x, depth + 1));
    if (typeof v === 'object') return Object.fromEntries(Object.entries(v).slice(0, 100).filter(([k]) => !['__proto__', 'constructor', 'prototype'].includes(k)).map(([k, x]) => [k, bound(x, depth + 1)]));
    return null;
  };
  const raw = Object.fromEntries(FIELDS.filter(k => Object.hasOwn(input, k)).map(k => [k, bound(input[k])]));
  const state = new ArmbandState(raw);
  return Object.fromEntries(FIELDS.map(k => [k, state[k]]));
}
function reply(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(JSON.stringify(data));
}
async function readBody(req) {
  const chunks = []; let size = 0;
  for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) throw new Error('Body too large'); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
function parseOrigin(value) {
  if (!value) return null;
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== value || url.username || url.password) throw new Error('PUBLIC_ORIGIN must be an http(s) origin without a trailing slash');
  return url;
}
export function createAccounts({ dataDir = process.env.DATA_DIR || './data', publicOrigin = process.env.PUBLIC_ORIGIN, stripeKey = process.env.STRIPE_SECRET_KEY, webhookSecret = process.env.STRIPE_WEBHOOK_SECRET, allowLive = process.env.ALLOW_STRIPE_LIVE === 'true', stripe: injectedStripe } = {}) {
  const origin = parseOrigin(publicOrigin);
  if (stripeKey && !/^sk_(test|live)_/.test(stripeKey)) throw new Error('Invalid Stripe secret key');
  if (stripeKey?.startsWith('sk_live_') && !allowLive) throw new Error('Live Stripe keys require ALLOW_STRIPE_LIVE=true');
  const stripe = injectedStripe || (stripeKey ? new Stripe(stripeKey) : null);
  const live = !!stripeKey?.startsWith('sk_live_');
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(dataDir, 'funfair.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS armband_states (user_id INTEGER PRIMARY KEY REFERENCES users(id), state TEXT NOT NULL, revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS checkout_sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS checkout_products (session_id TEXT PRIMARY KEY REFERENCES checkout_sessions(id), sku TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS payment_events (id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS token_ledger (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), session_id TEXT NOT NULL UNIQUE, tokens INTEGER NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ticket_ledger (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), session_id TEXT NOT NULL UNIQUE, tickets INTEGER NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS wallet_credits (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), currency TEXT NOT NULL CHECK(currency IN ('tokens','tickets')), amount INTEGER NOT NULL, grant_key TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(user_id, grant_key));
    CREATE TABLE IF NOT EXISTS wallet_debits (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), currency TEXT NOT NULL CHECK(currency IN ('tokens','tickets')), amount INTEGER NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS daily_attraction_visits (user_id INTEGER NOT NULL REFERENCES users(id), day TEXT NOT NULL, attraction TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id, day, attraction));
    CREATE TABLE IF NOT EXISTS pass_starter_grants (user_id INTEGER PRIMARY KEY REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS park_passes (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL CHECK(kind IN ('full','area')), area TEXT, activated_at INTEGER, expires_at INTEGER, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS user_park_area (user_id INTEGER PRIMARY KEY REFERENCES users(id), area TEXT NOT NULL);`);
  const q = sql => db.prepare(sql);
  const rates = new Map();
  const parkTickets = new Map();
  function rateLimit(req) {
    const now = Date.now(), key = req.socket.remoteAddress || 'unknown';
    for (const [k, v] of rates) if (v.until < now) rates.delete(k);
    let r = rates.get(key); if (!r) { r = { count: 0, until: now + 15 * 60 * 1000 }; rates.set(key, r); }
    return ++r.count <= 20;
  }
  function auth(req) {
    const match = /(?:^|;\s*)vf_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '');
    if (!match) return null;
    return q('SELECT users.id, users.email FROM sessions JOIN users ON users.id=sessions.user_id WHERE token_hash=? AND expires>?').get(hash(match[1]), Date.now());
  }
  function cookie(token, age) { return `vf_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${origin?.protocol === 'https:' ? '; Secure' : ''}`; }
  function ensureStarterWallet(userId) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const now = Date.now();
      q("INSERT OR IGNORE INTO wallet_credits (user_id,currency,amount,grant_key,created) VALUES (?,'tokens',100,'starter:tokens',?)").run(userId, now);
      q("INSERT OR IGNORE INTO wallet_credits (user_id,currency,amount,grant_key,created) VALUES (?,'tickets',100,'starter:tickets',?)").run(userId, now);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function newSession(user, res) {
    ensureStarterWallet(user.id);
    const token = randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
    q('INSERT INTO sessions VALUES (?, ?, ?)').run(hash(token), user.id, Date.now() + SESSION_MS);
    reply(res, 200, { email: user.email }, { 'Set-Cookie': cookie(token, Math.floor(SESSION_MS / 1000)) });
  }
  const balance = id => q(`SELECT COALESCE((SELECT SUM(tokens) FROM token_ledger WHERE user_id=?),0)
    + COALESCE((SELECT SUM(amount) FROM wallet_credits WHERE user_id=? AND currency='tokens'),0)
    - COALESCE((SELECT SUM(amount) FROM wallet_debits WHERE user_id=? AND currency='tokens'),0) AS total`).get(id, id, id).total;
  const ticketBalance = id => q(`SELECT COALESCE((SELECT SUM(tickets) FROM ticket_ledger WHERE user_id=?),0)
    + COALESCE((SELECT SUM(amount) FROM wallet_credits WHERE user_id=? AND currency='tickets'),0)
    - COALESCE((SELECT SUM(amount) FROM wallet_debits WHERE user_id=? AND currency='tickets'),0) AS total`).get(id, id, id).total;
  const currentDay = () => new Date().toISOString().slice(0, 10);
  const attractionIds = new Set(['wheel', 'carousel', 'game', 'sport', 'climb']);
  function awardDailyTokens(userId, day, category) {
    q('INSERT OR IGNORE INTO wallet_credits (user_id,currency,amount,grant_key,created) VALUES (?,?,?,?,?)')
      .run(userId, 'tokens', 20, `daily:${day}:${category}`, Date.now());
  }
  function dailyRewardSummary(userId) {
    const day = currentDay();
    const attractions = q('SELECT COUNT(*) AS count FROM daily_attraction_visits WHERE user_id=? AND day=?').get(userId, day).count;
    const awarded = category => !!q('SELECT 1 FROM wallet_credits WHERE user_id=? AND grant_key=?').get(userId, `daily:${day}:${category}`);
    return {
      day,
      attractions: { visited: attractions, required: 5, awarded: awarded('attractions') },
      creative: { awarded: awarded('creative') }
    };
  }
  function recordDailyAttraction(userId, attraction) {
    if (!userId || !attractionIds.has(attraction)) return false;
    const day = currentDay();
    if (q('SELECT 1 FROM daily_attraction_visits WHERE user_id=? AND day=? AND attraction=?').get(userId, day, attraction)) return false;
    db.exec('BEGIN IMMEDIATE');
    try {
      q('INSERT OR IGNORE INTO daily_attraction_visits (user_id,day,attraction,created) VALUES (?,?,?,?)')
        .run(userId, day, attraction, Date.now());
      const count = q('SELECT COUNT(*) AS count FROM daily_attraction_visits WHERE user_id=? AND day=?').get(userId, day).count;
      if (count >= 5) awardDailyTokens(userId, day, 'attractions');
      db.exec('COMMIT');
      return true;
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function recordDailyCreativeActivity(userId, activity) {
    if (!userId || activity !== 'dance') return false;
    const day = currentDay();
    db.exec('BEGIN IMMEDIATE');
    try {
      awardDailyTokens(userId, day, 'creative');
      db.exec('COMMIT');
      return true;
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  const validArea = area => typeof area === 'string' && PARK_AREAS.some(item => item.id === area);
  function ensureStarterPasses(userId) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const grant = q('INSERT OR IGNORE INTO pass_starter_grants (user_id) VALUES (?)').run(userId);
      if (grant.changes) {
        const now = Date.now();
        q('INSERT INTO park_passes (user_id,kind,created) VALUES (?, ?, ?)').run(userId, 'full', now);
        q('INSERT INTO park_passes (user_id,kind,created) VALUES (?, ?, ?)').run(userId, 'area', now);
      }
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function passSummary(userId) {
    const now = Date.now();
    const active = q('SELECT kind, area, expires_at AS expiresAt FROM park_passes WHERE user_id=? AND expires_at>? ORDER BY expires_at').all(userId, now);
    const full = q("SELECT COUNT(*) AS count FROM park_passes WHERE user_id=? AND kind='full' AND activated_at IS NULL").get(userId).count;
    const area = q("SELECT COUNT(*) AS count FROM park_passes WHERE user_id=? AND kind='area' AND activated_at IS NULL").get(userId).count;
    let currentArea = q('SELECT area FROM user_park_area WHERE user_id=?').get(userId)?.area || null;
    if (currentArea && !canEnterArea(userId, currentArea)) currentArea = null;
    return { passes: { full, area, active }, currentArea };
  }
  function canEnterArea(userId, area) {
    if (!validArea(area)) return false;
    return !!q("SELECT id FROM park_passes WHERE user_id=? AND expires_at>? AND (kind='full' OR (kind='area' AND area=?)) LIMIT 1").get(userId, Date.now(), area);
  }
  function travelToArea(userId, area) {
    if (!validArea(area)) return { status: 400, error: 'Unknown park area' };
    db.exec('BEGIN IMMEDIATE');
    try {
      let pass = q("SELECT id, kind FROM park_passes WHERE user_id=? AND expires_at>? AND (kind='full' OR (kind='area' AND area=?)) ORDER BY CASE kind WHEN 'area' THEN 0 ELSE 1 END LIMIT 1").get(userId, Date.now(), area);
      if (!pass) {
        pass = q("SELECT id, kind FROM park_passes WHERE user_id=? AND activated_at IS NULL AND (kind='full' OR (kind='area' AND (area IS NULL OR area=?))) ORDER BY CASE WHEN kind='area' AND area=? THEN 0 WHEN kind='area' THEN 1 ELSE 2 END LIMIT 1").get(userId, area, area);
        if (!pass) {
          db.exec('ROLLBACK');
          return { status: 403, error: 'No valid pass for this park area.' };
        }
        const now = Date.now();
        q('UPDATE park_passes SET area=?, activated_at=?, expires_at=? WHERE id=?').run(area, now, now + PASS_DURATION_MS, pass.id);
        pass.expiresAt = now + PASS_DURATION_MS;
      } else {
        pass.expiresAt = q('SELECT expires_at AS expiresAt FROM park_passes WHERE id=?').get(pass.id).expiresAt;
      }
      q('INSERT INTO user_park_area (user_id,area) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET area=excluded.area').run(userId, area);
      const summary = passSummary(userId);
      db.exec('COMMIT');
      const destination = PARK_AREAS.find(item => item.id === area);
      return { status: 200, area, x: destination.x, z: destination.z, pass: { kind: pass.kind, expiresAt: pass.expiresAt }, ...summary };
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  const stateFor = id => { const row = q('SELECT state, revision FROM armband_states WHERE user_id=?').get(id); return row ? { state: JSON.parse(row.state), revision: row.revision } : { state: null, revision: 0 }; };
  async function handle(req, res) {
    const route = new URL(req.url, 'http://localhost').pathname;
    if (!route.startsWith('/api/')) return false;
    try {
      if (route === '/api/stripe/webhook' && req.method === 'POST') {
        if (!stripe || !webhookSecret) { reply(res, 503, { error: 'Payments not configured' }); return true; }
        let event;
        try { event = stripe.webhooks.constructEvent(await readBody(req), req.headers['stripe-signature'], webhookSecret); } catch { reply(res, 400, { error: 'Invalid webhook' }); return true; }
        if (!event || typeof event.id !== 'string' || typeof event.type !== 'string') { reply(res, 400, { error: 'Invalid event' }); return true; }
        if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
          const s = event.data?.object;
          if (s?.payment_status === 'paid') {
            const order = q('SELECT checkout_sessions.user_id, checkout_products.sku FROM checkout_sessions LEFT JOIN checkout_products ON checkout_products.session_id=checkout_sessions.id WHERE checkout_sessions.id=?').get(s.id);
            if (!order) { reply(res, 500, { error: 'Checkout not yet recorded' }); return true; }
            const sku = order.sku || 'tokens_200_usd_500';
            const product = Object.hasOwn(PRODUCTS, sku) ? PRODUCTS[sku] : null;
            if (!product || s.mode !== 'payment' || s.amount_total !== product.amount || s.currency !== 'usd' || s.livemode !== live || s.metadata?.sku !== sku || s.metadata?.user_id !== String(order.user_id)) { reply(res, 400, { error: 'Invalid checkout' }); return true; }
            db.exec('BEGIN IMMEDIATE');
            try {
              const inserted = q('INSERT OR IGNORE INTO payment_events VALUES (?)').run(event.id);
              if (inserted.changes) {
                if (product.kind === 'tokens') q('INSERT OR IGNORE INTO token_ledger (user_id, session_id, tokens, created) VALUES (?, ?, ?, ?)').run(order.user_id, s.id, product.quantity, Date.now());
                else q('INSERT OR IGNORE INTO ticket_ledger (user_id, session_id, tickets, created) VALUES (?, ?, ?, ?)').run(order.user_id, s.id, product.quantity, Date.now());
              }
              db.exec('COMMIT');
            } catch (e) { db.exec('ROLLBACK'); throw e; }
          } else q('INSERT OR IGNORE INTO payment_events VALUES (?)').run(event.id);
        } else q('INSERT OR IGNORE INTO payment_events VALUES (?)').run(event.id);
        reply(res, 200, { received: true }); return true;
      }
      if (!origin) { reply(res, 503, { error: 'Accounts require PUBLIC_ORIGIN configuration' }); return true; }
      if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin !== origin.origin) { reply(res, 403, { error: 'Invalid origin' }); return true; }
      if ((route === '/api/register' || route === '/api/login') && req.method === 'POST') {
        if (!rateLimit(req)) { reply(res, 429, { error: 'Too many attempts; try later' }); return true; }
        let body; try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = body.password;
        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password) > 1024) { reply(res, 400, { error: route === '/api/login' ? 'Invalid email or password' : 'Enter a valid email and a password of 10–1024 bytes' }); return true; }
        if (route === '/api/register') {
          const salt = randomBytes(16).toString('hex'), digest = (await scrypt(password, salt, 64)).toString('hex');
          try { const result = q('INSERT INTO users (email,salt,password_hash) VALUES (?,?,?)').run(email, salt, digest); ensureStarterPasses(Number(result.lastInsertRowid)); newSession({ id: Number(result.lastInsertRowid), email }, res); }
          catch (e) { if (e.code?.startsWith('ERR_SQLITE') && q('SELECT id FROM users WHERE email=?').get(email)) reply(res, 409, { error: 'Unable to register with that email' }); else throw e; }
        } else {
          const user = q('SELECT * FROM users WHERE email=?').get(email);
          const digest = await scrypt(password, user?.salt || '00000000000000000000000000000000', 64);
          const expected = Buffer.from(user?.password_hash || '0'.repeat(128), 'hex');
          if (!timingSafeEqual(digest, expected) || !user) reply(res, 401, { error: 'Invalid email or password' }); else newSession(user, res);
        }
        return true;
      }
      const user = auth(req);
      if (!user) { reply(res, 401, { error: 'Sign in required' }); return true; }
      if (route === '/api/park-ticket' && req.method === 'POST') {
        const now = Date.now();
        for (const [key, ticket] of parkTickets) if (ticket.expires <= now) parkTickets.delete(key);
        const token = randomBytes(32).toString('hex');
        const session = /(?:^|;\s*)vf_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')[1];
        parkTickets.set(hash(token), { userId: user.id, session: hash(session), expires: now + 30000 });
        reply(res, 200, { ticket: token }); return true;
      }
      if (route === '/api/me' && req.method === 'GET') {
        ensureStarterWallet(user.id);
        ensureStarterPasses(user.id);
        reply(res, 200, { email: user.email, balance: balance(user.id), ticketBalance: ticketBalance(user.id), dailyRewards: dailyRewardSummary(user.id), ...passSummary(user.id), ...stateFor(user.id) }); return true;
      }
      if (route === '/api/wallet/exchange' && req.method === 'POST') {
        let body;
        try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (!body || typeof body !== 'object' || Array.isArray(body)) { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (body.email !== user.email) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        if (!Number.isSafeInteger(body.tickets) || body.tickets < 1 || !Number.isSafeInteger(body.tickets * 20)) {
          reply(res, 400, { error: 'Choose a whole number of tickets to exchange.' }); return true;
        }
        const cost = body.tickets * 20;
        db.exec('BEGIN IMMEDIATE');
        try {
          if (balance(user.id) < cost) {
            db.exec('ROLLBACK');
            reply(res, 400, { error: 'Not enough tokens.' }); return true;
          }
          const now = Date.now();
          q("INSERT INTO wallet_debits (user_id,currency,amount,created) VALUES (?,'tokens',?,?)").run(user.id, cost, now);
          q("INSERT INTO wallet_credits (user_id,currency,amount,grant_key,created) VALUES (?,'tickets',?,?,?)")
            .run(user.id, body.tickets, `exchange:${randomBytes(16).toString('hex')}`, now);
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        reply(res, 200, { balance: balance(user.id), ticketBalance: ticketBalance(user.id), dailyRewards: dailyRewardSummary(user.id) }); return true;
      }
      if (route === '/api/passes/purchase' && req.method === 'POST') {
        let body;
        try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (!body || typeof body !== 'object' || Array.isArray(body)) { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (body.email !== user.email) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        ensureStarterPasses(user.id);
        const { kind, currency } = body;
        const area = body.area;
        if (!['full', 'area'].includes(kind) || !['tickets', 'tokens'].includes(currency) || (kind === 'area' && !validArea(area))) {
          reply(res, 400, { error: 'Choose a valid pass, park area, and payment currency.' }); return true;
        }
        const cost = PASS_PRICES[kind][currency];
        db.exec('BEGIN IMMEDIATE');
        try {
          const currentBalance = currency === 'tickets' ? ticketBalance(user.id) : balance(user.id);
          if (currentBalance < cost) {
            db.exec('ROLLBACK');
            reply(res, 400, { error: `Not enough ${currency}.` }); return true;
          }
          q('INSERT INTO wallet_debits (user_id,currency,amount,created) VALUES (?,?,?,?)').run(user.id, currency, cost, Date.now());
          q('INSERT INTO park_passes (user_id,kind,area,created) VALUES (?,?,?,?)').run(user.id, kind, kind === 'area' ? area : null, Date.now());
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        reply(res, 200, { balance: balance(user.id), ticketBalance: ticketBalance(user.id), ...passSummary(user.id) }); return true;
      }
      if (route === '/api/passes/travel' && req.method === 'POST') {
        let body;
        try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (!body || typeof body !== 'object' || Array.isArray(body)) { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (body.email !== user.email) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        ensureStarterPasses(user.id);
        const result = travelToArea(user.id, body.area);
        const { status, error, ...data } = result;
        reply(res, status, error ? { error } : data); return true;
      }
      if (route === '/api/logout' && req.method === 'POST') {
        const match = /(?:^|;\s*)vf_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '');
        q('DELETE FROM sessions WHERE token_hash=?').run(hash(match[1])); reply(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) }); return true;
      }
      if (route === '/api/state' && req.method === 'PUT') {
        let body, cleaned;
        try { body = JSON.parse((await readBody(req)).toString()); cleaned = cleanState(body.state); if (!Number.isSafeInteger(body.revision) || body.revision < 0) throw new Error(); } catch { reply(res, 400, { error: 'Invalid state' }); return true; }
        if (body.email !== user.email) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        const current = stateFor(user.id);
        if (current.revision !== body.revision) { reply(res, 409, { error: 'State changed on another device', ...current }); return true; }
        if (current.revision === 0) q('INSERT INTO armband_states VALUES (?,?,1)').run(user.id, JSON.stringify(cleaned));
        else q('UPDATE armband_states SET state=?,revision=revision+1 WHERE user_id=?').run(JSON.stringify(cleaned), user.id);
        reply(res, 200, { state: cleaned, revision: current.revision + 1 }); return true;
      }
      if (route === '/api/checkout' && req.method === 'POST') {
        if (!stripe || !webhookSecret || !stripeKey) { reply(res, 503, { error: 'Payments not configured' }); return true; }
        let body;
        try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (body.email !== user.email) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        const sku = body.sku === undefined ? 'tokens_200_usd_500' : body.sku;
        if (typeof sku !== 'string' || !Object.hasOwn(PRODUCTS, sku)) { reply(res, 400, { error: 'Unknown product' }); return true; }
        const product = PRODUCTS[sku];
        const session = await stripe.checkout.sessions.create({ mode: 'payment', line_items: [{ price_data: { currency: 'usd', unit_amount: product.amount, product_data: { name: product.name } }, quantity: 1 }], metadata: { sku, user_id: String(user.id) }, success_url: `${origin.origin}/?checkout=return`, cancel_url: `${origin.origin}/?checkout=cancelled` });
        db.exec('BEGIN IMMEDIATE');
        try {
          q('INSERT INTO checkout_sessions VALUES (?,?)').run(session.id, user.id);
          q('INSERT INTO checkout_products VALUES (?,?)').run(session.id, sku);
          db.exec('COMMIT');
        } catch (e) { db.exec('ROLLBACK'); throw e; }
        reply(res, 200, { url: session.url }); return true;
      }
      reply(res, 404, { error: 'Not found' }); return true;
    } catch { if (!res.headersSent) reply(res, 500, { error: 'Request failed' }); else res.end(); return true; }
  }
  return {
    handle,
    userIdFromRequest: req => auth(req)?.id || null,
    sessionFromRequest(req) {
      if (!auth(req)) return null;
      const match = /(?:^|;\s*)vf_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '');
      return match ? hash(match[1]) : null;
    },
    sessionIsValid(session, userId) {
      return !!session && !!q('SELECT 1 FROM sessions WHERE token_hash=? AND user_id=? AND expires>?').get(session, userId, Date.now());
    },
    consumeParkTicket(token) {
      if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
      const key = hash(token), ticket = parkTickets.get(key);
      parkTickets.delete(key);
      if (!ticket || ticket.expires <= Date.now()) return null;
      if (!q('SELECT 1 FROM sessions WHERE token_hash=? AND user_id=? AND expires>?').get(ticket.session, ticket.userId, Date.now())) return null;
      return { userId: ticket.userId, session: ticket.session };
    },
    recordDailyAttraction,
    recordDailyCreativeActivity,
    hasAreaAccess: canEnterArea,
    currentArea: userId => q('SELECT area FROM user_park_area WHERE user_id=?').get(userId)?.area || null,
    close: () => db.close()
  };
}
