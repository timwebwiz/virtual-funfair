import { DatabaseSync } from 'node:sqlite';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';

const hash = value => createHash('sha256').update(value).digest('hex');
const TOKEN_TTL = 24 * 60 * 60 * 1000;

export function notificationConfig(env = process.env) {
  const keys = ['PUBLIC_ORIGIN', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_POSTAL_ADDRESS', 'UNSUBSCRIBE_SECRET'];
  const missing = keys.filter(key => !env[key]);
  if (missing.length) throw new Error(`Notification configuration missing: ${missing.join(', ')}`);
  let origin;
  try { origin = new URL(env.PUBLIC_ORIGIN); }
  catch { throw new Error('PUBLIC_ORIGIN must be a valid HTTPS origin.'); }
  if (origin.origin !== env.PUBLIC_ORIGIN || (origin.protocol !== 'https:' &&
      !(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname)))) {
    throw new Error('PUBLIC_ORIGIN must be an HTTPS origin (HTTP is allowed only for localhost).');
  }
  const port = Number(env.SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid SMTP_PORT.');
  if (Buffer.byteLength(env.UNSUBSCRIBE_SECRET) < 32) throw new Error('UNSUBSCRIBE_SECRET must contain at least 32 bytes.');
  if (/[\r\n]/.test(env.SMTP_FROM) || /[\r\n]/.test(env.SMTP_POSTAL_ADDRESS)) throw new Error('Invalid SMTP sender configuration.');
  return {
    origin: origin.origin, host: env.SMTP_HOST, port, user: env.SMTP_USER,
    password: env.SMTP_PASSWORD, from: env.SMTP_FROM,
    postalAddress: env.SMTP_POSTAL_ADDRESS, secret: env.UNSUBSCRIBE_SECRET
  };
}

export function smtpTransport(config) {
  return nodemailer.createTransport({
    host: config.host, port: config.port, secure: config.port === 465,
    requireTLS: true, auth: { user: config.user, pass: config.password },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000
  });
}

export function openNotificationStore(dataDir = process.env.DATA_DIR || './data') {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const file = path.join(dataDir, 'notifications.sqlite');
  const db = new DatabaseSync(file);
  fs.chmodSync(file, 0o600);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS subscribers (
      id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE,
      confirmed INTEGER NOT NULL DEFAULT 0, confirmation_hash TEXT,
      confirmation_expires INTEGER
    );
    CREATE TABLE IF NOT EXISTS publications (
      notice_id TEXT NOT NULL, channel TEXT NOT NULL, fingerprint TEXT NOT NULL,
      PRIMARY KEY (notice_id, channel)
    );
    CREATE TABLE IF NOT EXISTS deliveries (
      notice_id TEXT NOT NULL, channel TEXT NOT NULL, recipient INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending','sending','sent','uncertain','skipped')),
      PRIMARY KEY (notice_id, channel, recipient),
      FOREIGN KEY (notice_id, channel) REFERENCES publications(notice_id, channel)
    );`);
  return db;
}

export function unsubscribeToken(id, secret) {
  const value = String(id);
  return `${value}.${createHmac('sha256', secret).update(value).digest('hex')}`;
}

export function unsubscribeId(token, secret) {
  if (typeof token !== 'string' || !/^[1-9]\d{0,14}\.[a-f0-9]{64}$/.test(token)) return null;
  const [id, signature] = token.split('.');
  const expected = unsubscribeToken(id, secret).split('.')[1];
  return timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex')) ? Number(id) : null;
}

function validEmail(email) {
  if (typeof email !== 'string' || email.length > 254 || !/^[a-z0-9_+.-]+@[a-z0-9.-]+$/.test(email)) return false;
  const [local, domain] = email.split('@');
  const labels = domain.split('.');
  return local.length <= 64 && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..') &&
    labels.length > 1 && labels.every(label => label.length > 0 && label.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) && /^[a-z]{2,63}$/.test(labels.at(-1));
}

export function createNewsletterService({ db, config, mailer, now = () => Date.now() }) {
  return {
    async subscribe(input) {
      const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
      if (!validEmail(email)) throw new TypeError('Enter a valid email address.');
      const token = randomBytes(32).toString('hex');
      db.prepare(`INSERT INTO subscribers (email,confirmation_hash,confirmation_expires) VALUES (?,?,?)
        ON CONFLICT(email) DO UPDATE SET confirmation_hash=excluded.confirmation_hash, confirmation_expires=excluded.confirmation_expires`)
        .run(email, hash(token), now() + TOKEN_TTL);
      const link = `${config.origin}/subscription.html#confirm=${token}`;
      await mailer.sendMail({
        from: config.from, to: email, subject: 'Confirm Virtual Funfair park updates',
        text: `Confirm your subscription to Virtual Funfair Amusement Park updates:\n\n${link}\n\nThe link expires in 24 hours. If you did not request this, ignore this message.\n\n${config.postalAddress}`
      });
    },
    confirm(token) {
      if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return false;
      const result = db.prepare(`UPDATE subscribers SET confirmed=1, confirmation_hash=NULL, confirmation_expires=NULL
        WHERE confirmation_hash=? AND confirmation_expires>?`).run(hash(token), now());
      return result.changes === 1;
    },
    unsubscribe(token) {
      const id = unsubscribeId(token, config.secret);
      if (!id) return false;
      const result = db.prepare('UPDATE subscribers SET confirmed=0, confirmation_hash=NULL, confirmation_expires=NULL WHERE id=? AND confirmed=1').run(id);
      return result.changes === 1;
    }
  };
}

