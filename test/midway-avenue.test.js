import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { blockedPoint, findPath } from '../nav.js';
import { createMidwayAvenue, midwaySeason } from '../public/midway-avenue.js';
import { ARMBAND_BOOTHS, ARMBAND_BOOTH_RADIUS, BUMBLEBEE_LINKS, ENTRANCE_FEATURES, ENTRANCE_FLOW, MIDWAY_ACCESSIBILITY, MIDWAY_ACCESSIBLE_REST_BAYS, MIDWAY_AVENUE, MIDWAY_BENCHES, MIDWAY_FOOD_STALLS, MIDWAY_FOOD_TABLES, MIDWAY_FOOD_TENTS, MIDWAY_FOOD_TIE_DOWNS, MIDWAY_LINKS, MIDWAY_OBSTACLES, MIDWAY_SHOPS, TEA_PARTY_LINKS, linkPoint, roundedWalkway } from '../public/midway-layout.js';
import { PREHISTORIC_PARADE } from '../public/activities.js';
import { createParkEntryArea } from '../public/park-entry.js';
import { isGrassy } from '../public/nature-layout.js';
import { PARK_BRAND, PARK_BRAND_COLORS } from '../public/park-brand.js';
import { createParkEntrance, isParkOpen } from '../public/park-branding.js';
import { createParkAudio } from '../public/park-audio.js';
import { canJoinParade, createParkMascot, MASCOT_NAME } from '../public/park-mascot.js';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildParkDetails } from '../public/wildlife-models.js';
import { readFile } from 'node:fs/promises';

