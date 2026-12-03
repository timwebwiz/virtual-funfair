export const PARK_TIME_ZONE = 'America/Denver';

// Add dated notices here when events or temporary closures are confirmed.
// Times must include an offset or Z; start is inclusive and end is exclusive.
export const PARK_NOTICES = [];

export function validateParkNotice(notice) {
  const dateWithZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;
  if (!notice || typeof notice.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(notice.id) ||
      !['event', 'closure', 'update'].includes(notice.type) ||
      typeof notice.title !== 'string' || !notice.title.trim() || notice.title.length > 150 || /[\r\n]/.test(notice.title) ||
      typeof notice.description !== 'string' || !notice.description.trim() || notice.description.length > 2000 ||
      typeof notice.start !== 'string' || !dateWithZone.test(notice.start) ||
      typeof notice.end !== 'string' || !dateWithZone.test(notice.end) ||
      !Number.isFinite(Date.parse(notice.start)) || !Number.isFinite(Date.parse(notice.end)) ||
      Date.parse(notice.start) >= Date.parse(notice.end)) {
    throw new TypeError('Invalid park notice: provide an id, type, title, description and ordered ISO dates with time zones.');
  }
}
PARK_NOTICES.forEach(validateParkNotice);
if (new Set(PARK_NOTICES.map(notice => notice.id)).size !== PARK_NOTICES.length) throw new Error('Park notice IDs must be unique.');

const mountainClock = new Intl.DateTimeFormat('en-US', {
  timeZone: PARK_TIME_ZONE,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});
const mountainDate = new Intl.DateTimeFormat('en-US', {
  timeZone: PARK_TIME_ZONE,
  dateStyle: 'medium',
  timeStyle: 'short'
});

export function localClockMinutes(date = new Date()) {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60 + date.getMilliseconds() / 60000;
}

export function parkHours(date = new Date(), notices = PARK_NOTICES) {
  const parts = Object.fromEntries(mountainClock.formatToParts(date).map(part => [part.type, part.value]));
  const weekend = parts.weekday === 'Fri' || parts.weekday === 'Sat';
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  const opening = weekend ? 7 * 60 : 8 * 60;
  const closing = weekend ? 23 * 60 : 19 * 60;
  const activeClosure = notices.find(notice => notice.type === 'closure' &&
    date.getTime() >= Date.parse(notice.start) && date.getTime() < Date.parse(notice.end));
  return {
    open: minutes >= opening && minutes < closing && !activeClosure,
    weekday: parts.weekday,
    hours: weekend ? '7:00 am–11:00 pm' : '8:00 am–7:00 pm',
    closure: activeClosure || null
  };
}

export function currentParkNotices(date = new Date(), notices = PARK_NOTICES) {
  return notices.filter(notice => date.getTime() < Date.parse(notice.end));
}

export function formatParkNotice(notice) {
  const type = { closure: 'Closure', event: 'Event', update: 'Update' }[notice.type];
  return `${type}: ${notice.title} · ${mountainDate.format(new Date(notice.start))}–${mountainDate.format(new Date(notice.end))} Mountain Time. ${notice.description}`;
}
