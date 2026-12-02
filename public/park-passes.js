export const PARK_AREAS = [
  { id: 'midway', label: 'Midway', x: 0, z: 0, radius: 18 },
  { id: 'downtown', label: 'Downtown', x: 0, z: 45, radius: 18 },
  { id: 'winter-wonderland', label: 'Winter Wonderland', x: -40, z: 35, radius: 18 },
  { id: 'beachside', label: 'Beachside', x: 40, z: 35, radius: 18 },
  { id: 'home-on-the-range', label: 'Home on the Range', x: -35, z: -30, radius: 18 },
  { id: 'reach-for-the-stars', label: 'Reach for the Stars', x: 35, z: -20, radius: 18 }
];

export const PASS_PRICES = {
  full: { tickets: 20, tokens: 400 },
  area: { tickets: 10, tokens: 200 }
};

export const PASS_DURATION_MS = 24 * 60 * 60 * 1000;
