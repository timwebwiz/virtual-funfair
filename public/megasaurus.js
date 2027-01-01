import * as THREE from 'three';
import { PARK_BRAND, PARK_GLOW_BLUE } from './park-brand.js';
import { MEGASAURUS } from './activities.js';
import { addModelParts } from './model-parts.js';
import { nonSlipMaterial } from './ride-surfaces.js';

const capsule = new THREE.CapsuleGeometry(1, 2, 6, 16).rotateZ(Math.PI / 2);
const sphere = new THREE.SphereGeometry(1, 16, 12);
const cabinFloor = nonSlipMaterial('#47525d');
const materials = [
  new THREE.MeshStandardMaterial({ color: '#bcefff', transparent: true, opacity: 0.18, roughness: 0.12, metalness: 0.05, depthWrite: false }),
  new THREE.MeshStandardMaterial({ color: '#47525d', roughness: 0.7 }),
  new THREE.MeshStandardMaterial({ color: PARK_BRAND.cream, roughness: 0.85 }),
  new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.1 })
];

const supportMaterials = [
  new THREE.MeshStandardMaterial({ color: '#555b60', metalness: 0.6, roughness: 0.45 }),
  new THREE.MeshStandardMaterial({ color: '#84796c', roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: '#c4cbd0', metalness: 0.7, roughness: 0.35 })
];
const fallbackSupports = [-1, 1].flatMap(side => [
  ...[-1, 1].flatMap(depth => [
    [0, 0, side * 1.5, 0.2, depth * 5.2, 1.5, 8, 3.774, 0],
    [2, 1, side * 1.5, 0.1, depth * 5.2, 0.85, 0.2, 0.85, 0]
  ]),
  [1, 2, 0, 0.2, side * 6.4, 0.01, 6.8, 5.156, 0],
  [2, 1, 0, 0.1, side * 6.4, 0.85, 0.2, 0.85, 0]
]);

export function createMegasaurusSupports(mount, parts = fallbackSupports) {
  const root = new THREE.Group();
  root.name = 'megasaurusSupports';
  root.position.y = -MEGASAURUS.height;
  for (const [kind, color, x, y, z, sx, sy, sz] of parts) {
    let mesh;
    if (kind === 2) {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), supportMaterials[color]);
      mesh.position.set(x, y, z);
      mesh.name = 'megasaurusAnchor';
      mesh.receiveShadow = true;
    } else {
      const start = new THREE.Vector3(x, y, z);
      const end = new THREE.Vector3(x - Math.sign(x) * sx, y + sy, z - Math.sign(z) * sz);
      const direction = end.clone().sub(start);
      const radius = kind === 0 ? 0.22 : 0.055;
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 8), supportMaterials[color]);
      mesh.position.copy(start).add(end).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      mesh.name = kind === 0 ? 'megasaurusOutrigger' : 'megasaurusStay';
      mesh.userData.start = start.toArray();
      mesh.userData.end = end.toArray();
    }
    mesh.castShadow = true;
    root.add(mesh);
  }
  mount.add(root);
  return root;
}

const fallback = [
  [1, 0, 0, 0, 0, 0.95, 1.35, 1.15, 0],
  [0, 1, 0, -0.56, 0, 1.30, 0.10, 0.62, 0],
  [0, 2, 0, -0.38, -0.25, 1.05, 0.14, 0.40, 0],
  [0, 2, 0, -0.12, -0.57, 1.05, 0.42, 0.10, 0]
];

export function createMegasaurusCabin(parts = fallback) {
  const cabin = new THREE.Group();
  cabin.name = 'megasaurusCabin';
  for (const [shape, color, x, y, z, sx, sy, sz, rotation] of parts) {
    const mesh = new THREE.Mesh(shape === 1 ? capsule : sphere, color === 1 ? cabinFloor : materials[color]);
    mesh.name = color === 1 ? 'megasaurusNonSlipFloor' : shape === 1 ? 'megasaurusPanoramicShell' : 'megasaurusCabinDetail';
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.z = rotation;
    cabin.add(mesh);
  }
  const restraint = new THREE.Group();
  restraint.position.set(0, -0.36, 0.34);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.12, 0.12), materials[2]);
  bar.position.z = 0.28;
  restraint.add(bar);
  const indicator = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), new THREE.MeshStandardMaterial({ color: '#ffb000', emissive: '#ffb000', emissiveIntensity: 0.6 }));
  indicator.position.set(0.62, 0, 0.28);
  restraint.add(indicator);
  restraint.userData.indicator = indicator;
  restraint.rotation.x = -1.05;
  cabin.add(restraint);
  return { cabin, restraint };
}

export function cabinCounterRotation(angle, samples) {
  const turn = Math.PI * 2;
  const phase = ((angle % turn) + turn) % turn;
  if (!samples) return -phase;
  const position = phase / turn * (samples.length - 1);
  const index = Math.floor(position);
  return THREE.MathUtils.lerp(samples[index], samples[index + 1], position - index);
}

