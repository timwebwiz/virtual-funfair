const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const FACILITIES = [
  { id: 'food', label: 'Food', x: -7, z: 3, color: '#e77b39' },
  { id: 'drink', label: 'Drinks', x: -7, z: -3, color: '#398ed1' },
  { id: 'restroom', label: 'Restroom', x: 7, z: -3, color: '#7f70b7' },
  { id: 'game', label: 'Target game', x: -7, z: 10, color: '#d34a68' },
  { id: 'sport', label: 'Ball game', x: 7, z: 10, color: '#4b9b66' }
];
export const RIDES = {
  wheel: { label: 'Ferris wheel', x: -30, z: -22 },
  carousel: { label: 'Carousel', x: 30, z: -10 }
};
export const RIDE_PERIMETERS = [
  { ride: 'wheel', x: -30, z: -30, halfWidth: 12, halfDepth: 8, gateHalfWidth: 2 },
  { ride: 'carousel', x: 30, z: -20, halfWidth: 8.5, halfDepth: 8.5, gateHalfWidth: 2 }
];
export const RIDE_BARRIERS = RIDE_PERIMETERS.flatMap(({ ride, x, z, halfWidth, halfDepth, gateHalfWidth }) => {
  const frontZ = z + halfDepth;
  const side = sideX => ({ ride, x: sideX, z, length: halfDepth * 2, width: 0.3 });
  const frontWidth = halfWidth - gateHalfWidth;
  return [
    side(x - halfWidth), side(x + halfWidth),
    { ride, x, z: z - halfDepth, length: 0.3, width: halfWidth * 2 },
    { ride, x: x - (halfWidth + gateHalfWidth) / 2, z: frontZ, length: 0.3, width: frontWidth },
    { ride, x: x + (halfWidth + gateHalfWidth) / 2, z: frontZ, length: 0.3, width: frontWidth }
  ];
});
export const inRidePerimeter = position => RIDE_PERIMETERS.some(p =>
  Math.abs(position.x - p.x) <= p.halfWidth && Math.abs(position.z - p.z) <= p.halfDepth
);
export const nearRideEntrance = (position, range = 3) =>
  Object.values(RIDES).some(ride => Math.hypot(position.x - ride.x, position.z - ride.z) <= range);
export const POOL = { x: 32, z: 30, radius: 5 };
export const LADDER = { x: 20, z: 33, height: 4, range: 2 };
export const inPool = position => Math.hypot(position.x - POOL.x, position.z - POOL.z) < POOL.radius;
export const nearLadder = position => Math.hypot(position.x - LADDER.x, position.z - LADDER.z) <= LADDER.range;
export const ACTIVITIES = ['sit', 'lie', 'sleep', 'kneel', 'crawl', 'climb', 'swim', 'eat', 'drink', 'restroom', 'game', 'sport', 'ride'];

export class Needs {
  constructor(saved = {}) {
    for (const key of ['food', 'water', 'comfort', 'rest', 'health']) {
      const value = Number(saved[key]);
      this[key] = Number.isFinite(value) ? clamp(value, 0, 100) : 100;
    }
  }
  update(dt, activity) {
    const time = Math.max(0, dt);
    this.food = clamp(this.food - time / 6, 0, 100);
    this.water = clamp(this.water - time / 4.5, 0, 100);
    this.comfort = clamp(this.comfort - time / 6, 0, 100);
    const restRate = activity === 'sleep' ? 1 : activity === 'lie' ? 0.35 : activity === 'sit' ? 0.15 : -1 / 8;
    this.rest = clamp(this.rest + restRate * time, 0, 100);
    if (Math.min(this.food, this.water) < 15) this.health = clamp(this.health - time / 20, 0, 100);
    else if (activity === 'sleep' && Math.min(this.food, this.water) > 40) this.health = clamp(this.health + time / 30, 0, 100);
  }
  complete(activity) {
    if (activity === 'eat') { this.food = clamp(this.food + 45, 0, 100); this.health = clamp(this.health + 2, 0, 100); }
    else if (activity === 'drink') { this.water = clamp(this.water + 55, 0, 100); this.health = clamp(this.health + 2, 0, 100); }
    else if (activity === 'restroom') this.comfort = 100;
  }
  get staminaFactor() {
    return 0.4 + 0.6 * Math.min(this.food, this.water, this.comfort, this.rest, this.health) / 100;
  }
}

export function nearbyFacility(id, position, range = 2.5) {
  const place = FACILITIES.find(f => f.id === id);
  return !!place && Math.hypot(position.x - place.x, position.z - place.z) <= range;
}

export function scoreTiming(time) {
  return Math.abs(Math.sin(time * 3)) >= 0.85;
}
