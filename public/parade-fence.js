import * as THREE from 'three';
import { PREHISTORIC_PARADE, paradeGateClosed } from './activities.js';
import { addInstancedModelParts } from './model-parts.js';

const { x: CX, z: CZ, halfWidth: HALF } = PREHISTORIC_PARADE;
const box = new THREE.BoxGeometry(1, 1, 1);
const OPEN_ANGLE = Math.PI / 2;
const fallbackFence = [
  ...[[-HALF, 0, 0.1, HALF * 2], [HALF, 0, 0.1, HALF * 2], [0, -HALF, HALF * 2, 0.1], [-7.25, HALF, 10.5, 0.1], [7.25, HALF, 10.5, 0.1]]
    .flatMap(([x, z, sx, sz]) => [0.2, 0.65, 1.15].map(y => [0, 0, x, y, z, sx, 0.1, sz, 0])),
  ...[1, 2].flatMap(leaf => [0.2, 0.7, 1.25].map(y => [leaf, 1, leaf === 1 ? 1 : -1, y, 0, 1.94, 0.1, 0.08, 0])),
  ...[-2.1, 2.1].map(x => [3, 2, x, 1.4, HALF, 0.2, 2.8, 0.2, 0]),
  [3, 3, 0, 2.35, HALF, 2.8, 0.46, 0.08, 0]
];

function addSignText(gate) {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 80;
  const context = canvas.getContext('2d');
  context.fillStyle = '#f7ecd0'; context.fillRect(0, 0, 512, 80);
  context.fillStyle = '#6b1832'; context.font = 'bold 44px sans-serif';
  context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillText('ENTRANCE · EXIT', 256, 42);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.42), new THREE.MeshBasicMaterial({ map: texture }));
  sign.position.set(0, 2.35, HALF + 0.05);
  gate.add(sign);
}

// Static perimeter with a single swing gate that stays latched while the ride is dispatched.
export function createParadeFence(scene, parts = fallbackFence) {
  const root = new THREE.Group();
  root.name = 'paradeSafetyFence';
  root.position.set(CX, 0, CZ);
  const materials = ['#24442f', '#d6aa39', '#6b1832', '#f7ecd0']
    .map(color => new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.5 }));
  const group = index => parts.filter(part => part[0] === index);
  addInstancedModelParts(root, group(0), materials, 'paradeFenceRails', box);
  const gate = new THREE.Group();
  gate.name = 'paradeGate';
  const leaves = [1, 2].map(index => {
    const leaf = new THREE.Group();
    leaf.name = 'paradeGateLeaf';
    leaf.position.set(index === 1 ? -2 : 2, 0, HALF);
    addInstancedModelParts(leaf, group(index), materials, 'paradeGateBars', box);
    gate.add(leaf);
    return leaf;
  });
  addInstancedModelParts(gate, group(3), materials, 'paradeGateFrame', box);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), new THREE.MeshStandardMaterial());
  lamp.name = 'paradeGateLamp';
  lamp.position.set(2.1, 3.08, HALF);
  gate.add(lamp);
  addSignText(gate);
  root.add(gate);
  scene.add(root);

  let openness = 1, lastTime = null;
  const pose = () => {
    leaves[0].rotation.y = -openness * OPEN_ANGLE;
    leaves[1].rotation.y = openness * OPEN_ANGLE;
  };
  const update = (time, phase, reduceMotion = false) => {
    const closed = paradeGateClosed(phase);
    const step = lastTime === null || reduceMotion ? 1 : Math.max(0, time - lastTime) / 1.2;
    lastTime = time;
    openness = closed ? Math.max(0, openness - step) : Math.min(1, openness + step);
    pose();
    const color = closed ? '#e63946' : '#35d07f';
    lamp.material.color.set(color);
    lamp.material.emissive.set(color);
  };
  pose();
  return { root, leaves, update };
}
