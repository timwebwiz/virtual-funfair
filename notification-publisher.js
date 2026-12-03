import { createHash } from 'node:crypto';
import { formatParkNotice, validateParkNotice } from './public/park-hours.js';
import { unsubscribeToken } from './newsletters.js';

export function facebookConfig(env = process.env) {
  if (!/^\d+$/.test(env.FACEBOOK_PAGE_ID || '') || !env.FACEBOOK_PAGE_ACCESS_TOKEN) {
    throw new Error('FACEBOOK_PAGE_ID and FACEBOOK_PAGE_ACCESS_TOKEN are required.');
  }
  const version = env.FACEBOOK_GRAPH_VERSION || 'v27.0';
  if (!/^v\d+\.\d+$/.test(version)) throw new Error('Invalid FACEBOOK_GRAPH_VERSION.');
  return { pageId: env.FACEBOOK_PAGE_ID, token: env.FACEBOOK_PAGE_ACCESS_TOKEN, version };
}

export async function publishFacebook(config, message, fetcher = fetch) {
  const response = await fetcher(`https://graph.facebook.com/${config.version}/${config.pageId}/feed`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ message }),
    redirect: 'error',
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error(`Facebook returned HTTP ${response.status}.`);
  const data = await response.json();
  if (typeof data.id !== 'string' || !data.id) throw new Error('Facebook did not confirm a post ID.');
  return data.id;
}

export function preparePublication(db, notice, channel) {
  validateParkNotice(notice);
  if (!['email', 'facebook'].includes(channel)) throw new Error('Unknown publication channel.');
  const fingerprint = createHash('sha256').update(JSON.stringify([
    notice.id, notice.type, notice.title, notice.description, notice.start, notice.end
  ])).digest('hex');
  db.exec('BEGIN IMMEDIATE');
  try {
    const previous = db.prepare('SELECT fingerprint FROM publications WHERE notice_id=? LIMIT 1').get(notice.id);
    if (previous && previous.fingerprint !== fingerprint) throw new Error('Notice changed after publication started; use a new notice ID for a correction.');
    const existing = db.prepare('SELECT fingerprint FROM publications WHERE notice_id=? AND channel=?').get(notice.id, channel);
    if (!existing) {
      db.prepare('INSERT INTO publications VALUES (?,?,?)').run(notice.id, channel, fingerprint);
      if (channel === 'email') {
        db.prepare(`INSERT INTO deliveries (notice_id,channel,recipient,status)
          SELECT ?,?,id,'pending' FROM subscribers WHERE confirmed=1`).run(notice.id, channel);
      } else {
        db.prepare("INSERT INTO deliveries VALUES (?, ?, 0, 'pending')").run(notice.id, channel);
      }
    }
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}

export async function publishNotice({ db, notice, channel, config, mailer, facebook, fetcher }) {
  if (channel === 'email' && (!config || !mailer)) throw new Error('SMTP is not configured.');
  if (channel === 'facebook' && !facebook) throw new Error('Facebook is not configured.');
  preparePublication(db, notice, channel);
  const rows = db.prepare("SELECT recipient FROM deliveries WHERE notice_id=? AND channel=? AND status='pending' ORDER BY recipient").all(notice.id, channel);
  const message = `Virtual Funfair Amusement Park update\n\n${formatParkNotice(notice)}\n\nRegular hours: Sunday–Thursday 8:00 am–7:00 pm; Friday–Saturday 7:00 am–11:00 pm Mountain Time.`;
  for (const { recipient } of rows) {
    const claimed = db.prepare("UPDATE deliveries SET status='sending' WHERE notice_id=? AND channel=? AND recipient=? AND status='pending'")
      .run(notice.id, channel, recipient);
    if (!claimed.changes) continue;
    try {
      if (channel === 'facebook') {
        await publishFacebook(facebook, message, fetcher);
      } else {
        const subscriber = db.prepare('SELECT email,confirmed FROM subscribers WHERE id=?').get(recipient);
        if (!subscriber?.confirmed) {
          db.prepare("UPDATE deliveries SET status='skipped' WHERE notice_id=? AND channel=? AND recipient=? AND status='sending'")
            .run(notice.id, channel, recipient);
          continue;
        }
        const link = `${config.origin}/subscription.html#unsubscribe=${unsubscribeToken(recipient, config.secret)}`;
        await mailer.sendMail({
          from: config.from, to: subscriber.email, subject: `Virtual Funfair update: ${notice.title}`,
          text: `${message}\n\n${config.origin}/\n\nUnsubscribe: ${link}\n\n${config.postalAddress}`,
          headers: { 'List-Unsubscribe': `<${link}>` }
        });
      }
      db.prepare("UPDATE deliveries SET status='sent' WHERE notice_id=? AND channel=? AND recipient=? AND status='sending'")
        .run(notice.id, channel, recipient);
    } catch (error) {
      const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,30}$/.test(error.code) ? error.code : 'UNKNOWN';
      console.error(`Publication ${channel} recipient ${recipient} has an uncertain result (${code}).`);
      db.prepare("UPDATE deliveries SET status='uncertain' WHERE notice_id=? AND channel=? AND recipient=? AND status='sending'")
        .run(notice.id, channel, recipient);
    }
  }
  return db.prepare('SELECT recipient,status FROM deliveries WHERE notice_id=? AND channel=? ORDER BY recipient').all(notice.id, channel);
}

export function resolveDelivery(db, noticeId, channel, recipient, resolution) {
  if (!['email', 'facebook'].includes(channel) || !Number.isSafeInteger(recipient) ||
      (channel === 'facebook' ? recipient !== 0 : recipient < 1) || !['sent', 'retry'].includes(resolution)) {
    throw new Error('Invalid delivery resolution.');
  }
  const status = resolution === 'retry' ? 'pending' : 'sent';
  const result = db.prepare("UPDATE deliveries SET status=? WHERE notice_id=? AND channel=? AND recipient=? AND status IN ('sending','uncertain')")
    .run(status, noticeId, channel, recipient);
  if (!result.changes) throw new Error('No unresolved delivery matched.');
}
