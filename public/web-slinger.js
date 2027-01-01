import * as THREE from 'three';
import { WEB_SLINGER } from './activities.js';
import { addModelParts } from './model-parts.js';
import { nonSlipMaterial } from './ride-surfaces.js';
import { createElevatedSurround, DECK_HEIGHT, elevatedMotion } from './elevated-platform.js';

const TAU = Math.PI * 2;
const fallback = {
  spiderBody: [[0, 0, 0, 0, -0.5, 2.2, 1.15, 2.5, 0], [0, 1, 0, 0.15, 1.55, 1.35, 0.85, 1.25, 0], [0, 2, 0, 0.5, 2.4, 0.18, 0.18, 0.1, 0]],
  spiderArm: [[0, 0, 2, 0.45, 0, 2, 0.22, 0.22, 0.15], [0, 1, 4.7, 0.25, 0, 2.7, 0.18, 0.18, -0.14]],
  spiderCar: [[0, 0, 0, -0.15, 0, 1.3, 0.38, 0.95, 0], [0, 1, 0, 0.18, -0.75, 1.1, 0.5, 0.18, 0]],
  spiderAnimatronic: [[0, 0, 0, 0.18, 0, 0.3, 0.18, 0.36, 0], [0, 1, 0, 0.18, 0.32, 0.2, 0.14, 0.2, 0]]
};
const material = color => new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.15 });

export function webSlingerMotion(elapsed, cycle = 1, samples = null) {
  const u = THREE.MathUtils.clamp(elapsed / WEB_SLINGER.cycleSeconds, 0, 1);
  let travel = u ** 3 * (10 + u * (-15 + 6 * u));
  let speed = 16 * u * u * (1 - u) * (1 - u);
  if (samples) {
    const index = Math.min(99, Math.floor(u * 100)), fraction = u * 100 - index;
    travel = THREE.MathUtils.lerp(samples[index][3], samples[index + 1][3], fraction);
    speed = THREE.MathUtils.lerp(samples[index][4], samples[index + 1][4], fraction);
  }
  const seed = cycle * 1.31;
  return {
    speed,
    angle: TAU * 12 * travel,
    lifts: Array.from({ length: WEB_SLINGER.cars }, (_, i) =>
      speed * 0.18 * Math.sin(TAU * 6 * u + i * Math.PI / 2 + seed)),
    spins: Array.from({ length: WEB_SLINGER.cars }, (_, i) =>
      4 * (TAU * (2 + i % 3) * travel + speed * 0.75 * Math.sin(TAU * (2 + i % 3) * u + seed + i)))
  };
}

