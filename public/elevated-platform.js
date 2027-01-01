import * as THREE from 'three';
import { nonSlipMaterial } from './ride-surfaces.js';

export const DECK_HEIGHT = 0.9144;
const TAU = Math.PI * 2;
const fallbackSurround = [
  ...Array.from({ length: 24 }, (_, i) => [0, i % 2, (i - 12) * TAU / 24, TAU / 24, DECK_HEIGHT, 1, 1, 1, 0]),
  ...Array.from({ length: 6 }, (_, i) => [1, 0, 0, DECK_HEIGHT - i * 0.1524, (i + 0.5) * 0.6, 3, 0.16, 0.6, 0])
];

export function elevatedMotion(elapsed, duration, samples = null) {
  const u = THREE.MathUtils.clamp(elapsed / duration, 0, 1);
  if (!samples) {
    const speed = 16 * u ** 2 * (1 - u) ** 2;
    return {
      lift: speed * (1.9 + 0.2 * Math.sin(TAU * 4 * u)),
      pitch: 0.16 * speed * Math.sin(TAU * 4 * u),
      roll: 0.14 * speed * Math.sin(TAU * 6 * u),
      yaw: 0.12 * speed * Math.sin(TAU * 4 * u + 0.7)
    };
  }
  const index = Math.min(99, Math.floor(u * 100)), t = u * 100 - index;
  const interpolate = column => {
    const p0 = samples[Math.max(0, index - 1)][column], p1 = samples[index][column];
    const p2 = samples[index + 1][column], p3 = samples[Math.min(100, index + 2)][column];
    return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  };
  return { lift: interpolate(3), pitch: interpolate(4), yaw: interpolate(5) - 1, roll: interpolate(8) };
}

function beam(group, a, b, radius, material, name) {
  const direction = b.clone().sub(a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 8), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.name = name;
  group.add(mesh);
}

function cupEmblem(color) {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.3, 0.18); shape.lineTo(0.3, 0.18);
  shape.quadraticCurveTo(0.27, -0.18, 0.16, -0.22);
  shape.lineTo(-0.16, -0.22); shape.quadraticCurveTo(-0.27, -0.18, -0.3, 0.18);
  const cup = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }));
  group.add(cup);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 6, 16), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }));
  handle.position.set(0.29, 0.02, 0);
  group.add(handle);
  const saucer = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.02), new THREE.MeshStandardMaterial({ color }));
  saucer.position.y = -0.26; group.add(saucer);
  return group;
}

export function addTeaDeckPattern(platform, radius, y) {
  const colors = ['#d35c9b', '#4bb4c9', '#b48ad8', '#d2a33e'];
  for (let ring = 1; ring <= 3; ring++) {
    const count = ring * 8;
    for (let i = 0; i < count; i++) {
      const angle = TAU * i / count, distance = radius * ring / 4;
      const cup = cupEmblem(colors[(i + ring) % colors.length]);
      cup.name = 'teaPartyDeckCupPattern';
      cup.rotation.x = -Math.PI / 2;
      cup.rotation.z = angle;
      cup.position.set(Math.sin(angle) * distance, y, Math.cos(angle) * distance);
      platform.add(cup);
    }
  }
}

