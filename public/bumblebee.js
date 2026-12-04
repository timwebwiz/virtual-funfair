import * as THREE from 'three';
import { BUMBLEBEE } from './activities.js';
import { addModelParts } from './model-parts.js';
import { PARK_GLOW_BLUE } from './park-brand.js';
import { nonSlipMaterial } from './ride-surfaces.js';

const TWO_PI = Math.PI * 2;
const mat = color => new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
const carPalette = ['#ffd65a', '#302b30', '#dceef4'].map(mat);
const flowerPalette = ['#78ad77', '#f4accb', '#f6d35a'].map(mat);
const fallbackCar = [
  [0, 0, 0, 0.62, 0, 2, 0.72, 2, 0],
  [0, 1, 0, 0.72, 0, 2.02, 0.27, 2.02, 0],
  [0, 0, 0, 0.92, 0, 1.94, 0.26, 1.94, 0],
  ...[-1, 1].flatMap(side => [
    [0, 0, side * 1.7, 1.8, 0, 0.28, 1.65, 1, side * 0.14],
    [0, 1, side * 1.78, 1.25, 0, 0.23, 0.25, 1.02, 0],
    [0, 2, side * 1.85, 1.08, -0.5, 0.72, 0.12, 0.45, side * 0.25],
    [0, 1, side * 0.55, 1.1, 1.72, 0.16, 0.2, 0.09, 0]
  ])
];
const fallbackFlower = [
  [0, 0, 0, 0.65, 0, 0.08, 0.65, 0.08, 0],
  [0, 1, -0.3, 1.1, 0, 0.35, 0.15, 0.22, 0.4],
  [0, 1, 0.3, 1.1, 0, 0.35, 0.15, 0.22, -0.4],
  [0, 2, 0, 1.2, 0, 0.2, 0.18, 0.2, 0]
];

function hermite(a, b, slopeA, slopeB, t) {
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * slopeA * 0.01 +
    (-2 * t3 + 3 * t2) * b + (t3 - t2) * slopeB * 0.01;
}

export function bumblebeeMotion(elapsed, cycle = 1, samples = null) {
  const u = Math.max(0, Math.min(1, elapsed / BUMBLEBEE.cycleSeconds));
  let travel = u ** 3 * (10 + u * (-15 + 6 * u));
  let speed = 16 * u ** 2 * (1 - u) ** 2;
  if (samples) {
    const index = Math.min(99, Math.floor(u * 100)), t = u * 100 - index;
    const a = samples[index], b = samples[index + 1];
    travel = hermite(a[3], b[3], a[4] * 1.875, b[4] * 1.875, t);
    speed = Math.max(0, hermite(a[4], b[4], a[8], b[8], t));
  }
  const seed = cycle * 1.73;
  return {
    speed,
    angle: TWO_PI * 3 * travel,
    radius: 3.7 + 2.1 * speed,
    tiltX: speed * 0.12 * Math.sin(TWO_PI * 2 * u + seed),
    tiltZ: speed * 0.12 * Math.sin(TWO_PI * 3 * u + seed * 0.7),
    spins: Array.from({ length: BUMBLEBEE.cars }, (_, i) =>
      TWO_PI * (i + 2) * travel + speed * 0.65 * Math.sin(TWO_PI * (i + 2.5) * u + seed + i))
  };
}

export function createBumblebeeClock() {
  let elapsed = 0, target = 0, phase = 'loading', cycle = 0;
  return {
    sync(operation) {
      const nextPhase = operation?.phase ?? 'loading', nextCycle = operation?.cycle ?? 0;
      if (nextPhase === 'running' && Number.isFinite(operation.elapsed)) {
        target = THREE.MathUtils.clamp(operation.elapsed, 0, BUMBLEBEE.cycleSeconds);
        if (phase !== 'running' || cycle !== nextCycle) elapsed = target;
      } else if (nextPhase === 'unloading') {
        elapsed = BUMBLEBEE.cycleSeconds;
      } else if (nextPhase !== 'stopped') {
        elapsed = 0;
      }
      phase = nextPhase;
      cycle = nextCycle;
    },
    advance(dt) {
      if (phase === 'running') {
        target = Math.min(BUMBLEBEE.cycleSeconds, target + dt);
        const correction = THREE.MathUtils.clamp((target - elapsed) * 2, -0.25, 0.25);
        elapsed = Math.min(BUMBLEBEE.cycleSeconds, elapsed + dt * (1 + correction));
      }
      return elapsed;
    }
  };
}

