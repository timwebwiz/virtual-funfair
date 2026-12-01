import * as THREE from 'three';

const SEGMENTS = 3;
const STEP = 1 / 60;

// Hanging locks use a small constrained particle chain. The park's collision
// shapes are 2-D footprints, so they are treated as vertical columns here.
export function createHair(head, body, material, style, torso = body, headRadii = [0.27, 0.27, 0.27]) {
  const hair = { head, body, torso, headRadii: new THREE.Vector3(...headRadii), material, dryColor: material.color.clone(), wetness: 0, locks: [], lastTime: null };
  const anchors = style === 'long' ? [-0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18] : style === 'ponytail' ? [-0.04, 0, 0.04] : [];
  for (const x of anchors) {
    const anchor = new THREE.Vector3(x, style === 'long' ? 1.72 : 1.78, style === 'long' ? -0.22 : -0.26);
    const points = [], meshes = [];
    for (let i = 0; i <= SEGMENTS; i++) points.push({ pos: new THREE.Vector3(), prev: new THREE.Vector3() });
    for (let i = 0; i < SEGMENTS; i++) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.022 - i * 0.003, 0.025 - i * 0.003, 1, 8), material);
      mesh.name = 'hairLock'; mesh.castShadow = true; head.add(mesh); meshes.push(mesh);
    }
    hair.locks.push({ anchor, points, meshes, length: style === 'long' ? 0.16 : 0.13 });
  }
  body.userData.hair = hair;
  return hair;
}

function projectOutsideColumn(point, obstacle) {
  const dx = point.x - obstacle.x, dz = point.z - obstacle.z, margin = 0.025;
  if (obstacle.r !== undefined) {
    const d = Math.hypot(dx, dz), radius = obstacle.r + margin;
    if (d < radius) {
      point.x = obstacle.x + (d ? dx / d : 1) * radius;
      point.z = obstacle.z + (d ? dz / d : 0) * radius;
    }
  } else {
    const t = dx * obstacle.tx + dz * obstacle.tz, r = dx * obstacle.rx + dz * obstacle.rz;
    const ht = obstacle.ht + margin, hr = obstacle.hr + margin;
    if (Math.abs(t) < ht && Math.abs(r) < hr) {
      if (ht - Math.abs(t) < hr - Math.abs(r)) {
        const push = (t < 0 ? -1 : 1) * (ht - Math.abs(t));
        point.x += obstacle.tx * push; point.z += obstacle.tz * push;
      } else {
        const push = (r < 0 ? -1 : 1) * (hr - Math.abs(r));
        point.x += obstacle.rx * push; point.z += obstacle.rz * push;
      }
    }
  }
}

function projectOutsideEllipsoid(point, inverse, matrix, center, radii, scratch) {
  scratch.copy(point).applyMatrix4(inverse).sub(center);
  const x = scratch.x / radii.x, y = scratch.y / radii.y, z = scratch.z / radii.z;
  const d = Math.hypot(x, y, z);
  if (d < 1) {
    if (d < 1e-6) scratch.set(0, 0, -radii.z);
    else scratch.multiplyScalar(1 / d);
    point.copy(scratch.add(center)).applyMatrix4(matrix);
  }
}

