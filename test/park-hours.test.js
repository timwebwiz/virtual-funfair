import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { currentParkNotices, formatParkNotice, localClockMinutes, PARK_NOTICES, parkHours, validateParkNotice } from '../public/park-hours.js';

test('Mountain Time hours follow weekdays, boundaries and daylight saving', () => {
  for (const [instant, open] of [
    ['2026-12-06T14:59:59Z', false], ['2026-12-06T15:00:00Z', true],
    ['2026-12-07T01:59:59Z', true], ['2026-12-07T02:00:00Z', false],
    ['2026-12-03T15:00:00Z', true], ['2026-12-04T02:00:00Z', false],
    ['2026-12-05T13:59:59Z', false], ['2026-12-05T14:00:00Z', true],
    ['2026-12-06T05:59:59Z', true], ['2026-12-06T06:00:00Z', false],
    ['2026-07-03T12:59:59Z', false], ['2026-07-03T13:00:00Z', true],
    ['2026-07-04T04:59:59Z', true], ['2026-07-04T05:00:00Z', false],
    ['2026-03-08T13:59:59Z', false], ['2026-03-08T14:00:00Z', true],
    ['2026-11-01T14:59:59Z', false], ['2026-11-01T15:00:00Z', true]
  ]) {
    assert.equal(parkHours(new Date(instant)).open, open, instant);
  }
});

test('local sky clock uses device time, independent of Mountain park hours', () => {
  const instant = '2026-12-04T14:00:00Z';
  const script = `import { localClockMinutes, parkHours } from './public/park-hours.js';
    const date = new Date('${instant}');
    console.log(JSON.stringify([localClockMinutes(date), parkHours(date).open]));`;
  const run = TZ => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: new URL('..', import.meta.url), env: { ...process.env, TZ }, encoding: 'utf8'
  }));
  assert.deepEqual(run('America/Los_Angeles'), [360, true]);
  assert.deepEqual(run('Asia/Tokyo'), [1380, true]);
  assert.equal(localClockMinutes(new Date(2026, 0, 1, 13, 30, 30)), 810.5);
});

test('dated closure overrides regular hours and notices expire at their end', () => {
  const notices = [
    { id: 'maintenance', type: 'closure', title: 'Maintenance', description: 'Entrance closed.', start: '2026-07-03T10:00:00-06:00', end: '2026-07-03T12:00:00-06:00' },
    { id: 'summer-show', type: 'event', title: 'Summer show', description: 'At the stage.', start: '2026-07-03T13:00:00-06:00', end: '2026-07-03T14:00:00-06:00' }
  ];
  notices.forEach(validateParkNotice);
  assert.throws(() => validateParkNotice({ ...notices[0], start: '2026-07-03T10:00' }), /Invalid park notice/);
  assert.throws(() => validateParkNotice({ ...notices[0], end: notices[0].start }), /Invalid park notice/);
  assert.equal(parkHours(new Date('2026-07-03T15:59:59Z'), notices).open, true);
  const during = parkHours(new Date('2026-07-03T16:00:00Z'), notices);
  assert.equal(during.open, false);
  assert.equal(during.closure.title, 'Maintenance');
  assert.equal(parkHours(new Date('2026-07-03T18:00:00Z'), notices).open, true);
  assert.deepEqual(currentParkNotices(new Date('2026-07-03T18:00:00Z'), notices), [notices[1]]);
  assert.match(formatParkNotice(notices[1]), /Event: Summer show.*1:00 PM.*2:00 PM.*Mountain Time/);
});

test('welcome and armband information update together with published notices', async () => {
  const previousDocument = globalThis.document;
  const previousInterval = globalThis.setInterval;
  const statuses = [{}, {}], noticeElements = [{}, {}];
  for (const element of noticeElements) {
    element.replaceChildren = () => { element.children = []; element.textContent = ''; };
    element.appendChild = item => element.children.push(item);
  }
  let refresh, visibility;
  globalThis.document = {
    hidden: false,
    querySelectorAll: selector => selector === '[data-park-hours-status]' ? statuses : noticeElements,
    createElement: () => ({}),
    addEventListener: (name, callback) => { if (name === 'visibilitychange') visibility = callback; }
  };
  globalThis.setInterval = callback => { refresh = callback; };
  try {
    await import('../public/park-hours-ui.js');
    assert.match(statuses[0].textContent, /Mountain Time/);
    assert.equal(statuses[0].textContent, statuses[1].textContent);
    assert.match(noticeElements[0].textContent, /No special event or closure notices/);
    PARK_NOTICES.push({
      id: 'temporary-closure', type: 'closure', title: 'Temporary closure', description: 'Please return later.',
      start: '2000-01-01T00:00:00Z', end: '2100-01-01T00:00:00Z'
    });
    refresh();
    assert.match(statuses[0].textContent, /temporary closure/i);
    assert.match(noticeElements[1].children[0].textContent, /Closure: Temporary closure/);
    PARK_NOTICES.pop();
    visibility();
    assert.match(noticeElements[0].textContent, /No special event or closure notices/);
  } finally {
    PARK_NOTICES.length = 0;
    globalThis.setInterval = previousInterval;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
