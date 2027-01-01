import { RIDE_PERIMETERS, LADDER } from './activities.js';
import { ARMBAND_BOOTHS, ARMBAND_BOOTH_RADIUS, ENTRANCE_FLOW, MIDWAY_AVENUE, MIDWAY_LINKS, MIDWAY_OBSTACLES, distanceToLink } from './midway-layout.js';
import { STATIONS } from './park-layout.js';
import { MUD } from './terrain.js';

export const POND = { x: -53, z: 21, r: 2.8 };
// Wildlife and pollinator habitats are spread through the park's open ground; there is no fenced nature zone.
export const HABITATS = [{ x: -48, z: 17 }, { x: 50, z: -30 }, { x: -8, z: 62 }];
export const FLOWER_OFFSETS = [{ x: 4, z: 6 }, { x: 6, z: 8 }, { x: 3, z: 8 }];
export const BURROW_OFFSET = { x: 3, z: 9 };
const BASE_TREES = [
  { x: -58, z: 14 }, { x: -56, z: 29 }, { x: -48, z: 30 },
  { x: -39, z: 29 }, { x: -62, z: 2 }, { x: 54, z: -35 },
  { x: 58, z: 4 }, { x: 8, z: -54 }, { x: -12, z: -55 }
];

const flowerBeds = HABITATS.flatMap(h => FLOWER_OFFSETS.map(o => ({ x: h.x + o.x, z: h.z + o.z })));
export const NATURE_FEATURES = [
  ...HABITATS.map(h => ({ id: 'wildlife', x: h.x, z: h.z })),
  ...HABITATS.map(h => ({ id: 'pollinators', x: h.x + 4.3, z: h.z + 7.3 })),
  { id: 'pond', x: POND.x, z: POND.z }
];

// Open lawn: outside the plaza, rides, medical and depot buildings, climbing frame, mud and pond.
export function isGrassy(x, z) {
  const r = Math.hypot(x, z);
  if (r < 24 || r > 77) return false;
  if (Math.abs(x) <= 17 && z >= 26.5 && z <= 44.5) return false;
  if (Math.abs(x - ENTRANCE_FLOW.dropOff.x) <= 3 && Math.abs(z - ENTRANCE_FLOW.dropOff.z) <= 4.5) return false;
  if (Math.abs(x - ENTRANCE_FLOW.pickUp.x) <= 3 && Math.abs(z - ENTRANCE_FLOW.pickUp.z) <= 4.5) return false;
  if (Math.abs(x - MIDWAY_AVENUE.x) < MIDWAY_AVENUE.width / 2 + 0.5 && z >= MIDWAY_AVENUE.north && z <= MIDWAY_AVENUE.south) return false;
  if (MIDWAY_LINKS.some(link => distanceToLink(link, x, z) < link.width / 2 + 0.5)) return false;
  if (MIDWAY_OBSTACLES.some(o => Math.abs(x - o.x) < o.halfWidth + 0.5 && Math.abs(z - o.z) < o.halfDepth + 0.5)) return false;
  if (ARMBAND_BOOTHS.some(booth => Math.hypot(x - booth.x, z - booth.z) < ARMBAND_BOOTH_RADIUS + 0.8)) return false;
  if (RIDE_PERIMETERS.some(p => Math.abs(x - p.x) < p.halfWidth + 2 && Math.abs(z - p.z) < p.halfDepth + 2)) return false;
  if (Math.abs(x - 45) < 9 && Math.abs(z - 45) < 9) return false;
  if (Math.abs(x + 45) < 8 && Math.abs(z - 45) < 8) return false;
  if (STATIONS.some(s => Math.abs(x - s.x) < 3.5 && Math.abs(z - s.z) < 3)) return false;
  if (Math.hypot(x - 30, z - 38) < 5 || Math.hypot(x - LADDER.x, z - LADDER.z) < 3) return false;
  if (MUD.some(o => Math.hypot(x - o.x, z - o.z) < o.r + 0.5)) return false;
  return Math.hypot(x - POND.x, z - POND.z) >= POND.r + 0.8;
}

function scatter(count, minGap, seed, accept) {
  let s = seed;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const out = [];
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const a = rand() * Math.PI * 2, r = 24 + Math.sqrt(rand()) * 53;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (accept(x, z) && out.every(p => Math.hypot(p.x - x, p.z - z) >= minGap)) out.push({ x, z });
  }
  return out;
}

export const TREES = [
  ...BASE_TREES,
  ...scatter(30, 9, 7, (x, z) => isGrassy(x, z) && BASE_TREES.every(t => Math.hypot(t.x - x, t.z - z) >= 9) &&
    HABITATS.every(h => Math.hypot(h.x - x, h.z - z) >= 8) && flowerBeds.every(f => Math.hypot(f.x - x, f.z - z) >= 4))
];

// A lightly jittered grid avoids the large bare gaps left by random scattering.
export const GRASS_PATCHES = [];
for (let x = -77; x <= 77; x++) {
  for (let z = -77; z <= 77; z++) {
    const hash = ((x * 73856093) ^ (z * 19349663)) >>> 0;
    const px = x + ((hash & 255) / 255 - 0.5) * 0.16;
    const pz = z + (((hash >>> 8) & 255) / 255 - 0.5) * 0.16;
    if (isGrassy(px, pz)) GRASS_PATCHES.push({ x: px, z: pz });
  }
}
