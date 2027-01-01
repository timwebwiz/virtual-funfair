// Operator tool for wallet alerts, audit trails and charge disputes. Uses the server's DATA_DIR.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { createWalletStore } from './wallet-store.js';

const USAGE = `Usage:
  node wallet-admin.js policy
  node wallet-admin.js set-policy <tokensLow> <ticketsLow> <on|off>
  node wallet-admin.js disputes
  node wallet-admin.js resolve <id> <resolved|rejected> <response> [tokens|tickets <amount>]
  node wallet-admin.js history <userId>
  node wallet-admin.js audit <userId>`;

const [command, ...args] = process.argv.slice(2);
const print = value => console.log(JSON.stringify(value, null, 2));
const integer = value => {
  const number = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number)) throw new Error('Expected a whole number.');
  return number;
};
let db;
try {
  const file = path.join(process.env.DATA_DIR || './data', 'funfair.sqlite');
  if (!fs.existsSync(file)) throw new Error(`No park database at ${file}. Start the server with accounts enabled first.`);
  db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
  const store = createWalletStore(db);
  if (command === 'policy' && !args.length) print(store.policy());
  else if (command === 'set-policy' && args.length === 3 && ['on', 'off'].includes(args[2])) {
    store.setPolicy({ tokensLow: integer(args[0]), ticketsLow: integer(args[1]), enabled: args[2] === 'on' });
    print(store.policy());
  } else if (command === 'disputes' && !args.length) print(store.openDisputes());
  else if (command === 'resolve' && [3, 5].includes(args.length)) {
    const refund = args.length === 5 ? { currency: args[3], amount: integer(args[4]) } : undefined;
    store.resolveDispute(integer(args[0]), args[1], args[2], refund);
    console.log(`Dispute ${args[0]} ${args[1]}.`);
  } else if (command === 'history' && args.length === 1) print(store.history(integer(args[0])));
  else if (command === 'audit' && args.length === 1) print(store.auditLog(integer(args[0])));
  else {
    console.error(USAGE);
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  db?.close();
}