export function updateHair(hair, time, options = {}) {
  if (!hair) return;
  const elapsed = hair.lastTime === null ? 0 : Math.max(0, Math.min(0.1, time - hair.lastTime));
  hair.lastTime = time;
  const dt = Number.isFinite(options.dt) ? Math.max(0, Math.min(0.1, options.dt)) : elapsed;
  const wetTarget = options.rain ? 1 : 0;
  hair.wetness += (wetTarget - hair.wetness) * (1 - Math.exp(-dt * (options.rain ? 0.25 : 0.05)));
  hair.material.color.copy(hair.dryColor).multiplyScalar(1 - hair.wetness * 0.25);
  hair.material.roughness = 0.9 - hair.wetness * 0.45;
  if (!hair.locks.length) return;

  hair.head.updateWorldMatrix(true, false);
  hair.body.updateWorldMatrix(true, false);
  hair.torso.updateWorldMatrix(true, false);
  const headInverse = hair.head.matrixWorld.clone().invert(), torsoInverse = hair.torso.matrixWorld.clone().invert();
  const headCenter = new THREE.Vector3(0, 1.7, 0), headRadii = hair.headRadii;
  const torsoCenter = new THREE.Vector3(0, 1.15, 0), torsoRadii = new THREE.Vector3(0.24 * hair.body.userData.shoulders, 0.47, 0.24);
  const scratch = new THREE.Vector3(), anchorWorld = new THREE.Vector3(), direction = new THREE.Vector3(), localA = new THREE.Vector3(), localB = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), center = new THREE.Vector3().setFromMatrixPosition(hair.body.matrixWorld);
  const obstacles = (options.obstacles || []).filter(o => {
    const dx = center.x - o.x, dz = center.z - o.z;
    return o.r !== undefined ? Math.hypot(dx, dz) < o.r + 1.5 :
      Math.abs(dx * o.tx + dz * o.tz) < o.ht + 1.5 && Math.abs(dx * o.rx + dz * o.rz) < o.hr + 1.5;
  });
  const scale = hair.head.getWorldScale(new THREE.Vector3()).y;
  const steps = Math.max(1, Math.ceil(dt / STEP)), step = dt / steps;
  for (const lock of hair.locks) {
    anchorWorld.copy(lock.anchor).applyMatrix4(hair.head.matrixWorld);
    const length = lock.length * scale;
    if (!lock.initialized || lock.points[0].pos.distanceTo(anchorWorld) > 2) {
      for (let i = 0; i <= SEGMENTS; i++) {
        lock.points[i].pos.copy(lock.anchor).add(new THREE.Vector3(0, -lock.length * i, -0.03 * i)).applyMatrix4(hair.head.matrixWorld);
        lock.points[i].prev.copy(lock.points[i].pos);
      }
      lock.initialized = true;
    }
    for (let sub = 0; sub < steps; sub++) {
      lock.points[0].pos.copy(anchorWorld);
      for (let i = 1; i <= SEGMENTS; i++) {
        const p = lock.points[i], damping = Math.pow(0.985 - hair.wetness * 0.08, step / STEP);
        direction.copy(p.pos).sub(p.prev).multiplyScalar(options.calm ? 0 : damping);
        p.prev.copy(p.pos);
        p.pos.add(direction);
        const windScale = options.calm ? 0 : 1 - hair.wetness * 0.6;
        p.pos.x += (options.windX || 0) * windScale * step * step;
        p.pos.z += (options.windZ || 0) * windScale * step * step;
        p.pos.y -= (5 + hair.wetness * 3) * step * step;
      }
      for (let iteration = 0; iteration < 4; iteration++) {
        for (let i = 1; i <= SEGMENTS; i++) {
          const prev = lock.points[i - 1].pos, point = lock.points[i].pos;
          direction.copy(point).sub(prev);
          const d = direction.length();
          if (d > 1e-6) {
            direction.multiplyScalar((d - length) / d);
            if (i > 1) prev.addScaledVector(direction, 0.5);
            point.addScaledVector(direction, i > 1 ? -0.5 : -1);
          }
          projectOutsideEllipsoid(point, headInverse, hair.head.matrixWorld, headCenter, headRadii, scratch);
          projectOutsideEllipsoid(point, torsoInverse, hair.torso.matrixWorld, torsoCenter, torsoRadii, scratch);
          for (const obstacle of obstacles) projectOutsideColumn(point, obstacle);
          if (options.groundHeight) point.y = Math.max(point.y, options.groundHeight(point.x, point.z) + 0.025);
        }
      }
    }
    for (let i = 0; i < SEGMENTS; i++) {
      localA.copy(lock.points[i].pos).applyMatrix4(headInverse);
      localB.copy(lock.points[i + 1].pos).applyMatrix4(headInverse);
      const mesh = lock.meshes[i];
      mesh.position.copy(localA).add(localB).multiplyScalar(0.5);
      direction.copy(localB).sub(localA);
      mesh.scale.y = direction.length();
      if (mesh.scale.y > 1e-6) mesh.quaternion.setFromUnitVectors(up, direction.normalize());
    }
  }
}
