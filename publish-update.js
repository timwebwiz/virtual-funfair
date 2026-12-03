import { PARK_NOTICES } from './public/park-hours.js';
import { notificationConfig, openNotificationStore, smtpTransport } from './newsletters.js';
import { facebookConfig, publishNotice, resolveDelivery } from './notification-publisher.js';

const [action, noticeId, channel, recipient, resolution] = process.argv.slice(2);
const usage = 'Usage: npm run publish-update -- publish <notice-id> <email|facebook> | resolve <notice-id> <email|facebook> <recipient-id> <sent|retry>';
let db, transport;
try {
  if (!['publish', 'resolve'].includes(action) || !noticeId || !['email', 'facebook'].includes(channel)) throw new Error(usage);
  db = openNotificationStore();
  if (action === 'resolve') {
    if (!/^\d+$/.test(recipient || '')) throw new Error(usage);
    resolveDelivery(db, noticeId, channel, Number(recipient), resolution);
    console.log('Delivery resolved.');
  } else {
    const notice = PARK_NOTICES.find(item => item.id === noticeId);
    if (!notice) throw new Error('Notice ID not found in PARK_NOTICES.');
    const config = channel === 'email' ? notificationConfig() : null;
    transport = config ? smtpTransport(config) : null;
    const facebook = channel === 'facebook' ? facebookConfig() : null;
    const results = await publishNotice({ db, notice, channel, config, mailer: transport, facebook });
    for (const result of results) console.log(`${channel} recipient ${result.recipient}: ${result.status}`);
    if (results.some(result => ['uncertain', 'sending', 'pending'].includes(result.status))) process.exitCode = 1;
    if (!results.length) console.log('No confirmed subscribers at publication time.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  transport?.close();
  db?.close();
}
