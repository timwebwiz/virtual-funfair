import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt as scryptCallback, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import Stripe from 'stripe';
import { ArmbandState } from './public/armband.js';
import { PARK_AREAS, PASS_DURATION_MS } from './public/park-passes.js';
import { RIDES } from './public/activities.js';
import { TRANSACTION_POLICY } from './transaction-policy.js';
import { shopItem } from './public/shop-catalog.js';
import { createWalletStore } from './wallet-store.js';

export const STARTER_BALANCE = Object.freeze({ tokens: 400, tickets: 250 });

const scrypt = promisify(scryptCallback);
const hash = value => createHash('sha256').update(value).digest('hex');
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_BODY = 128 * 1024;
const SOCIAL_EMAIL_SUFFIX = '@accounts.virtual-funfair.invalid';
const OAUTH_PROVIDERS = {
  microsoft: {
    label: 'Microsoft',
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    userInfo: 'https://graph.microsoft.com/oidc/userinfo',
    scope: 'openid profile email',
    pkce: true
  },
  google: {
    label: 'Google',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    userInfo: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile',
    pkce: true
  },
  facebook: {
    label: 'Facebook',
    authorize: `https://www.facebook.com/${process.env.FACEBOOK_GRAPH_VERSION || 'v27.0'}/dialog/oauth`,
    token: `https://graph.facebook.com/${process.env.FACEBOOK_GRAPH_VERSION || 'v27.0'}/oauth/access_token`,
    userInfo: `https://graph.facebook.com/${process.env.FACEBOOK_GRAPH_VERSION || 'v27.0'}/me?fields=id,name`,
    scope: 'public_profile'
  },
  twitch: {
    label: 'Twitch',
    authorize: 'https://id.twitch.tv/oauth2/authorize',
    token: 'https://id.twitch.tv/oauth2/token',
    userInfo: 'https://id.twitch.tv/oauth2/userinfo',
    scope: 'openid',
    pkce: true
  }
};
const PRODUCTS = {
  tokens_400_usd_500: { name: '400 virtual funfair tokens', amount: 500, kind: 'tokens', quantity: 400 },
  tickets_50_usd_500: { name: '50 virtual funfair tickets', amount: 500, kind: 'tickets', quantity: 50 },
  tickets_120_usd_1000: { name: '120 virtual funfair tickets', amount: 1000, kind: 'tickets', quantity: 120 },
  tickets_250_usd_2000: { name: '250 virtual funfair tickets', amount: 2000, kind: 'tickets', quantity: 250 }
};
// No longer sold, but checkouts opened before the price change must still be fulfilled.
const RETIRED_PRODUCTS = {
  tokens_200_usd_500: { amount: 500, kind: 'tokens', quantity: 200 },
  tickets_10_usd_500: { amount: 500, kind: 'tickets', quantity: 10 },
  tickets_50_usd_2000: { amount: 2000, kind: 'tickets', quantity: 50 },
  tickets_100_usd_3500: { amount: 3500, kind: 'tickets', quantity: 100 }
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
function oauthConfigFromEnv() {
  return {
    microsoft: { clientId: process.env.MICROSOFT_CLIENT_ID, clientSecret: process.env.MICROSOFT_CLIENT_SECRET },
    google: { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET },
    facebook: { clientId: process.env.FACEBOOK_APP_ID, clientSecret: process.env.FACEBOOK_APP_SECRET },
    twitch: { clientId: process.env.TWITCH_CLIENT_ID, clientSecret: process.env.TWITCH_CLIENT_SECRET }
  };
}
export function createAccounts({ dataDir = process.env.DATA_DIR || './data', publicOrigin = process.env.PUBLIC_ORIGIN, stripeKey = process.env.STRIPE_SECRET_KEY, webhookSecret = process.env.STRIPE_WEBHOOK_SECRET, allowLive = process.env.ALLOW_STRIPE_LIVE === 'true', stripe: injectedStripe, oauthConfig = oauthConfigFromEnv(), oauthFetch = fetch, onWalletChange = () => {} } = {}) {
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
    CREATE TABLE IF NOT EXISTS oauth_identities (provider TEXT NOT NULL, subject TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id), display_name TEXT NOT NULL, PRIMARY KEY(provider, subject));
    CREATE TABLE IF NOT EXISTS oauth_states (state_hash TEXT PRIMARY KEY, provider TEXT NOT NULL, verifier TEXT, user_id INTEGER REFERENCES users(id), session_hash TEXT, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS armband_states (user_id INTEGER PRIMARY KEY REFERENCES users(id), state TEXT NOT NULL, revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS checkout_sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS checkout_products (session_id TEXT PRIMARY KEY REFERENCES checkout_sessions(id), sku TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS checkout_receipts (session_id TEXT PRIMARY KEY REFERENCES checkout_sessions(id), paid_cents INTEGER NOT NULL, currency TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS payment_events (id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS token_ledger (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), session_id TEXT NOT NULL UNIQUE, tokens INTEGER NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ticket_ledger (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), session_id TEXT NOT NULL UNIQUE, tickets INTEGER NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS wallet_credits (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), currency TEXT NOT NULL CHECK(currency IN ('tokens','tickets')), amount INTEGER NOT NULL, grant_key TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(user_id, grant_key));
    CREATE TABLE IF NOT EXISTS wallet_debits (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), currency TEXT NOT NULL CHECK(currency IN ('tokens','tickets')), amount INTEGER NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS wallet_debit_details (debit_id INTEGER PRIMARY KEY REFERENCES wallet_debits(id) ON DELETE CASCADE, operation TEXT NOT NULL, subject TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS daily_attraction_visits (user_id INTEGER NOT NULL REFERENCES users(id), day TEXT NOT NULL, attraction TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id, day, attraction));
    CREATE TABLE IF NOT EXISTS pass_starter_grants (user_id INTEGER PRIMARY KEY REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS park_passes (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL CHECK(kind IN ('full','area')), area TEXT, activated_at INTEGER, expires_at INTEGER, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS souvenirs (user_id INTEGER NOT NULL REFERENCES users(id), item TEXT NOT NULL, quantity INTEGER NOT NULL, PRIMARY KEY(user_id, item));
    CREATE TABLE IF NOT EXISTS user_park_area (user_id INTEGER PRIMARY KEY REFERENCES users(id), area TEXT NOT NULL);`);
  const wallet = createWalletStore(db);
  const q = sql => db.prepare(sql);
  const rates = new Map();
  const parkTickets = new Map();
  const userLocks = new Map();
  async function withUserLock(userId, action) {
    const previous = userLocks.get(userId) || Promise.resolve();
    let release;
    const current = new Promise(resolve => { release = resolve; });
    userLocks.set(userId, current);
    await previous;
    try { return await action(); }
    finally { release(); if (userLocks.get(userId) === current) userLocks.delete(userId); }
  }
  async function closeOpenCheckouts(userId) {
    const sessions = q('SELECT id FROM checkout_sessions WHERE user_id=?').all(userId);
    if (!sessions.length) return;
    if (!stripe?.checkout?.sessions?.retrieve || !stripe?.checkout?.sessions?.expire) throw new Error('Unable to verify outstanding checkouts. Try again later.');
    for (const { id } of sessions) {
      const session = await stripe.checkout.sessions.retrieve(id);
      if (session.status === 'open') await stripe.checkout.sessions.expire(id);
      else if (session.status === 'complete' && session.payment_status !== 'paid') throw new Error('A checkout payment is still processing. Try again after it completes.');
      else if (!['complete', 'expired'].includes(session.status)) throw new Error('Unable to verify outstanding checkouts. Try again later.');
    }
  }
  const configuredProviders = Object.keys(OAUTH_PROVIDERS).filter(provider => {
    const config = oauthConfig[provider];
    return typeof config?.clientId === 'string' && config.clientId && typeof config.clientSecret === 'string' && config.clientSecret;
  });
  const accountInfo = user => {
    const identity = q('SELECT provider, display_name FROM oauth_identities WHERE user_id=? ORDER BY provider LIMIT 1').get(user.id);
    const socialOnly = user.email.endsWith(SOCIAL_EMAIL_SUFFIX);
    return {
      email: socialOnly ? `social-account-${user.id}` : user.email,
      accountLabel: socialOnly ? `${identity?.display_name || OAUTH_PROVIDERS[identity?.provider]?.label || 'Social'} account` : user.email
    };
  };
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
      for (const [currency, amount] of Object.entries(STARTER_BALANCE)) {
        q('INSERT OR IGNORE INTO wallet_credits (user_id,currency,amount,grant_key,created) VALUES (?,?,?,?,?)')
          .run(userId, currency, amount, `starter:${currency}`, now);
      }
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function newSession(user, res, headers = {}, redirectToPark = false) {
    ensureStarterWallet(user.id);
    const token = randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
    q('INSERT INTO sessions VALUES (?, ?, ?)').run(hash(token), user.id, Date.now() + SESSION_MS);
    const extraCookies = headers['Set-Cookie'];
    const sessionCookie = cookie(token, Math.floor(SESSION_MS / 1000));
    const responseHeaders = {
      ...headers,
      'Set-Cookie': extraCookies ? [sessionCookie, ...(Array.isArray(extraCookies) ? extraCookies : [extraCookies])] : sessionCookie
    };
    if (redirectToPark) {
      const target = new URL('/', origin);
      target.searchParams.set('auth', 'success');
      res.writeHead(303, { Location: target.href, 'Cache-Control': 'no-store', ...responseHeaders });
      res.end();
    } else reply(res, 200, accountInfo(user), responseHeaders);
  }
  // `balance` and `ticketBalance` are the spendable armband amounts.
  const balance = id => wallet.armbandBalance(id, 'tokens');
  const ticketBalance = id => wallet.armbandBalance(id, 'tickets');
  const walletData = id => {
    const wallets = wallet.balances(id);
    return { balance: wallets.armband.tokens, ticketBalance: wallets.armband.tickets, wallets, alerts: wallet.alerts(id), purchases: wallet.history(id), disputes: wallet.disputes(id) };
  };
  function recordDebit(userId, currency, amount, operation, subject) {
    const result = q('INSERT INTO wallet_debits (user_id,currency,amount,created) VALUES (?,?,?,?)')
      .run(userId, currency, amount, Date.now());
    q('INSERT INTO wallet_debit_details (debit_id,operation,subject) VALUES (?,?,?)')
      .run(result.lastInsertRowid, operation, subject);
  }
  const souvenirsFor = userId => Object.fromEntries(
    q('SELECT item, quantity FROM souvenirs WHERE user_id=?').all(userId).map(row => [row.item, row.quantity]));
  const rewardsFor = userId => {
    const count = pattern => q('SELECT COUNT(*) AS count FROM wallet_credits WHERE user_id=? AND grant_key LIKE ?').get(userId, pattern).count;
    return { welcome: count('starter:tokens'), attractions: count('daily:%:attractions'), creative: count('daily:%:creative') };
  };
  const ownsSouvenir = (userId, item) => !!q('SELECT 1 FROM souvenirs WHERE user_id=? AND item=?').get(userId, item);
  const debitTickets = (userId, session, ride) => {
    if (!sessionIsValid(session, userId)) throw new Error('Valid account session required.');
    if (!Object.hasOwn(RIDES, ride)) throw new RangeError('Invalid ride.');
    const amount = TRANSACTION_POLICY.rideTickets;
    db.exec('BEGIN IMMEDIATE');
    try {
      if (ticketBalance(userId) < amount) { db.exec('ROLLBACK'); return null; }
      recordDebit(userId, 'tickets', amount, 'ride', ride);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    onWalletChange(userId);
    return ticketBalance(userId);
  };
  function sessionIsValid(session, userId) {
    return !!session && !!q('SELECT 1 FROM sessions WHERE token_hash=? AND user_id=? AND expires>?').get(session, userId, Date.now());
  }
  const currentDay = () => new Date().toISOString().slice(0, 10);
  const attractionIds = new Set(['wheel', 'carousel', 'bumblebee', 'webSlinger', 'teaParty', 'game', 'sport', 'climb']);
  function awardDailyTokens(userId, day, category) {
    const key = `daily:${day}:${category}`;
    const grant = q('INSERT OR IGNORE INTO wallet_credits (user_id,currency,amount,grant_key,created) VALUES (?,?,?,?,?)')
      .run(userId, 'tokens', 20, key, Date.now());
    if (grant.changes) wallet.deposit(userId, 'tokens', 20, key);
    return !!grant.changes;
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
      const awarded = count >= 5 && awardDailyTokens(userId, day, 'attractions');
      db.exec('COMMIT');
      if (awarded) onWalletChange(userId);
      return true;
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function recordDailyCreativeActivity(userId, activity) {
    if (!userId || activity !== 'dance') return false;
    const day = currentDay();
    db.exec('BEGIN IMMEDIATE');
    try {
      const awarded = awardDailyTokens(userId, day, 'creative');
      db.exec('COMMIT');
      if (awarded) onWalletChange(userId);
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
  const oauthCookie = (state, age) => `vf_oauth_state=${state}; HttpOnly; SameSite=Lax; Path=/auth; Max-Age=${age}${origin?.protocol === 'https:' ? '; Secure' : ''}`;
  const oauthRedirect = (res, result, headers = {}) => {
    const target = new URL('/', origin);
    if (result) target.searchParams.set('auth', result);
    res.writeHead(303, { Location: target.href, 'Cache-Control': 'no-store', ...headers });
    res.end();
  };
  const oauthAccountKey = user => accountInfo(user).email;
  async function providerProfile(provider, code, verifier) {
    const spec = OAUTH_PROVIDERS[provider], credentials = oauthConfig[provider];
    const redirectUri = `${origin.origin}/auth/${provider}/callback`;
    const tokenBody = new URLSearchParams({
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri
    });
    if (spec.pkce) tokenBody.set('code_verifier', verifier);
    const tokenResponse = await oauthFetch(spec.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: tokenBody,
      signal: AbortSignal.timeout(10000)
    });
    if (!tokenResponse.ok) throw new Error(`${spec.label} token exchange failed`);
    const tokenData = await tokenResponse.json();
    if (typeof tokenData.access_token !== 'string' || !tokenData.access_token) throw new Error(`${spec.label} did not return an access token`);
    const userInfoResponse = await oauthFetch(spec.userInfo, {
      headers: { Authorization: `Bearer ${tokenData.access_token}`, Accept: 'application/json' },
      ...(provider === 'twitch' ? { headers: { Authorization: `Bearer ${tokenData.access_token}`, 'Client-Id': credentials.clientId, Accept: 'application/json' } } : {}),
      signal: AbortSignal.timeout(10000)
    });
    if (!userInfoResponse.ok) throw new Error(`${spec.label} profile request failed`);
    const profile = await userInfoResponse.json();
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) throw new Error(`${spec.label} returned an invalid profile`);
    const subjectValue = profile.sub ?? profile.id;
    if ((typeof subjectValue !== 'string' && typeof subjectValue !== 'number') || !String(subjectValue)) throw new Error(`${spec.label} profile has no account identifier`);
    const subject = String(subjectValue);
    if (subject.length > 512) throw new Error(`${spec.label} account identifier is too long`);
    const displayName = [profile.name, profile.preferred_username, profile.login].find(value => typeof value === 'string' && value.trim());
    return { subject, displayName: displayName ? displayName.trim().slice(0, 100) : spec.label };
  }
  async function handleOAuth(req, res, url) {
    if (!origin) { reply(res, 503, { error: 'Accounts require PUBLIC_ORIGIN configuration' }); return true; }
    if (req.method !== 'GET') { reply(res, 405, { error: 'Method not allowed' }); return true; }
    const callback = /^\/auth\/(microsoft|google|facebook|twitch)\/callback$/.exec(url.pathname);
    const start = /^\/auth\/(microsoft|google|facebook|twitch)(\/link)?$/.exec(url.pathname);
    if (!callback && !start) return false;
    const provider = (callback || start)[1];
    const spec = OAUTH_PROVIDERS[provider], credentials = oauthConfig[provider];
    if (!configuredProviders.includes(provider)) {
      if (callback) { oauthRedirect(res, 'provider-unavailable', { 'Set-Cookie': oauthCookie('', 0) }); return true; }
      reply(res, 503, { error: `${spec.label} sign-in is not configured` }); return true;
    }
    if (start) {
      if (!rateLimit(req)) { oauthRedirect(res, 'rate-limited'); return true; }
      const link = !!start[2], user = link ? auth(req) : null;
      if (link && !user) { oauthRedirect(res, 'login-required'); return true; }
      const state = randomBytes(32).toString('hex');
      const verifier = spec.pkce ? randomBytes(32).toString('base64url') : null;
      q('DELETE FROM oauth_states WHERE expires<=?').run(Date.now());
      q('INSERT INTO oauth_states VALUES (?, ?, ?, ?, ?, ?)').run(hash(state), provider, verifier, user?.id ?? null, user ? hash(/(?:^|;\s*)vf_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')[1]) : null, Date.now() + 10 * 60 * 1000);
      const authorize = new URL(spec.authorize);
      authorize.search = new URLSearchParams({
        client_id: credentials.clientId,
        redirect_uri: `${origin.origin}/auth/${provider}/callback`,
        response_type: 'code',
        scope: spec.scope,
        state,
        ...(verifier ? { code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' } : {})
      }).toString();
      res.writeHead(302, { Location: authorize.href, 'Cache-Control': 'no-store', 'Set-Cookie': oauthCookie(state, 600) });
      res.end();
      return true;
    }
    const clearCookie = { 'Set-Cookie': oauthCookie('', 0) };
    const state = url.searchParams.get('state');
    const cookieState = /(?:^|;\s*)vf_oauth_state=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
    if (url.searchParams.has('error')) { oauthRedirect(res, 'cancelled', clearCookie); return true; }
    if (!state || !cookieState || state !== cookieState) { oauthRedirect(res, 'failed', clearCookie); return true; }
    const attempt = q('SELECT * FROM oauth_states WHERE state_hash=? AND provider=? AND expires>?').get(hash(state), provider, Date.now());
    q('DELETE FROM oauth_states WHERE state_hash=?').run(hash(state));
    if (!attempt) { oauthRedirect(res, 'failed', clearCookie); return true; }
    if (attempt.user_id !== null) {
      const user = auth(req);
      const session = /(?:^|;\s*)vf_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
      if (!user || user.id !== attempt.user_id || !session || hash(session) !== attempt.session_hash) { oauthRedirect(res, 'login-required', clearCookie); return true; }
    }
    try {
      const code = url.searchParams.get('code');
      if (!code || code.length > 4096) throw new Error('Invalid authorization code');
      const profile = await providerProfile(provider, code, attempt.verifier);
      const existing = q('SELECT user_id FROM oauth_identities WHERE provider=? AND subject=?').get(provider, profile.subject);
      if (attempt.user_id !== null) {
        const current = auth(req);
        if (!current || current.id !== attempt.user_id) { oauthRedirect(res, 'login-required', clearCookie); return true; }
        if (existing && existing.user_id !== attempt.user_id) { oauthRedirect(res, 'provider-in-use', clearCookie); return true; }
        q('INSERT OR IGNORE INTO oauth_identities VALUES (?, ?, ?, ?)').run(provider, profile.subject, attempt.user_id, profile.displayName);
        oauthRedirect(res, existing ? 'already-linked' : 'linked', clearCookie);
        return true;
      }
      let user;
      if (existing) user = q('SELECT id,email FROM users WHERE id=?').get(existing.user_id);
      else {
        const salt = randomBytes(16).toString('hex');
        const digest = randomBytes(64).toString('hex');
        const syntheticEmail = `oauth-${provider}-${hash(profile.subject)}${SOCIAL_EMAIL_SUFFIX}`;
        db.exec('BEGIN IMMEDIATE');
        try {
          const concurrent = q('SELECT user_id FROM oauth_identities WHERE provider=? AND subject=?').get(provider, profile.subject);
          if (concurrent) user = q('SELECT id,email FROM users WHERE id=?').get(concurrent.user_id);
          else {
            const result = q('INSERT INTO users (email,salt,password_hash) VALUES (?,?,?)').run(syntheticEmail, salt, digest);
            user = { id: Number(result.lastInsertRowid), email: syntheticEmail };
            q('INSERT INTO oauth_identities VALUES (?, ?, ?, ?)').run(provider, profile.subject, user.id, profile.displayName);
          }
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        ensureStarterPasses(user.id);
      }
      newSession(user, res, clearCookie, true);
      return true;
    } catch {
      oauthRedirect(res, 'failed', clearCookie);
      return true;
    }
  }
  async function handle(req, res) {
    const requestUrl = new URL(req.url, 'http://localhost');
    const route = requestUrl.pathname;
    if (route.startsWith('/auth/')) {
      try { return await handleOAuth(req, res, requestUrl); }
      catch {
        if (!res.headersSent) oauthRedirect(res, 'failed');
        else res.end();
        return true;
      }
    }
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
            const product = Object.hasOwn(PRODUCTS, sku) ? PRODUCTS[sku] : Object.hasOwn(RETIRED_PRODUCTS, sku) ? RETIRED_PRODUCTS[sku] : null;
            if (!product || s.mode !== 'payment' || s.amount_total !== product.amount || s.currency !== 'usd' || s.livemode !== live || s.metadata?.sku !== sku || s.metadata?.user_id !== String(order.user_id)) { reply(res, 400, { error: 'Invalid checkout' }); return true; }
            db.exec('BEGIN IMMEDIATE');
            try {
              const inserted = q('INSERT OR IGNORE INTO payment_events VALUES (?)').run(event.id);
              if (inserted.changes) {
                const credit = product.kind === 'tokens'
                  ? q('INSERT OR IGNORE INTO token_ledger (user_id, session_id, tokens, created) VALUES (?, ?, ?, ?)').run(order.user_id, s.id, product.quantity, Date.now())
                  : q('INSERT OR IGNORE INTO ticket_ledger (user_id, session_id, tickets, created) VALUES (?, ?, ?, ?)').run(order.user_id, s.id, product.quantity, Date.now());
                if (credit.changes) wallet.deposit(order.user_id, product.kind, product.quantity, `checkout:${s.id}`);
              }
              q('INSERT OR IGNORE INTO checkout_receipts (session_id,paid_cents,currency) VALUES (?,?,?)').run(s.id, s.amount_total, s.currency);
              db.exec('COMMIT');
            } catch (e) { db.exec('ROLLBACK'); throw e; }
            onWalletChange(order.user_id);
          } else q('INSERT OR IGNORE INTO payment_events VALUES (?)').run(event.id);
        } else q('INSERT OR IGNORE INTO payment_events VALUES (?)').run(event.id);
        reply(res, 200, { received: true }); return true;
      }
      if (!origin) { reply(res, 503, { error: 'Accounts require PUBLIC_ORIGIN configuration' }); return true; }
      if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin !== origin.origin) { reply(res, 403, { error: 'Invalid origin' }); return true; }
      if (route === '/api/providers' && req.method === 'GET') {
        reply(res, 200, { providers: configuredProviders });
        return true;
      }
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
          const current = user && q('SELECT salt,password_hash FROM users WHERE id=? AND email=?').get(user.id, email);
          if (!timingSafeEqual(digest, expected) || !current || current.salt !== user.salt || current.password_hash !== user.password_hash) reply(res, 401, { error: 'Invalid email or password' }); else newSession(user, res);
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
        reply(res, 200, { ...accountInfo(user), ...walletData(user.id), souvenirs: souvenirsFor(user.id), rewards: rewardsFor(user.id), dailyRewards: dailyRewardSummary(user.id), ...passSummary(user.id), ...stateFor(user.id) }); return true;
      }
      const walletRoute = ['/api/wallet/transfer', '/api/wallet/preferences', '/api/disputes'].includes(route);
      if (walletRoute && req.method === (route === '/api/wallet/preferences' ? 'PUT' : 'POST')) {
        let body;
        try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (auth(req)?.id !== user.id) { reply(res, 401, { error: 'Session expired. Sign in again.' }); return true; }
        if (!body || typeof body !== 'object' || Array.isArray(body)) { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (body.email !== oauthAccountKey(user)) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        ensureStarterWallet(user.id);
        let result = { status: 200 };
        if (route === '/api/wallet/transfer') result = wallet.transfer(user.id, body);
        else if (route === '/api/disputes') result = wallet.openDispute(user.id, body.receipt, body.message);
        else if (!wallet.setPreferences(user.id, body)) result = { status: 400, error: 'Choose whole-number thresholds and an alert method.' };
        const { status, error, ...details } = result;
        if (error) { reply(res, status, { error }); return true; }
        onWalletChange(user.id);
        reply(res, status, { ...details, ...walletData(user.id) }); return true;
      }
      if (route === '/api/shop/purchase' && req.method === 'POST') {
        let body;
        try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (auth(req)?.id !== user.id) { reply(res, 401, { error: 'Session expired. Sign in again.' }); return true; }
        if (!body || typeof body !== 'object' || Array.isArray(body)) { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (body.email !== oauthAccountKey(user)) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        const item = shopItem(body.item);
        if (!item) { reply(res, 400, { error: 'Choose an item sold by a park vendor.' }); return true; }
        const cost = TRANSACTION_POLICY.shop[item.id];
        ensureStarterWallet(user.id);
        db.exec('BEGIN IMMEDIATE');
        try {
          const rejection = item.keep === 'once' && ownsSouvenir(user.id, item.id) ? 'You already own that shirt.'
            : balance(user.id) < cost ? 'Not enough tokens on your armband.' : null;
          if (rejection) {
            db.exec('ROLLBACK');
            wallet.audit(user.id, 'purchase', 'failed', `${item.id}: ${rejection}`);
            reply(res, 400, { error: rejection }); return true;
          }
          recordDebit(user.id, 'tokens', cost, 'shop', item.id);
          if (item.keep) q('INSERT INTO souvenirs (user_id,item,quantity) VALUES (?,?,1) ON CONFLICT(user_id,item) DO UPDATE SET quantity=quantity+1').run(user.id, item.id);
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        onWalletChange(user.id);
        reply(res, 200, { ...walletData(user.id), souvenirs: souvenirsFor(user.id) }); return true;
      }
      if (route === '/api/account/delete' && req.method === 'POST') {
        let body;
        try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (!body || typeof body !== 'object' || Array.isArray(body)) { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (body.email !== oauthAccountKey(user)) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        if (body.confirmation !== 'DELETE') { reply(res, 400, { error: 'Enter DELETE to confirm.' }); return true; }
        await withUserLock(user.id, async () => {
          if (auth(req)?.id !== user.id) { reply(res, 401, { error: 'Session expired. Sign in again.' }); return; }
          try { await closeOpenCheckouts(user.id); }
          catch (error) { console.error('Unable to close outstanding checkouts:', error); reply(res, 503, { error: 'Unable to close or verify outstanding checkouts. Try again later.' }); return; }
          if (auth(req)?.id !== user.id) { reply(res, 401, { error: 'Session expired. Sign in again.' }); return; }
          db.exec('BEGIN IMMEDIATE');
          try {
            for (const table of ['sessions', 'oauth_identities', 'oauth_states', 'armband_states', 'wallet_credits', 'wallet_debits', 'daily_attraction_visits', 'pass_starter_grants', 'park_passes', 'user_park_area', 'souvenirs', 'wallet_prefs']) {
              q(`DELETE FROM ${table} WHERE user_id=?`).run(user.id);
            }
            q("UPDATE charge_disputes SET message='[redacted after account deletion]' WHERE user_id=?").run(user.id);
            if (q("SELECT 1 FROM sqlite_master WHERE type='table' AND name='moderation_actions'").get()) {
              q("UPDATE moderation_actions SET reason='[redacted after account deletion]' WHERE user_id=?").run(user.id);
              q("UPDATE moderation_reports SET subject_name=NULL,description='[redacted after account deletion]' WHERE reporter_id=? OR subject_id=?").run(user.id, user.id);
            }
            q('UPDATE users SET email=?,salt=?,password_hash=? WHERE id=?').run(`deleted-${randomBytes(32).toString('hex')}@deleted.invalid`, randomBytes(16).toString('hex'), randomBytes(64).toString('hex'), user.id);
            db.exec('COMMIT');
          } catch (error) { db.exec('ROLLBACK'); throw error; }
          for (const [key, ticket] of parkTickets) if (ticket.userId === user.id) parkTickets.delete(key);
          reply(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
        });
        return true;
      }
      if (route === '/api/wallet/exchange' && req.method === 'POST') {
        let body;
        try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (auth(req)?.id !== user.id) { reply(res, 401, { error: 'Session expired. Sign in again.' }); return true; }
        if (!body || typeof body !== 'object' || Array.isArray(body)) { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (body.email !== oauthAccountKey(user)) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        if (!Number.isSafeInteger(body.tickets) || body.tickets < 1 || !Number.isSafeInteger(body.tickets * TRANSACTION_POLICY.tokensPerTicket)) {
          reply(res, 400, { error: 'Choose a whole number of tickets to exchange.' }); return true;
        }
        const cost = body.tickets * TRANSACTION_POLICY.tokensPerTicket;
        db.exec('BEGIN IMMEDIATE');
        try {
          if (balance(user.id) < cost) {
            db.exec('ROLLBACK');
            reply(res, 400, { error: 'Not enough tokens on your armband.' }); return true;
          }
          const now = Date.now();
          recordDebit(user.id, 'tokens', cost, 'exchange', `${body.tickets} tickets`);
          q("INSERT INTO wallet_credits (user_id,currency,amount,grant_key,created) VALUES (?,'tickets',?,?,?)")
            .run(user.id, body.tickets, `exchange:${randomBytes(16).toString('hex')}`, now);
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        onWalletChange(user.id);
        reply(res, 200, { ...walletData(user.id), dailyRewards: dailyRewardSummary(user.id) }); return true;
      }
      if (route === '/api/passes/purchase' && req.method === 'POST') {
        let body;
        try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (auth(req)?.id !== user.id) { reply(res, 401, { error: 'Session expired. Sign in again.' }); return true; }
        if (!body || typeof body !== 'object' || Array.isArray(body)) { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (body.email !== oauthAccountKey(user)) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        ensureStarterPasses(user.id);
        const { kind, currency } = body;
        const area = body.area;
        if (!['full', 'area'].includes(kind) || !['tickets', 'tokens'].includes(currency) || (kind === 'area' && !validArea(area))) {
          reply(res, 400, { error: 'Choose a valid pass, park area, and payment currency.' }); return true;
        }
        const cost = TRANSACTION_POLICY[kind][currency];
        db.exec('BEGIN IMMEDIATE');
        try {
          const currentBalance = currency === 'tickets' ? ticketBalance(user.id) : balance(user.id);
          if (currentBalance < cost) {
            db.exec('ROLLBACK');
            reply(res, 400, { error: `Not enough ${currency} on your armband.` }); return true;
          }
          recordDebit(user.id, currency, cost, 'pass', kind === 'area' ? `${kind}:${area}` : kind);
          q('INSERT INTO park_passes (user_id,kind,area,created) VALUES (?,?,?,?)').run(user.id, kind, kind === 'area' ? area : null, Date.now());
          db.exec('COMMIT');
        } catch (error) { db.exec('ROLLBACK'); throw error; }
        onWalletChange(user.id);
        reply(res, 200, { ...walletData(user.id), ...passSummary(user.id) }); return true;
      }
      if (route === '/api/passes/travel' && req.method === 'POST') {
        let body;
        try { body = JSON.parse((await readBody(req)).toString()); } catch { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (auth(req)?.id !== user.id) { reply(res, 401, { error: 'Session expired. Sign in again.' }); return true; }
        if (!body || typeof body !== 'object' || Array.isArray(body)) { reply(res, 400, { error: 'Invalid request' }); return true; }
        if (body.email !== oauthAccountKey(user)) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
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
        if (auth(req)?.id !== user.id) { reply(res, 401, { error: 'Session expired. Sign in again.' }); return true; }
        if (body.email !== oauthAccountKey(user)) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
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
        if (body.email !== oauthAccountKey(user)) { reply(res, 409, { error: 'Account changed in another tab', accountChanged: true }); return true; }
        const sku = body.sku === undefined ? 'tokens_400_usd_500' : body.sku;
        if (typeof sku !== 'string' || !Object.hasOwn(PRODUCTS, sku)) { reply(res, 400, { error: 'Unknown product' }); return true; }
        await withUserLock(user.id, async () => {
          if (auth(req)?.id !== user.id) { reply(res, 401, { error: 'Session expired. Sign in again.' }); return; }
          const product = PRODUCTS[sku];
          const session = await stripe.checkout.sessions.create({ mode: 'payment', line_items: [{ price_data: { currency: 'usd', unit_amount: product.amount, product_data: { name: product.name } }, quantity: 1 }], metadata: { sku, user_id: String(user.id) }, success_url: `${origin.origin}/?checkout=return`, cancel_url: `${origin.origin}/?checkout=cancelled` });
          db.exec('BEGIN IMMEDIATE');
          try {
            q('INSERT INTO checkout_sessions VALUES (?,?)').run(session.id, user.id);
            q('INSERT INTO checkout_products VALUES (?,?)').run(session.id, sku);
            db.exec('COMMIT');
          } catch (e) { db.exec('ROLLBACK'); throw e; }
          reply(res, 200, { url: session.url });
        });
        return true;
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
    sessionIsValid,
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
    debitTickets,
    ownsSouvenir,
    hasAreaAccess: canEnterArea,
    currentArea: userId => q('SELECT area FROM user_park_area WHERE user_id=?').get(userId)?.area || null,
    close: () => db.close()
  };
}