export function createNewsletterHandler({ db, config, mailer }) {
  const service = config && mailer ? createNewsletterService({ db, config, mailer }) : null;
  const requests = new Map(), addresses = new Map();
  return async (req, res) => {
    const route = new URL(req.url, 'http://localhost').pathname;
    if (!route.startsWith('/api/newsletter/')) return false;
    const reply = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(JSON.stringify(data));
    };
    if (!service) { reply(503, { error: 'Email updates are not configured.' }); return true; }
    if (req.method !== 'POST' || req.headers.origin !== config.origin) {
      reply(403, { error: 'Invalid request.' }); return true;
    }
    const now = Date.now(), key = req.socket.remoteAddress || 'unknown';
    for (const [ip, entry] of requests) if (entry.expires <= now) requests.delete(ip);
    const entry = requests.get(key) || { count: 0, expires: now + 15 * 60 * 1000 };
    entry.count++; requests.set(key, entry);
    if (entry.count > 12) { reply(429, { error: 'Too many requests; try again later.' }); return true; }
    try {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 4096) { reply(413, { error: 'Request too large.' }); return true; }
        chunks.push(chunk);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { reply(400, { error: 'Invalid request.' }); return true; }
      if (route === '/api/newsletter/subscribe') {
        const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (!validEmail(email)) { reply(400, { error: 'Enter a valid email address.' }); return true; }
        for (const [address, limit] of addresses) if (limit.expires <= now) addresses.delete(address);
        const addressKey = hash(email);
        const limit = addresses.get(addressKey) || { count: 0, expires: now + 60 * 60 * 1000 };
        limit.count++; addresses.set(addressKey, limit);
        if (limit.count > 3) { reply(429, { error: 'Too many requests; try again later.' }); return true; }
        await service.subscribe(body?.email);
        reply(200, { message: 'If the address can receive email, a confirmation link has been sent.' });
      } else if (route === '/api/newsletter/confirm') {
        const ok = service.confirm(body?.token);
        reply(ok ? 200 : 400, { message: ok ? 'Subscription confirmed.' : 'The confirmation link is invalid or expired.' });
      } else if (route === '/api/newsletter/unsubscribe') {
        const ok = service.unsubscribe(body?.token);
        reply(ok ? 200 : 400, { message: ok ? 'You have unsubscribed.' : 'This unsubscribe link is invalid or already used.' });
      } else reply(404, { error: 'Unknown request.' });
    } catch (error) {
      console.error('Newsletter request failed; check SMTP and database configuration.');
      reply(503, { error: 'Unable to process the request. Please try again later.' });
    }
    return true;
  };
}
