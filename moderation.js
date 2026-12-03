import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

export function openModeration(dataDir = process.env.DATA_DIR || './data') {
  const db = new DatabaseSync(path.join(dataDir, 'funfair.sqlite'));
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS moderation_actions (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL CHECK(kind IN ('warning','suspension','ban')),
      reason TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER, lifted INTEGER
    );
    CREATE TABLE IF NOT EXISTS moderation_reports (
      id INTEGER PRIMARY KEY, reporter_id INTEGER REFERENCES users(id),
      subject_id INTEGER REFERENCES users(id), subject_name TEXT, description TEXT NOT NULL,
      created INTEGER NOT NULL, reviewed INTEGER
    );`);
  const q = sql => db.prepare(sql);
  return {
    action(userId, kind, reason, expires = null) {
      if (!Number.isSafeInteger(userId) || userId < 1 || !['warning', 'suspension', 'ban'].includes(kind) ||
          typeof reason !== 'string' || !reason.trim() || reason.length > 500 ||
          (kind === 'suspension' ? !Number.isSafeInteger(expires) || expires <= Date.now() : expires !== null)) throw new Error('Invalid moderation action');
      return q('INSERT INTO moderation_actions (user_id,kind,reason,created,expires) VALUES (?,?,?,?,?)')
        .run(userId, kind, reason.trim(), Date.now(), expires).lastInsertRowid;
    },
    restriction(userId, now = Date.now()) {
      return q("SELECT id,kind,expires FROM moderation_actions WHERE user_id=? AND kind IN ('suspension','ban') AND lifted IS NULL AND (expires IS NULL OR expires>?) ORDER BY CASE kind WHEN 'ban' THEN 0 ELSE 1 END, id DESC LIMIT 1").get(userId, now);
    },
    latestWarning(userId) {
      return q("SELECT id,reason FROM moderation_actions WHERE user_id=? AND kind='warning' ORDER BY id DESC LIMIT 1").get(userId);
    },
    lift(id) {
      const result = q("UPDATE moderation_actions SET lifted=? WHERE id=? AND kind IN ('ban','suspension') AND lifted IS NULL").run(Date.now(), id);
      if (!result.changes) throw new Error('Active restriction not found');
    },
    report(reporterId, subject, description) {
      return q('INSERT INTO moderation_reports (reporter_id,subject_id,subject_name,description,created) VALUES (?,?,?,?,?)')
        .run(reporterId, subject?.userId || null, subject?.name || null, description, Date.now()).lastInsertRowid;
    },
    reports() { return q('SELECT * FROM moderation_reports WHERE reviewed IS NULL ORDER BY id').all(); },
    review(id) {
      if (!q('UPDATE moderation_reports SET reviewed=? WHERE id=? AND reviewed IS NULL').run(Date.now(), id).changes) throw new Error('Unreviewed report not found');
    },
    actions(userId) { return q('SELECT * FROM moderation_actions WHERE user_id=? ORDER BY id DESC').all(userId); },
    close() { db.close(); }
  };
}
