import * as THREE from 'three';
import { TEA_PARTY } from './activities.js';
import { addModelParts } from './model-parts.js';
import { nonSlipMaterial } from './ride-surfaces.js';
import { addTeaDeckPattern, createElevatedSurround, DECK_HEIGHT, elevatedMotion } from './elevated-platform.js';

const TAU = Math.PI * 2;
const ENTRANCE_ANGLE = 1.2;
const DOOR_OPEN_ANGLE = -Math.PI / 2;
const fallbackProfile = [[0, 0, 0, 0.18], [0, 0, 0.85, 0.18], [0, 0, 1.12, 0.35], [0, 0, 1.42, 1.45], [0, 0, 1.3, 1.45], [0, 0, 1, 0.42], [0, 0, 0, 0.42]];
const fallbackDecoration = [[0, 1, 1.52, 1.02, 0, 0.38, 0.09, 0.09, 0.65], [0, 1, 1.52, 0.45, 0, 0.38, 0.09, 0.09, -0.65], [0, 1, 1.79, 0.73, 0, 0.09, 0.35, 0.09, 0]];
const fallbackCat = [[0, 0, 0, 0.65, 0, 0.65, 0.55, 0.48, 0], [0, 1, 0, 1.28, 0, 0.65, 0.48, 0.42, 0], [0, 2, 0, 1.05, 0.41, 0.43, 0.11, 0.06, 0]];
const fallbackHatter = [[0, 0, 0, 0.75, 0, 0.45, 0.65, 0.3, 0], [0, 1, 0, 1.65, 0, 0.32, 0.38, 0.3, 0], [0, 2, 0, 2.45, 0, 0.45, 0.48, 0.4, 0]];
const fallbackAlice = [[0, 0, 0, 0.65, 0, 0.5, 0.65, 0.35, 0], [0, 1, 0, 0.7, 0.31, 0.32, 0.45, 0.08, 0], [0, 2, 0, 1.6, 0, 0.32, 0.38, 0.3, 0]];
const fallbackPot = [[0, 0, 0, 0, 0, 0.9, 0.7, 0.75, 0], [0, 1, 0, 0.68, 0, 0.55, 0.1, 0.48, 0], [0, 0, 1.02, 0.25, 0, 0.65, 0.18, 0.18, 0.5]];
const material = color => new THREE.MeshStandardMaterial({ color, roughness: 0.55 });

export function teaPlatformAngle(elapsed, samples = null) {
  const u = THREE.MathUtils.clamp(elapsed / TEA_PARTY.cycleSeconds, 0, 1);
  let travel = u ** 3 * (10 + u * (-15 + 6 * u));
  if (samples) {
    const index = Math.min(99, Math.floor(u * 100));
    travel = THREE.MathUtils.lerp(samples[index][3], samples[index + 1][3], u * 100 - index);
  }
  return TAU * 8 * travel;
}

