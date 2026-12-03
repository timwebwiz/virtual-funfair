import { FACILITIES, RIDE_PERIMETERS } from './activities.js';

const restroom = FACILITIES.find(facility => facility.id === 'restroom');
export const PRIVATE_AREAS = [{ x: restroom.x, z: restroom.z, radius: 4 }];
export const SECURITY_CAMERAS = [
  { id: 'entrance', label: 'Entrance', x: -3.5, y: 5, z: 35, target: [0, 0, 27], range: 12 },
  { id: 'midway-south', label: 'Midway south', x: -4, y: 5, z: 19, target: [0, 0, 10], range: 12 },
  { id: 'midway-north', label: 'Midway north', x: 4, y: 5, z: -42, target: [0, 0, -32], range: 12 }
];
export const SECURITY_DRONE_ROUTE = { x: 0, north: -40, south: 28, height: 7, speed: 3, range: 10 };
export const RIDE_SECURITY_AREAS = RIDE_PERIMETERS.map(ride => ({
  x: ride.x, z: ride.z, range: Math.hypot(ride.halfWidth, ride.halfDepth)
}));

export function isPrivateArea(position) {
  return PRIVATE_AREAS.some(area => Math.hypot(position.x - area.x, position.z - area.z) <= area.radius);
}

export function surveillanceCovers(position, drone) {
  if (isPrivateArea(position)) return false;
  const areas = drone ? [...SECURITY_CAMERAS, ...RIDE_SECURITY_AREAS, drone] : [...SECURITY_CAMERAS, ...RIDE_SECURITY_AREAS];
  return areas.some(area => Math.hypot(position.x - area.x, position.z - area.z) <= area.range);
}

export function dronePosition(elapsed) {
  const route = SECURITY_DRONE_ROUTE;
  const distance = route.south - route.north;
  const phase = ((elapsed * route.speed % (distance * 2)) + distance * 2) % (distance * 2);
  return { x: route.x, z: route.south - (phase <= distance ? phase : distance * 2 - phase), range: route.range };
}
