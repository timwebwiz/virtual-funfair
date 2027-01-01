import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { World } from './npc.js';
import { OBSTACLES, blockedPoint } from './nav.js';
import { PAD } from './stockroom.js';
import { LANGS } from './culture.js';
import { ACTIVITIES, RIDES, RIDE_CAPACITY, LADDER, nearLadder, nearbyFacility, inRidePerimeter, nearRideEntrance, paradeFenceBlocks, withinMegasaurusRide, withinPrehistoricParade, withinBumblebee, withinWebSlinger, withinTeaParty, rideNameInSentence } from './public/activities.js';
import { createAccounts } from './accounts.js';
import { SHIRT_DESIGNS } from './public/shop-catalog.js';
import { PARK_AREAS } from './public/park-passes.js';
import { createNewsletterHandler, notificationConfig, openNotificationStore, smtpTransport } from './newsletters.js';
import { openModeration } from './moderation.js';
import { FACIAL_HAIR_OPTIONS } from './public/facial-hair-options.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.as': 'text/plain', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.css': 'text/css', '.svg': 'image/svg+xml' };

// Pushes wallet changes so armbands and park displays update immediately.
const accounts = createAccounts({
  onWalletChange: userId => {
    for (const p of players.values()) if (p.userId === userId) send(p.ws, { t: 'wallet' });
  }
});
const moderation = openModeration();
const mailConfig = process.env.SMTP_HOST ? notificationConfig() : null;
const notificationDb = mailConfig ? openNotificationStore() : null;
const newsletter = createNewsletterHandler({
  db: notificationDb, config: mailConfig, mailer: mailConfig ? smtpTransport(mailConfig) : null
});
const ENTRANCE = { id: 'entrance', label: 'Park entrance', x: 0, z: 26 };
const server = http.createServer(async (req, res) => {
  if (await newsletter(req, res)) return;
  if (await accounts.handle(req, res)) return;
  let url = decodeURIComponent(req.url.split('?')[0]);
  let file;
  if (url.startsWith('/three/')) file = path.join(root, 'node_modules/three', url.slice(7));
  else file = path.join(root, 'public', url === '/' ? 'index.html' : url);
  const allowed = [path.join(root, 'public'), path.join(root, 'node_modules/three')];
  if (!allowed.some(a => file.startsWith(a + path.sep)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const wss = new WebSocketServer({ server, maxPayload: 512 * 1024 });
const players = new Map(); // id -> {name, avatar, x, z, ry, ws}
const reportRates = new Map();
let nextId = 1;
const world = new World(players, m => broadcast(m));
const crates = world.crates;
let lastNpcIds = '';

const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
const broadcast = (m, except) => wss.clients.forEach(c => c !== except && send(c, m));
const publicPlayer = ({ ws: _ws, userId: _userId, sessionKey: _sessionKey, guestPasses: _guestPasses, guestTickets: _guestTickets, warningId: _warningId, teaSteer: _teaSteer, teaSteerAt: _teaSteerAt, ...player }) => player;
function enforceRestriction(ws, userId) {
  const restriction = userId && moderation.restriction(userId);
  if (!restriction) return false;
  const text = restriction.kind === 'ban' ? 'This account is banned from the park.' : `This account is suspended until ${new Date(restriction.expires).toISOString()}.`;
  send(ws, { t: 'moderation', text });
  ws.close(1008, text);
  return true;
}
function notifyWarning(p) {
  const warning = p.userId && moderation.latestWarning(p.userId);
  if (warning && p.warningId !== warning.id) {
    p.warningId = warning.id;
    send(p.ws, { t: 'note', text: `Park rule warning: ${warning.reason}` });
  }
}
const MOODS = ['neutral', 'happy', 'excited', 'surprised', 'sad', 'angry', 'tired', 'nervous'];
const EMOTES = ['wave', 'bow', 'namaste', 'handshake', 'cheer', 'dance', 'point', 'shrug', 'nod', 'stretch', 'belly', 'shakeHead', 'fist', 'beckon', 'clap'];
const trait = v => Math.round(Math.min(10, Math.max(1, Number(v) || 5)));
function cleanState(s) {
  s = s && typeof s === 'object' ? s : {};
  return { m: MOODS.includes(s.m) ? s.m : 'neutral', tr: Math.min(1, Math.max(0, Number(s.tr) || 0)), tp: ['cold', 'hot'].includes(s.tp) ? s.tp : '', pu: !!s.pu, sp: !!s.sp, jp: !!s.jp, st: Math.min(1, Math.max(0, Number(s.st) || 0)), lk: Math.min(1.2, Math.max(-1.2, Number(s.lk) || 0)), fc: FOCUS.includes(s.fc) ? s.fc : 'focused', activity: ACTIVITIES.includes(s.activity) ? s.activity : '' };
}
const OPT = { hairStyle: ['short', 'long', 'bun', 'mohawk', 'ponytail', 'curly', 'bald'], ...FACIAL_HAIR_OPTIONS, shirtStyle: ['short', 'long', 'hoodie'], pantsStyle: ['long', 'shorts'], hat: ['none', 'cap', 'beanie', 'tophat'], glasses: ['none', 'round', 'shades'], skullShape: ['round', 'oval', 'wide'], chinShape: ['round', 'pointed', 'square'], earShape: ['rounded', 'attached', 'pointed'], nose: ['none', 'small', 'wide', 'straight', 'upturned'], faceFeature: ['none', 'freckles', 'beard'], walkStyle: ['standard', 'relaxed', 'energetic'], idleGesture: ['auto', 'none', ...EMOTES], culture: ['wave', 'bow', 'namaste', 'handshake', 'nod'], interest: ['thrill', 'food', 'games', 'relaxing'], lang: LANGS, formal: ['casual', 'formal'], space: ['normal', 'close', 'wide'] };
const DEVICES = ['keyboard', 'touch', 'gamepad'];
const FOCUS = ['focused', 'distracted', 'chatting', 'overloaded'];
const hex = v => (/^#[0-9a-f]{6}$/i.test(v) ? v : '#888888');
// A souvenir shirt is only shown on signed-in players who bought it.
function cleanAvatar(a, userId = null) {
  a = a && typeof a === 'object' ? a : {};
  const o = {};
  o.souvenirShirt = userId && SHIRT_DESIGNS.includes(a.souvenirShirt) && accounts.ownsSouvenir(userId, `shirt-${a.souvenirShirt}`) ? a.souvenirShirt : '';
  for (const k of ['skin', 'hair', 'shirt', 'pants', 'shoes', 'accent']) o[k] = hex(a[k]);
  o.eyes = typeof a.eyes === 'string' && /^#[0-9a-f]{6}$/i.test(a.eyes) ? a.eyes : '#59402f';
  for (const k in OPT) o[k] = OPT[k].includes(a[k]) ? a[k] : OPT[k][0];
  o.backpack = !!a.backpack;
  for (const k of ['strength', 'agility', 'endurance']) o[k] = trait(a[k]);
  o.mood = MOODS.includes(a.mood) ? a.mood : 'happy';
  o.level = Math.min(2, Math.max(0, Math.round(Number(a.level) || 0)));
  o.height = Math.min(210, Math.max(130, Number(a.height) || 175));
  o.build = Math.min(1.3, Math.max(0.8, Number(a.build) || 1));
  for (const k of ['headSize', 'shoulders', 'hips']) o[k] = Math.min(1.15, Math.max(0.85, Number(a[k]) || 1));
  for (const k of ['chinSize', 'eyeSize', 'noseSize', 'earSize']) o[k] = Math.min(1.3, Math.max(0.7, Number(a[k]) || 1));
  o.eyelidOpenness = Number.isFinite(a.eyelidOpenness) ? Math.min(1, Math.max(0, a.eyelidOpenness)) : 1;
  return o;
}
const num = v => (Number.isFinite(v) ? Math.max(-200, Math.min(200, v)) : 0);
const endRide = p => {
  const entrance = RIDES[p.ride];
  if (!entrance) return;
  p.x = entrance.x; p.z = entrance.z; p.ride = null; delete p.rideSeat; delete p.restraintLocked; delete p.restraintChecks;
  send(p.ws, { t: 'ride', ride: null, x: p.x, z: p.z });
  broadcast({ t: 'move', id: p.id, x: p.x, y: 0, z: p.z, ry: p.ry, s: cleanState({}) }, p.ws);
};
const canUseRideSupport = (p, key) => {
  const entrance = RIDES[key];
  return !!entrance && (p.ride === key || Math.hypot(p.x - entrance.x, p.z - entrance.z) <= 6);
};

wss.on('connection', (ws, req) => {
  const allowedOrigins = process.env.PUBLIC_ORIGIN ? [process.env.PUBLIC_ORIGIN] : [`http://${req.headers.host}`, `https://${req.headers.host}`];
  if (req.headers.origin && !allowedOrigins.includes(req.headers.origin)) {
    ws.close(1008, 'Invalid origin'); return;
  }
  const id = nextId++;
  ws.id = id;
  ws.on('message', (raw, isBinary) => {
    if (isBinary) {
      const player = players.get(id);
      if (!player || player.userId && !accounts.sessionIsValid(player.sessionKey, player.userId) || !ws.voice || raw.length !== 3200) return;
      const now = Date.now();
      ws.voiceTokens = Math.min(15, (ws.voiceTokens ?? 15) + (now - (ws.voiceTokenAt || now)) * 0.015);
      ws.voiceTokenAt = now;
      if (ws.voiceTokens < 1) return;
      ws.voiceTokens--;
      const packet = Buffer.allocUnsafe(3204); packet.writeUInt32LE(id, 0); raw.copy(packet, 4);
      for (const peer of wss.clients) {
        const receiver = players.get(peer.id);
        if (peer !== ws && receiver && (!receiver.userId || accounts.sessionIsValid(receiver.sessionKey, receiver.userId)) && peer.voice && peer.readyState === 1 && peer.bufferedAmount < 64000) peer.send(packet, { binary: true });
      }
      return;
    }
    let m; try { m = JSON.parse(raw); } catch { return; }
    const currentPlayer = players.get(id);
    if (currentPlayer?.userId && m.t !== 'account-logout' && !accounts.sessionIsValid(currentPlayer.sessionKey, currentPlayer.userId)) {
      send(ws, { t: 'moderation', text: 'Account session ended. Refresh to reconnect.' }); ws.close(1008, 'Account session ended'); return;
    }
    if (m.t === 'join') {
      if (players.has(id)) return;
      const userId = accounts.userIdFromRequest(req);
      if (enforceRestriction(ws, userId)) return;
      const savedArea = userId && accounts.currentArea(userId);
      const area = PARK_AREAS.find(item => item.id === savedArea && accounts.hasAreaAccess(userId, item.id)) || ENTRANCE;
      const p = { id, name: String(m.name || 'Guest').slice(0, 20), avatar: cleanAvatar(m.avatar, userId), dev: DEVICES.includes(m.dev) ? m.dev : 'keyboard', x: area.x, z: area.z, ry: 0, area: area.id, userId, sessionKey: userId ? accounts.sessionFromRequest(req) : null, guestPasses: userId ? null : [{ kind: 'area', area: null }, { kind: 'full', area: null }], ws };
      players.set(id, p);
      send(ws, { t: 'welcome', id, players: [...players.values()].map(publicPlayer), npcs: world.roster(), stations: world.stationList(), obstacles: OBSTACLES, crates: crates.snapshot(), pad: PAD });
      broadcast({ t: 'join', player: publicPlayer(p) }, ws);
      notifyWarning(p);
    } else if (m.t === 'account-auth' && players.has(id)) {
      const session = accounts.consumeParkTicket(m.ticket);
      if (!session) { send(ws, { t: 'note', text: 'Account verification failed; reconnect to play signed in.' }); return; }
      if (enforceRestriction(ws, session.userId)) return;
      const p = players.get(id);
      p.userId = session.userId; p.sessionKey = session.session; p.guestPasses = null; p.warningId = null;
      notifyWarning(p);
    } else if (m.t === 'account-logout' && players.has(id)) {
      const p = players.get(id);
      if (!p.userId) return;
      if (accounts.sessionIsValid(p.sessionKey, p.userId)) {
        send(ws, { t: 'note', text: 'Sign out of your account before switching to guest play.' }); return;
      }
      p.userId = null; p.sessionKey = null; p.warningId = null;
      if (p.avatar.souvenirShirt) {
        p.avatar.souvenirShirt = '';
        broadcast({ t: 'avatar', id, name: p.name, avatar: p.avatar }, ws);
      }
      p.guestPasses = [{ kind: 'area', area: null }, { kind: 'full', area: null }];
    } else if (m.t === 'report' && players.has(id)) {
      const p = players.get(id), now = Date.now();
      const source = req.socket.remoteAddress || 'unknown';
      for (const [key, until] of reportRates) if (until <= now) reportRates.delete(key);
      if (reportRates.has(source)) { send(ws, { t: 'report-result', text: 'Please wait a minute before sending another report.' }); return; }
      if (typeof m.description !== 'string' || !m.description.trim() || m.description.length > 500) {
        send(ws, { t: 'report-result', text: 'Describe the concern in 1–500 characters.' }); return;
      }
      const subject = m.subject === null ? null : players.get(m.subject);
      if (m.subject !== null && (!Number.isSafeInteger(m.subject) || !subject)) {
        send(ws, { t: 'report-result', text: 'That player is no longer in the park. Select another player or report a general concern.' }); return;
      }
      try { moderation.report(p.userId, subject, m.description.trim()); }
      catch (error) {
        console.error('Unable to save park report:', error);
        send(ws, { t: 'report-result', text: 'Report could not be saved. Please try again later.' }); return;
      }
      reportRates.set(source, now + 60000);
      send(ws, { t: 'report-result', text: 'Report saved for operator review. No immediate response is guaranteed.' });
    } else if (m.t === 'voice' && players.has(id) && typeof m.enabled === 'boolean') {
      ws.voice = m.enabled;
    } else if (m.t === 'voicePose' && players.has(id) && ws.voice) {
      const now = Date.now();
      if (now - (ws.voicePoseAt || 0) < 70) return;
      ws.voicePoseAt = now;
      const shape = m.shape;
      if (shape === null) broadcast({ t: 'voicePose', id, shape: null }, ws);
      else if (shape && ['width', 'open', 'jaw'].every(key => Number.isFinite(shape[key]))) {
        broadcast({ t: 'voicePose', id, shape: {
          width: Math.max(0.4, Math.min(1.4, shape.width)),
          open: Math.max(0, Math.min(1, shape.open)),
          jaw: Math.max(0, Math.min(1, shape.jaw))
        } }, ws);
      }
    } else if (m.t === 'move' && players.has(id)) {
      const p = players.get(id);
      const currentArea = PARK_AREAS.find(item => item.id === p.area);
      const currentAccess = p.userId
        ? accounts.hasAreaAccess(p.userId, p.area)
        : p.guestPasses.some(pass => pass.expiresAt > Date.now() && (pass.kind === 'full' || pass.area === p.area));
      if (currentArea && !currentAccess) {
        p.area = ENTRANCE.id; p.x = ENTRANCE.x; p.z = ENTRANCE.z;
        send(ws, { t: 'area', id, area: p.area, label: ENTRANCE.label, x: p.x, z: p.z });
      }
      const nx = num(m.x), nz = num(m.z);
      const destinationArea = PARK_AREAS.find(item => Math.hypot(nx - item.x, nz - item.z) <= item.radius);
      let canMove = true;
      if (destinationArea && destinationArea.id !== p.area) {
        if (p.userId) canMove = accounts.hasAreaAccess(p.userId, destinationArea.id);
        else canMove = p.guestPasses.some(pass => pass.expiresAt > Date.now() && (pass.kind === 'full' || pass.area === destinationArea.id));
        if (!canMove && Date.now() - (p.areaWarnAt || 0) > 1000) {
          p.areaWarnAt = Date.now();
          send(ws, { t: 'area-block', x: p.x, z: p.z, text: 'A valid day pass is required to enter that area.' });
        }
      }
      const onRide = p.ride === 'wheel' ? withinMegasaurusRide(nx, nz) :
        p.ride === 'carousel' ? withinPrehistoricParade(nx, nz) :
        p.ride === 'bumblebee' ? withinBumblebee(nx, nz) :
        p.ride === 'webSlinger' ? withinWebSlinger(nx, nz) :
        p.ride === 'teaParty' ? withinTeaParty(nx, nz) : false;
      const rideAccess = !inRidePerimeter({ x: nx, z: nz }) || nearRideEntrance({ x: nx, z: nz });
      const fenced = paradeFenceBlocks(p, { x: nx, z: nz }, world.rides.carousel.phase);
      if (canMove && (onRide || (!p.ride && !blockedPoint(nx, nz, 0.3) && rideAccess && !fenced))) {
        p.x = nx; p.z = nz;
        if (destinationArea) p.area = destinationArea.id;
      }
      p.ry = num(m.ry); p.s = cleanState(m.s);
      if (p.s.activity === 'climb' && !nearLadder(p)) p.s.activity = '';
      if (p.userId && p.s.activity === 'climb') accounts.recordDailyAttraction(p.userId, 'climb');
      const y = Math.max(0, Math.min(p.ride ? 24 : p.s.activity === 'climb' ? LADDER.height : 8, Number(m.y) || 0));
      broadcast({ t: 'move', id, x: p.x, y, z: p.z, ry: p.ry, s: p.s }, ws);
    } else if (m.t === 'area' && players.has(id)) {
      const p = players.get(id), area = PARK_AREAS.find(item => item.id === m.area);
      if (!area || p.ride || p.down || crates.list.some(c => c.by === p.id)) { send(ws, { t: 'note', text: 'Area travel unavailable right now.' }); return; }
      if (p.userId) {
        if (!accounts.hasAreaAccess(p.userId, area.id)) { send(ws, { t: 'note', text: 'A valid day pass is required for that area.' }); return; }
      } else {
        const now = Date.now();
        let pass = p.guestPasses.find(item => item.expiresAt > now && (item.kind === 'full' || item.area === area.id));
        if (!pass) {
          pass = p.guestPasses.find(item => !item.expiresAt && (item.kind === 'full' || (item.kind === 'area' && item.area == null)));
          if (!pass) { send(ws, { t: 'note', text: 'No unused guest pass is available for that area.' }); return; }
          pass.area = area.id; pass.expiresAt = now + 86400000;
        }
      }
      p.area = area.id; p.x = area.x; p.z = area.z;
      send(ws, { t: 'area', id, area: area.id, label: area.label, x: p.x, z: p.z });
      broadcast({ t: 'move', id, x: p.x, y: 0, z: p.z, ry: p.ry, s: cleanState({}) }, ws);
    } else if (m.t === 'tea-steer' && players.has(id)) {
      const p = players.get(id);
      if (p.ride === 'teaParty' && !p.down && world.rides.teaParty.phase === 'running' && world.rides.teaParty.state === 'ok' &&
          typeof m.value === 'number' && Number.isFinite(m.value) && Math.abs(m.value) <= 1) {
        p.teaSteer = m.value; p.teaSteerAt = Date.now();
      }
    } else if (m.t === 'ride-emergency' && players.has(id)) {
      const p = players.get(id), key = typeof m.ride === 'string' && Object.hasOwn(RIDES, m.ride) ? m.ride : null;
      if (!key || !canUseRideSupport(p, key)) send(ws, { t: 'note', text: 'Use the emergency call box at the ride entrance or while seated on that ride.' });
      else if (p.down) send(ws, { t: 'note', text: 'Staff have already been alerted to assist you.' });
      else if (world.rides[key].state !== 'ok') send(ws, { t: 'note', text: `The ${world.rides[key].name} is already stopped; responders are on scene.` });
      else {
        world.emergencyRideStop(key, p);
        send(ws, { t: 'note', text: `Emergency stop confirmed for the ${world.rides[key].name}. Park responders are on the way (game simulation only).` });
      }
    } else if (m.t === 'ride-assist' && players.has(id)) {
      const p = players.get(id), key = typeof m.ride === 'string' && Object.hasOwn(RIDES, m.ride) ? m.ride : null;
      if (!key || !canUseRideSupport(p, key)) send(ws, { t: 'note', text: 'Use the assistance call box at the ride entrance or while seated on that ride.' });
      else {
        const available = world.requestRideAssistance(key, p);
        send(ws, { t: 'note', text: available
          ? `An operator has been notified that you need assistance at the ${world.rides[key].name}.`
          : `No operator is currently available at the ${world.rides[key].name}; please try again when an operator is available.` });
      }
    } else if (m.t === 'ride' && players.has(id)) {
      const p = players.get(id), ride = typeof m.ride === 'string' && Object.hasOwn(RIDES, m.ride) ? RIDES[m.ride] : null;
      if (m.ride === null && p.ride) {
        if (world.rides[p.ride].phase === 'loading') endRide(p);
        else send(ws, { t: 'note', text: 'Please remain seated while the operators check restraints and run the cycle. Staff will assist you off at unloading.' });
      } else if (ride && !p.ride && !p.down && world.rides[m.ride].state === 'ok' && world.rides[m.ride].phase === 'loading' && Math.hypot(p.x - ride.x, p.z - ride.z) <= 3 && !crates.list.some(c => c.by === p.id)) {
        if (world.availableRideOperators(m.ride).length < 2) {
          send(ws, { t: 'note', text: 'Ride unavailable: waiting for two operators before boarding.' });
          return;
        }
        const capacity = RIDE_CAPACITY[m.ride];
        const used = new Set([...players.values()].filter(other => other.ride === m.ride).map(other => other.rideSeat));
        const seat = Array.from({ length: capacity }, (_, i) => i).find(i => !used.has(i));
        if (seat === undefined) send(ws, { t: 'note', text: 'All seats on this ride are occupied.' });
        else if (!p.userId) send(ws, { t: 'note', text: 'Sign in through your armband to use virtual tickets and board rides.' });
        else if (!accounts.sessionIsValid(p.sessionKey, p.userId)) send(ws, { t: 'note', text: 'Your account session has expired. Reconnect before using account tickets.' });
        else {
          const ticketsRemaining = accounts.debitTickets(p.userId, p.sessionKey, m.ride);
          if (ticketsRemaining === null) {
            const text = `Not enough virtual tickets on your armband to board ${rideNameInSentence(ride)}. It costs ${ride.ticketCost} tickets per ride. Transfer or buy tickets in your armband.`;
            send(ws, { t: 'note', text });
            send(ws, { t: 'wallet', alert: text });
          }
          else {
            const rideState = world.rides[m.ride];
            if (![...players.values()].some(other => other.ride === m.ride)) rideState.timer = 8;
            p.ride = m.ride; p.rideSeat = seat; p.restraintLocked = false; p.restraintChecks = []; p.teaSteer = 0; p.teaSteerAt = 0;
            if (p.userId) accounts.recordDailyAttraction(p.userId, m.ride);
            send(ws, { t: 'ride', ride: p.ride, seat, ticketCost: ride.ticketCost, ticketsRemaining, accountTickets: !!p.userId });
          }
        }
      } else {
        const status = ride && world.rides[m.ride].phase !== 'loading' ? ' The ride is not boarding; wait for its next loading period.' : '';
        send(ws, { t: 'note', text: `Ride unavailable: approach an open entrance without carrying a crate.${status}` });
      }
    } else if (m.t === 'device' && players.has(id)) {
      if (DEVICES.includes(m.dev)) players.get(id).dev = m.dev;
    } else if (m.t === 'avatar' && players.has(id)) {
      const p = players.get(id);
      p.avatar = cleanAvatar(m.avatar, p.userId);
      broadcast({ t: 'avatar', id, name: p.name, avatar: p.avatar }, ws);
    } else if (m.t === 'emote' && players.has(id) && EMOTES.includes(m.e)) {
      const p = players.get(id);
      if (p.userId && m.e === 'dance' && !p.down) accounts.recordDailyCreativeActivity(p.userId, m.e);
      p.emoteGreet = ['wave', 'bow', 'namaste', 'handshake', 'nod'].includes(m.e);
      if (m.e === 'beckon' && !p.down) world.beckon(p);
      broadcast({ t: 'emote', id, e: m.e }, ws);
    } else if (m.t === 'attraction' && players.has(id) && ['game', 'sport'].includes(m.attraction)) {
      const p = players.get(id);
      if (p.userId && !p.down && !crates.list.some(c => c.by === p.id) && nearbyFacility(m.attraction, p)) {
        accounts.recordDailyAttraction(p.userId, m.attraction);
      }
    } else if (m.t === 'crate' && players.has(id)) {
      const c = crates.push(players.get(id), m.id, Number(m.x), Number(m.z));
      const cur = c || crates.get(m.id);
      if (cur && !cur.by) { if (c) broadcast({ t: 'crate', id: c.id, x: c.x, z: c.z }, ws); else send(ws, { t: 'crate', id: cur.id, x: cur.x, z: cur.z }); }
    } else if (m.t === 'grab' && players.has(id)) {
      const r = crates.grab(players.get(id));
      if (r.err) send(ws, { t: 'note', text: r.err }); else broadcast({ t: 'carry', id: r.crate.id, by: id, w: r.crate.w });
    } else if (m.t === 'drop' && players.has(id)) {
      const c = crates.drop(players.get(id));
      if (c) broadcast({ t: 'carry', id: c.id, by: null, x: c.x, z: c.z });
    } else if (m.t === 'act' && players.has(id) && ['shout', 'faint', 'hurt', 'critical', 'litter', 'maint'].includes(m.a)) {
      const p = players.get(id), result = world.playerAction(p, m.a);
      if (m.a === 'litter' && result) {
        if (p.userId) {
          try { p.warningId = Number(moderation.action(p.userId, 'warning', 'Do not litter in the park.')); }
          catch (error) { console.error('Unable to record park warning:', error); }
        }
        send(ws, { t: 'note', text: 'Park rule warning: Do not litter in the park.' });
      }
    } else if (m.t === 'chat' && players.has(id)) {
      broadcast({ t: 'chat', id, text: String(m.text).slice(0, 120) });
    }
  });
  ws.on('close', () => { const p = players.get(id), c = p && crates.drop(p); if (c) broadcast({ t: 'carry', id: c.id, by: null, x: c.x, z: c.z }); players.delete(id); broadcast({ t: 'leave', id }); });
});

setInterval(() => {
  world.update(0.1);
  for (const ride of Object.values(world.rides)) {
    const riders = [...players.values()].filter(p => p.ride === ride.key);
    if (!riders.length) continue;
    const downed = riders.find(p => p.down);
    if (downed && ride.state === 'ok') world.emergencyRideStop(ride.key, downed);
    if (ride.state !== 'ok' || ride.phase === 'unloading' || ride.phase === 'stopped') riders.forEach(endRide);
  }
  const ids = world.npcs.map(n => n.id).join();
  if (ids !== lastNpcIds) { lastNpcIds = ids; broadcast({ t: 'roster', npcs: world.roster(), stations: world.stationList() }); }
  broadcast(world.snapshot());
}, 100);

setInterval(() => {
  for (const p of players.values()) {
    if (p.userId && !accounts.sessionIsValid(p.sessionKey, p.userId)) {
      send(p.ws, { t: 'moderation', text: 'Account session ended. Refresh to reconnect.' });
      p.ws.close(1008, 'Account session ended');
    } else {
      if (p.userId && !enforceRestriction(p.ws, p.userId)) notifyWarning(p);
    }
  }
}, 1000);

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Virtual Funfair on http://localhost:${server.address().port}`));
