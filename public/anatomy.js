import * as THREE from 'three';
import { BUILD_RANGE, HEIGHT_RANGE } from './avatar.js';

// These are schematic illustrations, not anatomical reconstructions.
export function buildAnatomy(view, avatar) {
  if (!['skeleton', 'muscles', 'organs'].includes(view)) throw new Error(`Unknown anatomy view: ${view}`);
  const clamp = (value, [min, max], fallback) => Math.min(max, Math.max(min, Number(value) || fallback));
  const h = clamp(avatar.height, HEIGHT_RANGE, 175) / 175;
  const b = clamp(avatar.build, BUILD_RANGE, 1);
  const root = new THREE.Group(), body = new THREE.Group();
  body.scale.set(h * b, h, h * b);
  root.add(body);

  const materials = {};
  const material = color => materials[color] ||= new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  const ellipsoid = (name, color, x, y, z, sx, sy, sz) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), material(color));
    mesh.name = name;
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    body.add(mesh);
    return mesh;
  };
  const segment = (name, color, start, end, radius) => {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, a.distanceTo(b), 4, 10), material(color));
    mesh.name = name;
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    body.add(mesh);
  };
  const bone = '#e6d9bb', muscle = '#a64b45';
  if (view === 'skeleton') {
    ellipsoid('skull', bone, 0, 1.72, 0, 0.18, 0.22, 0.16);
    ellipsoid('jaw', bone, 0, 1.56, 0.04, 0.13, 0.07, 0.12);
    segment('spine', bone, [0, 0.83, -0.02], [0, 1.5, -0.02], 0.035);
    ellipsoid('pelvis', bone, 0, 0.83, 0, 0.19, 0.1, 0.1);
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.16 - i * 0.005, 0.012, 8, 32, Math.PI), material(bone));
      rib.name = 'rib'; rib.position.set(0, 1.36 - i * 0.055, 0); rib.rotation.x = Math.PI / 2;
      body.add(rib);
    }
    for (const s of [-1, 1]) {
      segment('clavicle', bone, [0, 1.44, 0], [s * 0.3, 1.4, 0], 0.018);
      segment('upper arm bone', bone, [s * 0.32, 1.4, 0], [s * 0.34, 1.08, 0], 0.025);
      segment('forearm bones', bone, [s * 0.34, 1.06, 0], [s * 0.34, 0.78, 0], 0.02);
      ellipsoid('hand bones', bone, s * 0.34, 0.72, 0, 0.04, 0.07, 0.025);
      segment('thigh bone', bone, [s * 0.12, 0.78, 0], [s * 0.12, 0.43, 0], 0.035);
      segment('lower leg bones', bone, [s * 0.12, 0.4, 0], [s * 0.12, 0.08, 0], 0.025);
      ellipsoid('foot bones', bone, s * 0.12, 0.045, 0.05, 0.055, 0.035, 0.12);
    }
  } else if (view === 'muscles') {
    ellipsoid('head', muscle, 0, 1.72, 0, 0.18, 0.22, 0.16);
    ellipsoid('neck', muscle, 0, 1.48, 0, 0.08, 0.12, 0.08);
    ellipsoid('abdomen', muscle, 0, 1.05, 0, 0.16, 0.24, 0.1);
    ellipsoid('pelvis', muscle, 0, 0.83, 0, 0.18, 0.1, 0.1);
    for (const s of [-1, 1]) {
      ellipsoid('chest muscle', muscle, s * 0.1, 1.31, 0, 0.12, 0.14, 0.12);
      ellipsoid('shoulder muscle', muscle, s * 0.29, 1.39, 0, 0.09, 0.12, 0.09);
      ellipsoid('upper arm muscle', muscle, s * 0.33, 1.2, 0, 0.07, 0.17, 0.07);
      ellipsoid('forearm muscle', muscle, s * 0.34, 0.95, 0, 0.055, 0.15, 0.055);
      ellipsoid('hand', muscle, s * 0.34, 0.72, 0, 0.04, 0.07, 0.025);
      ellipsoid('thigh muscle', muscle, s * 0.12, 0.6, 0, 0.1, 0.21, 0.1);
      ellipsoid('calf muscle', muscle, s * 0.12, 0.26, 0, 0.07, 0.16, 0.07);
      ellipsoid('foot', muscle, s * 0.12, 0.045, 0.05, 0.055, 0.035, 0.12);
    }
  } else {
    ellipsoid('brain', '#d2a6a0', 0, 1.74, 0, 0.15, 0.16, 0.13);
    segment('trachea', '#d5c1a8', [0, 1.5, 0], [0, 1.37, 0], 0.025);
    for (const s of [-1, 1]) {
      ellipsoid('lung', '#ce8d8a', s * 0.1, 1.29, -0.02, 0.09, 0.19, 0.08);
      ellipsoid('kidney', '#853d39', s * 0.11, 0.98, -0.04, 0.045, 0.07, 0.035);
    }
    ellipsoid('heart', '#a52530', 0.02, 1.25, 0.09, 0.055, 0.08, 0.05);
    ellipsoid('liver', '#83423b', -0.08, 1.07, 0.04, 0.13, 0.065, 0.08);
    ellipsoid('stomach', '#d49588', 0.1, 1.06, 0.04, 0.07, 0.09, 0.06);
    ellipsoid('intestines', '#ca9b80', 0, 0.91, 0.03, 0.14, 0.12, 0.08);
  }
  return root;
}
