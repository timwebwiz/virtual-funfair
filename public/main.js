import * as THREE from 'three';
import { buildAvatar, defaultAvatar, animateAvatar, EMOTES, MOODS } from './avatar.js';
import { createSpeech, speechAt } from './speech.js';
import { createVoice } from './voice.js';
import { createEyeReflections } from './eye-reflections.js';
import { LEVELS, levelFor, statsFor, Vitals, tripChance, feelTemp, moodFromChat, effectiveMood, IDLE_EMOTE, balanceFor, stumbleRate, slopeSpeed, cognitiveLoad, focusState } from './playerstate.js';
import { HILLS, MUD, heightAt, slopeAlong, onMud } from './terrain.js';
import { detectDevice, pollGamepad, QualityGovernor, applyParkQuality } from './device.js';
import { Needs, FACILITIES, RIDES, BUMBLEBEE, WEB_SLINGER, TEA_PARTY, MEGASAURUS, PREHISTORIC_PARADE, RIDE_APPROACHES, RIDE_BARRIERS, LADDER, nearLadder, nearbyFacility, elevatedBoardingHeight, paradeFenceBlocks, isWetFooting, scoreTiming, rideNameInSentence } from './activities.js';
import { advanceMegasaurus, createMegasaurusCabin, createMegasaurusSupports, createMegasaurusTheme } from './megasaurus.js';
import { createPrehistoricParade } from './prehistoric-parade.js';
import { createBumblebee, createBumblebeeClock } from './bumblebee.js';
import { createWebSlinger } from './web-slinger.js';
import { createTeaParty } from './tea-party.js';
import { createRideClock } from './ride-clock.js';
import { nonSlipMaterial } from './ride-surfaces.js';
import { createRideSigns } from './ride-signage.js';
import { createParkLights } from './ride-lights.js';
import { paradeTravel, advanceParadeAngle, createParadeClock } from './parade-motion.js';
import { initArmband } from './armband.js';
import { initInventory } from './inventory.js';
import { initShop, createVendorDisplays } from './shop.js';
import { loadShopModels } from './shop-models.js';
import { createNature } from './nature.js';
import { createNatureEducation } from './nature-education.js';
import { loadWildlifeModels } from './wildlife-models.js';
import { addModelParts } from './model-parts.js';
import { createSky } from './sky.js';
import { createMidwayAvenue } from './midway-avenue.js';
import { createParkEntryArea } from './park-entry.js';
import { createParkEntrance } from './park-branding.js';
import { localClockMinutes } from './park-hours.js';
import { PARK_BRAND, PARK_GLOW_BLUE } from './park-brand.js';
import { createParkAudio } from './park-audio.js';
import { createParkAmbience } from './park-ambience.js';
import { canJoinParade, createParkMascot, PARADE_JOIN_RANGE } from './park-mascot.js';
import { createParkCameras, renderCameraView } from './park-cameras.js';
import { cameraSpec, showName } from './camera-settings.js';
import { createCameraControls } from './camera-controls.js';

const footingAt = (x, z) => Math.max(heightAt(x, z), elevatedBoardingHeight(x, z));
const dev = detectDevice();
import { initCustomizer } from './customizer.js';

const $ = id => document.getElementById(id);
let avatar = defaultAvatar();
try { avatar = { ...avatar, ...JSON.parse(localStorage.getItem('vf-avatar') || '{}') }; } catch {}
const hadSavedPhoto = Object.hasOwn(avatar, 'face') || Object.hasOwn(avatar, 'usePhoto');
delete avatar.face;
delete avatar.usePhoto;
let xp = +localStorage.getItem('vf-xp') || 0;
avatar.level = levelFor(xp);
const stars = l => (l ? ' ' + '★'.repeat(l) : '');
$('name').value = localStorage.getItem('vf-name') || '';
const saveAvatar = () => { try { localStorage.setItem('vf-avatar', JSON.stringify(avatar)); } catch {} };
if (hadSavedPhoto) saveAvatar();
let onAvatarChange = () => {};
let parkDetails = null;
let cameraRows;
const customizer = initCustomizer({ root: $('custom'), get: () => avatar, set: a => { avatar = a; saveAvatar(); }, getModelDetails: () => parkDetails?.avatar });
const openCustom = () => { $('custom').style.display = 'flex'; customizer.show(); };
const closeCustom = () => { $('custom').style.display = 'none'; customizer.hide(); onAvatarChange(); };
$('custBtn').onclick = openCustom; $('custDone').onclick = closeCustom;
let rideAudio = null;

$('go').onclick = async () => {
  $('go').disabled = true;
  if (typeof AudioContext !== 'undefined') rideAudio = new AudioContext();
  $('msg').textContent = 'Loading park models…';
  let models = null;
  try {
    const result = await loadWildlifeModels();
    models = result.models; parkDetails = result.details; cameraRows = result.camera || undefined;
    if (result.errors.length) {
      console.error('Unable to generate AngelScript models:', result.errors.join('; '));
      $('natureRuntimeStatus').textContent = 'Some AngelScript models are unavailable; using simpler models.';
    }
  }
  catch (error) {
    console.error('Unable to load AngelScript models:', error);
    $('natureRuntimeStatus').textContent = 'AngelScript models unavailable; using simplified models.';
  }
  try { await loadShopModels(); }
  catch (error) { console.error('Unable to load AngelScript shop models:', error); }
  $('ui').style.display = 'none'; localStorage.setItem('vf-name', $('name').value);
  start($('name').value || 'Guest', models);
};