export function createTeaParty(scene, details = null) {
  const root = new THREE.Group();
  root.name = 'teaParty';
  root.position.set(TEA_PARTY.x, 0, TEA_PARTY.z);
  scene.add(root);
  const followDeck = createElevatedSurround(root, TEA_PARTY.radius, 'teaParty', {
    panels: ['#e4bfd3', '#b6dadd'], trim: '#171717', rail: '#4c9a38', tea: true
  }, details?.elevatedSurround);
  const tilt = new THREE.Group();
  tilt.position.y = DECK_HEIGHT;
  root.add(tilt);
  const platform = new THREE.Group();
  platform.position.y = -0.28;
  tilt.add(platform);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(TEA_PARTY.radius, TEA_PARTY.radius, 0.28, 64), nonSlipMaterial('#f5d6e8'));
  deck.position.y = 0.14; deck.name = 'teaPartyNonSlipDeck'; platform.add(deck);
  addTeaDeckPattern(platform, TEA_PARTY.radius, 0.286);
  const cups = [], seats = [], restraints = [], doors = [];
  const colors = ['#ea6caa', '#56bcd0', '#eab95d', '#a97bd4'];
  const profile = (details?.teaProfile ?? fallbackProfile).map(part => new THREE.Vector2(part[2], part[3]));
  for (let i = 0; i < TEA_PARTY.cars; i++) {
    const angle = TAU * i / TEA_PARTY.cars;
    const cup = new THREE.Group();
    cup.position.set(Math.cos(angle) * 4.5, 0.3, Math.sin(angle) * 4.5);
    platform.add(cup); cups.push(cup);
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.55, 0.12, 40), material(colors[i]));
    saucer.name = 'teaPartySaucer'; cup.add(saucer);
    const shellMaterial = new THREE.MeshStandardMaterial({ color: colors[i], side: THREE.DoubleSide, roughness: 0.4 });
    const shellProfile = profile.slice(1, -1);
    const shell = new THREE.Mesh(new THREE.LatheGeometry(shellProfile, 40, ENTRANCE_ANGLE / 2, TAU - ENTRANCE_ANGLE), shellMaterial);
    shell.name = 'teaPartyCup'; cup.add(shell);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.08, 32), nonSlipMaterial('#fff3df'));
    floor.position.y = 0.38; cup.add(floor);
    const hinge = new THREE.Group();
    hinge.name = 'teaPartyEntranceDoor';
    const hingeRadius = profile[4].x;
    hinge.position.set(-Math.sin(ENTRANCE_ANGLE / 2) * hingeRadius, 0, Math.cos(ENTRANCE_ANGLE / 2) * hingeRadius);
    const door = new THREE.Mesh(new THREE.LatheGeometry(shellProfile, 12, -ENTRANCE_ANGLE / 2, ENTRANCE_ANGLE), shellMaterial);
    door.position.set(-hinge.position.x, 0, -hinge.position.z);
    door.name = 'teaPartyEntrancePanel'; hinge.add(door);
    hinge.rotation.y = DOOR_OPEN_ANGLE; cup.add(hinge); doors.push(hinge);
    const decorations = (details?.teaDecoration ?? fallbackDecoration).filter(part =>
      part[4] <= 0 || Math.abs(Math.atan2(part[2], part[4])) >= ENTRANCE_ANGLE / 2);
    addModelParts(cup, decorations, [material('#fff3cb'), material('#ffe87a')], 'teaPartyCupDecoration');
    for (let j = 0; j < TEA_PARTY.seatsPerCar; j++) {
      const a = TAU * j / TEA_PARTY.seatsPerCar;
      const seat = new THREE.Group();
      seat.position.set(Math.cos(a) * 0.72, 0.58, Math.sin(a) * 0.72);
      seat.rotation.y = -a + Math.PI / 2;
      cup.add(seat); seats.push(seat);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 0.55), material('#fff3df'));
      seat.add(cushion);
      const restraint = new THREE.Group();
      restraint.position.set(0, 0.45, 0.15); restraint.rotation.x = -0.85;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.07, 0.07), material('#71446c'));
      bar.position.z = 0.15; restraint.add(bar);
      const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: '#ffb000', emissive: '#ffb000', emissiveIntensity: 0.6 }));
      indicator.position.set(0.25, 0, 0.15); restraint.add(indicator); restraint.userData.indicator = indicator;
      seat.add(restraint); restraints.push(restraint);
    }
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 8, 24), material('#ffe87a'));
    wheel.rotation.x = Math.PI / 2; wheel.position.y = 0.94; cup.add(wheel);
  }
  const figures = [
    ['teaPartyChester', details?.teaCat ?? fallbackCat, ['#a85ec4', '#e978b7', '#fff4d8'], -1.5],
    ['teaPartyHatter', details?.teaHatter ?? fallbackHatter, ['#6baf78', '#e8b590', '#713b86', '#eec45d'], 0],
    ['teaPartyAlice', details?.teaAlice ?? fallbackAlice, ['#80cde4', '#fff7ed', '#e8b590', '#e8bb5e'], 1.5]
  ];
  for (const [name, parts, palette, x] of figures) {
    const figure = new THREE.Group(); figure.position.set(x, 0.3, 0); platform.add(figure);
    addModelParts(figure, parts, palette.map(material), name);
  }
  const teapot = new THREE.Group();
  teapot.position.set(0, 3.5, 0);
  platform.add(teapot);
  addModelParts(teapot, details?.teaPot ?? fallbackPot, [material('#e97eb4'), material('#ffe87a')], 'teaPartyTeapot');
  return {
    root, tilt, platform, cups, seats, restraints, doors,
    update(elapsed, cupAngles, phase = 'loading', dt = 0.1) {
      const deckMotion = elevatedMotion(elapsed, TEA_PARTY.cycleSeconds, details?.elevatedMotion);
      tilt.position.y = DECK_HEIGHT + deckMotion.lift;
      tilt.rotation.set(deckMotion.pitch, deckMotion.yaw, deckMotion.roll);
      followDeck(tilt);
      platform.rotation.y = teaPlatformAngle(elapsed, details?.beeMotion);
      cups.forEach((cup, i) => { cup.rotation.y = cupAngles[i] ?? 0; });
      const target = ['loading', 'unloading', 'stopped'].includes(phase) ? DOOR_OPEN_ANGLE : 0;
      doors.forEach(door => { door.rotation.y += (target - door.rotation.y) * Math.min(1, Math.max(0, dt) * 8); });
    }
  };
}