test('park identity and black-maroon-gold branding are displayed on the entrance gateway', async () => {
  assert.equal(PARK_BRAND.name, 'Virtual Funfair Amusement Park');
  assert.equal(PARK_BRAND.slogan, "Let's Get This Party Started!");
  assert.deepEqual(PARK_BRAND_COLORS, [PARK_BRAND.black, PARK_BRAND.maroon, PARK_BRAND.gold]);
  const scene = new THREE.Scene();
  const entrance = createParkEntrance(scene, new THREE.Texture());
  assert.equal(entrance.name, 'parkEntranceBranding');
  const sign = entrance.children.find(child => child.material?.map);
  assert.ok(sign);
  assert.ok(entrance.children.some(child => child.material?.color.getHexString() === PARK_BRAND.gold.slice(1)));
  assert.ok(entrance.getObjectByName('scriptedJurassicGate'));
  assert.equal(entrance.getObjectByName('entranceSecurityMonitor') !== undefined, true);
  const closed = new Date('2026-12-03T02:00:00Z');
  assert.equal(isParkOpen(closed), false);
  assert.equal(entrance.update(closed, 0.1, { x: 0, z: entrance.gateZ - 1 }), true);
  assert.equal(entrance.update(closed, 0.1, { x: 0, z: entrance.gateZ + 1 }), false);
  assert.equal(entrance.update(closed, 0.1, { x: 20, z: 40 }, {
    active: true, position: { x: 0, z: entrance.gateZ }
  }), true);
  const svg = await readFile(new URL('../public/park-logo.svg', import.meta.url), 'utf8');
  assert.match(svg, /Virtual Funfair/);
  assert.match(svg, /AMUSEMENT PARK/);
  assert.match(svg, /Ferris wheel/i);
  assert.match(svg, /roller coaster/i);
  assert.match(svg, /vertical loop/i);
  assert.match(svg, /carousel/i);
  assert.match(svg, /fireworks/i);
  assert.match(svg, /id="firework-balls"/);
  assert.ok((svg.match(/class="firework-color-dot"/g) || []).length >= 24);
  assert.match(svg, /LET'S GET THIS PARTY STARTED/);
  assert.ok((svg.match(/<path/g) || []).length > 8);
});

test('park audio has an opt-in original theme, welcome announcement and ride sound cues', async () => {
  const oscillators = [];
  const frequencies = [];
  const context = {
    state: 'suspended',
    currentTime: 1,
    destination: {},
    async resume() { this.state = 'running'; },
    createOscillator() {
      const oscillator = {
        frequency: { setValueAtTime(value) { frequencies.push(value); } },
        connect() {},
        start() {},
        stop() {}
      };
      oscillators.push(oscillator);
      return oscillator;
    },
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {}
        },
        connect() {}
      };
    }
  };
  const previousUtterance = globalThis.SpeechSynthesisUtterance;
  const previousSpeechSynthesis = globalThis.speechSynthesis;
  const announcements = [];
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text; }
  };
  globalThis.speechSynthesis = { speak: announcement => announcements.push(announcement.text) };
  const audio = createParkAudio(context);
  try {
    assert.equal(audio.enabled, false);
    assert.equal(audio.announceWelcome(), true);
    assert.match(announcements[0], /Virtual Funfair Amusement Park.*Let's Get This Party Started!/);
    assert.equal(audio.announceRideChange('Ferris wheel', 'running'), false);
    assert.equal(audio.setAnnouncementsEnabled(true), true);
    assert.equal(audio.announceRideChange('Ferris wheel', 'running'), true);
    assert.match(announcements[1], /Ferris wheel is now operating/);
    assert.equal(audio.effectsEnabled, false);
    audio.playRideCue(false);
    assert.equal(oscillators.length, 0);
    assert.equal(await audio.setEffectsEnabled(true), true);
    const soundEffectCount = oscillators.length;
    audio.playRideCue(false, 'wheel');
    assert.equal(oscillators.length, soundEffectCount + 3);
    const wheelCue = frequencies.slice(-3);
    audio.playRideCue(false, 'carousel');
    assert.equal(oscillators.length, soundEffectCount + 6);
    assert.notDeepEqual(frequencies.slice(-3), wheelCue);
    assert.equal(await audio.setEffectsEnabled(false), false);
    const mutedEffectsCount = oscillators.length;
    audio.playRideCue(true);
    assert.equal(oscillators.length, mutedEffectsCount);
    assert.equal(await audio.setMusicEnabled(true), true);
    assert.equal(audio.enabled, true);
    const themeAndWelcomeCount = oscillators.length;
    assert.ok(themeAndWelcomeCount >= 4);
    audio.playRideCue(false);
    assert.equal(oscillators.length, themeAndWelcomeCount);
    assert.equal(await audio.setMusicEnabled(false), false);
    const mutedCount = oscillators.length;
    audio.playRideCue(true);
    assert.equal(oscillators.length, mutedCount);
  } finally {
    audio.dispose();
    if (previousUtterance === undefined) delete globalThis.SpeechSynthesisUtterance;
    else globalThis.SpeechSynthesisUtterance = previousUtterance;
    if (previousSpeechSynthesis === undefined) delete globalThis.speechSynthesis;
    else globalThis.speechSynthesis = previousSpeechSynthesis;
  }
});

test('dinosaur calls are opt-in, distance-limited, varied and stopped when disabled', async () => {
  const oscillators = [], volumes = [];
  const context = {
    state: 'running', currentTime: 1, destination: {},
    createOscillator() {
      const oscillator = {
        frequency: { setValueAtTime(value) { oscillator.pitch = value; }, exponentialRampToValueAtTime() {} },
        stops: [], connect() {}, start() {}, stop(time) { this.stops.push(time); }
      };
      oscillators.push(oscillator);
      return oscillator;
    },
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime(value) { volumes.push(value); } }, connect() {} };
    }
  };
  const audio = createParkAudio(context);
  try {
    audio.playDinosaurCall(0, 0);
    assert.equal(oscillators.length, 0);
    await audio.setEffectsEnabled(true);
    const baseline = oscillators.length;
    audio.playDinosaurCall(0, 35);
    audio.playDinosaurCall(0, NaN);
    assert.equal(oscillators.length, baseline);
    audio.playDinosaurCall(0, 0);
    const nearVolume = volumes.at(-4);
    const nearPitch = oscillators[baseline].pitch;
    audio.playDinosaurCall(1, 20);
    assert.equal(oscillators.length, baseline + 4);
    assert.notEqual(oscillators[baseline + 2].pitch, nearPitch);
    assert.ok(volumes.at(-4) < nearVolume);
    await audio.setEffectsEnabled(false);
    assert.ok(oscillators.slice(baseline).every(oscillator => oscillator.stops.at(-1) === context.currentTime));
    audio.playDinosaurCall(0, 0);
    assert.equal(oscillators.length, baseline + 4);
  } finally {
    audio.dispose();
  }
});