export function createWebSlinger(scene, details = null) {
  const root = new THREE.Group();
  root.name = 'theWebSlinger';
  root.position.set(WEB_SLINGER.x, 0, WEB_SLINGER.z);
  scene.add(root);
  const followDeck = createElevatedSurround(root, WEB_SLINGER.radius, 'webSlinger', {
    panels: ['#6b1832', '#171717'], trim: '#d6aa39', rail: '#d6aa39'
  }, details?.elevatedSurround);
  const tilt = new THREE.Group();
  tilt.position.y = DECK_HEIGHT;
  root.add(tilt);
  const moving = new THREE.Group();
  moving.position.y = -0.3;
  tilt.add(moving);
  const dark = material('#252033'), purple = material('#643a78');
  const glow = new THREE.MeshStandardMaterial({ color: '#b465e8', emissive: '#ad4de2', emissiveIntensity: 1 });
  const palette = [dark, purple, glow];
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(WEB_SLINGER.radius, WEB_SLINGER.radius, 0.3, 64), nonSlipMaterial('#c4c6c8'));
  deck.position.y = 0.15;
  deck.name = 'webSlingerNonSlipDeck';
  moving.add(deck);

  const silk = new THREE.LineBasicMaterial({ color: '#c4c5e1', transparent: true, opacity: 0.7 });
  const points = [];
  for (let i = 0; i < 16; i++) {
    const a = i * TAU / 16, b = (i + 1) * TAU / 16;
    points.push(0, 0.315, 0, Math.cos(a) * 9.2, 0.315, Math.sin(a) * 9.2);
    for (const r of [3, 5, 7, 9.2]) points.push(Math.cos(a) * r, 0.315, Math.sin(a) * r, Math.cos(b) * r, 0.315, Math.sin(b) * r);
  }
  const web = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), silk);
  web.name = 'webSlingerSilk';
  moving.add(web);

  const rotor = new THREE.Group();
  rotor.position.y = 2.2;
  moving.add(rotor);
  addModelParts(rotor, details?.spiderBody ?? fallback.spiderBody, palette, 'webSlingerSpiderBody');
  const arms = [], levels = [], cars = [], seats = [], restraints = [];
  for (let i = 0; i < WEB_SLINGER.cars; i++) {
    const radial = new THREE.Group();
    radial.rotation.y = -i * TAU / WEB_SLINGER.cars;
    rotor.add(radial);
    const arm = new THREE.Group();
    radial.add(arm);
    arms.push(arm);
    addModelParts(arm, details?.spiderArm ?? fallback.spiderArm, palette, 'webSlingerSpiderArm');
    const level = new THREE.Group();
    level.position.x = 6.5;
    arm.add(level);
    levels.push(level);
    const car = new THREE.Group();
    level.add(car);
    cars.push(car);
    addModelParts(car, details?.spiderCar ?? fallback.spiderCar, [purple, dark], 'webSlingerOvalCar');
    for (const x of [-0.5, 0.5]) {
      const seat = new THREE.Group();
      seat.position.set(x, 0.25, 0);
      car.add(seat);
      seats.push(seat);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.65), material('#a78aae'));
      seat.add(cushion);
      const restraint = new THREE.Group();
      restraint.position.set(0, 0.45, 0.15);
      restraint.rotation.x = -0.85;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), dark);
      bar.position.z = 0.15;
      restraint.add(bar);
      const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: '#ffb000', emissive: '#ffb000', emissiveIntensity: 0.6 }));
      indicator.position.set(0.3, 0, 0.15);
      restraint.add(indicator);
      restraint.userData.indicator = indicator;
      seat.add(restraint);
      restraints.push(restraint);
    }
  }

  const spiders = [];
  for (let i = 0; i < 4; i++) {
    const a = TAU * (i + 0.5) / 4;
    const spider = new THREE.Group();
    spider.name = 'webSlingerAnimatronic';
    spider.position.set(Math.cos(a) * 8.6, 0.32, Math.sin(a) * 8.6);
    moving.add(spider);
    addModelParts(spider, details?.spiderAnimatronic ?? fallback.spiderAnimatronic, [dark, glow], 'webSlingerSmallSpider');
    spiders.push(spider);
  }
  const shadows = [];
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: '#100b1b', transparent: true, opacity: 0.45, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const shadow = new THREE.Group();
    shadow.name = 'webSlingerCrawlingShadow';
    const body = new THREE.Mesh(new THREE.CircleGeometry(0.25, 8), shadowMaterial);
    body.rotation.x = -Math.PI / 2;
    body.scale.y = 0.55;
    shadow.add(body);
    for (const side of [-1, 1]) for (let leg = -1; leg <= 1; leg++) {
      const limb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.005, 0.025), shadowMaterial);
      limb.position.set(side * 0.2, 0, leg * 0.1);
      limb.rotation.y = side * leg * 0.4;
      shadow.add(limb);
    }
    moving.add(shadow);
    shadows.push(shadow);
  }
  const lamps = [-1, 1].map(side => {
    const lamp = new THREE.PointLight('#b465e8', 0.5, 18);
    lamp.position.set(side * 8, 4, -5);
    root.add(lamp);
    return lamp;
  });
  const update = (elapsed, cycle) => {
    const motion = webSlingerMotion(elapsed, cycle, details?.spiderMotion);
    const deckMotion = elevatedMotion(elapsed, WEB_SLINGER.cycleSeconds, details?.elevatedMotion);
    tilt.position.y = DECK_HEIGHT + deckMotion.lift;
    tilt.rotation.set(deckMotion.pitch, deckMotion.yaw, deckMotion.roll);
    followDeck(tilt);
    rotor.rotation.y = motion.angle;
    arms.forEach((arm, i) => {
      arm.rotation.z = motion.lifts[i];
      levels[i].rotation.z = -motion.lifts[i];
      cars[i].rotation.y = motion.spins[i];
    });
  };
  const updateTheme = (time, listener, daylight, reduceMotion) => {
    const darkness = 1 - THREE.MathUtils.clamp(daylight, 0, 1);
    glow.emissiveIntensity = 0.8 + darkness * 0.8 + (reduceMotion ? 0 : 0.2 * Math.sin(time * 2));
    lamps.forEach((lamp, i) => { lamp.intensity = 0.35 + darkness * (0.6 + (reduceMotion ? 0 : 0.2 * Math.sin(time * 1.7 + i))); });
    const nearby = Math.hypot(listener.x - WEB_SLINGER.x, listener.z - WEB_SLINGER.z) < 16;
    spiders.forEach((spider, i) => {
      spider.rotation.y = nearby && !reduceMotion ? 0.35 * Math.sin(time * 3 + i) : 0;
      spider.position.y = 0.32 + (nearby && !reduceMotion ? 0.07 * (1 + Math.sin(time * 5 + i)) : 0);
    });
    shadows.forEach((shadow, i) => {
      const a = i * TAU / shadows.length + (reduceMotion ? 0 : time * (0.18 + i * 0.02));
      shadow.position.set(Math.cos(a) * (5.5 + i * 0.5), 0.325, Math.sin(a) * (5.5 + i * 0.5));
      shadow.rotation.y = -a;
    });
    shadowMaterial.opacity = 0.15 + darkness * 0.4;
  };
  update(0, 1);
  updateTheme(0, { x: Infinity, z: Infinity }, 1, false);
  return { root, tilt, rotor, arms, cars, seats, restraints, spiders, shadows, lamps, update, updateTheme };
}