export function createBumblebee(scene, details = null) {
  const root = new THREE.Group();
  root.name = 'flightOfTheBumblebee';
  root.position.set(BUMBLEBEE.x, 0, BUMBLEBEE.z);
  scene.add(root);
  const tilt = new THREE.Group();
  tilt.position.y = 1.55;
  root.add(tilt);
  const platform = new THREE.Group();
  tilt.add(platform);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(BUMBLEBEE.radius, BUMBLEBEE.radius, 0.35, 64), nonSlipMaterial('#b8dbb1'));
  deck.name = 'bumblebeeNonSlipDeck';
  platform.add(deck);
  const rimMaterial = new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.1 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(9.3, 0.12, 8, 64), rimMaterial);
  rim.name = 'bumblebeeGlowRim';
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.2; platform.add(rim);
  const seats = [], cars = [], restraints = [];
  for (let i = 0; i < BUMBLEBEE.cars; i++) {
    const car = new THREE.Group();
    car.name = `bumblebeeCar${i + 1}`;
    platform.add(car); cars.push(car);
    addModelParts(car, details?.beeCar ?? fallbackCar, carPalette, 'beeCarSculpture');
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.63, 1.63, 0.04, 32), nonSlipMaterial('#d2b95f'));
    floor.name = 'bumblebeeNonSlipCarFloor';
    floor.position.y = 1.19;
    car.add(floor);
    for (let j = 0; j < BUMBLEBEE.seatsPerCar; j++) {
      const a = TWO_PI * j / BUMBLEBEE.seatsPerCar;
      const seat = new THREE.Group();
      seat.position.set(Math.cos(a) * 1.16, 1.18, Math.sin(a) * 1.16);
      seat.rotation.y = -a + Math.PI / 2;
      car.add(seat); seats.push(seat);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 0.7), mat('#f4b7ca'));
      seat.add(cushion);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.7, 0.14), mat('#f4b7ca'));
      back.position.set(0, 0.36, -0.3); seat.add(back);
      const restraint = new THREE.Group();
      restraint.position.set(0, 0.46, 0.16);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.07, 0.07), carPalette[1]);
      bar.position.z = 0.14; restraint.add(bar);
      const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: '#ffb000', emissive: '#ffb000', emissiveIntensity: 0.6 }));
      indicator.position.set(0.31, 0, 0.14); restraint.add(indicator);
      restraint.userData.indicator = indicator;
      restraint.rotation.x = -0.85;
      seat.add(restraint); restraints.push(restraint);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = i * TWO_PI / 12;
    const flower = new THREE.Group();
    flower.position.set(Math.cos(a) * 10.1, 0, Math.sin(a) * 10.1);
    root.add(flower);
    addModelParts(flower, details?.beeFlower ?? fallbackFlower, flowerPalette, 'springFlower');
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), rimMaterial);
    glow.name = 'bumblebeeGlowFlower';
    glow.position.set(0, 1.33, 0); flower.add(glow);
  }
  const lights = [];
  for (let i = 0; i < 18; i++) {
    const a = TWO_PI * i / 18;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), rimMaterial);
    bulb.name = 'bumblebeeGlowBulb';
    bulb.position.set(Math.cos(a) * 9.1, 0.3, Math.sin(a) * 9.1);
    platform.add(bulb); lights.push(bulb);
  }
  const lanterns = [-1, 1].map(side => {
    const light = new THREE.PointLight(PARK_GLOW_BLUE, 0.4, 12);
    light.name = 'bumblebeeLantern';
    light.position.set(side * 10, 3.6, 0);
    root.add(light);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.4, 8), mat('#86a77e'));
    pole.position.set(side * 10, 1.7, 0); root.add(pole);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), rimMaterial);
    lamp.position.copy(light.position); root.add(lamp);
    return light;
  });
  const updateLighting = daylight => {
    const darkness = 1 - THREE.MathUtils.clamp(daylight, 0, 1);
    rimMaterial.emissiveIntensity = 1.1 + darkness * 0.9;
    lanterns.forEach(light => { light.intensity = 0.4 + darkness * 0.8; });
  };
  const update = (elapsed, cycle) => {
    const motion = bumblebeeMotion(elapsed, cycle, details?.beeMotion);
    tilt.rotation.set(motion.tiltX, 0, motion.tiltZ);
    platform.rotation.y = motion.angle;
    cars.forEach((car, i) => {
      const a = TWO_PI * i / cars.length;
      car.position.set(Math.cos(a) * motion.radius, 0.18, Math.sin(a) * motion.radius);
      car.rotation.y = motion.spins[i];
    });
  };
  update(0, 1, false);
  return { root, platform, cars, seats, restraints, lights, lanterns, update, updateLighting };
}