test('entrance services, queue lanes, accessible forecourt and drop-off zones work', () => {
  const previousDocument = globalThis.document;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const saved = new Map();
  globalThis.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({ fillRect() {}, strokeRect() {}, fillText() {} })
    })
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) }
  });
  try {
    const scene = new THREE.Scene();
    const entry = createParkEntryArea(scene, new Date(2026, 6, 1));
    assert.equal(entry.season, 'Summer Celebration');
    assert.ok(scene.getObjectByName('entranceForecourt'));
    assert.ok(scene.getObjectByName('stepFreeParadeRoute'));
    assert.equal(scene.getObjectsByProperty('name', 'armbandTerminal').length, ARMBAND_BOOTHS.length * 4);
    assert.ok(scene.getObjectByName('accessibleEntryCounter').position.y <= 0.8);
    for (const name of ['stepFreeEntranceApron', 'stepFreeEntranceWing']) {
      for (const surface of scene.getObjectsByProperty('name', name)) {
        assert.ok(surface.position.y + surface.geometry.parameters.height / 2 <= 0.02);
      }
    }
    assert.equal(scene.getObjectsByProperty('name', 'entranceSecurityCheckpoint').length, 2);
    assert.equal(scene.getObjectsByProperty('name', 'entranceQueueStanchion').length, 12);
    assert.equal(scene.getObjectByName('entryTrafficZone:DROP-OFF').userData.stepFree, true);
    assert.equal(scene.getObjectByName('entryTrafficZone:PICK-UP').userData.stepFree, true);
    assert.equal(ENTRANCE_FLOW.paradeHalfWidth, 4);
    assert.equal(scene.getObjectByName('stepFreeParadeRoute').userData.clearWidth, 8);
    for (const pad of scene.getObjectsByProperty('name', 'entryStepFreeZonePad')) {
      assert.ok(pad.position.y + pad.geometry.parameters.height / 2 <= 0.02);
    }
    for (const z of [28, 30, 32]) assert.equal(blockedPoint(0, z, 0.3), false);
    assert.equal(isGrassy(0, 35), false);
    assert.equal(isGrassy(ENTRANCE_FLOW.dropOff.x, ENTRANCE_FLOW.dropOff.z), false);

    const kiosk = entry.interact('armbandKiosk', ENTRANCE_FEATURES.armbandKiosk);
    assert.equal(kiosk.firstVisit, true);
    assert.equal(kiosk.openArmband, true);
    assert.equal(entry.interact('armbandKiosk', ENTRANCE_FEATURES.armbandKiosk).firstVisit, false);
    assert.equal(entry.interact('guestServices', ENTRANCE_FEATURES.guestServices).openArmband, true);
    for (const booth of ARMBAND_BOOTHS) {
      const model = scene.getObjectByName(`armbandBooth:${booth.id}`);
      assert.ok(model);
      assert.equal(model.getObjectByName('armbandBoothBody').geometry.type, 'CylinderGeometry');
      const panels = model.getObjectsByProperty('name', 'armbandBoothCanopy');
      assert.equal(panels.length, 12);
      assert.deepEqual(new Set(panels.map(panel => panel.material.color.getHexString())), new Set(PARK_BRAND_COLORS.map(color => color.slice(1))));
      for (const panel of panels) {
        assert.equal(panel.geometry.type, 'ConeGeometry');
        assert.ok(panel.geometry.parameters.radius > ARMBAND_BOOTH_RADIUS);
      }
      assert.equal(model.getObjectsByProperty('name', 'armbandTerminal').length, 4);
      assert.ok(blockedPoint(booth.x, booth.z, 0));
      for (let i = 0; i < 16; i++) {
        const angle = i * Math.PI / 8;
        const position = { x: booth.x + 2.1 * Math.cos(angle), z: booth.z + 2.1 * Math.sin(angle) };
        assert.equal(blockedPoint(position.x, position.z, 0.3), false, `${booth.id} approach ${i}`);
        assert.equal(entry.interact('armbandKiosk', position).openArmband, true);
      }
    }
    assert.equal(entry.interact('armbandKiosk', { x: 0, z: 0 }).openArmband, false);
    assert.match(entry.interact('securityCheckpoint', ENTRANCE_FEATURES.securityCheckpoint).message, /cleared/i);
    assert.match(entry.interact('fossilCompass', ENTRANCE_FEATURES.fossilCompass).message, /fossil compass/i);
    assert.match(entry.interact('guestServices', { x: 0, z: 0 }).message, /Approach/i);
    entry.update(1, { x: ENTRANCE_FEATURES.fossilCompass.x, z: ENTRANCE_FEATURES.fossilCompass.z });
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
    if (previousStorage === undefined) delete globalThis.localStorage;
    else Object.defineProperty(globalThis, 'localStorage', previousStorage);
  }
});

