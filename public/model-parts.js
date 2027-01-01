import * as THREE from 'three';

const natureGeometry = new THREE.SphereGeometry(1, 8, 6);

export function addInstancedModelParts(parent, parts, materials, name, geometry = natureGeometry) {
  const group = new THREE.Group(), transform = new THREE.Object3D();
  group.name = name;
  materials.forEach((material, color) => {
    const own = parts.filter(part => part[1] === color);
    if (!own.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, own.length);
    own.forEach(([, , x, y, z, sx, sy, sz, rotation], i) => {
      transform.position.set(x, y, z);
      transform.scale.set(sx, sy, sz);
      transform.rotation.set(0, 0, rotation);
      transform.updateMatrix();
      mesh.setMatrixAt(i, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  });
  parent.add(group);
  return group;
}

export function addModelParts(parent, parts, materials, name) {
  const group = new THREE.Group();
  group.name = name;
  const geometry = new THREE.SphereGeometry(1, 12, 8);
  for (const [, color, x, y, z, sx, sy, sz, rotation] of parts) {
    const mesh = new THREE.Mesh(geometry, materials[color]);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.z = rotation;
    group.add(mesh);
  }
  parent.add(group);
  return group;
}

export function animateWaterParts(group, parts, time, reduceMotion) {
  if (!group) return;
  group.children.forEach((ripple, i) => {
    ripple.scale.x = parts[i][5] * (reduceMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 1.5 + i));
  });
}
