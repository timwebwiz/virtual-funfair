import { PARK_BRAND } from './park-brand.js';
import { RIDES } from './activities.js';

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
  { x: -6.5, z: -46 }, { x: 6.5, z: -46 },
  { x: -6.5, z: 34 }, { x: 6.5, z: 34 }
];

export const MIDWAY_ACCESSIBLE_REST_BAYS = MIDWAY_BENCHES.map(bench => ({
  x: Math.sign(bench.x) * 5.1,
  z: bench.z
}));

export const MIDWAY_STAGE = { x: 0, z: -52.5, halfWidth: 5.2, halfDepth: 2.5 };

export const ENTRANCE_FEATURES = {
  armbandKiosk: { x: -7.5, z: 28, range: 2.8, label: 'first-visit armband kiosk' },
  guestServices: { x: 7.5, z: 28, range: 2.8, label: 'guest services' },
  securityCheckpoint: { x: 0, z: 30, range: 5, label: 'security checkpoint' },
  fossilCompass: { x: -9.2, z: 36.5, range: 3.5, label: 'fossil compass' }
};

export const ENTRANCE_FLOW = {
  paradeHalfWidth: 4,
  dropOff: { x: -13.2, z: 39 },
  pickUp: { x: 13.2, z: 39 }
};

export const MIDWAY_LINKS = [
  { from: { x: -4.5, z: -32 }, to: { x: RIDES.wheel.x, z: -32 }, width: 3.4 },
  { from: { x: RIDES.wheel.x, z: -32 }, to: { x: RIDES.wheel.x, z: RIDES.wheel.z }, width: 3.4 },
  { from: { x: 4.5, z: -10 }, to: { x: 17, z: -10 }, width: 3.4 },
  { from: { x: 17, z: -10 }, to: { x: 22, z: -16 }, width: 3.4 }
];

export const MIDWAY_OBSTACLES = [
  ...MIDWAY_SHOPS.filter(shop => shop.kind !== 'food').map(({ x, z }) => ({ x, z, halfWidth: 1.8, halfDepth: 1.25 })),
  ...MIDWAY_FOOD_STALLS.map(({ x, z, halfWidth, halfDepth }) => ({ x, z, halfWidth, halfDepth })),
  ...MIDWAY_FOOD_TABLES.map(({ x, z, halfWidth, halfDepth }) => ({ x, z, halfWidth, halfDepth })),
  ...MIDWAY_FOOD_TIE_DOWNS,
  ...MIDWAY_BENCHES.map(({ x, z }) => ({ x, z, halfWidth: 0.5, halfDepth: 1.3 })),
  { x: ENTRANCE_FEATURES.armbandKiosk.x, z: ENTRANCE_FEATURES.armbandKiosk.z, halfWidth: 1.05, halfDepth: 0.75 },
  { x: ENTRANCE_FEATURES.guestServices.x, z: ENTRANCE_FEATURES.guestServices.z, halfWidth: 1.05, halfDepth: 0.75 },
  ...[-1, 1].map(side => ({ x: side * 4.7, z: 30, halfWidth: 0.3, halfDepth: 0.4 })),
  { x: MIDWAY_STAGE.x, z: MIDWAY_STAGE.z, halfWidth: MIDWAY_STAGE.halfWidth, halfDepth: MIDWAY_STAGE.halfDepth }
];
