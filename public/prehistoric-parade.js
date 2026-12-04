import * as THREE from 'three';
import { PREHISTORIC_PARADE } from './activities.js';
import { addModelParts } from './model-parts.js';
import { PARK_BRAND, PARK_GLOW_BLUE } from './park-brand.js';
import { nonSlipMaterial } from './ride-surfaces.js';

const material = color => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
const foliageMaterials = ['#715333', '#4b873a', '#285c32'].map(material);
const logMaterials = ['#65432d', '#a88557'].map(material);
const dinosaurPalettes = [
  ['#668850', '#a5b579', '#b9945d', '#242b20'],
  ['#787f68', '#b3ad86', '#e3d3a6', '#242b20'],
  ['#6c8c79', '#a3b8a1', '#e2d4b0', '#242b20']
].map(colors => colors.map(material));
const fallbackAnimal = [
  [0, 0, 0, -0.2, 0, 0.8, 0.6, 1.2, 0],
  [0, 0, 0, -0.1, 1.2, 0.45, 0.4, 0.6, 0],
  [0, 0, 0, -0.3, -1.4, 0.35, 0.3, 0.9, 0],
  ...[-1, 1].flatMap(x => [-1, 1].map(z => [0, 0, x * 0.55, -0.85, z * 0.65, 0.25, 0.65, 0.25, 0]))
];
const fallbackFoliage = [
  [0, 0, 0, 2, 0, 0.3, 2, 0.3, 0],
  ...[-2, -1, 0, 1, 2].map(i => [0, 1, i * 0.5, 4, 0, 0.4, 1.4, 0.15, -i * 0.4])
];
const tentColors = [PARK_BRAND.maroon, PARK_BRAND.gold, PARK_BRAND.black, PARK_BRAND.cream];
const fallbackTent = [
  ...Array.from({ length: 12 }, (_, i) => {
    const angle = i * Math.PI / 6;
    return [
      [1, i % 2, 0, 0, 0, 1.04, 1.35, 1, angle],
      [4, (i + 1) % 2 * 2, 0, 0, 0, 1.04, 0.09, 1, angle],
      [2, 1, Math.sin(angle) * 10.4, 3.75, Math.cos(angle) * 10.4, 0.14, 7.5, 0.14, 0]
    ];
  }).flat(),
  [3, 1, 0, 13.9, 0, 0.45, 0.45, 0.45, 0]
];
const fallbackLog = [[0, 0, 0, -0.5, 0, 0.75, 0.55, 1.15, 0], [0, 1, 0, 0, 0, 0.63, 0.1, 0.9, 0]];

const EAVE_HEIGHT = 7.5, PANELS = 12;

// Builds the striped big-top from AngelScript parts: wedges taper from the eave up to a gold finial.
function createTent(carousel, parts) {
  const tent = new THREE.Group();
  tent.name = 'paradeTent';
  const materials = tentColors.map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide }));
  const gold = materials[1];
  for (const [group, color, x, y, z, sx, sy, , rotation] of parts) {
    let mesh;
    if (group === 1) {
      mesh = new THREE.Mesh(new THREE.ConeGeometry(sx * 10, sy * 10 - EAVE_HEIGHT, 6, 1, true, rotation, Math.PI * 2 / PANELS), materials[color]);
      mesh.position.y = EAVE_HEIGHT + (sy * 10 - EAVE_HEIGHT) / 2;
    } else if (group === 4) {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(sx * 10, sx * 10, sy * 10, 6, 1, true, rotation, Math.PI * 2 / PANELS), materials[color]);
      mesh.position.y = EAVE_HEIGHT - sy * 5;
    } else if (group === 2) {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(sx, sx, sy, 10), materials[color]);
      mesh.position.set(x, y, z);
    } else {
      mesh = new THREE.Mesh(new THREE.SphereGeometry(sx, 12, 8), gold);
      mesh.position.set(x, y, z);
    }
    tent.add(mesh);
  }
  const glow = new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.1 });
  const eave = new THREE.Mesh(new THREE.TorusGeometry(PREHISTORIC_PARADE.radius - 0.1, 0.07, 6, 72), glow);
  eave.name = 'paradeTentGlow';
  eave.rotation.x = Math.PI / 2;
  eave.position.y = EAVE_HEIGHT - 0.1;
  tent.add(eave);
  carousel.add(tent);
  return { tent, glow };
}

