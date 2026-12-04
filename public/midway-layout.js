import { PARK_BRAND } from './park-brand.js';
import { PREHISTORIC_PARADE, RIDES } from './activities.js';

export const MIDWAY_AVENUE = { x: 0, north: -48, south: 33, width: 9 };
export const MIDWAY_ACCESSIBILITY = {
  clearRouteWidth: 6,
  guideStripWidth: 0.18,
  restBayWidth: 1.2
};

export const MIDWAY_SHOPS = [
  { name: 'Sweet Treats', x: -8.5, z: -42, color: PARK_BRAND.maroon, kind: 'food' },
  { name: 'Park Souvenirs', x: 8.5, z: -42, color: PARK_BRAND.gold },
  { name: 'Fresh Lemonade', x: -8.5, z: -2, color: PARK_BRAND.black, kind: 'food' },
  { name: 'Snack Stop', x: 8.5, z: -2, color: PARK_BRAND.maroon, kind: 'food' },
  { name: 'Games & Gifts', x: -8.5, z: 25, color: PARK_BRAND.gold },
  { name: 'Flower Cart', x: 8.5, z: 25, color: PARK_BRAND.black }
];

export const MIDWAY_FOOD_TENTS = MIDWAY_SHOPS
  .filter(shop => shop.kind === 'food')
  .map(shop => ({ ...shop, radius: 5, eaveHeight: 3.1, peakHeight: 5 }));

export const MIDWAY_FOOD_STALLS = MIDWAY_FOOD_TENTS.map(tent => {
  const inward = -Math.sign(tent.x);
  return {
    name: tent.name,
    x: tent.x + inward * 2.8,
    z: tent.z + inward * 2.3,
    inward,
    halfWidth: 0.65,
    halfDepth: 1.8
  };
});

export const MIDWAY_FOOD_TABLES = MIDWAY_FOOD_TENTS.flatMap(tent => {
  const outward = Math.sign(tent.x);
  return [-1, 1].map(side => ({
    tent: tent.name,
    x: tent.x + outward * 1.35,
    z: tent.z + side * 1.85,
    halfWidth: 1.3,
    halfDepth: 1.45
  }));
});

export const MIDWAY_FOOD_TIE_DOWNS = MIDWAY_FOOD_TENTS.flatMap(tent =>
  [-1, 1].flatMap(xSide => [-1, 1].map(zSide => ({
    tent: tent.name,
    x: tent.x + xSide * 4.55,
    z: tent.z + zSide * 4.55,
    halfWidth: 0.75,
    halfDepth: 0.75
  })))
);

export const MIDWAY_BENCHES = [
  { x: -6.5, z: -46 }, { x: 6.5, z: -38 },
  { x: -6.5, z: 34 }, { x: 6.5, z: 34 }
];

export const MIDWAY_ACCESSIBLE_REST_BAYS = MIDWAY_BENCHES.map(bench => ({
  x: Math.sign(bench.x) * 5.1,
  z: bench.z
}));

export const MIDWAY_STAGE = { x: 0, z: -52.5, halfWidth: 5.2, halfDepth: 2.5 };

export const ENTRANCE_FEATURES = {
  armbandKiosk: { x: -8, z: 40, range: 2.8, label: 'armband booth' },
  guestServices: { x: 8, z: 40, range: 2.8, label: 'guest services' },
  securityCheckpoint: { x: 0, z: 30, range: 5, label: 'security checkpoint' },
  fossilCompass: { x: -9.2, z: 36.5, range: 3.5, label: 'fossil compass' }
};

export const ARMBAND_BOOTH_RADIUS = 1.15;
export const ARMBAND_BOOTH_RANGE = 2.8;
export const ARMBAND_BOOTHS = [
  { ...ENTRANCE_FEATURES.armbandKiosk, id: 'entrance-west' },
  { ...ENTRANCE_FEATURES.guestServices, id: 'entrance-east' },
  ...Array.from({ length: 6 }, (_, i) => {
    const angle = i * Math.PI / 3;
    return { id: `plaza-${i + 1}`, x: Math.cos(angle) * 18, z: Math.sin(angle) * 18, range: ARMBAND_BOOTH_RANGE };
  })
];

export const ENTRANCE_FLOW = {
  paradeHalfWidth: 4,
  dropOff: { x: -13.2, z: 39 },
  pickUp: { x: 13.2, z: 39 }
};