export function advanceMegasaurus(wheel, cabins, targetAngle, running, dt, samples) {
  if (targetAngle !== null) {
    if (running) {
      targetAngle += dt * 0.15;
      wheel.rotation.z += dt * 0.15;
    }
    const difference = Math.atan2(Math.sin(targetAngle - wheel.rotation.z), Math.cos(targetAngle - wheel.rotation.z));
    wheel.rotation.z += difference * (1 - Math.exp(-4 * dt));
  }
  cabins.forEach(cabin => { cabin.rotation.z = cabinCounterRotation(wheel.rotation.z, samples); });
  return targetAngle;
}

const dinosaurMaterials = [
  new THREE.MeshStandardMaterial({ color: '#426744', roughness: 0.9 }),
  new THREE.MeshStandardMaterial({ color: '#89a55d', roughness: 0.9 }),
  new THREE.MeshStandardMaterial({ color: '#e5d7ad', roughness: 0.85 }),
  new THREE.MeshStandardMaterial({ color: '#252a24', roughness: 0.7 }),
  new THREE.MeshStandardMaterial({ color: PARK_GLOW_BLUE, emissive: PARK_GLOW_BLUE, emissiveIntensity: 1.1 })
];
const landscapeMaterials = [
  new THREE.MeshStandardMaterial({ color: '#6f6153', roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: '#a18c70', roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: '#584f36', roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: '#426e39', roughness: 1 }),
  dinosaurMaterials[2],
  dinosaurMaterials[4]
];
const fallbackDinosaur = [
  [0, 0, 0, 1.6, 0, 0.8, 0.8, 1.2, 0],
  [0, 0, -0.5, 0.6, 0.5, 0.3, 0.6, 0.3, 0],
  [0, 0, 0.5, 0.6, 0.5, 0.3, 0.6, 0.3, 0],
  [0, 0, -0.5, 0.6, -0.5, 0.3, 0.6, 0.3, 0],
  [0, 0, 0.5, 0.6, -0.5, 0.3, 0.6, 0.3, 0],
  [1, 0, 0, 0, 0.2, 0.55, 0.45, 0.7, 0],
  [1, 4, -0.4, 0.2, 0.55, 0.08, 0.08, 0.04, 0],
  [1, 4, 0.4, 0.2, 0.55, 0.08, 0.08, 0.04, 0],
  [2, 1, 0, -0.08, 0.35, 0.46, 0.14, 0.68, 0],
  [3, 0, 0, 0, -0.75, 0.4, 0.35, 1, 0]
];
const fallbackLandscape = [
  [0, 0, 0, 0.3, 0, 2.4, 0.3, 1.9, 0],
  [0, 1, -1.2, 0.6, 0, 0.8, 0.6, 0.7, 0],
  [0, 3, 1, 0.9, 0, 0.3, 0.7, 0.3, 0],
  [0, 5, 1.7, 0.35, 0.8, 0.1, 0.12, 0.1, 0]
];

export function createMegasaurusTheme(scene, details, playCall = () => {}) {
  const dinosaurs = [
    { x: -7, z: -6, landscapeX: -8, landscapeZ: -9, yaw: -0.35 },
    { x: 7, z: 6, landscapeX: 8, landscapeZ: 2, yaw: 0.35 }
  ].map((site, index) => {
    const landscape = new THREE.Group();
    landscape.position.set(MEGASAURUS.x + site.landscapeX, 0, MEGASAURUS.z + site.landscapeZ);
    addModelParts(landscape, details?.prehistoricLandscape ?? fallbackLandscape, landscapeMaterials, 'prehistoricLandscape');
    scene.add(landscape);

    const root = new THREE.Group(), head = new THREE.Group(), jaw = new THREE.Group(), tail = new THREE.Group();
    root.name = 'megasaurusDinosaur';
    root.position.set(MEGASAURUS.x + site.x, 0, MEGASAURUS.z + site.z);
    root.rotation.y = site.yaw;
    head.position.set(0, 2.25, 0.95);
    jaw.position.set(0, -0.26, 0.25);
    tail.position.set(0, 1.65, -1.05);
    root.add(head, tail);
    head.add(jaw);
    const parts = details?.dinosaur ?? fallbackDinosaur;
    [root, head, jaw, tail].forEach((pivot, group) =>
      addModelParts(pivot, parts.filter(part => part[0] === group), dinosaurMaterials, `dinosaurPart${group}`));
    scene.add(root);
    return { root, head, jaw, tail, index, roaring: false };
  });

  return {
    dinosaurs,
    update(time, listener, reduceMotion = false) {
      for (const dinosaur of dinosaurs) {
        const phase = time * 0.55 + dinosaur.index * Math.PI;
        const roar = Math.sin(phase) > 0.7;
        dinosaur.head.rotation.y = reduceMotion ? 0 : 0.16 * Math.sin(time * 0.35 + dinosaur.index);
        dinosaur.jaw.rotation.x = reduceMotion ? 0 : Math.max(0, Math.sin(phase)) * 0.3;
        dinosaur.tail.rotation.y = reduceMotion ? 0 : 0.22 * Math.sin(time * 0.45 + dinosaur.index);
        if (roar && !dinosaur.roaring) {
          const distance = Math.hypot(listener.x - dinosaur.root.position.x, listener.z - dinosaur.root.position.z);
          playCall(dinosaur.index, distance);
        }
        dinosaur.roaring = roar;
      }
    }
  };
}