export function createPrehistoricParade(scene, details, playCall = () => {}, playRustle = () => {}) {
  const carousel = new THREE.Group();
  carousel.name = 'prehistoricParade';
  carousel.position.set(PREHISTORIC_PARADE.x, 0.2, PREHISTORIC_PARADE.z);
  scene.add(carousel);
  const { tent, glow: tentGlow } = createTent(carousel, details?.paradeTent ?? fallbackTent);
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 0.4, 64), material('#5e4d35'));
  platform.name = 'paradePlatform';
  carousel.add(platform);
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(10.1, 10.1, 0.04, 64), nonSlipMaterial('#637a3f'));
  ground.name = 'paradeNonSlipDeck';
  ground.position.y = 0.22;
  carousel.add(ground);
  if (details?.paradePlatform) addModelParts(carousel, details.paradePlatform, [material('#587443'), material('#82745d')], 'scriptedParadePlatform');
  const glow = new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.1, roughness: 0.4 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(10.3, 0.09, 8, 64), glow);
  rim.name = 'paradeGlowRim';
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.23;
  carousel.add(rim);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI * 2 / 16;
    const fossil = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), glow);
    fossil.name = 'paradeGlowFossil';
    fossil.position.set(Math.cos(a) * 9.9, 0.36, Math.sin(a) * 9.9);
    carousel.add(fossil);
  }
  const lanterns = [-1, 1].map(side => {
    const light = new THREE.PointLight(PARK_GLOW_BLUE, 0.7, 9);
    light.name = 'paradeLantern';
    light.position.set(side * 3, 3.5, 0);
    carousel.add(light);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), glow);
    lamp.position.copy(light.position);
    carousel.add(lamp);
    return light;
  });

  for (const [x, z] of [[-3.1, -2.2], [3.1, -2.2], [-3.1, 2.2], [3.1, 2.2]]) {
    const plant = new THREE.Group();
    plant.position.set(x, 0.25, z);
    plant.rotation.y = Math.atan2(z, x);
    addModelParts(plant, details?.paradeFoliage ?? fallbackFoliage, foliageMaterials, 'paradeFoliage');
    carousel.add(plant);
  }
  const centerpiece = new THREE.Group();
  centerpiece.position.y = 3;
  centerpiece.scale.setScalar(1.9);
  addModelParts(centerpiece, details?.sauropod ?? fallbackAnimal, dinosaurPalettes[2], 'toweringSauropod');
  carousel.add(centerpiece);
  const seats = [], restraints = [];
  const species = ['stegosaurus', 'triceratops', 'sauropod'];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI * 2 / 8;
    const seat = new THREE.Group(), log = i >= 6;
    seat.name = log ? 'paradeLogSeat' : `paradeSeat:${species[i % 3]}`;
    seat.position.set(Math.cos(a) * PREHISTORIC_PARADE.seatRadius, log ? 1.25 : 1.6, Math.sin(a) * PREHISTORIC_PARADE.seatRadius);
    seat.rotation.y = -a;
    if (log) addModelParts(seat, details?.paradeLog ?? fallbackLog, logMaterials, 'fallenLogBench');
    else addModelParts(seat, details?.[species[i % 3]] ?? fallbackAnimal, dinosaurPalettes[i % 3], species[i % 3]);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.65), material(log ? '#a88557' : '#65432d'));
    saddle.position.y = 0.22;
    seat.add(saddle);
    const restraint = new THREE.Group();
    restraint.position.set(0, 0.52, 0.12);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.1), material('#d8dce2'));
    bar.position.z = 0.19;
    restraint.add(bar);
    const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: '#ffb000', emissive: '#ffb000', emissiveIntensity: 0.6 }));
    indicator.position.set(0.32, 0, 0.18);
    restraint.add(indicator);
    restraint.userData.indicator = indicator;
    restraint.rotation.x = -0.85;
    seat.add(restraint);
    carousel.add(seat);
    seats.push(seat);
    restraints.push(restraint);
  }

  const dapples = [];
  for (let i = 0; i < 14; i++) {
    const patch = new THREE.Mesh(new THREE.CircleGeometry(0.5 + (i % 3) * 0.22, 16), new THREE.MeshBasicMaterial({ color: '#fff3b1', transparent: true, opacity: 0.16, depthWrite: false }));
    const a = i * 2.4, r = 3.8 + (i % 4) * 1.4;
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(Math.cos(a) * r, 0.25, Math.sin(a) * r);
    patch.scale.x = 1.6;
    carousel.add(patch);
    dapples.push(patch);
  }
  let nextCall = 0, nextRustle = 0, lastTime = null, lastAngle = carousel.rotation.y, bobAmount = 0;
  return {
    carousel, tent, seats, restraints,
    update(time, listener, running, daylight, reduceMotion = false) {
      const dt = lastTime === null ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
      const speed = dt > 0 ? Math.abs(Math.atan2(Math.sin(carousel.rotation.y - lastAngle), Math.cos(carousel.rotation.y - lastAngle))) / dt : 0;
      lastTime = time; lastAngle = carousel.rotation.y;
      // The gallop fades in and out with the platform's speed, so it never snaps at start or stop.
      bobAmount += (Math.min(1, speed / 0.5) - bobAmount) * (1 - Math.exp(-3 * dt));
      seats.slice(0, 6).forEach((seat, i) => {
        const phase = carousel.rotation.y * 2 + i * 1.3;
        seat.position.y = 1.6 + (reduceMotion ? 0 : Math.sin(phase) * 0.22 * bobAmount);
      });
      glow.emissiveIntensity = 1.1 + (1 - Math.min(1, Math.max(0, daylight))) * 0.9;
      tentGlow.emissiveIntensity = glow.emissiveIntensity;
      lanterns.forEach(light => { light.intensity = 0.4 + (1 - Math.min(1, Math.max(0, daylight))) * 0.8; });
      dapples.forEach((patch, i) => {
        patch.material.opacity = daylight * (reduceMotion ? 0.13 : 0.08 + 0.08 * (1 + Math.sin(time * 0.7 + i)) / 2);
      });
      const distance = Math.hypot(listener.x - PREHISTORIC_PARADE.x, listener.z - PREHISTORIC_PARADE.z);
      if (distance < 35 && time >= nextCall) { playCall(Math.floor(time / 13) % 3, distance); nextCall = time + 13; }
      if (distance < 28 && time >= nextRustle) { playRustle(distance); nextRustle = time + 7; }
    }
  };
}
