import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import WebSocket from 'ws';
import { LADDER, MEGASAURUS, PREHISTORIC_PARADE, RIDES } from '../public/activities.js';

function nextMessage(socket, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('message', onMessage); reject(new Error(`Timed out waiting for server message: ${predicate}`)); }, timeoutMs);
    const onMessage = data => {
      const message = JSON.parse(data);
      if (!predicate(message)) return;
      clearTimeout(timer); socket.off('message', onMessage); resolve(message);
    };
    socket.on('message', onMessage);
  });
}

test('rides require proximity, synchronize rider position, and eject on emergency', async t => {
  const listener = createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const dir = await mkdtemp(path.join(os.tmpdir(), 'funfair-rides-'));
  const origin = 'http://localhost:3000', base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port), PUBLIC_ORIGIN: origin, DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { if (server.exitCode === null) { server.kill(); await once(server, 'exit'); } await rm(dir, { recursive: true, force: true }); });
  const [output] = await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(([code]) => { throw new Error(`Server exited before starting: ${code}`); }),
    new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('Server did not start')), 5000); timer.unref(); })
  ]);
  assert.match(String(output), /Virtual Funfair/);
  async function register(email) {
    const response = await fetch(`${base}/api/register`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'long password' }) });
    assert.equal(response.status, 200);
    return response.headers.get('set-cookie').split(';')[0];
  }
  async function activate(cookie, email) {
    const response = await fetch(`${base}/api/passes/travel`, { method: 'POST', headers: { origin, cookie, 'content-type': 'application/json' }, body: JSON.stringify({ email, area: 'midway' }) });
    assert.equal(response.status, 200);
  }
  const alice = 'rider@example.com', bob = 'observer@example.com';
  const [aliceCookie, bobCookie] = await Promise.all([register(alice), register(bob)]);
  const a = new WebSocket(`ws://127.0.0.1:${port}`, { headers: { origin, cookie: aliceCookie } });
  const b = new WebSocket(`ws://127.0.0.1:${port}`, { headers: { origin, cookie: bobCookie } });
  const guest = new WebSocket(`ws://127.0.0.1:${port}`, { headers: { origin } });
  t.after(() => { a.terminate(); b.terminate(); guest.terminate(); });
  await Promise.all([once(a, 'open'), once(b, 'open'), once(guest, 'open')]);
  const welcome = nextMessage(a, m => m.t === 'welcome');
  a.send(JSON.stringify({ t: 'join', name: 'Rider' }));
  const id = (await welcome).id;
  const blockedArea = nextMessage(a, m => m.t === 'area-block');
  a.send(JSON.stringify({ t: 'move', x: 0, z: 45, ry: 0 }));
  assert.match((await blockedArea).text, /day pass/i);
  await activate(aliceCookie, alice);
  const riderArea = nextMessage(a, m => m.t === 'area' && m.area === 'midway');
  a.send(JSON.stringify({ t: 'area', area: 'midway' }));
  await riderArea;
  const observerWelcome = nextMessage(b, m => m.t === 'welcome');
  b.send(JSON.stringify({ t: 'join', name: 'Observer' }));
  const joined = await observerWelcome;
  assert.ok(joined.players.some(p => p.id === id));
  assert.ok(joined.players.every(p => !('ws' in p)));
  assert.ok(joined.players.every(p => !('userId' in p) && !('guestPasses' in p)));
  assert.ok(joined.players.every(p => !('guestTickets' in p)));
  await activate(bobCookie, bob);
  const observerArea = nextMessage(b, m => m.t === 'area' && m.area === 'midway');
  b.send(JSON.stringify({ t: 'area', area: 'midway' }));
  await observerArea;
  const guestWelcome = nextMessage(guest, m => m.t === 'welcome');
  guest.send(JSON.stringify({ t: 'join', name: 'Guest' }));
  await guestWelcome;
  const guestArea = nextMessage(guest, m => m.t === 'area' && m.area === 'midway');
  guest.send(JSON.stringify({ t: 'area', area: 'midway' })); await guestArea;
  guest.send(JSON.stringify({ t: 'move', x: RIDES.wheel.x, z: RIDES.wheel.z }));
  const guestDenied = nextMessage(guest, m => m.t === 'note');
  guest.send(JSON.stringify({ t: 'ride', ride: 'wheel' }));
  assert.match((await guestDenied).text, /sign in/i);
  const shake = nextMessage(b, m => m.t === 'emote' && m.id === id);
  a.send(JSON.stringify({ t: 'emote', e: 'shakeHead' }));
  assert.equal((await shake).e, 'shakeHead');
  const fist = nextMessage(b, m => m.t === 'emote' && m.id === id);
  a.send(JSON.stringify({ t: 'emote', e: 'fist' }));
  assert.equal((await fist).e, 'fist');
  for (const gesture of ['beckon', 'clap']) {
    const relay = nextMessage(b, m => m.t === 'emote' && m.id === id);
    a.send(JSON.stringify({ t: 'emote', e: gesture }));
    assert.equal((await relay).e, gesture);
  }
  const avatarUpdate = nextMessage(b, m => m.t === 'avatar' && m.id === id);
  a.send(JSON.stringify({ t: 'avatar', avatar: { idleGesture: 'fist' } }));
  assert.equal((await avatarUpdate).avatar.idleGesture, 'fist');
  const facialUpdate = nextMessage(b, m => m.t === 'avatar' && m.id === id);
  a.send(JSON.stringify({ t: 'avatar', avatar: { skullShape: 'wide', chinShape: 'square', nose: 'upturned', headSize: 1.1, chinSize: 1.3, eyeSize: 0.7, noseSize: 1.2, earShape: 'pointed', earSize: 1.2, eyelidOpenness: 0.5 } }));
  const face = (await facialUpdate).avatar;
  assert.deepEqual([face.skullShape, face.chinShape, face.nose, face.headSize, face.chinSize, face.eyeSize, face.noseSize, face.earShape, face.earSize, face.eyelidOpenness], ['wide', 'square', 'upturned', 1.1, 1.3, 0.7, 1.2, 'pointed', 1.2, 0.5]);
  const closedEyes = nextMessage(b, m => m.t === 'avatar' && m.id === id);
  a.send(JSON.stringify({ t: 'avatar', avatar: { eyelidOpenness: 0 } }));
  assert.equal((await closedEyes).avatar.eyelidOpenness, 0);
  const hairUpdate = nextMessage(b, m => m.t === 'avatar' && m.id === id);
  a.send(JSON.stringify({ t: 'avatar', avatar: { hair: '#123456', beardStyle: 'goatee', beardLength: 'long', mustacheStyle: 'handlebar', mustacheLength: 'medium', sideburnStyle: 'tapered', sideburnLength: 'long' } }));
  const facialHair = (await hairUpdate).avatar;
  assert.deepEqual([facialHair.hair, facialHair.beardStyle, facialHair.beardLength, facialHair.mustacheStyle, facialHair.mustacheLength, facialHair.sideburnStyle, facialHair.sideburnLength], ['#123456', 'goatee', 'long', 'handlebar', 'medium', 'tapered', 'long']);
  const invalidHairUpdate = nextMessage(b, m => m.t === 'avatar' && m.id === id);
  a.send(JSON.stringify({ t: 'avatar', avatar: { beardStyle: 'bad', beardLength: 'bad', mustacheStyle: 'bad', mustacheLength: 'bad', sideburnStyle: 'bad', sideburnLength: 'bad' } }));
  const invalidHair = (await invalidHairUpdate).avatar;
  assert.deepEqual([invalidHair.beardStyle, invalidHair.beardLength, invalidHair.mustacheStyle, invalidHair.mustacheLength, invalidHair.sideburnStyle, invalidHair.sideburnLength], ['none', 'short', 'none', 'short', 'none', 'short']);
  const invalidFace = nextMessage(b, m => m.t === 'avatar' && m.id === id);
  a.send(JSON.stringify({ t: 'avatar', avatar: { skullShape: 'bad', chinShape: 'bad', nose: 'bad', chinSize: 10, eyeSize: -5, noseSize: 'bad', earShape: 'bad', earSize: 10, eyelidOpenness: 2 } }));
  const sanitized = (await invalidFace).avatar;
  assert.deepEqual([sanitized.skullShape, sanitized.chinShape, sanitized.nose, sanitized.chinSize, sanitized.eyeSize, sanitized.noseSize, sanitized.earShape, sanitized.earSize, sanitized.eyelidOpenness], ['round', 'round', 'none', 1.3, 0.7, 1, 'rounded', 1.3, 1]);

  const beachArea = nextMessage(a, m => m.t === 'area' && m.area === 'beachside');
  const beachPass = await fetch(`${base}/api/passes/travel`, { method: 'POST', headers: { origin, cookie: aliceCookie, 'content-type': 'application/json' }, body: JSON.stringify({ email: alice, area: 'beachside' }) });
  assert.equal(beachPass.status, 200);
  a.send(JSON.stringify({ t: 'area', area: 'beachside' }));
  await beachArea;
  const swim = nextMessage(b, m => m.t === 'move' && m.id === id && m.x === 32 && m.z === 30);
  a.send(JSON.stringify({ t: 'move', x: 32, z: 30, s: { activity: 'swim' } }));
  assert.equal((await swim).s.activity, '');
  const climb = nextMessage(b, m => m.t === 'move' && m.id === id && m.x === LADDER.x && m.z === LADDER.z);
  a.send(JSON.stringify({ t: 'move', x: LADDER.x, z: LADDER.z, y: 20, s: { activity: 'climb' } }));
  const climbState = await climb;
  assert.equal(climbState.s.activity, 'climb');
  assert.equal(climbState.y, LADDER.height);
  const invalidClimb = nextMessage(b, m => m.t === 'move' && m.id === id && m.x === 0 && m.z === 8);
  a.send(JSON.stringify({ t: 'move', x: 0, z: 8, y: 1, s: { activity: 'climb', jp: true } }));
  const airborne = await invalidClimb;
  assert.equal(airborne.s.activity, '');
  assert.equal(airborne.s.jp, true);

  const denied = nextMessage(a, m => m.t === 'note');
  a.send(JSON.stringify({ t: 'ride', ride: 'wheel' }));
  assert.match((await denied).text, /approach/i);
  const remoteEmergency = nextMessage(a, m => m.t === 'note');
  a.send(JSON.stringify({ t: 'ride-emergency', ride: 'wheel' }));
  assert.match((await remoteEmergency).text, /call box/i);

  const moved = nextMessage(b, m => m.t === 'move' && m.id === id && m.x === RIDES.wheel.x && m.z === RIDES.wheel.z);
  a.send(JSON.stringify({ t: 'move', x: RIDES.wheel.x, z: RIDES.wheel.z, ry: 0, s: { lk: 0.9 } }));
  assert.equal((await moved).s.lk, 0.9);
  const fenced = nextMessage(b, m => m.t === 'move' && m.id === id);
  a.send(JSON.stringify({ t: 'move', x: MEGASAURUS.x, z: MEGASAURUS.z, ry: 0 }));
  const fenceState = await fenced;
  assert.deepEqual([fenceState.x, fenceState.z], [RIDES.wheel.x, RIDES.wheel.z]);
  const boarded = nextMessage(a, m => m.t === 'ride' && m.ride === 'wheel');
  a.send(JSON.stringify({ t: 'ride', ride: 'wheel' }));
  const firstSeat = await boarded;
  assert.equal(firstSeat.seat, 0);
  assert.equal(firstSeat.ticketCost, 5);
  assert.equal(firstSeat.ticketsRemaining, 245);
  const observerMoved = nextMessage(a, m => m.t === 'move' && m.x === RIDES.wheel.x && m.z === RIDES.wheel.z);
  b.send(JSON.stringify({ t: 'move', x: RIDES.wheel.x, z: RIDES.wheel.z, ry: 0 }));
  await observerMoved;
  const secondSeat = nextMessage(b, m => m.t === 'ride' && m.ride === 'wheel');
  b.send(JSON.stringify({ t: 'ride', ride: 'wheel' }));
  const secondBoarding = await secondSeat;
  assert.equal(secondBoarding.seat, 1);
  assert.equal(secondBoarding.ticketsRemaining, 245);
  const assistance = nextMessage(a, m => m.t === 'note');
  a.send(JSON.stringify({ t: 'ride-assist', ride: 'wheel' }));
  assert.match((await assistance).text, /operator has been notified/i);
  const inRide = nextMessage(b, m => m.t === 'move' && m.id === id && m.s.activity === 'ride');
  const seatX = MEGASAURUS.x + Math.cos(MEGASAURUS.yaw) * MEGASAURUS.radius + Math.sin(MEGASAURUS.yaw) * MEGASAURUS.cabinOffset;
  const seatZ = MEGASAURUS.z - Math.sin(MEGASAURUS.yaw) * MEGASAURUS.radius + Math.cos(MEGASAURUS.yaw) * MEGASAURUS.cabinOffset;
  a.send(JSON.stringify({ t: 'move', x: seatX, y: 21, z: seatZ, ry: 0, s: { activity: 'ride' } }));
  const position = await inRide;
  assert.equal(position.x, seatX);
  assert.equal(position.y, 21);
  assert.equal(position.z, seatZ);

  const checksStart = nextMessage(a, m => m.t === 'npcs' && m.ops?.wheel?.phase === 'checking', 12000);
  await checksStart;
  const dispatched = nextMessage(a, m => m.t === 'npcs' && m.ops?.wheel?.phase === 'running', 12000);
  assert.deepEqual((await dispatched).ops.wheel.lockedSeats, [0, 1]);
  const unableToLeave = nextMessage(b, m => m.t === 'note');
  b.send(JSON.stringify({ t: 'ride', ride: null }));
  assert.match((await unableToLeave).text, /remain seated/i);

  const ejected = nextMessage(a, m => m.t === 'ride' && m.ride === null);
  const stopped = nextMessage(a, m => m.t === 'note');
  a.send(JSON.stringify({ t: 'ride-emergency', ride: 'wheel' }));
  assert.match((await stopped).text, /responders are on the way/i);
  assert.deepEqual(await ejected, { t: 'ride', ride: null, x: RIDES.wheel.x, z: RIDES.wheel.z });

  const beeApproach = nextMessage(a, m => m.t === 'move' && m.x === RIDES.bumblebee.x && m.z === RIDES.bumblebee.z);
  b.send(JSON.stringify({ t: 'move', x: RIDES.bumblebee.x, z: RIDES.bumblebee.z, ry: 0 }));
  await beeApproach;
  const beeBoard = nextMessage(b, m => m.t === 'ride' && m.ride === 'bumblebee');
  b.send(JSON.stringify({ t: 'ride', ride: 'bumblebee' }));
  assert.equal((await beeBoard).seat, 0);
  const beePosition = nextMessage(a, m => m.t === 'move' && m.x === 45.7 && m.z === 0);
  b.send(JSON.stringify({ t: 'move', x: 45.7, y: 3, z: 0, s: { activity: 'ride' } }));
  assert.equal((await beePosition).y, 3);
  const beeLeft = nextMessage(b, m => m.t === 'ride' && m.ride === null);
  b.send(JSON.stringify({ t: 'ride', ride: null }));
  const beeExit = await beeLeft;
  assert.deepEqual([beeExit.x, beeExit.z], [RIDES.bumblebee.x, RIDES.bumblebee.z]);

  const spiderApproach = nextMessage(a, m => m.t === 'move' && m.x === RIDES.webSlinger.x && m.z === RIDES.webSlinger.z);
  b.send(JSON.stringify({ t: 'move', x: RIDES.webSlinger.x, z: RIDES.webSlinger.z, ry: 0 }));
  await spiderApproach;
  const spiderBoard = nextMessage(b, m => m.t === 'ride' && m.ride === 'webSlinger');
  b.send(JSON.stringify({ t: 'ride', ride: 'webSlinger' }));
  assert.equal((await spiderBoard).seat, 0);
  const spiderPosition = nextMessage(a, m => m.t === 'move' && m.x === -30.5 && m.z === -20);
  b.send(JSON.stringify({ t: 'move', x: -30.5, y: 3, z: -20, s: { activity: 'ride' } }));
  assert.equal((await spiderPosition).y, 3);
  const spiderLeft = nextMessage(b, m => m.t === 'ride' && m.ride === null);
  b.send(JSON.stringify({ t: 'ride', ride: null }));
  const spiderExit = await spiderLeft;
  assert.deepEqual([spiderExit.x, spiderExit.z], [RIDES.webSlinger.x, RIDES.webSlinger.z]);

  const carouselApproach = nextMessage(b, m => m.t === 'move' && m.id === id && m.x === RIDES.carousel.x && m.z === RIDES.carousel.z);
  a.send(JSON.stringify({ t: 'move', x: RIDES.carousel.x, z: RIDES.carousel.z, ry: 0 }));
  await carouselApproach;
  const db = new DatabaseSync(path.join(dir, 'funfair.sqlite'));
  db.prepare("UPDATE wallet_credits SET amount=10 WHERE user_id=(SELECT id FROM users WHERE email=?) AND grant_key='starter:tickets'").run(alice);
  db.close();
  const boarding = nextMessage(a, m => m.t === 'ride' && m.ride === 'carousel');
  a.send(JSON.stringify({ t: 'ride', ride: 'carousel' }));
  assert.equal((await boarding).ticketsRemaining, 0);
  const carouselSeatX = PREHISTORIC_PARADE.x + PREHISTORIC_PARADE.seatRadius;
  const carouselMoved = nextMessage(b, m => m.t === 'move' && m.id === id && m.x === carouselSeatX && m.z === PREHISTORIC_PARADE.z);
  a.send(JSON.stringify({ t: 'move', x: carouselSeatX, y: 2, z: PREHISTORIC_PARADE.z, ry: 0, s: { activity: 'ride' } }));
  await carouselMoved;
  const leftRide = nextMessage(a, m => m.t === 'ride' && m.ride === null);
  a.send(JSON.stringify({ t: 'ride', ride: null }));
  await leftRide;
  const insufficientTickets = nextMessage(a, m => m.t === 'note');
  a.send(JSON.stringify({ t: 'ride', ride: 'carousel' }));
  assert.match((await insufficientTickets).text, /not enough virtual tickets/i);

  const riders = await Promise.all(Array.from({ length: 17 }, async (_, i) => {
    const email = `carousel-${i}@example.com`;
    const cookie = await register(email);
    await activate(cookie, email);
    const socket = new WebSocket(`ws://127.0.0.1:${port}`, { headers: { origin, cookie } });
    t.after(() => socket.terminate());
    await once(socket, 'open');
    const joined = nextMessage(socket, m => m.t === 'welcome');
    socket.send(JSON.stringify({ t: 'join', name: `Carousel rider ${i}` }));
    await joined;
    const entered = nextMessage(socket, m => m.t === 'area' && m.area === 'midway');
    socket.send(JSON.stringify({ t: 'area', area: 'midway' }));
    await entered;
    socket.send(JSON.stringify({ t: 'move', x: RIDES.carousel.x, z: RIDES.carousel.z }));
    return socket;
  }));
  for (let i = 0; i < riders.length; i++) {
    const response = nextMessage(riders[i], m => m.t === 'ride' || m.t === 'note');
    riders[i].send(JSON.stringify({ t: 'ride', ride: 'carousel' }));
    const message = await response;
    if (i < 16) assert.equal(message.seat, i);
    else assert.match(message.text, /all seats.*occupied/i);
  }
});