test('Funfair Flamingo leads seasonal parades, performs and greets nearby visitors', () => {
  const scene = new THREE.Scene();
  const mascot = createParkMascot(scene, null, 'Autumn Harvest');
  assert.equal(MASCOT_NAME, 'Funfair Flamingo');
  const float = scene.getObjectByName('midwayParadeFloat');
  assert.equal(float.userData.season, 'Autumn Harvest');
  assert.equal(float.getObjectsByProperty('name', 'paradeSeasonalPennant').length, 3);
  assert.equal(float.visible, false);
  for (const name of ['flamingoHead', 'sunglassesLens', 'fedoraCrown', 'bermudaShorts', 'colorfulShirt', 'shirtLogo', 'shirtSleeve', 'bermudaShortsLeg']) {
    assert.ok(scene.getObjectByName(name), `${name} is present`);
  }
  for (const name of ['shirtFlowerPetal', 'lobsterBib', 'lobsterBody', 'shirtCollar', 'mocktailGlass']) assert.equal(scene.getObjectsByProperty('name', name).length, 0);
  assert.ok(scene.getObjectByName('shirtSleeve'));
  assert.match(mascot.greet({ x: 10, z: 8 }), /move closer/i);
  assert.equal(mascot.greet({ x: 0, z: 38 }), `Funfair Flamingo: ${PARK_BRAND.slogan}`);
  mascot.update(1);
  assert.notEqual(scene.getObjectByName('wavingWing').parent.rotation.z, 0);
  mascot.update(25);
  assert.equal(mascot.group.userData.appearance, 'parade');
  assert.equal(float.visible, true);
  assert.equal(canJoinParade({ x: 0, z: mascot.group.position.z + 10 }, mascot.group.position, mascot.group.userData.appearance), true);
  assert.ok(mascot.group.position.z < 38 && mascot.group.position.z > -44);
  mascot.update(40);
  assert.equal(mascot.group.userData.appearance, 'performance');
  assert.equal(float.visible, true);
  assert.equal(mascot.group.position.z, -44);
  assert.equal(canJoinParade({ x: 0, z: -44 }, mascot.group.position, mascot.group.userData.appearance), true);
  assert.equal(canJoinParade({ x: 0, z: -44 }, mascot.group.position, 'greeting'), false);
  assert.equal(canJoinParade({ x: 0, z: -20 }, mascot.group.position, 'performance'), false);
  assert.match(mascot.greet({ x: 0, z: -44 }), /Let's Get This Party Started!/);
  mascot.update(60, true);
  assert.equal(scene.getObjectByName('flamingoLeg').parent.rotation.x, 0);
  mascot.update(100);
  assert.equal(mascot.group.position.z, 38);
  assert.equal(float.visible, false);
});

test('Midway Avenue is a clear north-south route with collision-matched shops and gathering areas', () => {
  assert.ok(MIDWAY_AVENUE.north < MIDWAY_AVENUE.south);
  assert.ok(MIDWAY_AVENUE.south >= 31);
  assert.equal(MIDWAY_SHOPS.length, 6);
  assert.equal(MIDWAY_FOOD_TENTS.length, 3);
  assert.equal(MIDWAY_FOOD_STALLS.length, MIDWAY_FOOD_TENTS.length);
  assert.equal(MIDWAY_FOOD_TABLES.length, MIDWAY_FOOD_TENTS.length * 2);
  assert.equal(MIDWAY_FOOD_TIE_DOWNS.length, MIDWAY_FOOD_TENTS.length * 4);
  assert.equal(MIDWAY_BENCHES.length, 4);
  for (const z of [-46, -40, -30, -24, -18, -10, 0, 10, 20, 28, 31]) {
    assert.equal(blockedPoint(MIDWAY_AVENUE.x, z, 0.3), false, `avenue blocked at z=${z}`);
    assert.equal(isGrassy(MIDWAY_AVENUE.x, z), false);
  }
  assert.equal(MIDWAY_ACCESSIBILITY.clearRouteWidth, 6);
  assert.equal(MIDWAY_ACCESSIBLE_REST_BAYS.length, MIDWAY_BENCHES.length);
  for (const bay of MIDWAY_ACCESSIBLE_REST_BAYS) assert.equal(blockedPoint(bay.x, bay.z, 0.3), false);
  for (const obstacle of MIDWAY_OBSTACLES) {
    assert.equal(blockedPoint(obstacle.x, obstacle.z, 0), true);
    assert.equal(isGrassy(obstacle.x, obstacle.z), false);
  }
  for (const tent of MIDWAY_FOOD_TENTS) {
    const inward = -Math.sign(tent.x);
    const route = findPath(tent.x + inward * 6, tent.z, tent.x, tent.z, 0.3);
    assert.ok(route.path.length, `food tent entrance blocked for ${tent.name}`);
  }
  for (const table of MIDWAY_FOOD_TABLES) {
    const tent = MIDWAY_FOOD_TENTS.find(item => item.name === table.tent);
    const inward = -Math.sign(tent.x);
    const route = findPath(tent.x + inward * 6, tent.z, table.x - Math.sign(table.x) * 2, table.z, 0.3);
    assert.ok(route.path.length, `picnic table inaccessible for ${table.tent}`);
  }
  for (const link of MIDWAY_LINKS) {
    for (let step = 0; step <= 10; step++) {
      const progress = step / 10;
      const { x, z } = linkPoint(link, progress);
      if (Math.hypot(x - PREHISTORIC_PARADE.x, z - PREHISTORIC_PARADE.z) <= PREHISTORIC_PARADE.radius + 1e-9) continue;
      assert.equal(blockedPoint(x, z, 0.3), false, `ride connection blocked at (${x}, ${z})`);
    }
  }
});

test('new ride routes have continuous tangent turns and clear walkway widths', () => {
  for (const route of [TEA_PARTY_LINKS, BUMBLEBEE_LINKS]) {
    assert.ok(route.some(link => link.curve));
    for (let i = 0; i < route.length; i++) {
      const link = route[i];
      if (i) {
        const previous = route[i - 1];
        assert.ok(Math.hypot(previous.to.x - link.from.x, previous.to.z - link.from.z) < 1e-8);
        const before = linkPoint(previous, 0.99999), after = linkPoint(link, 0.00001);
        const a = { x: previous.to.x - before.x, z: previous.to.z - before.z };
        const b = { x: after.x - link.from.x, z: after.z - link.from.z };
        assert.ok((a.x * b.x + a.z * b.z) / (Math.hypot(a.x, a.z) * Math.hypot(b.x, b.z)) > 0.99999);
      }
      for (let step = 0; step <= 50; step++) {
        const t = step / 50, p = linkPoint(link, t);
        const before = linkPoint(link, Math.max(0, t - 0.00001));
        const after = linkPoint(link, Math.min(1, t + 0.00001));
        const dx = after.x - before.x, dz = after.z - before.z, length = Math.hypot(dx, dz);
        for (const side of [-1, 0, 1]) {
          assert.equal(blockedPoint(p.x - side * dz / length * link.width / 2, p.z + side * dx / length * link.width / 2, 0.3), false);
        }
      }
    }
  }
  assert.throws(() => roundedWalkway([{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 2, z: 2 }], 1));
});

test('Midway Avenue signage and seasonal stage animate and respond to nearby players', () => {
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        fillRect() {},
        strokeRect() {},
        fillText() {}
      })
    }),
    createElementNS: () => ({ addEventListener() {}, removeEventListener() {} })
  };
  try {
    assert.equal(midwaySeason(new Date(2026, 0, 1)).name, 'Winter Lights');
    assert.equal(midwaySeason(new Date(2026, 3, 1)).name, 'Spring Bloom');
    assert.equal(midwaySeason(new Date(2026, 6, 1)).name, 'Summer Celebration');
    assert.equal(midwaySeason(new Date(2026, 9, 1)).name, 'Autumn Harvest');

    const scene = new THREE.Scene();
    const avenue = createMidwayAvenue(scene, new Date(2026, 6, 1));
    const pavement = scene.getObjectByName('midwayPavement');
    const stage = scene.getObjectByName('midwayStage');
    const performer = scene.getObjectByName('midwayPerformer');
    const sculpture = scene.getObjectByName('midwayLightSculpture');
    assert.ok(pavement);
    assert.equal(pavement.userData.stepFree, true);
    assert.ok(pavement.position.y + pavement.geometry.parameters.height / 2 <= 0.02);
    assert.ok(pavement.userData.clearRouteWidth >= MIDWAY_ACCESSIBILITY.clearRouteWidth);
    assert.equal(scene.getObjectByName('midwayStepFreeGuideStrip').userData.stepFree, true);
    assert.equal(scene.getObjectByName('midwayStepFreeGuideStrip').material.emissive.getHexString(), '9be8ff');
    assert.equal(scene.getObjectsByProperty('name', 'midwayGlowPathwayEdge').length, 2);
    assert.equal(scene.getObjectsByProperty('name', 'midwayGlowRideConnectionEdges').length, MIDWAY_LINKS.length);
    assert.equal(scene.getObjectsByProperty('name', 'midwayAccessibleRestBay').length, 4);
    assert.ok(scene.getObjectsByProperty('name', 'midwayAccessibleRestSurface').every(surface =>
      surface.position.y + surface.geometry.parameters.height / 2 <= 0.01
    ));
    assert.ok(stage);
    assert.ok(stage.children.some(child => child.material?.map));
    const souvenirs = scene.getObjectByName('midwayShop:Park Souvenirs');
    assert.ok(souvenirs.children.some(child => child.material?.map));
    assert.ok(souvenirs.getObjectByName('mascotSouvenirPoster'));
    assert.ok(souvenirs.getObjectByName('mascotSouvenirShirt'));
    assert.ok(performer);
    assert.ok(sculpture);
    assert.equal(scene.children.filter(o => o.name.startsWith('midwayShop:')).length, 3);
    assert.equal(scene.children.filter(o => o.name.startsWith('midwayFoodTent:')).length, 0);
    assert.equal(scene.children.filter(o => o.name === 'midwayRideConnection').length, MIDWAY_LINKS.length);
    assert.equal(avenue.season, 'Summer Celebration');

    const performerY = performer.position.y;
    avenue.update(1, { x: -5.9, z: -47 });
    assert.notEqual(performer.position.y, performerY);
    assert.ok(sculpture.children[0].material.emissiveIntensity > 1);
    const rotation = sculpture.rotation.y;
    avenue.update(2, { x: 30, z: 30 });
    assert.notEqual(sculpture.rotation.y, rotation);
    assert.ok(sculpture.children[0].material.emissiveIntensity < 1.1);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('Midway food tents render AngelScript models with staff, seating, lights, and tie-down barricades', async () => {
  const [wasm, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const runtime = await createRuntime({ wasmBinary: wasm });
  const { foodTent: foodTentParts, walkwayCurve } = buildParkDetails(runtime, script);
  const previousDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        fillRect() {},
        strokeRect() {},
        fillText() {}
      })
    }),
    createElementNS: () => ({ addEventListener() {}, removeEventListener() {} })
  };
  try {
    const scene = new THREE.Scene();
    createMidwayAvenue(scene, new Date(2026, 6, 1), foodTentParts, walkwayCurve);
    const curvedLinks = MIDWAY_LINKS.filter(link => link.curve);
    for (const [curveData, source] of [[walkwayCurve, 'AngelScript'], [null, 'fallback']]) {
      const pathsScene = source === 'AngelScript' ? scene : new THREE.Scene();
      if (!curveData) createMidwayAvenue(pathsScene, new Date(2026, 6, 1));
      const curves = pathsScene.children.filter(object => object.name === 'midwayRideConnection' && object.userData.curveSource);
      assert.equal(curves.length, curvedLinks.length);
      curves.forEach((path, i) => {
        assert.equal(path.userData.curveSource, source);
        const positions = path.geometry.getAttribute('position'), normals = path.geometry.getAttribute('normal');
        assert.ok(normals.getY(0) > 0.99);
        for (const [vertex, expected] of [[0, curvedLinks[i].from], [positions.count - 2, curvedLinks[i].to]]) {
          const x = (positions.getX(vertex) + positions.getX(vertex + 1)) / 2;
          const z = (positions.getZ(vertex) + positions.getZ(vertex + 1)) / 2;
          assert.ok(Math.hypot(x - expected.x, z - expected.z) < 1e-5);
        }
      });
    }
    const names = [], staff = [];
    scene.traverse(object => {
      names.push(object.name);
      if (object.userData.role === 'food-vendor-attendant') staff.push(object);
    });
    assert.equal(scene.children.filter(object => object.name.startsWith('midwayFoodTent:')).length, 3);
    assert.equal(scene.getObjectsByProperty('name', 'midwayFoodTentCanopyPanel').length, 24);
    const canopyNormal = scene.getObjectByName('midwayFoodTentCanopyPanel').geometry.getAttribute('normal');
    assert.ok(canopyNormal.getY(0) > 0, 'AngelScript tent panels face upward for lighting');
    assert.equal(scene.getObjectsByProperty('name', 'midwayFoodTentStringLight').length, 24);
    assert.equal(names.filter(name => name.startsWith('midwayFoodPicnicTable:')).length, 6);
    assert.equal(staff.length, 3);
    assert.ok(staff.every(attendant => attendant.userData.monitorsDiningArea));
    assert.equal(names.filter(name => name.startsWith('midwayFoodTieDownBarricade:')).length, 12);
    assert.ok(scene.getObjectsByProperty('name', 'midwayFoodTentStall:Sweet Treats').length);
    assert.ok(scene.getObjectsByProperty('name', 'midwayFoodTentAttendant:Sweet Treats').length);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