const CURVE_RADIUS = 4;
const linkWidth = 3.4;
const straight = (from, to) => ({ from, to, width: linkWidth });
export function roundedWalkway(points, radius = 2) {
  if (points.length < 2 || !Number.isFinite(radius) || radius <= linkWidth / 2 ||
      points.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.z))) {
    throw new Error('Walkways require valid points and a turn radius wider than half the path');
  }
  const links = [];
  let from = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const previous = points[i - 1], corner = points[i], next = points[i + 1];
    const inLength = Math.hypot(corner.x - previous.x, corner.z - previous.z);
    const outLength = Math.hypot(next.x - corner.x, next.z - corner.z);
    const incoming = { x: (corner.x - previous.x) / inLength, z: (corner.z - previous.z) / inLength };
    const outgoing = { x: (next.x - corner.x) / outLength, z: (next.z - corner.z) / outLength };
    const angle = Math.atan2(incoming.x * outgoing.z - incoming.z * outgoing.x, incoming.x * outgoing.x + incoming.z * outgoing.z);
    if (!Number.isFinite(angle) || Math.abs(angle) < 1e-8 || Math.abs(angle) >= Math.PI - 1e-8) throw new Error('Walkway corners require a nonzero turn smaller than 180 degrees');
    const trim = radius * Math.tan(Math.abs(angle) / 2);
    const entry = { x: corner.x - incoming.x * trim, z: corner.z - incoming.z * trim };
    const exit = { x: corner.x + outgoing.x * trim, z: corner.z + outgoing.z * trim };
    if (trim >= inLength || trim >= outLength || (entry.x - from.x) * incoming.x + (entry.z - from.z) * incoming.z <= 0) throw new Error('Walkway turn radius does not fit its adjoining segments');
    const sign = Math.sign(angle);
    const center = { x: entry.x - sign * incoming.z * radius, z: entry.z + sign * incoming.x * radius };
    const start = Math.atan2(entry.z - center.z, entry.x - center.x);
    links.push(straight(from, entry), { from: entry, to: exit, width: linkWidth, curve: { ...center, radius, start, end: start + angle } });
    from = exit;
  }
  links.push(straight(from, points.at(-1)));
  return links;
}
// Quarter-turn arc: `start`/`end` are angles (radians) around the centre, travelling from `from` to `to`.
const turn = (center, start, end) => ({
  from: { x: center.x + CURVE_RADIUS * Math.cos(start), z: center.z + CURVE_RADIUS * Math.sin(start) },
  to: { x: center.x + CURVE_RADIUS * Math.cos(end), z: center.z + CURVE_RADIUS * Math.sin(end) },
  width: linkWidth,
  curve: { x: center.x, z: center.z, radius: CURVE_RADIUS, start, end }
});

const WHEEL_TURN = turn({ x: RIDES.wheel.x + CURVE_RADIUS, z: -32 - CURVE_RADIUS }, Math.PI / 2, Math.PI);
const PARADE_TURN = turn({ x: RIDES.carousel.x - CURVE_RADIUS, z: -10 - CURVE_RADIUS }, Math.PI / 2, 0);
const BEE_TURN = turn({ x: RIDES.bumblebee.x - CURVE_RADIUS, z: RIDES.bumblebee.z }, Math.PI / 2, 0);
export const TEA_PARTY_LINKS = roundedWalkway([
  { x: 4.5, z: -47.8 }, { x: 11, z: -47.8 }, { x: 14, z: -45.25 },
  { x: RIDES.teaParty.x, z: -45.25 }, { x: RIDES.teaParty.x, z: -47.5 }
], 1.9);
export const BUMBLEBEE_LINKS = [
  straight({ x: 16, z: 17 }, BEE_TURN.from),
  BEE_TURN
];

export const MIDWAY_LINKS = [
  straight({ x: -4.5, z: -32 }, WHEEL_TURN.from),
  WHEEL_TURN,
  straight(WHEEL_TURN.to, { x: RIDES.wheel.x, z: RIDES.wheel.z }),
  straight({ x: 4.5, z: -10 }, PARADE_TURN.from),
  PARADE_TURN,
  straight(PARADE_TURN.to, { x: RIDES.carousel.x, z: PREHISTORIC_PARADE.z + PREHISTORIC_PARADE.radius }),
  straight({ x: -4.5, z: -10 }, { x: RIDES.webSlinger.x, z: RIDES.webSlinger.z }),
  ...TEA_PARTY_LINKS,
  ...BUMBLEBEE_LINKS
];

export function linkPoint(link, t) {
  if (!link.curve) return { x: link.from.x + (link.to.x - link.from.x) * t, z: link.from.z + (link.to.z - link.from.z) * t };
  const angle = link.curve.start + (link.curve.end - link.curve.start) * t;
  return { x: link.curve.x + link.curve.radius * Math.cos(angle), z: link.curve.z + link.curve.radius * Math.sin(angle) };
}

export function distanceToLink(link, x, z) {
  if (link.curve) {
    const { x: cx, z: cz, radius, start, end } = link.curve;
    const angle = Math.atan2(z - cz, x - cx);
    const sign = Math.sign(end - start), span = Math.abs(end - start);
    const offset = ((sign * (angle - start) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (offset <= span + 1e-9) return Math.abs(Math.hypot(x - cx, z - cz) - radius);
    return Math.min(...[link.from, link.to].map(p => Math.hypot(x - p.x, z - p.z)));
  }
  const dx = link.to.x - link.from.x, dz = link.to.z - link.from.z;
  const t = Math.max(0, Math.min(1, ((x - link.from.x) * dx + (z - link.from.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - link.from.x - t * dx, z - link.from.z - t * dz);
}

export const MIDWAY_OBSTACLES = [
  ...MIDWAY_SHOPS.filter(shop => shop.kind !== 'food').map(({ x, z }) => ({ x, z, halfWidth: 1.8, halfDepth: 1.25 })),
  ...MIDWAY_FOOD_STALLS.map(({ x, z, halfWidth, halfDepth }) => ({ x, z, halfWidth, halfDepth })),
  ...MIDWAY_FOOD_TABLES.map(({ x, z, halfWidth, halfDepth }) => ({ x, z, halfWidth, halfDepth })),
  ...MIDWAY_FOOD_TIE_DOWNS,
  ...MIDWAY_BENCHES.map(({ x, z }) => ({ x, z, halfWidth: 0.5, halfDepth: 1.3 })),
  ...[-1, 1].map(side => ({ x: side * 4.7, z: 30, halfWidth: 0.3, halfDepth: 0.4 })),
  { x: MIDWAY_STAGE.x, z: MIDWAY_STAGE.z, halfWidth: MIDWAY_STAGE.halfWidth, halfDepth: MIDWAY_STAGE.halfDepth }
];
