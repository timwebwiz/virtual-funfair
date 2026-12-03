import { openModeration } from './moderation.js';

const [command, ...args] = process.argv.slice(2);
const integer = value => {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) throw new Error('Expected a positive integer');
  return number;
};
let store;
try {
  store = openModeration();
  if (command === 'reports' && args.length === 0) console.log(JSON.stringify(store.reports(), null, 2));
  else if (command === 'review' && args.length === 1) store.review(integer(args[0]));
  else if (command === 'history' && args.length === 1) console.log(JSON.stringify(store.actions(integer(args[0])), null, 2));
  else if (command === 'lift' && args.length === 1) store.lift(integer(args[0]));
  else if (['warning', 'ban'].includes(command) && args.length === 2) console.log(`Action ${store.action(integer(args[0]), command, args[1])} recorded.`);
  else if (command === 'suspension' && args.length === 3) {
    const expires = Date.now() + integer(args[1]) * 60 * 60 * 1000;
    console.log(`Action ${store.action(integer(args[0]), command, args[2], expires)} recorded.`);
  } else throw new Error('Usage: node moderate.js reports | review REPORT_ID | history ACCOUNT_ID | warning ACCOUNT_ID "reason" | suspension ACCOUNT_ID HOURS "reason" | ban ACCOUNT_ID "reason" | lift ACTION_ID');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  store?.close();
}
