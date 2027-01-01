const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const FACILITIES = [
  { id: 'food', label: 'Food', x: -7, z: 3, color: '#e77b39' },
  { id: 'drink', label: 'Drinks', x: -7, z: -3, color: '#398ed1' },
  { id: 'restroom', label: 'Restroom', x: 7, z: -3, color: '#7f70b7' },
  { id: 'game', label: 'Target game', x: -7, z: 10, color: '#d34a68' },
  { id: 'sport', label: 'Ball game', x: 7, z: 10, color: '#4b9b66' }
];
export const MEGASAURUS = Object.freeze({ x: -28, z: -52, height: 12, radius: 10, yaw: Math.PI / 4, cabinOffset: 1.75, entranceZ: -41 });
export const PREHISTORIC_PARADE = Object.freeze({ x: 24, z: -29, radius: 10.5, halfWidth: 12.5, entranceZ: -14.5, seatRadius: 8.2, seats: 16 });
export const BUMBLEBEE = Object.freeze({ x: 42, z: 0, radius: 9.5, halfWidth: 11, entranceZ: 13, cars: 3, seatsPerCar: 8, cycleSeconds: 48 });
export const WEB_SLINGER = Object.freeze({ x: -37, z: -20, radius: 9.5, halfWidth: 11, entranceZ: -7, cars: 8, seatsPerCar: 2, cycleSeconds: 56 });
export const TEA_PARTY = Object.freeze({ x: 25, z: -56, radius: 7.5, halfWidth: 8.5, entranceZ: -45.5, cars: 4, seatsPerCar: 4, cycleSeconds: 50 });
export const elevatedBoardingHeight = (x, z) => {
  for (const ride of [BUMBLEBEE, WEB_SLINGER, TEA_PARTY]) {
    const distance = z - ride.z - ride.radius;
    if (Math.abs(x - ride.x) <= 1.5 && distance >= 0 && distance < 3.6) {
      return 0.9144 - Math.min(5, Math.floor(distance / 0.6)) * 0.1524;
    }
  }
  return 0;
};
export const withinPrehistoricParade = (x, z) => Math.hypot(x - PREHISTORIC_PARADE.x, z - PREHISTORIC_PARADE.z) <= PREHISTORIC_PARADE.radius;
export const withinBumblebee = (x, z) => Math.hypot(x - BUMBLEBEE.x, z - BUMBLEBEE.z) <= BUMBLEBEE.radius;
export const withinWebSlinger = (x, z) => Math.hypot(x - WEB_SLINGER.x, z - WEB_SLINGER.z) <= WEB_SLINGER.radius;
export const withinTeaParty = (x, z) => Math.hypot(x - TEA_PARTY.x, z - TEA_PARTY.z) <= TEA_PARTY.radius;
export function withinMegasaurusRide(x, z) {
  const dx = x - MEGASAURUS.x, dz = z - MEGASAURUS.z;
  const c = Math.cos(MEGASAURUS.yaw), s = Math.sin(MEGASAURUS.yaw);
  return Math.abs(c * dx - s * dz) <= MEGASAURUS.radius + 1.5 && Math.abs(s * dx + c * dz) <= 2.5;
}
export const RIDES = {
  wheel: { label: 'The Megasaurus', theme: 'A scenic prehistoric panorama', themeColor: '#e63946', ticketCost: 5, x: MEGASAURUS.x, z: MEGASAURUS.entranceZ },
  carousel: { label: 'The Prehistoric Parade', theme: 'Herbivorous dinosaurs in a prehistoric forest', themeColor: '#6f9b49', ticketCost: 5, x: PREHISTORIC_PARADE.x, z: PREHISTORIC_PARADE.entranceZ },
  bumblebee: { label: 'Flight of the Bumblebee', theme: 'A springtime spinning adventure', themeColor: '#e7aa38', ticketCost: 5, x: BUMBLEBEE.x, z: BUMBLEBEE.entranceZ },
  webSlinger: { label: 'The Web Slinger', theme: 'A spider-themed spinning adventure', themeColor: '#984ed1', ticketCost: 5, x: WEB_SLINGER.x, z: WEB_SLINGER.entranceZ },
  teaParty: { label: 'Tea Party', theme: 'Alice, the Mad Hatter and Chester the Cheshire Cat', themeColor: '#e65da7', ticketCost: 5, x: TEA_PARTY.x, z: TEA_PARTY.entranceZ }
};
export const RIDE_CAPACITY = Object.freeze({ wheel: 12, carousel: PREHISTORIC_PARADE.seats, bumblebee: BUMBLEBEE.cars * BUMBLEBEE.seatsPerCar, webSlinger: WEB_SLINGER.cars * WEB_SLINGER.seatsPerCar, teaParty: TEA_PARTY.cars * TEA_PARTY.seatsPerCar });
export const RIDE_APPROACHES = Object.entries({ wheel: 3, carousel: 2, bumblebee: 2, webSlinger: 2, teaParty: 2 }).map(([ride, depth]) => ({
  ride, x: RIDES[ride].x, z: RIDES[ride].z, depth, width: 3.6, rampDepth: 0.55
}));
export const onRideApproach = (x, z) => elevatedBoardingHeight(x, z) > 0 || RIDE_APPROACHES.some(approach =>
  Math.abs(x - approach.x) <= approach.width / 2 &&
  z >= approach.z - approach.depth - approach.rampDepth && z <= approach.z + 0.25
);
export const isWetFooting = (weather, x, z) => weather === 'rain' && !onRideApproach(x, z);
export const rideNameInSentence = ride => ride.label.startsWith('The ') ? ride.label : `the ${ride.label}`;
export const RIDE_PERIMETERS = [
  { ride: 'wheel', x: MEGASAURUS.x, z: MEGASAURUS.z, halfWidth: 11, halfDepth: 11, gateHalfWidth: 2 },
  { ride: 'carousel', x: PREHISTORIC_PARADE.x, z: PREHISTORIC_PARADE.z, halfWidth: PREHISTORIC_PARADE.halfWidth, halfDepth: PREHISTORIC_PARADE.halfWidth, gateHalfWidth: 2 },
  { ride: 'bumblebee', x: BUMBLEBEE.x, z: BUMBLEBEE.z, halfWidth: BUMBLEBEE.halfWidth, halfDepth: BUMBLEBEE.halfWidth, gateHalfWidth: 2 },
  { ride: 'webSlinger', x: WEB_SLINGER.x, z: WEB_SLINGER.z, halfWidth: WEB_SLINGER.halfWidth, halfDepth: WEB_SLINGER.halfWidth, gateHalfWidth: 2 },
  { ride: 'teaParty', x: TEA_PARTY.x, z: TEA_PARTY.z, halfWidth: TEA_PARTY.halfWidth, halfDepth: TEA_PARTY.halfWidth, gateHalfWidth: 2.5 }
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
export const paradeGateClosed = phase => ['checking', 'running', 'inspection'].includes(phase);
// The parade fence can only be crossed at its front gate: exit is always free, entry needs an open gate.
export function paradeFenceBlocks(from, to, phase) {
  const { x, z, halfWidth } = PREHISTORIC_PARADE;
  const inside = point => Math.abs(point.x - x) <= halfWidth && Math.abs(point.z - z) <= halfWidth;
  const entering = inside(to);
  if (inside(from) === entering) return false;
  const outside = entering ? from : to;
  const throughGate = outside.z > z + halfWidth && Math.abs(from.x - x) < 2 && Math.abs(to.x - x) < 2;
  return !throughGate || (entering && paradeGateClosed(phase));
}
export const LADDER = { x: 20, z: 33, height: 4, range: 2 };
export const nearLadder = position => Math.hypot(position.x - LADDER.x, position.z - LADDER.z) <= LADDER.range;
export const ACTIVITIES = ['sit', 'lie', 'sleep', 'kneel', 'crawl', 'climb', 'eat', 'drink', 'restroom', 'game', 'sport', 'ride'];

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