// ---------- World ----------
function start(name, models) {
  const parkAudio = createParkAudio(rideAudio);
  const ambience = createParkAmbience(rideAudio);
  const setAmbience = async requested => {
    try {
      const enabled = await ambience.setEnabled(requested);
      $('parkAmbienceToggle').textContent = `🐦 Park ambience: ${enabled ? 'On' : 'Off'}`;
      $('parkAmbienceToggle').setAttribute('aria-pressed', String(enabled));
    } catch (error) {
      console.error('Unable to change park ambience:', error);
      $('parkAudioStatus').textContent = error.message || 'Park ambience could not be started.';
    }
  };
  $('parkAmbienceToggle').onclick = () => setAmbience(!ambience.enabled);
  // The context was created by the Enter button, so ambience may start with the park.
  if (rideAudio) setAmbience(true);
  $('parkMusicToggle').onclick = async () => {
    try {
      const enabled = await parkAudio.setMusicEnabled(!parkAudio.enabled);
      $('parkMusicToggle').textContent = `🎵 Park music: ${enabled ? 'On' : 'Off'}`;
      $('parkMusicToggle').setAttribute('aria-pressed', String(enabled));
      $('parkAudioStatus').textContent = enabled
        ? 'Original park theme music is on.'
        : 'Park music is off.';
    } catch (error) {
      console.error('Unable to change park audio:', error);
      $('parkAudioStatus').textContent = error.message || 'Park audio could not be started.';
    }
  };
  $('parkEffectsToggle').onclick = async () => {
    try {
      const enabled = await parkAudio.setEffectsEnabled(!parkAudio.effectsEnabled);
      $('parkEffectsToggle').textContent = `🔔 Ride sound effects: ${enabled ? 'On' : 'Off'}`;
      $('parkEffectsToggle').setAttribute('aria-pressed', String(enabled));
      $('parkAudioStatus').textContent = enabled
        ? 'Ride sound effects and nearby prehistoric wildlife and foliage sounds are on.'
        : 'Ride sound effects are off.';
    } catch (error) {
      console.error('Unable to change park sound effects:', error);
      $('parkAudioStatus').textContent = error.message || 'Park sound effects could not be started.';
    }
  };
  $('parkWelcomeAnnouncement').onclick = () => {
    if (!parkAudio.announceWelcome()) {
      $('parkAudioStatus').textContent = 'Spoken announcements are unavailable in this browser.';
      return;
    }
    $('parkAudioStatus').textContent = `${PARK_BRAND.name}. ${PARK_BRAND.slogan}`;
  };
  $('parkAnnouncementsToggle').onclick = () => {
    const requested = $('parkAnnouncementsToggle').getAttribute('aria-pressed') !== 'true';
    const enabled = parkAudio.setAnnouncementsEnabled(requested);
    $('parkAnnouncementsToggle').textContent = `📣 Ride announcements: ${enabled ? 'On' : 'Off'}`;
    $('parkAnnouncementsToggle').setAttribute('aria-pressed', String(enabled));
    $('parkAudioStatus').textContent = requested && !enabled
      ? 'Spoken announcements are unavailable in this browser.'
      : enabled ? 'Spoken ride announcements are on.' : 'Spoken ride announcements are off.';
  };

  const cameraSettings = cameraSpec(cameraRows);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const eyeReflections = createEyeReflections(renderer, scene);
  scene.background = new THREE.Color('#87ceeb');
  scene.fog = new THREE.Fog('#87ceeb', 40, 120);
  const parkEntrance = createParkEntrance(scene, undefined, parkDetails?.entrance);
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 300);
  const skyDome = createSky(scene);
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

  scene.add(new THREE.HemisphereLight('#fff', '#556', 0.55));
  const sun = new THREE.DirectionalLight('#fff', 2.2);
  sun.position.set(30, 50, 20); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 450 });
  sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  scene.add(sun);

  // Shadow flags for meshes added after setup (avatars, NPCs, nature); sprites, points, grass and transparent surfaces are skipped.
  let shadowScanAt = 0;
  const scanShadows = now => {
    if (now - shadowScanAt < 2000) return;
    shadowScanAt = now;
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.userData.shadowScanned) return;
      o.userData.shadowScanned = true;
      if (o.material?.transparent) return;
      o.castShadow = true; o.receiveShadow = true;
    });
  };

  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 64), new THREE.MeshStandardMaterial({ color: '#5aa95a' }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const seasonalGround = [{ material: ground.material, color: ground.material.color.clone() }];
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(22, 64), new THREE.MeshStandardMaterial({ color: '#d9c9a3' }));
  plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.01; plaza.receiveShadow = true; scene.add(plaza);
  const midwayAvenue = createMidwayAvenue(scene, undefined, parkDetails?.foodTent, parkDetails?.walkwayCurve);
  createVendorDisplays(scene);
  const parkEntry = createParkEntryArea(scene);
  const mascot = createParkMascot(scene, parkDetails, midwayAvenue.season);

  // hills (matching terrain.js) and mud patches
  for (const o of HILLS) {
    const pts = []; for (let i = 0; i <= 24; i++) { const r = o.r * (1 - i / 24); pts.push(new THREE.Vector2(r, o.h * 0.5 * (1 + Math.cos(Math.PI * r / o.r)))); }
    const geometry = new THREE.LatheGeometry(pts, 48);
    const vertices = geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) vertices.setY(i, heightAt(o.x + vertices.getX(i), o.z + vertices.getZ(i)));
    geometry.computeVertexNormals();
    const hill = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#4f9a4f' }));
    hill.position.set(o.x, 0, o.z); hill.receiveShadow = true; hill.castShadow = true; scene.add(hill);
    seasonalGround.push({ material: hill.material, color: hill.material.color.clone() });
  }
  for (const o of MUD) {
    const mud = new THREE.Mesh(new THREE.CircleGeometry(o.r, 32), new THREE.MeshStandardMaterial({ color: '#6b4a2b', roughness: 1 }));
    mud.rotation.x = -Math.PI / 2; mud.position.set(o.x, 0.02 + heightAt(o.x, o.z), o.z); mud.receiveShadow = true; scene.add(mud);
    seasonalGround.push({ material: mud.material, color: mud.material.color.clone() });
  }
  const nature = createNature(scene, models, parkDetails);
  let natureDay = '';
  const updateNatureSeason = date => {
    const day = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    if (day === natureDay) return;
    natureDay = day;
    const { snow } = nature.setSeason(date);
    for (const { material, color } of seasonalGround) material.color.copy(color).lerp(new THREE.Color('#edf4f6'), snow);
  };
  updateNatureSeason(new Date());
  const natureEducation = createNatureEducation();
  const buildPad = p => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(p.r * 2, 0.06, p.r * 2), new THREE.MeshStandardMaterial({ color: '#ffd400', emissive: '#7a6500' }));
    pad.position.set(p.x, 0.04, p.z); pad.receiveShadow = true; scene.add(pad);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 8), new THREE.MeshStandardMaterial({ color: '#555' })); post.position.set(p.x - p.r, 1.1, p.z - p.r); scene.add(post);
  };

  // The Megasaurus
  const megasaurusTheme = createMegasaurusTheme(scene, parkDetails, parkAudio.playDinosaurCall);
  const wheelMount = new THREE.Group();
  wheelMount.position.set(MEGASAURUS.x, MEGASAURUS.height, MEGASAURUS.z);
  wheelMount.rotation.y = MEGASAURUS.yaw;
  scene.add(wheelMount);
  createMegasaurusSupports(wheelMount, parkDetails?.wheelSupports);
  const wheel = new THREE.Group();
  wheelMount.add(wheel);
  let wheelTargetAngle = null;
  if (parkDetails) addModelParts(wheel, parkDetails.wheel, [
    new THREE.MeshStandardMaterial({ color: '#b8c2c7', metalness: 0.6, roughness: 0.3 }),
    new THREE.MeshStandardMaterial({ color: '#f3d16b', metalness: 0.5, roughness: 0.35 })
  ], 'scriptedWheel');
  const ring = new THREE.Mesh(new THREE.TorusGeometry(10, 0.25, 12, 64), new THREE.MeshStandardMaterial({ color: PARK_BRAND.maroon, metalness: 0.35 }));
  wheel.add(ring);
  const cabins = [], cabinRestraints = [], wheelLights = [];
  const wheelBulbMaterial = () => new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.1, roughness: 0.25 });
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), wheelBulbMaterial());
    bulb.position.set(Math.cos(a) * 10, Math.sin(a) * 10, 0.28); wheel.add(bulb); wheelLights.push(bulb);
  }
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 20), new THREE.MeshStandardMaterial({ color: '#ccc' }));
    spoke.rotation.z = a; wheel.add(spoke);
    const hangerLength = MEGASAURUS.cabinOffset - 1.15;
    const hanger = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, hangerLength, 8),
      new THREE.MeshStandardMaterial({ color: '#b8c2c7', metalness: 0.6, roughness: 0.3 })
    );
    hanger.rotation.x = Math.PI / 2;
    hanger.position.set(Math.cos(a) * 10, Math.sin(a) * 10, hangerLength / 2);
    wheel.add(hanger);
    const { cabin: cab, restraint } = createMegasaurusCabin(parkDetails?.wheelCabin);
    cabinRestraints.push(restraint);
    cab.position.set(Math.cos(a) * 10, Math.sin(a) * 10, MEGASAURUS.cabinOffset); cab.castShadow = true; wheel.add(cab); cabins.push(cab);
  }
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 26), new THREE.MeshStandardMaterial({ color: '#555' }));
    leg.position.set(0, 0, s * 2); leg.rotation.x = s * 0.15; leg.castShadow = true; wheelMount.add(leg);
  }

  const beacons = Object.keys(RIDES).map(() => new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffb000', emissive: '#ffb000' })));
  beacons[0].position.set(MEGASAURUS.x, 25, MEGASAURUS.z); beacons[1].position.set(PREHISTORIC_PARADE.x, 9.2, PREHISTORIC_PARADE.z); beacons[2].position.set(BUMBLEBEE.x, 6, BUMBLEBEE.z); beacons[3].position.set(WEB_SLINGER.x, 6, WEB_SLINGER.z); beacons[4].position.set(TEA_PARTY.x, 6, TEA_PARTY.z); beacons.forEach(b => { b.visible = false; scene.add(b); });

  const parade = createPrehistoricParade(scene, parkDetails, parkAudio.playDinosaurCall, parkAudio.playFoliageRustle);
  const { carousel, seats: paradeSeats, restraints: paradeRestraints } = parade;
  let paradeTargetAngle = null, paradeElapsed = 0;
  const paradeClock = createParadeClock();
  const bumblebee = createBumblebee(scene, parkDetails);
  const webSlinger = createWebSlinger(scene, parkDetails);
  const teaParty = createTeaParty(scene, parkDetails);
  const parkLights = createParkLights(scene, {
    wheel: { 1: wheel },
    carousel: { 1: carousel },
    bumblebee: { 0: bumblebee.root, 1: bumblebee.tilt },
    webSlinger: { 0: webSlinger.root, 1: webSlinger.tilt },
    teaParty: { 0: teaParty.root, 1: teaParty.tilt }
  }, parkDetails?.parkLights);
  const beeClock = createBumblebeeClock();
  const spiderClock = createRideClock(WEB_SLINGER.cycleSeconds), teaClock = createRideClock(TEA_PARTY.cycleSeconds);
  const teaAngles = Array(TEA_PARTY.cars).fill(0);
  const parkCameras = createParkCameras(scene, cabins, paradeSeats, innerWidth / innerHeight);
  addEventListener('resize', () => parkCameras.resize(innerWidth / innerHeight));

  // ---------- Players ----------
  const others = new Map();
  const nameTag = text => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = '#0008'; x.fillRect(0, 0, 256, 64);
    x.fillStyle = '#fff'; x.font = '32px sans-serif'; x.textAlign = 'center'; x.fillText(text, 128, 44);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
    s.scale.set(1.2, 0.3, 1); s.position.y = 2.2; return s;
  };
  // People's tags stay hidden until updateNameTag reveals them.
  const personTag = text => { const t = nameTag(text); t.material.fog = false; t.visible = false; return t; };
  const tagged = (g, text) => { const t = personTag(text); t.position.y = (g.userData.top || 2) + 0.25; g.add(t); g.nameTag = t; return t; };
  const taggedSelf = (g, text) => { const t = tagged(g, text); t.visible = true; return t; };
  const revealName = (g, seconds = cameraSettings.names.seconds) => { if (g) g.revealedUntil = performance.now() + seconds * 1000; };
  const updateNameTag = (g, name, group, now) => {
    const distance = Math.hypot(g.position.x - me.position.x, g.position.z - me.position.z);
    const grouped = group.has(String(name).toLowerCase());
    const tag = g.nameTag, scale = grouped ? Math.max(1, distance / cameraSettings.names.interaction) : 1;
    tag.visible = showName({ distance, grouped, revealedUntil: g.revealedUntil, now, near: cameraSettings.names.near });
    // Group members stay readable across the park, including behind scenery.
    tag.material.depthTest = !grouped; tag.renderOrder = grouped ? 10 : 0;
    tag.scale.set(1.2 * scale, 0.3 * scale, 1);
  };
  const makePlayer = p => {
    const g = buildAvatar(p.avatar || defaultAvatar(), eyeReflections.texture, parkDetails?.avatar);
    tagged(g, p.name + stars(p.avatar && p.avatar.level)); g.position.set(p.x, 0, p.z);
    g.userData = { tx: p.x, tz: p.z, try: p.ry, moving: false, name: p.name };
    scene.add(g); others.set(p.id, g); return g;
  };

  const buildStation = st => {
    const g = new THREE.Group();
    const wall = new THREE.MeshStandardMaterial({ color: '#f8f9fa', roughness: 0.95 });
    const mortar = new THREE.MeshStandardMaterial({ color: '#d4d9df', roughness: 1 });
    const red = new THREE.MeshStandardMaterial({ color: '#d62828', emissive: '#8f1010', emissiveIntensity: 0.25 });
    const add = (geometry, material, x, y, z) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh;
    };
    add(new THREE.BoxGeometry(4.84, 0.2, 3.84), new THREE.MeshStandardMaterial({ color: '#d9dde1' }), 0, 0.1, 0);
    add(new THREE.BoxGeometry(0.16, 3, 4), wall, -2.42, 1.6, 0);
    add(new THREE.BoxGeometry(0.16, 3, 4), wall, 2.42, 1.6, 0);
    add(new THREE.BoxGeometry(5, 3, 0.16), wall, 0, 1.6, -1.92);
    for (const x of [-1.7, 1.7]) {
      const direction = Math.sign(x);
      add(new THREE.BoxGeometry(0.36, 3, 0.16), wall, x - direction * 0.62, 1.6, 1.92);
      add(new THREE.BoxGeometry(0.36, 3, 0.16), wall, x + direction * 0.62, 1.6, 1.92);
      add(new THREE.BoxGeometry(0.88, 1.46, 0.16), wall, x, 0.73, 1.92);
      add(new THREE.BoxGeometry(0.88, 0.86, 0.16), wall, x, 2.57, 1.92);
    }
    add(new THREE.BoxGeometry(1.8, 0.65, 0.16), wall, 0, 2.675, 1.92);
    add(new THREE.BoxGeometry(5.2, 0.22, 4.2), wall, 0, 3.21, 0);

    for (const x of [-2.51, 2.51]) {
      for (let y = 0.5; y < 3; y += 0.5) add(new THREE.BoxGeometry(0.015, 0.018, 3.85), mortar, x, y, 0);
      for (let row = 0; row < 6; row++) {
        const offset = row % 2 ? 0.5 : 0;
        for (let z = -1.5 + offset; z <= 1.5; z += 1) add(new THREE.BoxGeometry(0.018, 0.48, 0.018), mortar, x, row * 0.5 + 0.25, z);
      }
    }
    for (let y = 0.5; y < 3; y += 0.5) add(new THREE.BoxGeometry(4.85, 0.018, 0.015), mortar, 0, y, -2.01);
    for (let row = 0; row < 6; row++) {
      const offset = row % 2 ? 0.5 : 0;
      for (let x = -2; x <= 2; x += 1) add(new THREE.BoxGeometry(0.018, 0.48, 0.018), mortar, x + offset, row * 0.5 + 0.25, -2.01);
    }

    const glass = new THREE.MeshStandardMaterial({ color: '#9bd8f2', emissive: '#367a96', emissiveIntensity: 0.15, transparent: true, opacity: 0.55, roughness: 0.2, depthWrite: false });
    const frame = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.7 });
    for (const x of [-1.7, 1.7]) {
      add(new THREE.BoxGeometry(1.08, 0.88, 0.08), frame, x, 1.8, 2.04);
      add(new THREE.BoxGeometry(0.88, 0.68, 0.035), glass, x, 1.8, 2.1);
      add(new THREE.BoxGeometry(0.04, 0.68, 0.04), frame, x, 1.8, 2.13);
      add(new THREE.BoxGeometry(0.88, 0.04, 0.04), frame, x, 1.8, 2.13);
    }

    const doorFrame = new THREE.MeshStandardMaterial({ color: '#526575', roughness: 0.75 });
    for (const x of [-0.95, 0.95]) add(new THREE.BoxGeometry(0.12, 2.35, 0.14), doorFrame, x, 1.375, 2.08);
    add(new THREE.BoxGeometry(2, 0.12, 0.14), doorFrame, 0, 2.35, 2.08);
    for (const z of [-2.04, 2.08]) {
      add(new THREE.BoxGeometry(1.3, 0.26, 0.08), red, 0, 2.62, z);
      add(new THREE.BoxGeometry(0.26, 0.82, 0.08), red, 0, 2.62, z);
    }
    const stationTag = nameTag(st.name.toUpperCase());
    stationTag.scale.set(2.4, 0.6, 1); g.add(at(stationTag, 0, 3.62, 2.1));

    const cabinet = new THREE.MeshStandardMaterial({ color: '#f2f4f6', roughness: 0.8 });
    add(new THREE.BoxGeometry(0.8, 1.45, 0.55), cabinet, -1.45, 0.95, -0.95);
    add(new THREE.BoxGeometry(0.52, 0.46, 0.04), red, -1.45, 1.05, -0.65);
    add(new THREE.BoxGeometry(0.38, 0.1, 0.05), frame, -1.45, 1.05, -0.62);
    add(new THREE.BoxGeometry(0.1, 0.38, 0.05), frame, -1.45, 1.05, -0.62);
    add(new THREE.BoxGeometry(0.72, 0.08, 0.5), doorFrame, 1.42, 0.75, -1.1);
    for (const y of [0.98, 1.24, 1.5]) add(new THREE.BoxGeometry(0.72, 0.035, 0.5), frame, 1.42, y, -1.1);
    for (const y of [1.05, 1.31, 1.57]) add(new THREE.BoxGeometry(0.2, 0.18, 0.2), red, 1.42, y, -1.1);

    const stretcherFrame = new THREE.MeshStandardMaterial({ color: '#aeb8c4', metalness: 0.55, roughness: 0.45 });
    add(new THREE.BoxGeometry(1.65, 0.12, 0.62), new THREE.MeshStandardMaterial({ color: '#f4f1ec' }), 0.25, 0.82, 0.65);
    add(new THREE.BoxGeometry(1.8, 0.08, 0.72), stretcherFrame, 0.25, 0.72, 0.65);
    for (const x of [-0.48, 0.98]) for (const z of [0.39, 0.91]) {
      add(new THREE.CylinderGeometry(0.035, 0.035, 0.52, 8), stretcherFrame, x, 0.42, z);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 12), stretcherFrame);
      wheel.rotation.y = Math.PI / 2; wheel.position.set(x, 0.18, z); g.add(wheel);
    }
    g.position.set(st.x, 0, st.z); g.lookAt(0, 0, 0); scene.add(g);
    g.position.set(st.x, 0, st.z); g.lookAt(0, 0, 0); scene.add(g);
  };
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  let sportBall = null, gameBall = null, shot = null;
  for (const f of FACILITIES) {
    const marker = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.1, 24), new THREE.MeshStandardMaterial({ color: f.color }));
    marker.add(at(base, 0, 0.05, 0));
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2, 0.12), new THREE.MeshStandardMaterial({ color: '#dddddd' }));
    marker.add(at(post, 0, 1, 0)); marker.add(at(nameTag(f.label), 0, 2.4, 0));
    if (['food', 'drink', 'restroom'].includes(f.id)) {
      const booth = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.8, 0.7), new THREE.MeshStandardMaterial({ color: f.color }));
      marker.add(at(booth, 0, 0.95, -0.65));
      const front = new THREE.Mesh(new THREE.BoxGeometry(0.7, f.id === 'restroom' ? 1.35 : 0.5, 0.04), new THREE.MeshStandardMaterial({ color: '#e8e5d8' }));
      marker.add(at(front, 0, f.id === 'restroom' ? 0.75 : 1.3, -0.27));
    }
    if (f.id === 'game') {
      const target = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 8, 24), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
      marker.add(at(target, 0, 1.4, 0));
      gameBall = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshStandardMaterial({ color: '#ffd23f' }));
      marker.add(at(gameBall, 0.5, 0.3, 1.3));
    }
    if (f.id === 'sport') {
      sportBall = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
      marker.add(at(sportBall, 0.55, 0.3, 0.3));
      for (const x of [-0.8, 0.8]) marker.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), new THREE.MeshStandardMaterial({ color: '#ffffff' })), x, 0.5, -2.5));
    }
    marker.position.set(f.x, heightAt(f.x, f.z), f.z); scene.add(marker);
  }
  const buildRideApproach = ({ ride, x, z: entranceZ, depth, width, rampDepth }) => {
    const color = { wheel: '#e63946', carousel: '#e9b949', bumblebee: '#f4accb', webSlinger: '#984ed1', teaParty: '#e65da7' }[ride], treadSurface = nonSlipMaterial('#c4a574');
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, depth), treadSurface);
    deck.name = `nonSlipApproach:${ride}`;
    deck.position.set(x, 0.08, entranceZ - depth / 2); deck.receiveShadow = true; scene.add(deck);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, rampDepth), treadSurface);
    ramp.name = `nonSlipRamp:${ride}`;
    ramp.position.set(x, 0.08, entranceZ - depth - rampDepth / 2); ramp.rotation.x = -Math.atan2(0.16, rampDepth); ramp.receiveShadow = true; scene.add(ramp);
    const treadMaterial = new THREE.MeshStandardMaterial({ color: '#725f46', roughness: 1 });
    for (let z = entranceZ - depth + 0.25; z < entranceZ - 0.1; z += 0.35) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.015, 0.025), treadMaterial);
      tread.position.set(x, 0.164, z); scene.add(tread);
    }
    const railMaterial = new THREE.MeshStandardMaterial({ color, metalness: 0.25, roughness: 0.55 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, depth), railMaterial);
      rail.position.set(x + side * 1.8, 0.55, entranceZ - depth / 2); rail.castShadow = true; scene.add(rail);
      for (let z = entranceZ - depth + 0.3; z <= entranceZ; z += 1.5) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 8), railMaterial);
        post.position.set(x + side * 1.8, 0.53, z); post.castShadow = true; scene.add(post);
      }
    }
    const glowMaterial = new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.4 });
    const entrance = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.08, 0.5), glowMaterial);
    entrance.position.set(x, 0.2, entranceZ); scene.add(entrance);
    for (const z of [-0.16, 0, 0.16]) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.015, 0.025), treadMaterial);
      tread.position.set(x, 0.248, entranceZ + z); scene.add(tread);
    }
    const pathEdges = new THREE.Group();
    pathEdges.name = 'rideGlowPathwayEdges';
    pathEdges.position.set(x, 0.18, entranceZ - depth / 2);
    for (const side of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, depth), glowMaterial);
      edge.position.x = side * 1.72;
      pathEdges.add(edge);
    }
    scene.add(pathEdges);
  };
  RIDE_APPROACHES.filter(({ ride }) => !['bumblebee', 'webSlinger', 'teaParty'].includes(ride)).forEach(buildRideApproach);
  // The Prehistoric Parade has its own modeled safety fence and gate.
  for (const barrier of RIDE_BARRIERS.filter(({ ride }) => ride !== 'carousel')) {
    const material = new THREE.MeshStandardMaterial({ color: '#f1b51c', roughness: 0.6, metalness: 0.25 });
    for (const y of [0.28, 0.68, 1.08]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(barrier.width, 0.12, barrier.length), material);
      rail.name = `rideBarricade:${barrier.ride}`;
      rail.position.set(barrier.x, y, barrier.z); rail.castShadow = true; scene.add(rail);
    }
    const alongX = barrier.width > barrier.length, span = alongX ? barrier.width : barrier.length;
    for (let offset = -span / 2; offset <= span / 2; offset += 2) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.2, 0.16), new THREE.MeshStandardMaterial({ color: '#333b46', metalness: 0.45 }));
      post.position.set(barrier.x + (alongX ? offset : 0), 0.6, barrier.z + (alongX ? 0 : offset));
      post.castShadow = true; scene.add(post);
    }
  }
  const buildRideCallBox = (ride, key) => {
    const box = new THREE.Group();
    box.name = `rideCallBox:${key}`;
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.25, 0.42), new THREE.MeshStandardMaterial({ color: '#263447', metalness: 0.3, roughness: 0.7 }));
    cabinet.position.y = 0.68; cabinet.castShadow = true; box.add(cabinet);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.45, 0.08), new THREE.MeshStandardMaterial({ color: '#17233c' }));
    panel.position.set(0, 0.83, 0.24); box.add(panel);
    const button = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 16), new THREE.MeshStandardMaterial({ color: '#e63946', emissive: '#e63946', emissiveIntensity: 0.7 }));
    button.rotation.x = Math.PI / 2; button.position.set(0, 0.86, 0.31); box.add(button);
    const speaker = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.05), new THREE.MeshStandardMaterial({ color: '#aeb8c4' }));
    speaker.position.set(0, 1.03, 0.29); box.add(speaker);
    box.add(nameTag('Emergency / assistance'));
    box.position.set(ride.x - 4.8, 0, ride.z + (key === 'teaParty' ? 2.8 : 1.5)); scene.add(box);
  };
  createRideSigns(scene);
  Object.entries(RIDES).forEach(([key, ride]) => buildRideCallBox(ride, key));
  const ladder = new THREE.Group(), ladderMaterial = new THREE.MeshStandardMaterial({ color: '#bd6b34', roughness: 0.7 });
  for (const x of [-0.5, 0.5]) ladder.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.12, LADDER.height + 0.4, 0.12), ladderMaterial), x, LADDER.height / 2, 0));
  for (let y = 0.3; y < LADDER.height; y += 0.4) ladder.add(at(new THREE.Mesh(new THREE.BoxGeometry(1, 0.09, 0.12), ladderMaterial), 0, y, 0));
  ladder.add(at(nameTag('Climbing frame'), 0, LADDER.height + 0.8, 0));
  ladder.position.set(LADDER.x, 0, LADDER.z); scene.add(ladder);
  const hospital = new THREE.Group();
  hospital.add(Object.assign(at(new THREE.Mesh(new THREE.BoxGeometry(12, 8, 10), new THREE.MeshStandardMaterial({ color: '#eef3f7' })), 0, 4, 0), { castShadow: true }));
  hospital.add(at(new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.5, 10.6), new THREE.MeshStandardMaterial({ color: '#2a9d8f' })), 0, 8.2, 0));
  { const red = new THREE.MeshStandardMaterial({ color: '#e63946', emissive: '#e63946', emissiveIntensity: 0.4 });
    const a = new THREE.Mesh(new THREE.BoxGeometry(3, 0.9, 0.1), red), b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3, 0.1), red);
    a.position.set(0, 6, -5.05); b.position.copy(a.position); hospital.add(a, b);
    hospital.add(at(new THREE.Mesh(new THREE.BoxGeometry(3, 3.2, 0.1), new THREE.MeshStandardMaterial({ color: '#223' })), -1, 1.6, -5.05));
    hospital.add(at(nameTag('Park Hospital'), 0, 9.8, 0)); hospital.children.at(-1).scale.set(4, 1, 1); }
  hospital.position.set(45, 0, 45); scene.add(hospital);
  const depot = new THREE.Group();
  depot.add(Object.assign(at(new THREE.Mesh(new THREE.BoxGeometry(10, 5, 8), new THREE.MeshStandardMaterial({ color: '#c9a227' })), 0, 2.5, 0), { castShadow: true }));
  depot.add(at(new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.4, 8.6), new THREE.MeshStandardMaterial({ color: '#444' })), 0, 5.2, 0));
  depot.add(at(new THREE.Mesh(new THREE.BoxGeometry(3, 3.2, 0.1), new THREE.MeshStandardMaterial({ color: '#223' })), 2.5, 1.6, 4.05));
  depot.add(at(nameTag('Maintenance'), 0, 6.4, 0));
  depot.position.set(-45, 0, 45); depot.rotation.y = Math.atan2(-45, 45) + Math.PI; scene.add(depot);
  const litterMeshes = new Map();
  const litterGeo = new THREE.BoxGeometry(0.25, 0.12, 0.2), spillGeo = new THREE.CircleGeometry(0.9, 20);
  const syncLitter = list => {
    const live = new Set();
    for (const [id, x, z, type, hue] of list) {
      live.add(id);
      if (litterMeshes.has(id)) continue;
      const mesh = type === 1
        ? new THREE.Mesh(spillGeo, new THREE.MeshStandardMaterial({ color: '#4aa3ff', transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.3 }))
        : new THREE.Mesh(litterGeo, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hue / 360, 0.7, 0.55) }));
      if (type === 1) { mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.03, z); } else { mesh.position.set(x, 0.07, z); mesh.rotation.y = hue; }
      scene.add(mesh); litterMeshes.set(id, mesh);
    }
    litterMeshes.forEach((mesh, id) => { if (!live.has(id)) { scene.remove(mesh); litterMeshes.delete(id); } });
  };
  let rideFault = Object.keys(RIDES).map(() => 0), rideOperations = {};
  const playRideCue = (emergency, ride) => {
    parkAudio.playRideCue(emergency, ride);
  };
  const npcs = new Map(); // id -> {g, bubble, bt}
  const bubble = () => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 96;
    const tex = new THREE.CanvasTexture(c);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    s.scale.set(3, 0.56, 1); s.position.y = 2.7; s.visible = false; s.userData = { c, tex, text: '' };
    return s;
  };
  const setBubble = (s, text) => {
    if (s.userData.text === text) return; s.userData.text = text; s.visible = !!text; if (!text) return;
    const x = s.userData.c.getContext('2d'); x.clearRect(0, 0, 512, 96);
    x.fillStyle = '#fffe'; x.beginPath(); x.roundRect(4, 4, 504, 72, 20); x.fill();
    x.fillStyle = '#111'; x.font = '30px sans-serif'; x.textAlign = 'center'; x.fillText(text.slice(0, 34), 256, 52);
    s.userData.tex.needsUpdate = true;
  };
  const turn = (g, t, k) => { const d = ((t - g.rotation.y + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; g.rotation.y += d * k; };
  const buildAmbulance = () => {
    const g = new THREE.Group(), w = new THREE.MeshStandardMaterial({ color: '#fff' }), r = new THREE.MeshStandardMaterial({ color: '#e63946' });
    const add = (geo, mt, x, y, z) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    add(new THREE.BoxGeometry(2, 2, 3.6), w, 0, 1.5, -0.6); add(new THREE.BoxGeometry(2, 1.3, 1.4), w, 0, 1.15, 1.9);
    add(new THREE.BoxGeometry(2.02, 0.3, 3.62), r, 0, 1.2, -0.6);
    add(new THREE.BoxGeometry(1.7, 0.5, 0.05), new THREE.MeshStandardMaterial({ color: '#223' }), 0, 1.5, 2.62);
    for (const sx of [-1, 1]) for (const sz of [-1.3, 1.6]) { const wh = add(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 16), new THREE.MeshStandardMaterial({ color: '#111' }), sx * 1.0, 0.4, sz); wh.rotation.z = Math.PI / 2; }
    const lm = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0 });
    const l1 = add(new THREE.BoxGeometry(0.6, 0.25, 0.4), lm('#ff2020'), -0.5, 2.62, -0.6), l2 = add(new THREE.BoxGeometry(0.6, 0.25, 0.4), lm('#2060ff'), 0.5, 2.62, -0.6);
    g.userData.lights = [l1, l2]; return g;
  };
  const addNpc = r => {
    if (npcs.has(r.id)) return;
    const g = r.role === 'ambulance' ? buildAmbulance() : buildAvatar(r.look, eyeReflections.texture, parkDetails?.avatar);
    if (r.duty === 'response') {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.16), new THREE.MeshStandardMaterial({ color: '#c83932', roughness: 0.8 }));
      pack.position.set(0, 1.12, -0.2); g.add(pack);
      const radio = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.07), new THREE.MeshStandardMaterial({ color: '#263447', metalness: 0.2 }));
      radio.position.set(0.28, 1.42, 0.12); g.add(radio);
    }
    const tg = personTag(r.name); if (r.role === 'ambulance') tg.position.y = 3.4; g.add(tg); g.nameTag = tg; g.personName = r.name; const b = bubble(); if (r.role === 'ambulance') b.position.y = 4; g.add(b);
    Object.assign(g.userData, { tx: 0, tz: 0, try: 0, moving: 0, role: r.role, siren: 0 });
    scene.add(g); npcs.set(r.id, { g, b, init: false });
  };
  const setDown = (g, d) => { g.rotation.x = d ? -Math.PI / 2 : 0; g.userData.down = !!d; };
  const sky = { clear: new THREE.Color('#87ceeb'), rain: new THREE.Color('#6b7785') };
  let weather = 'clear', rainTarget = 0;
  const rain = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(1500 * 3).map((_, i) => i % 3 === 1 ? Math.random() * 30 : (Math.random() - 0.5) * 60), 3)),
    new THREE.PointsMaterial({ color: '#9bd', size: 0.12 }));
  rain.visible = false; scene.add(rain);
  let obstacles = [];
  // push the player out of any obstacle, sliding along its edge
  const collide = (pos, margin = 0.4) => {
    for (let k = 0; k < 3; k++) for (const o of obstacles) {
      const dx = pos.x - o.x, dz = pos.z - o.z;
      if (o.r !== undefined) {
        const d = Math.hypot(dx, dz), min = o.r + margin;
        if (d < min) { const u = d || 1; pos.x = o.x + (d ? dx / u : 1) * min; pos.z = o.z + (d ? dz / u : 0) * min; }
      } else {
        const lt = dx * o.tx + dz * o.tz, lr = dx * o.rx + dz * o.rz, ht = o.ht + margin, hr = o.hr + margin;
        if (Math.abs(lt) < ht && Math.abs(lr) < hr) {
          const pt = ht - Math.abs(lt), pr = hr - Math.abs(lr);
          if (pt < pr) { const s = (lt >= 0 ? pt : -pt); pos.x += o.tx * s; pos.z += o.tz * s; }
          else { const s = (lr >= 0 ? pr : -pr); pos.x += o.rx * s; pos.z += o.rz * s; }
        }
      }
    }
  };
  let meDown = false, meHurt = false, lockUntil = 0;

  let me = buildAvatar(avatar, eyeReflections.texture, parkDetails?.avatar), meTag = taggedSelf(me, name + stars(avatar.level)); me.position.set(0, 0, 8); scene.add(me);
  let vy = 0;
  const swapMe = () => { // rebuild own avatar after customization
    const pos = me.position.clone(), ry = me.rotation.y; scene.remove(me);
    me = buildAvatar(avatar, eyeReflections.texture, parkDetails?.avatar); meTag = taggedSelf(me, name + stars(avatar.level)); me.position.copy(pos); me.rotation.y = ry; scene.add(me); setDown(me, meDown); reattach();
  };
  onAvatarChange = () => { swapMe(); if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'avatar', avatar })); };


  // ---------- Player state: crates, vitals, emotes, social ----------
  const crates = new Map();
  const holder = id => (typeof id === 'string' ? (npcs.get(+id.slice(1)) || {}).g : id === myId ? me : others.get(id));
  const attach = m => { const h = holder(m.userData.by); if (!h) return; m.removeFromParent(); m.position.set(0, 1.0, 0.3 + m.userData.sz / 2); m.rotation.set(0, 0, 0); h.add(m); };
  function reattach() { crates.forEach(m => m.userData.by != null && attach(m)); }
  const addCrate = c => {
    const sz = c.w >= 40 ? 1.0 : c.w >= 15 ? 0.8 : 0.6;
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), new THREE.MeshStandardMaterial({ color: c.w >= 40 ? '#8b2e2e' : c.w >= 15 ? '#d98a2b' : '#e6c76a', roughness: 0.8 }));
    m.castShadow = true; m.userData = { id: c.id, w: c.w, sz, x: c.x, z: c.z, by: c.by };
    m.position.set(c.x, sz / 2, c.z); scene.add(m); crates.set(c.id, m);
    if (c.by != null) attach(m);
  };
  const putCrate = (m, x, z) => { const u = m.userData; u.by = null; u.x = x; u.z = z; m.removeFromParent(); m.position.set(x, u.sz / 2, z); m.rotation.set(0, 0, 0); scene.add(m); };
  const stats0 = () => statsFor(avatar);
  let stats = stats0();
  const vitals = new Vitals();
  let savedNeeds = {};
  try { savedNeeds = JSON.parse(localStorage.getItem('vf-needs') || '{}') || {}; } catch {}
  const needs = new Needs(savedNeeds);
  addEventListener('beforeunload', () => { try { localStorage.setItem('vf-needs', JSON.stringify(needs)); } catch {} });
  let activity = '', activityUntil = 0, riding = null, rideSeat = 0, rideHudStage = '', challenge = null, needsSave = 0, armbandTick = 0, parkSnapshot = false;
  let meEmote = null, chatMood = null, chatMoodUntil = 0, lastInput = performance.now(), lastIdleEmote = performance.now(), lkS = 0, pushUntil = 0, pushF = 1, vitalsT = 0, xpSave = 0, wasWinded = false, lastCrateSent = 0, lastVoicePose = 0, voiceWasActive = false;
  const greeted = new Map();
  const EMOTE_LEN = { dance: 6, cheer: 3.5, stretch: 3.5 };
  const emoteLen = e => EMOTE_LEN[e] || 2.5;
  const doEmote = e => { if (meDown || activity || !EMOTES[e]) return false; meEmote = { e, at: performance.now() }; if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'emote', e })); return true; };
  const emoteState = (o, now) => { if (!o) return {}; const et = (now - o.at) / 1000; return et < emoteLen(o.e) ? { emote: o.e, et } : {}; };
  const carryingId = () => { for (const m of crates.values()) if (m.userData.by === myId) return m; return null; };
  const toggleCarry = () => { if (meDown || activity || riding || ws.readyState !== 1) return; ws.send(JSON.stringify({ t: carryingId() ? 'drop' : 'grab' })); };
  if (dev.kind === 'touch') $('hud').textContent = 'Joystick: move · drag: look · 📦 button: lift/drop crates · 😀: emotes';
  $('hud').insertAdjacentHTML('afterend', '<div id="emotes" style="position:fixed;bottom:72px;right:12px;display:none;flex-wrap:wrap;gap:6px;max-width:260px;justify-content:flex-end;z-index:4"></div><button id="emoBtn" aria-label="Emotes" style="position:fixed;bottom:16px;right:12px;width:52px;height:52px;border-radius:50%;font-size:24px;padding:0;z-index:4">😀</button>');
  const bar = $('emotes');
  Object.entries(EMOTES).forEach(([k, ic], i) => { const b = document.createElement('button'), label = k.replace(/[A-Z]/g, c => ' ' + c.toLowerCase()); b.textContent = ic; b.title = `${label}${i < 10 ? ' (' + ((i + 1) % 10) + ')' : k === 'shakeHead' ? ' (Q)' : k === 'fist' ? ' (K)' : ''}`; b.setAttribute('aria-label', label); b.style.cssText = 'width:44px;height:44px;font-size:22px;padding:0;border-radius:50%'; b.onclick = () => doEmote(k); bar.appendChild(b); });
  $('emoBtn').onclick = () => { bar.style.display = bar.style.display === 'flex' ? 'none' : 'flex'; };
  const EMOTE_KEYS = Object.keys(EMOTES);
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}`);
  ws.binaryType = 'arraybuffer';
  const voice = createVoice(ws, (text, enabled, mic) => {
    $('voiceStatus').textContent = text;
    $('voiceListen').textContent = enabled ? 'Disable voice' : 'Enable voice';
    $('voiceListen').setAttribute('aria-pressed', String(enabled));
    $('voiceMic').disabled = !enabled;
    $('voiceMic').textContent = mic ? 'Turn microphone off' : 'Turn microphone on';
    $('voiceMic').setAttribute('aria-pressed', String(mic));
  });
  $('voiceListen').onclick = async () => {
    const button = $('voiceListen'); button.disabled = true;
    try { if (button.getAttribute('aria-pressed') === 'true') voice.disable(); else await voice.enable(); }
    catch (error) { $('voiceStatus').textContent = `Voice unavailable: ${error.message}`; }
    finally { button.disabled = false; }
  };
  $('voiceMic').onclick = async () => {
    const button = $('voiceMic'); button.disabled = true;
    try { if (button.getAttribute('aria-pressed') === 'true') voice.stopMic(); else await voice.startMic(); }
    catch (error) { $('voiceStatus').textContent = `Microphone unavailable: ${error.message}`; }
    finally { button.disabled = $('voiceListen').getAttribute('aria-pressed') !== 'true'; }
  };
  let myId = null;
  let moderationMessage = '';
  async function syncParkAccount(signedIn = true, required = false) {
    if (!signedIn) {
      if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'account-logout' }));
      return;
    }
    try {
      const response = await fetch('/api/park-ticket', { method: 'POST', credentials: 'same-origin', cache: 'no-store' });
      if (!required && (response.status === 401 || response.status === 503)) return;
      if (!response.ok) throw new Error('Account verification unavailable');
      const { ticket } = await response.json();
      if (ws.readyState === 1 && myId !== null) ws.send(JSON.stringify({ t: 'account-auth', ticket }));
    } catch (error) {
      console.error('Park account verification failed:', error);
      moderationMessage = 'Account verification failed; refresh to reconnect.';
      $('hud').textContent = moderationMessage;
      if (required && ws.readyState < 2) ws.close();
    }
  }
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, avatar, dev: dev.kind }));
  ws.onclose = () => {
    parkAudio.dispose();
    setAmbience(false);
    $('parkMusicToggle').textContent = '🎵 Park music: Off';
    $('parkMusicToggle').setAttribute('aria-pressed', 'false');
    $('parkEffectsToggle').textContent = '🔔 Ride sound effects: Off';
    $('parkEffectsToggle').setAttribute('aria-pressed', 'false');
    $('parkAnnouncementsToggle').textContent = '📣 Ride announcements: Off';
    $('parkAnnouncementsToggle').setAttribute('aria-pressed', 'false');
    voice.disable(); $('voiceListen').disabled = true;
    if (riding) { const r = RIDES[riding]; riding = null; activity = ''; me.position.set(r.x, footingAt(r.x, r.z), r.z); vy = 0; }
    $('hud').textContent = moderationMessage || 'Disconnected from the park. Refresh to reconnect.';
  };
  ws.onmessage = e => {
    if (e.data instanceof ArrayBuffer) { voice.receive(e.data); return; }
    const m = JSON.parse(e.data);
    if (m.t === 'welcome') { myId = m.id; $('hud').textContent = 'Welcome! Park rules and reporting are available in your armband.'; syncParkAccount(); $('voiceListen').disabled = false; const self = m.players.find(p => p.id === myId); if (self) me.position.set(self.x, heightAt(self.x, self.z), self.z); m.players.forEach(p => p.id !== myId && makePlayer(p)); obstacles = m.obstacles || []; collide(me.position); m.npcs.forEach(addNpc); (m.stations || []).forEach(buildStation); (m.crates || []).forEach(addCrate); if (m.pad) buildPad(m.pad); }
    else if (m.t === 'roster') m.npcs.forEach(addNpc);
    else if (m.t === 'npcs') {
      parkSnapshot = true;
      const previousRideOperations = rideOperations;
      weather = m.w; syncLitter(m.l || []); rideFault = m.r || Object.keys(RIDES).map(() => 0); rideOperations = m.ops || {};
      paradeClock.sync(rideOperations.carousel);
      if (rideOperations.carousel?.phase === 'running' &&
          (previousRideOperations.carousel?.phase !== 'running' || previousRideOperations.carousel.cycle !== rideOperations.carousel.cycle)) {
        paradeElapsed = paradeClock.advance(0);
      }
      beeClock.sync(rideOperations.bumblebee);
      spiderClock.sync(rideOperations.webSlinger);
      teaClock.sync(rideOperations.teaParty);
      const teaOp = rideOperations.teaParty;
      if (teaOp?.cups) teaOp.cups.forEach((cup, i) => {
        const difference = Math.atan2(Math.sin(cup.angle - teaAngles[i]), Math.cos(cup.angle - teaAngles[i]));
        teaAngles[i] += difference * 0.6;
      });
      parkCameras.setDrone(m.securityDrone);
      for (const key of Object.keys(RIDES)) {
        const phase = rideOperations[key]?.phase;
        if (phase !== previousRideOperations[key]?.phase && phase === 'running') {
          playRideCue(false, key);
          parkAudio.announceRideChange(RIDES[key].label, phase);
        }
        if (phase !== previousRideOperations[key]?.phase && phase === 'stopped') {
          playRideCue(true, key);
          parkAudio.announceRideChange(RIDES[key].label, phase);
        }
      }
      if (m.angles) {
        wheelTargetAngle = m.angles[0];
        if (!previousRideOperations.wheel) wheel.rotation.z = wheelTargetAngle;
        paradeTargetAngle = m.angles[1];
        if (!previousRideOperations.carousel) carousel.rotation.y = paradeTargetAngle;
      }
      $('cl').textContent = m.cl; {
        const keys = Object.keys(RIDES), names = keys.map(key => RIDES[key].label);
        const closed = rideFault.map((v, i) => v ? names[i] + (v === 2 ? ' (MAJOR FAULT)' : ' (closed)') : rideOperations[keys[i]]?.staffed === false ? names[i] + ' (awaiting operators)' : null).filter(Boolean);
        const phases = { loading: 'Boarding', checking: 'Checks', running: 'Operating', unloading: 'Unloading', inspection: 'Inspection', drill: 'Safety drill', stopped: 'Stopped' };
        $('rd').textContent = closed.length ? 'Closed: ' + closed.join(', ') : keys.map((key, i) => {
          const op = rideOperations[key] || {};
          const detail = op.phase === 'checking' ? ` ${op.checks?.length || 0}/2` : ['running', 'inspection', 'drill'].includes(op.phase) ? ` ${op.timer || 0}s` : '';
          return `${names[i]}: ${phases[op.phase] || 'Loading'}${detail}`;
        }).join(' · ');
        $('rd').style.color = closed.length ? '#ffb347' : '';
      } $('hud').dataset.alert = m.a;
      if (riding && rideOperations[riding]) {
        const op = rideOperations[riding], stage = `${op.phase}:${op.checks?.length || 0}:${op.timer}`;
        if (stage !== rideHudStage) {
          rideHudStage = stage;
          $('hud').textContent = op.phase === 'loading'
            ? `Boarding is open for ${rideNameInSentence(RIDES[riding])}. You may leave before the two restraint checks begin.`
            : op.phase === 'checking'
              ? `Please remain seated. Operators are checking every occupied restraint (${op.checks?.length || 0}/2 complete).`
              : op.phase === 'running'
                ? `Cycle ${op.cycle} on ${rideNameInSentence(RIDES[riding])}. Remain seated; operators will assist at unloading.`
                : op.phase === 'unloading'
                  ? 'The cycle is complete. Operators are assisting riders to disembark.'
                  : 'Ride stopped. Staff are securing the ride and assisting guests.';
        }
      }
      const live = new Set();
      m.n.forEach(s => { const o = npcs.get(s.id); if (!o) return; live.add(s.id); const u = o.g.userData; if (!o.init) { o.g.position.set(s.x, 0, s.z); o.init = true; } Object.assign(u, { tx: s.x, tz: s.z, try: s.r, moving: s.m, siren: s.e, mood: s.mo, activity: s.ac, hurt: s.h, tired: s.tr, sprint: s.sp, speed: s.v }); if (s.g && s.g !== o.gest) o.emote = { e: s.g, at: performance.now() }; o.gest = s.g; if (s.s && Math.hypot(s.x - me.position.x, s.z - me.position.z) <= cameraSettings.names.interaction) revealName(o.g); if (s.s !== o.b.userData.text) u.speech = s.s ? createSpeech(s.s, performance.now(), 3.8) : null; setBubble(o.b, s.s); setDown(o.g, s.d); });
      npcs.forEach((o, id) => { if (!live.has(id)) { scene.remove(o.g); npcs.delete(id); } });
    }
    else if (m.t === 'radio') { const r = $('radio'), d = document.createElement('div'); d.textContent = `${m.from}: ${m.text}`; r.appendChild(d); while (r.children.length > 7) r.removeChild(r.children[1]); }
    else if (m.t === 'tp') { if (m.id === myId) { me.position.set(m.x, 0, m.z); lockUntil = performance.now() + (m.lock || 0); $('hud').textContent = m.text; } }
    else if (m.t === 'area' && m.id === myId) { me.position.set(m.x, heightAt(m.x, m.z), m.z); vy = 0; $('hud').textContent = `Arrived in ${m.label || m.area}.`; }
    else if (m.t === 'area-block') { me.position.set(m.x, heightAt(m.x, m.z), m.z); vy = 0; $('hud').textContent = m.text; }
    else if (m.t === 'hurt') { const og = others.get(m.id); if (og) og.userData.hurt = m.v; if (m.id === myId) { meHurt = m.v; $('hud').textContent = m.v ? 'You are injured.' : 'A medic treated your injury.'; } }
    else if (m.t === 'down') { if (m.id === myId) { meDown = m.v; setDown(me, m.v); if (!m.v) { meHurt = false; $('hud').textContent = 'A medic helped you up.'; }; } else { const g = others.get(m.id); if (g) setDown(g, m.v); } }
    else if (m.t === 'join') makePlayer(m.player);
    else if (m.t === 'ride') {
      riding = m.ride;
      if (riding) {
        rideSeat = m.seat; rideHudStage = ''; activity = 'ride'; meEmote = null; armband.record(`Boarded ${RIDES[riding].label}`);
        $('hud').textContent = `Boarding is open for ${rideNameInSentence(RIDES[riding])}. ${m.ticketCost} tickets spent; ${m.ticketsRemaining} remain. Two different operators will check restraints before dispatch.`;
      }
      else { rideHudStage = ''; activity = ''; $('teaSteer').value = '0'; me.position.set(m.x, footingAt(m.x, m.z), m.z); vy = 0; $('hud').textContent = 'You left the ride.'; }
    }
    else if (m.t === 'avatar') { const old = others.get(m.id); if (old) { const u = old.userData, p = old.position.clone(), r = old.rotation.y; scene.remove(old); const g = buildAvatar(m.avatar, eyeReflections.texture, parkDetails?.avatar); tagged(g, m.name + stars(m.avatar.level)); g.position.copy(p); g.rotation.y = r; delete u.parts; g.userData = u; scene.add(g); others.set(m.id, g); reattach(); } }
    else if (m.t === 'move') { const g = others.get(m.id); if (g) Object.assign(g.userData, { tx: m.x, ty: m.y || 0, tz: m.z, try: m.ry, s: m.s }); }
    else if (m.t === 'voicePose') { const g = others.get(m.id); if (g) g.userData.voicePose = { shape: m.shape, at: performance.now() }; }
    else if (m.t === 'emote') { const g = others.get(m.id); if (g) { if (Math.hypot(g.position.x - me.position.x, g.position.z - me.position.z) <= cameraSettings.names.interaction) revealName(g); g.userData.emote = { e: m.e, at: performance.now() }; const me2 = emoteState(meEmote, performance.now()); if (m.e === 'handshake' && me2.emote === 'handshake' && Math.hypot(g.position.x - me.position.x, g.position.z - me.position.z) < 3.5) $('hud').textContent = `🤝 You shook hands with ${g.userData.name}!`; } }
    else if (m.t === 'crate') { const c = crates.get(m.id); if (c && c.userData.by == null) { c.userData.x = m.x; c.userData.z = m.z; c.position.set(m.x, c.userData.sz / 2, m.z); } }
    else if (m.t === 'carry') { const c = crates.get(m.id); if (c) { if (m.by == null) putCrate(c, m.x, m.z); else { c.userData.by = m.by; attach(c); if (m.by === myId) $('hud').textContent = `You lifted a ${m.w} kg crate. Press G to put it down.`; } } }
    else if (m.t === 'note') $('hud').textContent = m.text;
    else if (m.t === 'wallet') armband?.refreshWallet(m.alert);
    else if (m.t === 'moderation') { moderationMessage = m.text; $('hud').textContent = m.text; }
    else if (m.t === 'report-result') $('parkReportStatus').textContent = m.text;
    else if (m.t === 'bonus') { xp += m.xp; try { localStorage.setItem('vf-xp', String(Math.floor(xp))); } catch {} $('hud').textContent = m.text; }
    else if (m.t === 'leave') { voice.remove(m.id); const g = others.get(m.id); if (g) { scene.remove(g); others.delete(m.id); } }
    else if (m.t === 'chat') { revealName(others.get(m.id)); $('hud').textContent = `${m.id === myId ? name : 'Player ' + m.id}: ${m.text}`; }
  };

  // ---------- Input ----------
  const keys = {};
  const act = a => { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'act', a })); };
  let safetyRideKey = null;
  const updateRideSafetyControls = () => {
    safetyRideKey = riding || Object.keys(RIDES).find(key => Math.hypot(me.position.x - RIDES[key].x, me.position.z - RIDES[key].z) <= 6) || null;
    $('rideSafetyControls').style.display = safetyRideKey ? 'block' : 'none';
    $('teaControls').hidden = riding !== 'teaParty';
    if (safetyRideKey) {
      $('rideSafetyTitle').textContent = `${RIDES[safetyRideKey].label} support · game simulation only`;
      $('rideEmergency').disabled = !!meDown;
      $('rideAssist').disabled = !!meDown;
    }
  };
  $('teaSteerStop').onclick = () => { $('teaSteer').value = '0'; };
  $('rideEmergency').onclick = () => {
    const key = safetyRideKey;
    if (!key || ws.readyState !== 1) return;
    if (window.confirm(`Stop ${rideNameInSentence(RIDES[key])} and dispatch the simulated park response team?`)) ws.send(JSON.stringify({ t: 'ride-emergency', ride: key }));
  };
  $('rideAssist').onclick = () => {
    if (safetyRideKey && ws.readyState === 1) ws.send(JSON.stringify({ t: 'ride-assist', ride: safetyRideKey }));
  };
  const cancelActivity = () => {
    if (riding) { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'ride', ride: null })); return; }
    if (activity === 'climb') { me.position.y = heightAt(me.position.x, me.position.z); vy = 0; }
    activity = ''; activityUntil = 0; challenge = null; $('challenge').style.display = 'none';
  };
  const paradeEmotes = { paradeWave: 'wave', paradeCheer: 'cheer', paradeDance: 'dance' };
  const startActivity = action => {
    if (Object.hasOwn(paradeEmotes, action)) {
      if (meDown || riding || carryingId() || me.position.y - footingAt(me.position.x, me.position.z) > 0.1) {
        $('hud').textContent = 'Stand on the ground and put down any crate before joining the parade.';
        return;
      }
      if (!canJoinParade(me.position, mascot.group.position, mascot.group.userData.appearance)) {
        $('hud').textContent = `Follow Midway Avenue and come within ${PARADE_JOIN_RANGE} m of Funfair Flamingo during a parade or performance to join.`;
        return;
      }
      const emote = paradeEmotes[action];
      $('hud').textContent = doEmote(emote) ? `You joined the parade with a ${emote}!` : 'Finish your current action before joining the parade.';
      return;
    }
    if (['armbandKiosk', 'guestServices', 'securityCheckpoint', 'fossilCompass'].includes(action)) {
      if (meDown || riding || carryingId() || me.position.y - footingAt(me.position.x, me.position.z) > 0.1) {
        $('hud').textContent = 'Stand on the ground and put down any crate before using park services.'; return;
      }
      const result = parkEntry.interact(action, me.position);
      if (!result) return;
      $('hud').textContent = result.message;
      if (result.openArmband) $('armbandButton').click();
      return;
    }
    if (action === 'observe') { $('hud').textContent = nature.observe(me.position); return; }
    if (action === 'greetMascot') {
      if (meDown || riding || carryingId() || me.position.y - footingAt(me.position.x, me.position.z) > 0.1) {
        $('hud').textContent = 'Stand on the ground and put down any crate before greeting Funfair Flamingo.'; return;
      }
      $('hud').textContent = mascot.greet(me.position);
      return;
    }
    if (['insects', 'exhibit', 'tourStart', 'tourNext', 'workshopStart', 'workshopNext'].includes(action)) {
      if (meDown || riding || carryingId() || me.position.y - footingAt(me.position.x, me.position.z) > 0.1) {
        $('hud').textContent = 'Stand on the ground and put down any crate before using nature activities.'; return;
      }
      const actions = {
        insects: () => nature.observeInsects(me.position),
        exhibit: () => natureEducation.exhibit(me.position),
        tourStart: () => natureEducation.startTour(me.position),
        tourNext: () => natureEducation.continueTour(me.position),
        workshopStart: () => natureEducation.startWorkshop(me.position),
        workshopNext: () => natureEducation.workshopStep(me.position)
      };
      $('hud').textContent = actions[action]();
      if (natureEducation.planted && !nature.plantedFlowers.visible) nature.plantDemo(me.position);
      return;
    }
    if (action === 'stop') { cancelActivity(); return; }
    if (meDown || riding || carryingId()) { $('hud').textContent = 'Stand up and put down any crate before starting an activity.'; return; }
    if (me.position.y - footingAt(me.position.x, me.position.z) > 0.1) { $('hud').textContent = 'Land before starting an activity.'; return; }
    if (action === 'climb' && (!nearLadder(me.position) || meHurt)) { $('hud').textContent = 'Approach the climbing frame without an injury to climb.'; return; }
    if (Object.hasOwn(RIDES, action)) {
      const r = RIDES[action], fault = rideFault[Object.keys(RIDES).indexOf(action)];
      if (Math.hypot(me.position.x - r.x, me.position.z - r.z) > 3 || fault || ws.readyState !== 1) {
        $('hud').textContent = `Approach ${rideNameInSentence(r)} when its entrance is open to ride.`; return;
      }
      cancelActivity(); ws.send(JSON.stringify({ t: 'ride', ride: action })); return;
    }
    const facility = { eat: 'food', drink: 'drink', restroom: 'restroom', game: 'game', sport: 'sport' }[action];
    if (facility && !nearbyFacility(facility, me.position)) {
      $('hud').textContent = `Visit the marked ${FACILITIES.find(f => f.id === facility).label} facility first.`; return;
    }
    cancelActivity(); activity = action; meEmote = null;
    if (action === 'climb') { me.position.set(LADDER.x, 0, LADDER.z - 0.4); me.rotation.y = 0; vy = 0; }
    if (facility && !['game', 'sport'].includes(action)) activityUntil = performance.now() + 4000;
    if (action === 'game' || action === 'sport') {
      if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'attraction', attraction: action }));
      challenge = { action, started: performance.now() };
      $('challengeText').textContent = action === 'game' ? 'Target game' : 'Ball game';
      $('challenge').style.display = 'block';
    }
    $('hud').textContent = action === 'restroom' ? 'Restroom in use.' : action === 'climb' ? 'Climb: W/up to ascend, S/down to descend; use Stand to leave.' : action === 'crawl' ? 'Crawl: move to crawl; use Stand to stop.' : `${action[0].toUpperCase() + action.slice(1)}: move to stop.`;
  };
  $('activityPanel').querySelectorAll('[data-activity]').forEach(button => {
    button.onclick = () => { $('armbandClose').click(); startActivity(button.dataset.activity); };
  });
  $('cancelChallenge').onclick = cancelActivity;
  $('shoot').onclick = () => {
    if (!challenge) return;
    const hit = scoreTiming((performance.now() - challenge.started) / 1000);
    shot = { action: challenge.action, hit, at: performance.now() };
    $('hud').textContent = hit ? 'Great shot! +10 XP.' : 'Missed! Try again.';
    if (hit) xp += 10;
    armband.record(`${challenge.action === 'game' ? 'Target game' : 'Ball game'}: ${hit ? 'hit' : 'miss'}`);
    challenge = null; $('challenge').style.display = 'none'; activityUntil = performance.now() + 1500;
  };
  addEventListener('keydown', e => {
    if (webcamsOpen || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || armband.isOpen() || $('custom').style.display === 'flex' || $('challenge').style.display === 'block') return;
    const k = e.key.toLowerCase(); keys[k] = true;
    if (k === 'm') openCustom();
    if (k === 'v' && !e.repeat) cameraControls.toggle();
    lastInput = performance.now();
    if (k === 'g') toggleCarry();
    if (k === 'x') $('emoBtn').click();
    if (k === 'q') doEmote('shakeHead');
    if (k === 'k') doEmote('fist');
    if (/^[0-9]$/.test(k) && EMOTE_KEYS[(+k + 9) % 10]) doEmote(EMOTE_KEYS[(+k + 9) % 10]);
    if (k === ' ') { e.preventDefault(); jump(); }
    if (k === 'e') shout();
    if (k === 'f') faint();
    if (k === 'h') hurt();
    if (k === 'c') critical();
    if (k === 'r') callMaint();
    if (k === 'l') dropLitter();
  });
  const jump = () => { if (!activity && !riding && me.position.y - footingAt(me.position.x, me.position.z) <= 0.001 && !meDown && !meHurt && !vitals.winded && vitals.stamina > 10) { vy = stats.jump * (carryingId() ? 0.7 : 1); vitals.stamina -= 8; } };
  const shout = () => { if (meDown) return; act('shout'); $('hud').textContent = 'You shouted! Security may come over.'; };
  const faint = () => { if (meDown) return; act('faint'); meDown = true; setDown(me, true); $('hud').textContent = 'You fainted. Wait for a medic.'; };
  const callMaint = () => { act('maint'); $('hud').textContent = 'You called maintenance. Help is on the way.'; };
  const dropLitter = () => { act('litter'); $('hud').textContent = 'You dropped litter. The cleaners will pick it up (please use the bins next time!).'; };
  const critical = () => { if (meDown) return; act('critical'); meDown = true; setDown(me, true); $('hud').textContent = 'Severe emergency! Medics and an ambulance are coming.'; };
  const hurt = () => { if (meDown || meHurt) return; act('hurt'); meHurt = true; $('hud').textContent = 'You are injured. Walk to a first aid station or wait for a medic.'; };
  if ('ontouchstart' in window) {
    $('acts').style.display = 'flex';
    const tap = (id, f) => $(id).addEventListener('touchstart', e => { e.preventDefault(); f(); }, { passive: false });
    tap('bShout', shout); tap('bFaint', faint); tap('bHurt', hurt); tap('bCrit', critical); tap('bMaint', callMaint); tap('bLitter', dropLitter); tap('bJump', jump); tap('bGrab', toggleCarry); tap('bEdit', openCustom);
  }
  addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
  const chat = $('chat'); chat.style.display = 'block';
  chat.onkeydown = e => { if (e.key === 'Enter' && chat.value) { const cm = moodFromChat(chat.value); if (cm) { chatMood = cm; chatMoodUntil = performance.now() + 8000; } ws.send(JSON.stringify({ t: 'chat', text: chat.value })); $('hud').textContent = `${name}: ${chat.value}`; chat.value = ''; chat.blur(); } };
  const enjoyPurchase = kind => {
    if (meDown || riding || carryingId() || me.position.y - footingAt(me.position.x, me.position.z) > 0.1) return false;
    cancelActivity(); activity = kind; meEmote = null; activityUntil = performance.now() + 4000;
    return true;
  };
  const wearShirt = design => { avatar = { ...avatar, souvenirShirt: design }; saveAvatar(); onAvatarChange(); };
  const armband = initArmband({
    createShop: buy => initShop({
      getAvatar: () => avatar, buy, consume: enjoyPurchase, modelDetails: () => parkDetails?.avatar,
      wear: design => { wearShirt(design); armband?.refreshInventory(); }
    }),
    createInventory: ({ view, onWear }) => initInventory({
      view, worn: () => avatar.souvenirShirt || '',
      wear: design => { wearShirt(design); onWear(); }
    }),
    onAccountChange: signedIn => syncParkAccount(signedIn, signedIn),
    onWallet: data => parkEntry.showWallet(data),
    getState: () => ({ position: me.position, name, avatar, activity, needs, interest: avatar.interest, mood: avatar.mood, faults: rideFault.map((fault, i) => fault || (rideOperations[Object.keys(RIDES)[i]]?.staffed === false ? 1 : 0)), weather, xp, connected: ws.readyState === 1 && parkSnapshot, players: [...others.values()].filter(g => g.nameTag.visible).map(g => g.userData.name), unnamedPlayers: [...others.values()].filter(g => !g.nameTag.visible).length }),
    support: () => { if (ws.readyState !== 1) return 'Disconnected: no in-game request sent.'; callMaint(); return 'In-game maintenance requested; this is only a simulation.'; },
    emergency: () => { if (ws.readyState !== 1) return 'Disconnected: no in-game request sent.'; if (meDown) return 'Your avatar is already down.'; critical(); return 'Simulated emergency triggered for your avatar; no real responders are contacted.'; },
    setMood: mood => {
      if (!MOODS.includes(mood)) return false;
      if (avatar.mood === mood) return true;
      avatar.mood = mood; saveAvatar(); onAvatarChange(); return true;
    },
    emote: doEmote,
    action: kind => {
      if (ws.readyState !== 1) return false;
      const actions = { shout, faint, hurt, emergency: critical, maintenance: callMaint, litter: dropLitter };
      if (!actions[kind]) return false;
      actions[kind](); return true;
    },
    activity: selected => {
      $('armband').classList.remove('open'); $('armbandButton').focus();
      startActivity(selected);
    },
    travelArea: area => {
      if (ws.readyState !== 1) return false;
      ws.send(JSON.stringify({ t: 'area', area }));
      return true;
    },
    customize: openCustom,
    chat: () => chat.focus(),
    onOpen: () => { Object.keys(keys).forEach(key => keys[key] = false); joy.x = joy.y = 0; }
  });
  $('parkReportSubject').onfocus = () => {
    const select = $('parkReportSubject'), selected = select.value;
    select.replaceChildren(new Option('General concern', ''));
    for (const [id, player] of others) select.add(new Option(`${player.userData.name} (player ${id})`, String(id)));
    if ([...select.options].some(option => option.value === selected)) select.value = selected;
  };
  $('parkReportForm').onsubmit = event => {
    event.preventDefault();
    if (ws.readyState !== 1 || myId === null) { $('parkReportStatus').textContent = 'Disconnected; report not sent.'; return; }
    const subject = $('parkReportSubject').value;
    ws.send(JSON.stringify({ t: 'report', subject: subject ? Number(subject) : null, description: $('parkReportDescription').value }));
    $('parkReportStatus').textContent = 'Sending report…';
  };
  const joy = { x: 0, y: 0 };
  let webcamsOpen = false;
  const webcamsSelect = $('webcamsSelect');
  for (const view of parkCameras.views) {
    const option = document.createElement('option');
    option.value = view.id; option.textContent = view.label;
    webcamsSelect.appendChild(option);
  }
  const cameraStatus = () => {
    const view = parkCameras.views.find(item => item.id === webcamsSelect.value);
    $('webcamsStatus').textContent = !webcamsOpen ? 'Not viewing a camera.' : view ? `Viewing ${view.label}.` : 'Camera unavailable.';
  };
  const syncCameraAngles = () => {
    const view = parkCameras.views.find(item => item.id === webcamsSelect.value);
    $('webcamsPan').value = view.yaw;
    $('webcamsTilt').value = view.pitch;
    $('webcamsPanValue').textContent = `${view.yaw}°`;
    $('webcamsTiltValue').textContent = `${view.pitch}°`;
  };
  const adjustCamera = () => {
    parkCameras.setViewAngle(webcamsSelect.value, Number($('webcamsPan').value), Number($('webcamsTilt').value));
    syncCameraAngles();
  };
  $('webcamsPan').oninput = adjustCamera;
  $('webcamsTilt').oninput = adjustCamera;
  $('webcamsReset').onclick = () => {
    parkCameras.setViewAngle(webcamsSelect.value, 0, 0);
    syncCameraAngles();
  };
  syncCameraAngles();
  $('webcamsButton').onclick = () => {
    webcamsOpen = true;
    $('webcamsClose').hidden = false;
    $('webcamsPreview').hidden = false;
    Object.keys(keys).forEach(key => keys[key] = false);
    joy.x = joy.y = 0;
    cameraStatus();
    $('armbandClose').click();
  };
  $('webcamsClose').onclick = () => {
    webcamsOpen = false;
    Object.keys(keys).forEach(key => keys[key] = false);
    joy.x = joy.y = 0;
    $('webcamsClose').hidden = true;
    $('webcamsPreview').hidden = true;
    cameraStatus();
    $('webcamsButton').focus();
  };
  webcamsSelect.onchange = () => { cameraStatus(); syncCameraAngles(); };
  if ('ontouchstart' in window) {
    const j = $('joy'), n = $('nub'); j.style.display = 'block';
    const upd = t => { const r = j.getBoundingClientRect(); let x = (t.clientX - r.left - 60) / 60, y = (t.clientY - r.top - 60) / 60; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; n.style.left = 35 + x * 35 + 'px'; n.style.top = 35 + y * 35 + 'px'; };
    j.ontouchstart = j.ontouchmove = e => { e.preventDefault(); upd(e.touches[0]); };
    j.ontouchend = () => { joy.x = joy.y = 0; n.style.left = n.style.top = '35px'; };
  }

  // drag to look or orbit, wheel to zoom, V or the on-screen control to change view
  const cameraControls = createCameraControls({ camera, canvas: renderer.domElement, spec: cameraSettings, reduceMotion: dev.reduceMotion, canDrag: () => !webcamsOpen });
  // Games are watched from the throwing spot, clear of the prompt and the facility post.
  const gameAnchor = id => {
    const f = FACILITIES.find(place => place.id === id), ground = heightAt(f.x, f.z);
    return {
      eye: new THREE.Vector3(f.x - 0.4, ground + me.userData.top * cameraSettings.eye.standing, f.z + 3.2),
      target: new THREE.Vector3(f.x, ground + (id === 'game' ? 1.4 : 0.5), f.z - (id === 'game' ? 0 : 2.5))
    };
  };
  const rideSeatObject = () => ({ wheel: cabins, carousel: paradeSeats, bumblebee: bumblebee.seats, webSlinger: webSlinger.seats, teaParty: teaParty.seats })[riding][rideSeat];
  const playing = () => activity === 'game' || activity === 'sport';
  const posture = () => riding || ['sit', 'eat', 'drink', 'kneel', 'restroom'].includes(activity) ? 'seated'
    : meDown || ['lie', 'sleep', 'crawl'].includes(activity) ? 'lying' : 'standing';
  let load = 0, focus = 'focused', speedNow = 0, slopeNow = 0, mudNow = false, stab = 1, lite = 0, camBase = 0;
  const gov = new QualityGovernor(dev.lowEnd ? 1 : 0), sendEvery = dev.slowNet ? 0.15 : 0.05;
  const applyQuality = q => { applyParkQuality(renderer, scene, sun, q, devicePixelRatio); lite = q; };
  if (dev.lowEnd) applyQuality(1);

  // ---------- Loop ----------
  const clock = new THREE.Clock(); let sent = 0, teaSent = 0, lastEyeReflection = -Infinity;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
    const pad = pollGamepad();
    const padEnabled = pad && !armband.isOpen() && !webcamsOpen && $('custom').style.display !== 'flex' && $('challenge').style.display !== 'block' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (padEnabled) {
      cameraControls.gamepad(pad.cam, pad.camY, dt);
      if (pad.jump) jump(); if (pad.grab) toggleCarry(); if (pad.wave) doEmote('wave'); if (pad.emotes) doEmote('cheer');
    }
    const date = new Date(), clockMin = localClockMinutes(date);
    updateNatureSeason(date);
    const breeze = (weather === 'rain' ? 2.8 : 1.2) * (0.8 + 0.2 * Math.sin(t * 0.7));
    const hair = { dt, rain: weather === 'rain', windX: breeze, windZ: breeze * 0.35, obstacles, groundHeight: heightAt };
    let dx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + joy.x + (padEnabled ? pad.x : 0);
    let dz = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0) + joy.y + (padEnabled ? pad.y : 0);
    const now = performance.now(), len = Math.hypot(dx, dz), moving = len > 0.05;
    if (riding === 'teaParty' && rideOperations.teaParty?.phase === 'running' && now - teaSent >= 100 && ws.readyState === 1) {
      const steering = armband.isOpen() || webcamsOpen || document.hidden ? 0 : Math.max(-1, Math.min(1, dx || Number($('teaSteer').value)));
      ws.send(JSON.stringify({ t: 'tea-steer', value: steering })); teaSent = now;
    }
    const frozen = meDown || now < lockUntil || !!riding || armband.isOpen() || webcamsOpen;
    if (frozen) { dx = dz = 0; }
    if (meDown && activity && !riding) cancelActivity();
    if (moving && activity && !riding && !['crawl', 'climb'].includes(activity)) cancelActivity();
    if (activityUntil && now >= activityUntil) {
      needs.complete(activity);
      if (['eat', 'drink', 'restroom'].includes(activity)) armband.record(`Completed ${activity}`);
      $('hud').textContent = activity === 'restroom' ? 'Restroom visit complete.' : `${activity[0].toUpperCase() + activity.slice(1)} complete.`;
      cancelActivity();
    }
    if (challenge) $('aimMeter').value = Math.abs(Math.sin((now - challenge.started) / 1000 * 3));
    if (shot) {
      const p = Math.min(1, (now - shot.at) / 1500);
      if (shot.action === 'sport') sportBall.position.set(0.55 * (1 - p) + (shot.hit ? 0 : 1.6) * p, 0.3 + Math.sin(Math.PI * p) * 0.35, 0.3 - p * 2.8);
      else gameBall.position.set(0.5 * (1 - p) + (shot.hit ? 0 : 0.8) * p, 0.3 + p * 1.1 + Math.sin(Math.PI * p) * 0.2, 1.3 * (1 - p));
      if (p === 1) { sportBall.position.set(0.55, 0.3, 0.3); gameBall.position.set(0.5, 0.3, 1.3); shot = null; }
    }
    needs.update(dt, activity);
    if ((armbandTick += dt) >= 1) { armbandTick = 0; armband.update(); }
    if ((needsSave += dt) >= 10) { needsSave = 0; try { localStorage.setItem('vf-needs', JSON.stringify(needs)); } catch {} }
    if (moving || cameraControls.dragging) lastInput = now;
    const idleFor = (now - lastInput) / 1000;
    const temp = feelTemp(clockMin, weather), carried = carryingId();
    const wantSprint = !['crawl', 'climb'].includes(activity) && (!!keys.shift || !!(padEnabled && pad.sprint) || len > 0.95);
    const sprinting = vitals.update(dt, { sprinting: wantSprint, moving: moving && !frozen, hurt: meHurt, activity, staminaFactor: needs.staminaFactor }, { ...stats, drain: stats.drain * (temp === 'hot' ? 1.3 : 1) });
    if (vitals.winded && !wasWinded) $('hud').textContent = 'You are out of breath. Rest a moment!';
    wasWinded = vitals.winded;
    pushF = now < pushUntil ? pushF : 1;
    if (activity === 'climb' && !frozen) {
      me.position.set(LADDER.x, THREE.MathUtils.clamp(me.position.y - dz * dt * 1.6, 0, LADDER.height), LADDER.z - 0.4);
      me.rotation.y = 0; vy = 0; speedNow = 0; slopeNow = 0; mudNow = false;
    } else if (moving && !frozen) {
      dx /= Math.max(len, 1); dz /= Math.max(len, 1);
      const c = Math.cos(cameraControls.yaw), s = Math.sin(cameraControls.yaw), wx = dx * c + dz * s, wz = -dx * s + dz * c; // camera-relative
      const load = carried ? Math.max(0.5, 1 - carried.userData.w / (stats.carryKg * 2.4)) : 1;
      const target0 = (meHurt ? 0.5 : 1) * stats.walk * (sprinting ? stats.sprintMul : 1) * Math.sqrt(Math.max(me.userData.top, 1.4) / 2) * Math.min(len, 1) * load * pushF * (vitals.stumble > 0 ? 0.4 : 1) * (vitals.winded ? 0.75 : 1);
      slopeNow = slopeAlong(me.position.x, me.position.z, wx, wz); mudNow = onMud(me.position.x, me.position.z);
      const target = target0 * slopeSpeed(slopeNow) * (mudNow ? 0.55 : 1) * (activity === 'crawl' ? 0.25 : 1);
      const grip = isWetFooting(weather, me.position.x, me.position.z) || mudNow ? 3 + stats.grip * 0.5 : 12;
      speedNow += (target - speedNow) * Math.min(1, dt * grip);
      const px = me.position.x, pz = me.position.z;
      me.position.x = THREE.MathUtils.clamp(px + wx * speedNow * dt, -75, 75);
      me.position.z = THREE.MathUtils.clamp(pz + wz * speedNow * dt, -75, 75);
      if (!parkEntrance.isOpen(date) && pz >= parkEntrance.gateZ &&
          me.position.z < parkEntrance.gateZ && Math.abs(px) <= 4.8) {
        me.position.z = parkEntrance.gateZ + 0.18;
        $('hud').textContent = 'The park is closed and the entrance is monitored. You can still exit through the gate.';
      }
      const bx = me.position.x, bz = me.position.z;
      collide(me.position);
      if (paradeFenceBlocks({ x: px, z: pz }, me.position, rideOperations.carousel?.phase)) { me.position.x = px; me.position.z = pz; }
      if (sprinting && Math.hypot(me.position.x - bx, me.position.z - bz) > 0.1 && Math.random() < tripChance(stats) * dt * 10 && vitals.trip()) { speedNow *= 0.3; $('hud').textContent = 'You stumbled over an obstacle!'; }
      turn(me, Math.atan2(wx, wz), 0.25);
    } else { speedNow = 0; slopeNow = 0; mudNow = onMud(me.position.x, me.position.z); }

    // other players: keep personal space (soft collision)
    if (activity !== 'climb') others.forEach(g => { const ox = me.position.x - g.position.x, oz = me.position.z - g.position.z, od = Math.hypot(ox, oz); if (Math.abs(me.position.y - g.position.y) < 1 && od < 0.8 && od > 0.001) { const k = (0.8 - od) * 0.5 / od; me.position.x += ox * k; me.position.z += oz * k; } });

    // pushing crates
    let pushing = false;
    if (!meDown && !['crawl', 'climb'].includes(activity)) crates.forEach(m => {
      const u = m.userData; if (u.by != null) return;
      const ox = u.x - me.position.x, oz = u.z - me.position.z, d = Math.hypot(ox, oz), min = u.sz * 0.6 + 0.35;
      if (d >= min) return;
      const nx = ox / (d || 1), nz = oz / (d || 1), tx = me.position.x + nx * min, tz = me.position.z + nz * min, probe = { x: tx, z: tz };
      collide(probe, 0.6);
      if (Math.hypot(probe.x - tx, probe.z - tz) > 0.01 || Math.abs(tx) > 75 || Math.abs(tz) > 75) { me.position.x = u.x - nx * min; me.position.z = u.z - nz * min; return; }
      u.x = tx; u.z = tz; u.dirty = true; m.position.set(tx, u.sz / 2, tz); pushing = true; pushUntil = now + 250; pushF = stats.pushFactor(u.w);
    });
    if (pushing && now - lastCrateSent > 100 && ws.readyState === 1) { lastCrateSent = now; crates.forEach(m => { if (m.userData.dirty) { m.userData.dirty = false; ws.send(JSON.stringify({ t: 'crate', id: m.userData.id, x: m.userData.x, z: m.userData.z })); } }); }

    wheelTargetAngle = advanceMegasaurus(wheel, cabins, wheelTargetAngle, rideOperations.wheel?.phase === 'running', dt, parkDetails?.cabinMotion);
    const beeRunning = rideOperations.bumblebee?.phase === 'running';
    bumblebee.update(beeClock.advance(dt), rideOperations.bumblebee?.cycle || 1);
    webSlinger.update(spiderClock.advance(dt), rideOperations.webSlinger?.cycle || 1);
    if (rideOperations.teaParty?.phase === 'running') {
      rideOperations.teaParty.cups?.forEach((cup, i) => { teaAngles[i] += cup.speed * dt; });
    }
    teaParty.update(teaClock.advance(dt), teaAngles, rideOperations.teaParty?.phase, dt);
    const nextParadeElapsed = paradeClock.advance(dt);
    if (paradeTargetAngle !== null) {
      if (rideOperations.carousel?.phase === 'running') {
        const distance = paradeTravel(nextParadeElapsed) - paradeTravel(paradeElapsed);
        paradeTargetAngle -= distance;
        carousel.rotation.y = advanceParadeAngle(carousel.rotation.y, paradeTargetAngle, distance, dt);
      }
    }
    paradeElapsed = nextParadeElapsed;
    const night = clockMin < 360 || clockMin > 1200, dusk = (clockMin > 1020 && clockMin <= 1200) || (clockMin >= 360 && clockMin < 480);
    const lit = night ? 0.25 : dusk ? 0.6 : 1;
    parade.update(t, me.position, rideOperations.carousel?.phase === 'running', lit * (weather === 'rain' ? 0.5 : 1), dev.reduceMotion, paradeElapsed);
    parade.fence.update(t, rideOperations.carousel?.phase, dev.reduceMotion);
    if (riding) {
      const seat = rideSeatObject();
      seat.getWorldPosition(me.position);
      me.position.y += riding === 'wheel' ? -0.5 : 0.4;
      if (riding === 'carousel') me.rotation.y = carousel.rotation.y + seat.rotation.y;
      vy = 0;
    }
    const floorY = footingAt(me.position.x, me.position.z) + (meDown ? 0.25 : 0);
    if (!riding && activity !== 'climb') { vy -= 18 * dt; me.position.y = Math.max(floorY, me.position.y + vy * dt); if (me.position.y === floorY) vy = 0; }
    nature.update(t, me.position, dev.reduceMotion);
    megasaurusTheme.update(t, me.position, dev.reduceMotion);
    midwayAvenue.update(t, me.position);
    parkEntry.update(t, me.position);
    mascot.update(t, dev.reduceMotion);
    parkLights.update(t, dev.reduceMotion);
    const grounded = me.position.y - floorY < 0.05;
    stab = balanceFor({ slope: slopeNow, wet: isWetFooting(weather, me.position.x, me.position.z), mud: mudNow, load: carried ? Math.min(1, carried.userData.w / (stats.carryKg || 20)) : 0, hurt: meHurt, tired: vitals.tired ? 1 : 0, sprint: sprinting, agility: avatar.agility, level: avatar.level });
    if (moving && !frozen && grounded && Math.random() < stumbleRate(stab) * dt && vitals.trip()) { speedNow *= 0.3; $('hud').textContent = mudNow ? 'You slipped in the mud!' : 'You lost your footing on the slope!'; }
    const q = gov.sample(dt); if (q != null) applyQuality(q);
    if (moving && !frozen) meEmote = null;

    // social awareness: look at / greet the nearest player, wander gaze when distracted
    let nearId = null, nd = 6;
    others.forEach((g, id) => { const d = Math.hypot(g.position.x - me.position.x, g.position.z - me.position.z); if (d < nd) { nd = d; nearId = id; } });
    let gazeTarget = nearId == null ? null : others.get(nearId), gazeDistance = nd, lk = 0;
    npcs.forEach(o => {
      if (!o.init || o.g.userData.role === 'ambulance') return;
      const d = Math.hypot(o.g.position.x - me.position.x, o.g.position.z - me.position.z);
      if (d < gazeDistance) { gazeTarget = o.g; gazeDistance = d; }
    });
    if (gazeTarget) { let ang = Math.atan2(gazeTarget.position.x - me.position.x, gazeTarget.position.z - me.position.z) - me.rotation.y; ang = Math.atan2(Math.sin(ang), Math.cos(ang)); lk = THREE.MathUtils.clamp(ang, -1.2, 1.2); }
    else if (idleFor > 15) lk = Math.sin(t * 0.7) * 0.8;
    if (nearId != null) { const g = others.get(nearId);
      if (nd < 4 && !moving && !frozen && !activity && !meEmote && now - (greeted.get(nearId) || -1e9) > 60000) { greeted.set(nearId, now); turn(me, Math.atan2(g.position.x - me.position.x, g.position.z - me.position.z), 0.6); doEmote(avatar.culture); } }
    lkS += (lk - lkS) * Math.min(1, dt * 6);
    if (meEmote && meEmote.e !== 'point' && nearId != null && nd < 5 && !moving) turn(me, Math.atan2(others.get(nearId).position.x - me.position.x, others.get(nearId).position.z - me.position.z), 0.15);
    if (meEmote && now - meEmote.at >= emoteLen(meEmote.e) * 1000) meEmote = null;
    if (!moving && !frozen && !activity && nearId == null && idleFor > 12 && !meEmote && now - lastIdleEmote > 25000) {
      lastIdleEmote = now;
      const idle = avatar.idleGesture === 'auto' ? (IDLE_EMOTE[avatar.interest] || 'stretch') : avatar.idleGesture;
      if (idle !== 'none') doEmote(idle);
    }

    const mood = effectiveMood({ base: avatar.mood, hurt: meHurt, down: meDown, tired: vitals.tired, chatMood: now < chatMoodUntil ? chatMood : null });
    const poseMoving = activity === 'climb' ? Math.abs(dz) > 0.05 && !frozen : moving && !frozen && grounded;
    const jumping = !grounded && activity !== 'climb' && !riding && !meDown;
    const voiceShape = voice.localShape();
    if (now - lastVoicePose >= 100 && (voiceShape || voiceWasActive) && ws.readyState === 1) {
      ws.send(JSON.stringify({ t: 'voicePose', shape: voiceShape })); lastVoicePose = now; voiceWasActive = !!voiceShape;
    }
    animateAvatar(me, t, { moving: poseMoving, speed: sprinting ? 11 : 8, sprint: sprinting, jumping, mood, tired: vitals.tired, temp, hurt: meHurt, carry: !!carried, push: pushing, stumble: vitals.stumble, look: lkS, slope: slopeNow, sway: Math.max(0, 1 - stab), calm: dev.reduceMotion, hair, activity, speech: voiceShape, ...emoteState(meEmote, now) });

    cameraControls.setSession(riding ? `ride:${riding}` : playing() ? `game:${activity}` : null);
    // An idle first-person avatar faces where its player is looking.
    if (cameraControls.firstPerson && !moving && !frozen && !activity && !meEmote) me.rotation.y = cameraControls.yaw + Math.PI;

    // experience: playing time raises the skill level
    xp += dt; xpSave += dt;
    if (xpSave > 10) { xpSave = 0; try { localStorage.setItem('vf-xp', String(Math.floor(xp))); } catch {} }
    const lv = levelFor(xp);
    if (lv !== avatar.level) { avatar.level = lv; saveAvatar(); stats = stats0(); onAvatarChange(); $('hud').textContent = `Level up! You are now ${LEVELS[lv]}${stars(lv)}: more stamina and agility.`; }
    vitalsT -= dt;
    if (vitalsT <= 0) {
      vitalsT = 0.25;
      let hazards = 0; litterMeshes.forEach(l => { if (Math.hypot(l.position.x - me.position.x, l.position.z - me.position.z) < 6) hazards++; });
      const night = clockMin < 360 || clockMin > 1200;
      load = cognitiveLoad({ crowd: others.size + [...npcs.values()].filter(o => Math.hypot(o.g.position.x - me.position.x, o.g.position.z - me.position.z) < 10).length, rain: weather === 'rain', night, hurt: meHurt, tired: vitals.tired ? 1 : 0, hazards });
      focus = focusState({ idleFor, chatting: document.activeElement === chat, load });
      const calm = focus === 'overloaded' || dev.small;
      $('radio').style.opacity = calm ? 0.25 : 1; $('park').style.opacity = calm ? 0.5 : 1;
      const bal = stab > 0.75 ? 'steady' : stab > 0.5 ? 'wobbly' : 'unstable';
      const label = { focused: 'Focused', distracted: 'Distracted', chatting: 'Chatting', overloaded: 'Overloaded' }[focus];
      $('vitals').textContent = `${LEVELS[avatar.level]}${stars(avatar.level)} · Stamina ${Math.round(vitals.stamina)}% · Health ${Math.round(needs.health)}% · Food ${Math.round(needs.food)}% · Water ${Math.round(needs.water)}% · Comfort ${Math.round(needs.comfort)}% · Rest ${Math.round(needs.rest)}% · ${mood} · ${label} · Balance ${bal}${mudNow ? ' (mud)' : Math.abs(slopeNow) > 0.15 ? (slopeNow > 0 ? ' (uphill)' : ' (downhill)') : ''}${temp ? ' · ' + (temp === 'cold' ? '🥶 cold' : '🥵 hot') : ''}${meHurt ? ' · 🩹 injured' : ''}${lite ? ' · Lite mode' : ''}`;
    }
    crates.forEach(m => { if (m.parent === scene) m.position.y = heightAt(m.position.x, m.position.z) + m.userData.sz / 2; });
    if (t - sent > sendEvery && ws.readyState === 1) { sent = t; ws.send(JSON.stringify({ t: 'move', x: me.position.x, y: me.position.y, z: me.position.z, ry: me.rotation.y, s: { m: mood, tr: vitals.tired, tp: temp, pu: pushing, sp: sprinting, jp: jumping, st: vitals.stumble, lk: lkS, fc: focus, activity: activity === 'restroom' ? '' : activity } })); }
    others.forEach((g, id) => {
      const u = g.userData, d = Math.hypot(u.tx - g.position.x, u.tz - g.position.z), vertical = Math.abs((u.ty || 0) - g.position.y);
      g.position.x += (u.tx - g.position.x) * 0.2; g.position.z += (u.tz - g.position.z) * 0.2; g.position.y += ((u.ty || 0) + (u.down ? 0.25 : 0) - g.position.y) * 0.3;
      turn(g, u.try, 0.3);
      const o = u.s || {}, mv = d > 0.02 || (o.activity === 'climb' && vertical > 0.02); if (mv) u.emote = null;
      const remoteSpeech = voice.remoteShape(id) || (u.voicePose && now - u.voicePose.at < 350 ? u.voicePose.shape : null);
      if (remoteSpeech) revealName(g);
      animateAvatar(g, t, { moving: mv && o.activity !== 'ride', speed: o.sp ? 11 : 8, sprint: o.sp, jumping: o.jp, mood: o.m, tired: o.tr, temp: o.tp, hurt: u.hurt, carry: [...crates.values()].some(c => c.userData.by === id), push: o.pu, stumble: o.st, look: o.lk, calm: dev.reduceMotion, hair, activity: o.activity, speech: remoteSpeech, ...emoteState(u.emote, now) });
    });
    npcs.forEach(o => {
      const g = o.g, u = g.userData, d = Math.hypot(u.tx - g.position.x, u.tz - g.position.z);
      g.position.x += (u.tx - g.position.x) * 0.25; g.position.z += (u.tz - g.position.z) * 0.25;
      if (u.role === 'ambulance') { turn(g, u.try, 0.15); (u.lights || []).forEach((l, i) => l.material.emissiveIntensity = u.siren && Math.sin(t * 14 + i * Math.PI) > 0 ? 3 : 0); }
      else {
        turn(g, u.try, 0.2);
        const dx = me.position.x - g.position.x, dz = me.position.z - g.position.z, near = Math.hypot(dx, dz) < 8;
        let face = Math.atan2(dx, dz) - g.rotation.y;
        face = near && !u.down ? THREE.MathUtils.clamp(Math.atan2(Math.sin(face), Math.cos(face)), -1.2, 1.2) : 0;
        u.look = (u.look || 0) + (face - (u.look || 0)) * Math.min(1, dt * 5);
        const moving = u.moving && d > 0.02 && !u.down;
        animateAvatar(g, t, {
          moving, speed: (u.sprint ? 11 : 8) * (u.speed || 1), sprint: u.sprint, mood: u.mood, tired: u.tired,
          hurt: u.hurt || u.down, carry: [...crates.values()].some(c => c.userData.by === 'n' + o.id),
          look: u.look, activity: u.activity, calm: dev.reduceMotion, hair, speech: speechAt(u.speech, now),
          ...(!moving ? emoteState(o.emote, performance.now()) : {})
        });
      }
      g.position.y = heightAt(g.position.x, g.position.z) + (u.down ? 0.25 : 0);
    });
    const group = new Set(armband.groupMembers().map(member => member.toLowerCase()));
    others.forEach(g => updateNameTag(g, g.userData.name, group, now));
    npcs.forEach(o => updateNameTag(o.g, o.g.personName, group, now));
    scanShadows(performance.now());
    sun.intensity = 2.2 * lit * (weather === 'rain' ? 0.5 : 1);
    const target = night ? new THREE.Color('#0b1030') : weather === 'rain' ? sky.rain : dusk ? new THREE.Color('#ff9a6b') : sky.clear;
    scene.background.lerp(target, 0.02); scene.fog.color.copy(scene.background);
    rain.visible = weather === 'rain' && lite < 2;
    if (rain.visible) { rain.position.set(me.position.x, 0, me.position.z); const p = rain.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * 18; if (y < 0) y = 30; p.setY(i, y); } p.needsUpdate = true; }
    bumblebee.updateLighting(lit * (weather === 'rain' ? 0.5 : 1));
    webSlinger.updateTheme(t, me.position, lit * (weather === 'rain' ? 0.5 : 1), dev.reduceMotion);
    parkAudio.updateParadeMusic(Math.hypot(me.position.x - PREHISTORIC_PARADE.x, me.position.z - PREHISTORIC_PARADE.z));
    parkAudio.updateBeeAudio(Math.hypot(me.position.x - BUMBLEBEE.x, me.position.z - BUMBLEBEE.z), beeRunning);
    parkAudio.updateSpiderAudio(Math.hypot(me.position.x - WEB_SLINGER.x, me.position.z - WEB_SLINGER.z));
    ambience.update({ clockMin, weather, rides: Object.entries(RIDES).map(([key, ride]) => ({
      distance: Math.hypot(me.position.x - ride.x, me.position.z - ride.z),
      running: rideOperations[key]?.phase === 'running'
    })) });
    const animateRestraints = (bars, operation, openAngle) => {
      const phase = operation?.phase || 'loading', occupied = new Set(operation?.seats || []), locked = new Set(operation?.lockedSeats || []);
      bars.forEach((bar, seat) => {
        const isClosed = occupied.has(seat) && ['checking', 'running'].includes(phase);
        bar.rotation.x = isClosed ? 0 : openAngle;
        const indicator = bar.userData.indicator;
        const color = locked.has(seat) && isClosed ? '#35d07f' : '#ffb000';
        indicator.material.color.set(color); indicator.material.emissive.set(color);
      });
    };
    animateRestraints(cabinRestraints, rideOperations.wheel, -1.05);
    animateRestraints(paradeRestraints, rideOperations.carousel, -0.85);
    animateRestraints(bumblebee.restraints, rideOperations.bumblebee, -0.85);
    animateRestraints(webSlinger.restraints, rideOperations.webSlinger, -0.85);
    animateRestraints(teaParty.restraints, rideOperations.teaParty, -0.85);
    wheelLights.forEach((bulb, i) => { bulb.material.emissiveIntensity = 1.1 + (rideOperations.wheel?.phase === 'running' && Math.sin(t * 5 + i) > 0 ? 0.7 : 0); });
    updateRideSafetyControls();
    beacons.forEach((b, i) => { const v = rideFault[i]; b.visible = !!v; if (v) { b.material.color.set(v === 2 ? '#ff2020' : '#ffb000'); b.material.emissive.set(v === 2 ? '#ff2020' : '#ffb000'); b.material.emissiveIntensity = Math.sin(t * 8) > 0 ? 3 : 0.3; } });
    cameraControls.place({ position: me.position, top: me.userData.top || 2, posture: posture(), anchor: riding ? { seat: rideSeatObject() } : playing() ? gameAnchor(activity) : null });
    if (t - lastEyeReflection >= (lite ? 12 : 5)) { eyeReflections.update(me); lastEyeReflection = t; }
    parkEntrance.update(date, dt, me.position, {
      active: mascot.group.userData.appearance === 'parade',
      position: mascot.group.position
    });
    const selectedView = webcamsOpen ? parkCameras.views.find(view => view.id === webcamsSelect.value) : null;
    const renderCamera = selectedView?.camera || camera;
    skyDome.update({ clockMin, weather, dt, t, reduceMotion: dev.reduceMotion, lite, camera: renderCamera, light: sun, date: date.getTime() });
    if (selectedView) {
      renderCameraView(renderer, scene, renderCamera, [me, ...others.values(), ...Array.from(npcs.values(), npc => npc.g)]);
      if (armband.isOpen()) {
        const preview = $('webcamsPreview');
        const height = Math.max(1, Math.round(preview.width / renderCamera.aspect));
        if (preview.height !== height) preview.height = height;
        preview.getContext('2d').drawImage(renderer.domElement, 0, 0, preview.width, preview.height);
      }
    } else {
      // Hide the player's own body (but not a carried crate) from their first-person view.
      const hidden = cameraControls.firstPerson ? me.children.filter(part => part.visible && !part.userData.w) : [];
      for (const part of hidden) part.visible = false;
      renderer.render(scene, camera);
      for (const part of hidden) part.visible = true;
    }
  });
}
