import * as THREE from 'three';
import { FACILITIES, RIDES, RIDE_PERIMETERS, BUMBLEBEE, WEB_SLINGER, TEA_PARTY } from './activities.js';
import { MIDWAY_FOOD_TENTS, MIDWAY_STAGE } from './midway-layout.js';

// Every ride in RIDES is lit automatically; rides without an entry here get the generic garland.
// Give a new non-ride attraction an entry in attractionSites so it is lit too.
const RIDE_LAYOUTS = {
  wheel: { layout: 'wheel' },
  carousel: { layout: 'carousel' },
  bumblebee: { layout: 'platform', scale: BUMBLEBEE.radius },
  webSlinger: { layout: 'platform', scale: WEB_SLINGER.radius },
  teaParty: { layout: 'platform', scale: TEA_PARTY.radius }
};
const attractionSites = () => [
  { name: 'entrance', layout: 'entrance', x: 0, z: 31 },
  { name: 'stage', layout: 'stage', x: MIDWAY_STAGE.x, z: MIDWAY_STAGE.z },
  ...MIDWAY_FOOD_TENTS.map(tent => ({ name: `foodTent:${tent.name}`, layout: 'tent', x: tent.x, z: tent.z })),
  ...FACILITIES.filter(({ id }) => id === 'game' || id === 'sport').map(({ id, x, z }) => ({ name: id, layout: 'game', x, z }))
];

export const LIGHT_COLORS = ['#ff3b4e', '#ff9f1c', '#ffe347', '#3ddc6d', '#36a8ff', '#c45cff'].map(color => new THREE.Color(color));

// Used only when AngelScript is unavailable: a plain ring roughly where each layout sits.
const ring = (group, radius, y) => Array.from({ length: 48 }, (_, i) => {
  const a = i * Math.PI / 24;
  return [group, i % 6, Math.sin(a) * radius, y, Math.cos(a) * radius, 0.11, 0.11, 0.11, i / 48];
});
const fallbackLayouts = {
  wheel: Array.from({ length: 48 }, (_, i) => [1, i % 6, Math.cos(i * Math.PI / 24) * 9.72, Math.sin(i * Math.PI / 24) * 9.72, 0.36, 0.11, 0.11, 0.11, i / 48]),
  carousel: ring(1, 10.62, 7.55),
  platform: ring(1, 0.985, 0.09),
  entrance: ring(0, 5, 5.4),
  game: ring(0, 1.1, 3),
  stage: ring(0, 4.8, 0.7),
  tent: ring(0, 5.1, 3.1),
  generic: ring(0, 1, 3.6)
};
const fallbackPatterns = Array.from({ length: 33 }, (_, i) => [0, 0, i / 32, 0.25 + 0.75 * (1 - i / 32) ** 3, 0, 6, 0.14, 8, 0]);

const bulbGeometry = new THREE.SphereGeometry(1, 10, 8);
const socketGeometry = new THREE.CylinderGeometry(0.65, 0.8, 0.7, 8);
const socketMaterial = new THREE.MeshStandardMaterial({ color: '#b78b32', metalness: 0.7, roughness: 0.35 });
const bulbMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });

function createString(parent, parts, scale, name) {
  const bulbs = new THREE.InstancedMesh(bulbGeometry, bulbMaterial, parts.length);
  const sockets = new THREE.InstancedMesh(socketGeometry, socketMaterial, parts.length);
  const transform = new THREE.Object3D();
  parts.forEach(([, color, x, y, z, radius], i) => {
    transform.position.set(x * scale, y, z * scale);
    transform.scale.setScalar(radius);
    transform.updateMatrix();
    bulbs.setMatrixAt(i, transform.matrix);
    bulbs.setColorAt(i, LIGHT_COLORS[color]);
    transform.position.y -= radius;
    transform.updateMatrix();
    sockets.setMatrixAt(i, transform.matrix);
  });
  bulbs.name = `${name}ChaseBulbs`;
  sockets.name = `${name}ChaseSockets`;
  parent.add(bulbs, sockets);
  return { bulbs, parts };
}

// mounts maps a ride key to { 0: fixed parent, 1: moving parent }.
export function createParkLights(scene, mounts = {}, layouts = null, rides = RIDES) {
  const patterns = [];
  for (const part of layouts?.patterns ?? fallbackPatterns) (patterns[part[1]] ??= []).push(part);
  const cycle = patterns.reduce((total, samples) => total + samples[0][7], 0);
  const strings = [];
  const sites = [
    ...Object.entries(rides).map(([name, ride]) => {
      const perimeter = RIDE_PERIMETERS.find(p => p.ride === name);
      const halfWidth = perimeter?.halfWidth ?? 6;
      return { name, x: perimeter?.x ?? ride.x, z: perimeter?.z ?? ride.z, halfWidth, ...(RIDE_LAYOUTS[name] ?? { layout: 'generic', scale: halfWidth }) };
    }),
    ...attractionSites()
  ];
  for (const site of sites) {
    const own = mounts[site.name];
    // A specialised layout needs its ride's parents; without them fall back to the garland.
    const unmounted = RIDE_LAYOUTS[site.name] && !own;
    const layout = unmounted ? 'generic' : site.layout;
    const scale = unmounted ? site.halfWidth : site.scale ?? 1;
    let fixed = own?.[0];
    if (!fixed) {
      fixed = new THREE.Group();
      fixed.name = `parkLights:${site.name}`;
      fixed.position.set(site.x, 0, site.z);
      scene.add(fixed);
    }
    const parts = layouts?.[layout] ?? fallbackLayouts[layout];
    for (const group of [0, 1]) {
      const grouped = parts.filter(part => part[0] === group);
      if (grouped.length) strings.push({ site: site.name, ...createString(group ? own?.[1] ?? fixed : fixed, grouped, scale, site.name) });
    }
  }

  const color = new THREE.Color();
  const update = (time, reduceMotion = false) => {
    let local = reduceMotion ? 0 : ((time % cycle) + cycle) % cycle;
    let index = 0;
    while (local >= patterns[index][0][7]) local -= patterns[index++][0][7];
    const samples = patterns[index];
    const [, , , , , waves, speed] = samples[0];
    for (const { bulbs, parts } of strings) {
      parts.forEach((part, i) => {
        let brightness = 1, paletteIndex = part[1];
        if (!reduceMotion) {
          const travel = (part[8] - time * speed) * waves;
          const at = (travel - Math.floor(travel)) * (samples.length - 1), low = Math.floor(at);
          brightness = THREE.MathUtils.lerp(samples[low][3], samples[Math.min(low + 1, samples.length - 1)][3], at - low);
          // Later patterns also roll the colors along the string.
          if (index === 2) paletteIndex = (((paletteIndex - Math.floor(time * 2)) % 6) + 6) % 6;
        }
        bulbs.setColorAt(i, color.copy(LIGHT_COLORS[paletteIndex]).multiplyScalar(brightness));
      });
      bulbs.instanceColor.needsUpdate = true;
    }
  };
  update(0);
  return { strings, update };
}
