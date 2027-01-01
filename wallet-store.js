// Armband and account wallets over the token/ticket ledgers, shared by the server and wallet-admin.js.
// Everything spent in the park comes from the armband. The account balance is whatever was moved
// or deposited there; the armband holds the rest of the ledger total.
export const CURRENCIES = ['tokens', 'tickets'];
export const WALLETS = ['armband', 'account'];
export const ALERT_METHODS = ['visual', 'auditory', 'both'];
const MAX_THRESHOLD = 100000;
const REQUEST_ID = /^[A-Za-z0-9-]{16,64}$/;

const isThreshold = value => Number.isSafeInteger(value) && value >= 0 && value <= MAX_THRESHOLD;
const positive = value => Number.isSafeInteger(value) && value > 0;

export function createWalletStore(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wallet_transfers (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), currency TEXT NOT NULL CHECK(currency IN ('tokens','tickets')), amount INTEGER NOT NULL CHECK(amount > 0), source TEXT NOT NULL CHECK(source IN ('deposit','armband','account')), dest TEXT NOT NULL CHECK(dest IN ('armband','account')), request_id TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(user_id, request_id));
    CREATE TABLE IF NOT EXISTS wallet_audit (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), event TEXT NOT NULL, outcome TEXT NOT NULL, detail TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS wallet_prefs (user_id INTEGER PRIMARY KEY REFERENCES users(id), tokens_low INTEGER, tickets_low INTEGER, method TEXT NOT NULL, enabled INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS notification_policy (id INTEGER PRIMARY KEY CHECK(id = 1), tokens_low INTEGER NOT NULL, tickets_low INTEGER NOT NULL, enabled INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS charge_disputes (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), receipt TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('open','resolved','rejected')), response TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, updated INTEGER NOT NULL);
    INSERT OR IGNORE INTO notification_policy VALUES (1, 50, 15, 1);`);
  const q = sql => db.prepare(sql);

  const transaction = action => {
    db.exec('BEGIN IMMEDIATE');
    try { const result = action(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  };
  const total = (userId, currency) => {
    const ledger = currency === 'tokens' ? ['token_ledger', 'tokens'] : ['ticket_ledger', 'tickets'];
    return q(`SELECT COALESCE((SELECT SUM(${ledger[1]}) FROM ${ledger[0]} WHERE user_id=?),0)
      + COALESCE((SELECT SUM(amount) FROM wallet_credits WHERE user_id=? AND currency=?),0)
      - COALESCE((SELECT SUM(amount) FROM wallet_debits WHERE user_id=? AND currency=?),0) AS total`)
      .get(userId, userId, currency, userId, currency).total;
  };
  const accountBalance = (userId, currency) => q(`SELECT
      COALESCE(SUM(CASE WHEN dest='account' THEN amount ELSE 0 END),0)
      - COALESCE(SUM(CASE WHEN source='account' THEN amount ELSE 0 END),0) AS total
      FROM wallet_transfers WHERE user_id=? AND currency=?`).get(userId, currency).total;
  const armbandBalance = (userId, currency) => total(userId, currency) - accountBalance(userId, currency);
  const balances = userId => ({
    armband: { tokens: armbandBalance(userId, 'tokens'), tickets: armbandBalance(userId, 'tickets') },
    account: { tokens: accountBalance(userId, 'tokens'), tickets: accountBalance(userId, 'tickets') }
  });
  const audit = (userId, event, outcome, detail) =>
    q('INSERT INTO wallet_audit (user_id,event,outcome,detail,created) VALUES (?,?,?,?,?)')
      .run(userId, event, outcome, String(detail).slice(0, 300), Date.now());
  // Routes a new ledger credit to the account wallet. Call inside the crediting transaction.
  const deposit = (userId, currency, amount, reference) =>
    q("INSERT INTO wallet_transfers (user_id,currency,amount,source,dest,request_id,created) VALUES (?,?,?,'deposit','account',?,?)")
      .run(userId, currency, amount, reference, Date.now());

  function transfer(userId, { currency, amount, from, to, requestId } = {}) {
    const fail = (error, status = 400) => {
      audit(userId, 'transfer', 'failed', `${amount} ${currency} ${from}>${to}: ${error}`);
      return { status, error };
    };
    if (!CURRENCIES.includes(currency) || !WALLETS.includes(from) || !WALLETS.includes(to) || from === to ||
        !positive(amount) || typeof requestId !== 'string' || !REQUEST_ID.test(requestId)) {
      return fail('Choose tokens or tickets, two different wallets and a whole amount.');
    }
    return transaction(() => {
      const previous = q('SELECT id,currency,amount,source,dest FROM wallet_transfers WHERE user_id=? AND request_id=?').get(userId, requestId);
      if (previous) {
        const same = previous.currency === currency && previous.amount === amount && previous.source === from && previous.dest === to;
        return same ? { status: 200, receipt: `TR-${previous.id}`, replayed: true } : fail('That transfer request was already used.', 409);
      }
      const available = from === 'armband' ? armbandBalance(userId, currency) : accountBalance(userId, currency);
      if (available < amount) return fail(`Not enough ${currency} in your ${from} wallet.`);
      const id = Number(q('INSERT INTO wallet_transfers (user_id,currency,amount,source,dest,request_id,created) VALUES (?,?,?,?,?,?,?)')
        .run(userId, currency, amount, from, to, requestId, Date.now()).lastInsertRowid);
      audit(userId, 'transfer', 'completed', `TR-${id}: ${amount} ${currency} ${from}>${to}`);
      return { status: 200, receipt: `TR-${id}` };
    });
  }

  const historySql = `SELECT receipt, operation, subject, currency, amount, created, paidCents, paidCurrency FROM (
      SELECT 'D-' || w.id AS receipt, COALESCE(d.operation, 'previous debit') AS operation, COALESCE(d.subject, '') AS subject, w.currency, w.amount, w.created, NULL AS paidCents, NULL AS paidCurrency
      FROM wallet_debits w LEFT JOIN wallet_debit_details d ON d.debit_id=w.id WHERE w.user_id=?
      UNION ALL SELECT 'TK-' || t.id, 'checkout', COALESCE(p.sku, 'tokens_200_usd_500'), 'tokens', t.tokens, t.created, r.paid_cents, r.currency
      FROM token_ledger t LEFT JOIN checkout_products p ON p.session_id=t.session_id LEFT JOIN checkout_receipts r ON r.session_id=t.session_id WHERE t.user_id=?
      UNION ALL SELECT 'TI-' || t.id, 'checkout', p.sku, 'tickets', t.tickets, t.created, r.paid_cents, r.currency
      FROM ticket_ledger t JOIN checkout_products p ON p.session_id=t.session_id LEFT JOIN checkout_receipts r ON r.session_id=t.session_id WHERE t.user_id=?
      UNION ALL SELECT 'TR-' || id, 'transfer', source || ' to ' || dest, currency, amount, created, NULL, NULL
      FROM wallet_transfers WHERE user_id=? AND source<>'deposit'
    )`;
  const history = userId => q(`${historySql} ORDER BY created DESC, receipt DESC LIMIT 50`).all(userId, userId, userId, userId);

  const policy = () => {
    const row = q('SELECT tokens_low, tickets_low, enabled FROM notification_policy WHERE id=1').get();
    return { tokensLow: row.tokens_low, ticketsLow: row.tickets_low, enabled: !!row.enabled };
  };
  function setPolicy({ tokensLow, ticketsLow, enabled }) {
    if (!isThreshold(tokensLow) || !isThreshold(ticketsLow) || typeof enabled !== 'boolean') throw new RangeError('Invalid notification policy.');
    q('UPDATE notification_policy SET tokens_low=?, tickets_low=?, enabled=? WHERE id=1').run(tokensLow, ticketsLow, enabled ? 1 : 0);
  }
  const preferences = userId => {
    const row = q('SELECT tokens_low, tickets_low, method, enabled FROM wallet_prefs WHERE user_id=?').get(userId);
    const defaults = policy();
    return {
      tokensLow: row?.tokens_low ?? defaults.tokensLow,
      ticketsLow: row?.tickets_low ?? defaults.ticketsLow,
      method: row?.method ?? 'both',
      enabled: row ? !!row.enabled : true
    };
  };
  function setPreferences(userId, { tokensLow, ticketsLow, method, enabled } = {}) {
    if (!isThreshold(tokensLow) || !isThreshold(ticketsLow) || !ALERT_METHODS.includes(method) || typeof enabled !== 'boolean') return false;
    q(`INSERT INTO wallet_prefs VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
      tokens_low=excluded.tokens_low, tickets_low=excluded.tickets_low, method=excluded.method, enabled=excluded.enabled`)
      .run(userId, tokensLow, ticketsLow, method, enabled ? 1 : 0);
    return true;
  }
  function alerts(userId) {
    const prefs = preferences(userId);
    const on = prefs.enabled && policy().enabled;
    const low = on ? CURRENCIES.filter(currency => armbandBalance(userId, currency) < prefs[`${currency}Low`]) : [];
    return { ...prefs, active: on, low };
  }

  const disputes = userId => q('SELECT id,receipt,message,status,response,created,updated FROM charge_disputes WHERE user_id=? ORDER BY id DESC LIMIT 20').all(userId);
  function openDispute(userId, receipt, message) {
    const text = typeof message === 'string' ? message.trim() : '';
    if (!text || text.length > 500) return { status: 400, error: 'Describe the problem in 1–500 characters.' };
    return transaction(() => {
      const known = typeof receipt === 'string' && q(`${historySql} WHERE receipt=?`).get(userId, userId, userId, userId, receipt);
      if (!known) return { status: 404, error: 'Choose a receipt from your transaction history.' };
      if (q("SELECT 1 FROM charge_disputes WHERE user_id=? AND receipt=? AND status='open'").get(userId, receipt)) {
        return { status: 409, error: 'That receipt already has an open query.' };
      }
      const now = Date.now();
      const id = Number(q("INSERT INTO charge_disputes (user_id,receipt,message,status,created,updated) VALUES (?,?,?,'open',?,?)")
        .run(userId, receipt, text, now, now).lastInsertRowid);
      audit(userId, 'dispute', 'opened', `#${id} for ${receipt}`);
      return { status: 200, id };
    });
  }
  // Operator decision; an optional refund is credited to the visitor's account wallet.
  function resolveDispute(id, status, response, refund) {
    if (!['resolved', 'rejected'].includes(status)) throw new RangeError('Status must be resolved or rejected.');
    if (refund && (status !== 'resolved' || !CURRENCIES.includes(refund.currency) || !positive(refund.amount))) throw new RangeError('Invalid refund.');
    return transaction(() => {
      const dispute = q("SELECT user_id FROM charge_disputes WHERE id=? AND status='open'").get(id);
      if (!dispute) throw new Error('No open dispute with that number.');
      const now = Date.now();
      q('UPDATE charge_disputes SET status=?, response=?, updated=? WHERE id=?').run(status, String(response).slice(0, 500), now, id);
      if (refund) {
        const key = `refund:${id}`;
        q('INSERT INTO wallet_credits (user_id,currency,amount,grant_key,created) VALUES (?,?,?,?,?)').run(dispute.user_id, refund.currency, refund.amount, key, now);
        deposit(dispute.user_id, refund.currency, refund.amount, key);
      }
      audit(dispute.user_id, 'dispute', status, `#${id}${refund ? ` refunded ${refund.amount} ${refund.currency}` : ''}`);
      return dispute.user_id;
    });
  }

  return {
    total, balances, armbandBalance, deposit, audit, transfer, history,
    policy, setPolicy, preferences, setPreferences, alerts,
    disputes, openDispute, resolveDispute,
    openDisputes: () => q("SELECT * FROM charge_disputes WHERE status='open' ORDER BY id").all(),
    auditLog: userId => q('SELECT event,outcome,detail,created FROM wallet_audit WHERE user_id=? ORDER BY id DESC LIMIT 200').all(userId)
  };
}