// Flexible skirt section that stretches from the fixed panels to the moving deck rim.
function createApron(group, radius, border, name, materials) {
  const segments = 96, perPanel = segments / 24;
  const geometry = new THREE.BufferGeometry();
  // Three rings per angle: fixed skirt top, outer edge of the lip, and the deck rim.
  const positions = new THREE.BufferAttribute(new Float32Array((segments + 1) * 9), 3);
  geometry.setAttribute('position', positions);
  geometry.setIndex(Array.from({ length: segments }, (_, i) => {
    const a = i * 3;
    return [a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5];
  }).flat());
  for (let panel = 0; panel < 24; panel++) geometry.addGroup(panel * perPanel * 12, perPanel * 12, panel % 2);
  const apron = new THREE.Mesh(geometry, materials);
  apron.name = `${name}SkirtApron`;
  group.add(apron);
  const rim = new THREE.Vector3();
  const follow = deck => {
    for (let i = 0; i <= segments; i++) {
      const angle = TAU * i / segments - Math.PI, x = Math.sin(angle), z = Math.cos(angle);
      positions.setXYZ(i * 3, x * border, DECK_HEIGHT, z * border);
      // The lip keeps the skirt clear of the deck's side as it tilts.
      [radius + 0.08, radius - 0.02].forEach((reach, ring) => {
        rim.set(x * reach, -0.01, z * reach).applyEuler(deck.rotation).add(deck.position);
        positions.setXYZ(i * 3 + 1 + ring, rim.x, rim.y, rim.z);
      });
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  };
  follow({ position: new THREE.Vector3(0, DECK_HEIGHT, 0), rotation: new THREE.Euler() });
  return follow;
}

export function createElevatedSurround(root, radius, name, colors, parts = fallbackSurround) {
  const group = new THREE.Group();
  group.name = `${name}ElevatedSurround`;
  root.add(group);
  const panels = colors.panels.map(color => new THREE.MeshStandardMaterial({ color, metalness: 0.65, roughness: 0.4, side: THREE.DoubleSide }));
  const trim = new THREE.MeshStandardMaterial({ color: colors.trim, metalness: 0.7, roughness: 0.35 });
  const rail = new THREE.MeshStandardMaterial({ color: colors.rail, metalness: 0.65, roughness: 0.35 });
  const wood = nonSlipMaterial('#aa8052');
  const border = radius + 0.12;
  for (const [kind, color, start, span, height, sx, sy, sz] of parts) {
    if (kind === 0) {
      const panel = new THREE.Mesh(new THREE.CylinderGeometry(border, border, height, 4, 1, true, start, span), panels[color]);
      panel.name = `${name}SkirtPanel`;
      panel.position.y = height / 2;
      group.add(panel);
      for (const y of [0.035, height - 0.035]) {
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(border + 0.015, border + 0.015, 0.07, 4, 1, true, start, span), trim);
        stripe.position.y = y; group.add(stripe);
      }
      // The handrail, unlike the skirt, stays open for the two segments facing the steps.
      if (Math.abs(start + span / 2) >= span) {
        const points = Array.from({ length: 5 }, (_, i) => {
          const angle = start + span * i / 4;
          return new THREE.Vector3(Math.sin(angle) * border, height + DECK_HEIGHT, Math.cos(angle) * border);
        });
        for (let i = 0; i < 4; i++) beam(group, points[i], points[i + 1], 0.045, rail, `${name}Handrail`);
        beam(group, new THREE.Vector3(points[0].x, height, points[0].z), points[0], 0.045, rail, `${name}RailPost`);
        if (Math.abs(start + 2 * span) < 0.00001)
          beam(group, new THREE.Vector3(points[4].x, height, points[4].z), points[4], 0.045, rail, `${name}RailPost`);
      }
      if (colors.tea) {
        const angle = start + span / 2, emblem = cupEmblem(color ? '#e37aaf' : '#f6e8d1');
        emblem.name = 'teaPartySkirtCupPattern';
        emblem.position.set(Math.sin(angle) * (border + 0.04), height / 2, Math.cos(angle) * (border + 0.04));
        emblem.rotation.y = angle;
        group.add(emblem);
      }
    } else {
      const step = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wood);
      step.name = `${name}BoardingTread`;
      step.position.set(start, span - sy / 2, radius + height);
      group.add(step);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 1.5;
    const top = new THREE.Vector3(x, DECK_HEIGHT * 2, radius);
    const bottom = new THREE.Vector3(x, DECK_HEIGHT + 0.1524, radius + 3.6);
    beam(group, top, bottom, 0.055, rail, `${name}BoardingHandrail`);
    beam(group, top.clone().add(new THREE.Vector3(0, -0.42, 0)),
      bottom.clone().add(new THREE.Vector3(0, -0.42, 0)), 0.035, rail, `${name}BoardingMidrail`);
    for (let i = 0; i <= 6; i++) {
      const t = i / 6, upper = top.clone().lerp(bottom, t);
      const stepTop = DECK_HEIGHT - Math.min(5, i) * 0.1524;
      beam(group, new THREE.Vector3(x, stepTop - 0.12, upper.z), upper, 0.05, rail, `${name}BoardingPost`);
    }
  }
  return createApron(group, radius, border, name, panels);
}
