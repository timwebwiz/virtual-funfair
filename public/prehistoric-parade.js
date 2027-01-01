import * as THREE from 'three';
import { PREHISTORIC_PARADE } from './activities.js';
import { createParadeFence } from './parade-fence.js';
import { addInstancedModelParts, addModelParts } from './model-parts.js';
import { PARK_BRAND, PARK_GLOW_BLUE } from './park-brand.js';
import { nonSlipMaterial } from './ride-surfaces.js';
import { PARADE_CYCLE_SECONDS, PARADE_RAMP_SECONDS } from './parade-motion.js';

const material = color => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
const foliageMaterials = ['#715333', '#4b873a', '#285c32', '#75a951', '#9c7851'].map(material);
const islandMaterials = ['#786f5c', '#59783f', '#dfd2ae'].map(material);
const dinosaurPalettes = [
  ['#668850', '#a5b579', '#b9945d', '#242b20', '#57764a', '#b18742'],
  ['#787f68', '#b3ad86', '#e3d3a6', '#242b20', '#68745e', '#b18742'],
  ['#6c8c79', '#a3b8a1', '#e2d4b0', '#242b20', '#5c7c69', '#b18742']
].map(colors => colors.map(material));
const plateGeometry = new THREE.OctahedronGeometry(1);
const hornGeometry = new THREE.ConeGeometry(1, 2, 8).rotateX(Math.PI / 2);

function addDinosaurDetails(model, parts, palette) {
  if (!parts) return;
  for (const [group, name, geometry] of [[0, 'paradeSkin', undefined], [1, 'paradePlates', plateGeometry], [2, 'paradeHorns', hornGeometry]]) {
    const own = parts.filter(part => part[0] === group);
    if (own.length) addInstancedModelParts(model, own, palette, name, geometry);
  }
}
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
const fallbackSeats = Array.from({ length: PREHISTORIC_PARADE.seats }, (_, i) => {
  const angle = i * Math.PI * 2 / PREHISTORIC_PARADE.seats;
  return [0, i % 3, Math.cos(angle) * PREHISTORIC_PARADE.seatRadius, 0.8744, Math.sin(angle) * PREHISTORIC_PARADE.seatRadius, 0.8, 0.42, 0.55, -angle];
});
const fallbackSupports = [
  [0, 0, 0, 2.675, 0.63, 0.075, 6.65, 0.075, 0],
  [1, 0, -PREHISTORIC_PARADE.seatRadius, 6, 0, 0.075, 1, 1, 0],
  [2, 0, 0, 0.22, 0, 0.7, 0.12, 0.65, 0]
];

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
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 0.4, 64), material('#3e8b37'));
  platform.name = 'paradePlatform';
  carousel.add(platform);
  const ground = new THREE.Mesh(new THREE.CylinderGeometry(10.1, 10.1, 0.04, 64), nonSlipMaterial('#3e8b37'));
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
    if (details?.paradeFoliageDetail) addInstancedModelParts(plant, details.paradeFoliageDetail, foliageMaterials, 'paradeFoliageDetail');
    carousel.add(plant);
  }
  if (details?.paradeIslandDetail) addInstancedModelParts(carousel, details.paradeIslandDetail, islandMaterials, 'paradeIslandDetail');
  const centerpiece = new THREE.Group();
  centerpiece.position.y = 3;
  centerpiece.scale.setScalar(1.9);
  const centerpieceModel = addModelParts(centerpiece, details?.sauropod ?? fallbackAnimal, dinosaurPalettes[2], 'toweringSauropod');
  addDinosaurDetails(centerpieceModel, details?.sauropodDetail, dinosaurPalettes[2]);
  carousel.add(centerpiece);
  const seats = [], restraints = [];
  const species = ['stegosaurus', 'triceratops', 'sauropod'];
  const metal = new THREE.MeshStandardMaterial({ color: '#b8c2c7', metalness: 0.7, roughness: 0.3 });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.2, 16), metal);
  hub.name = 'paradeArmHub';
  hub.position.y = 6.875;
  carousel.add(hub);
  const [polePart, armPart, saddlePart] = details?.paradeSupports ?? fallbackSupports;
  for (const [, animal, x, y, z, sx, sy, sz, rotation] of details?.paradeSeats ?? fallbackSeats) {
    const seat = new THREE.Group();
    seat.name = `paradeSeat:${species[animal]}`;
    seat.position.set(x, y, z);
    seat.rotation.y = rotation;
    seat.userData.baseY = y;
    const model = addModelParts(seat, details?.[species[animal]] ?? fallbackAnimal, dinosaurPalettes[animal], species[animal]);
    addDinosaurDetails(model, details?.[`${species[animal]}Detail`], dinosaurPalettes[animal]);
    model.scale.set(sx, sy, sz);
    model.position.y = 0.24;
    const [, , saddleX, saddleY, saddleZ, saddleWidth, saddleHeight, saddleDepth] = saddlePart;
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(saddleWidth, saddleHeight, saddleDepth), material('#65432d'));
    saddle.name = 'paradeSaddle';
    saddle.position.set(saddleX, saddleY, saddleZ);
    seat.add(saddle);
    const [, , px, py, pz, poleRadius, poleHeight] = polePart;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(poleRadius, poleRadius, poleHeight, 10), metal);
    pole.name = 'paradeSeatPole';
    pole.position.set(px, py, pz);
    seat.add(pole);
    const [, , ax, ay, az, armRadius] = armPart;
    const start = new THREE.Vector3(px, py + poleHeight / 2, pz);
    const end = new THREE.Vector3(ax, ay, az);
    const direction = end.clone().sub(start);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(armRadius, armRadius, direction.length(), 10), metal);
    arm.name = 'paradeSeatArm';
    arm.position.copy(start).add(end).multiplyScalar(0.5);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    seat.add(arm);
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
  const fence = createParadeFence(scene, details?.paradeFence);
  let nextCall = 0, nextRustle = 0;
  return {
    carousel, tent, seats, restraints, fence,
    update(time, listener, running, daylight, reduceMotion = false, elapsed = 0) {
      const ramp = Math.max(0, Math.min(1, elapsed / PARADE_RAMP_SECONDS, (PARADE_CYCLE_SECONDS - elapsed) / PARADE_RAMP_SECONDS));
      const envelope = ramp * ramp * (3 - 2 * ramp);
      seats.forEach((seat, i) => {
        const phase = carousel.rotation.y * 2 + i * Math.PI * 2 / seats.length;
        seat.position.y = seat.userData.baseY + (reduceMotion ? 0 : Math.sin(phase) * 0.2286 * envelope);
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
