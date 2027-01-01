import * as THREE from 'three';
import { heightAt } from './terrain.js';
import { POND, TREES, HABITATS, FLOWER_OFFSETS, BURROW_OFFSET, GRASS_PATCHES, isGrassy } from './nature-layout.js';
import { addInstancedModelParts, addModelParts, animateWaterParts } from './model-parts.js';

const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...options });
const green = material('#3e793d'), leaves = material('#5b9947'), bark = material('#715039');
const stone = material('#9c9b83'), water = material('#448d9f', { metalness: 0.2, roughness: 0.24 });
const dark = material('#211b18', { roughness: 0.2 });

function part(parent, geometry, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

function animal(kind, model) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const fur = material(kind === 'rabbit' ? '#b5a28a' : kind === 'squirrel' ? '#a66b3e' : '#806854');
  const pale = material('#ddd0b6');
  const sphere = new THREE.SphereGeometry(1, 16, 12);
  if (model) {
    const palette = [fur, pale, dark, material('#c48d8b'), material('#fff8e9', { roughness: 0.2 }), material('#d69b45')];
    const wings = kind === 'bird' ? [-1, 1].map(side => {
      const wing = new THREE.Group(); wing.position.set(side * 0.2, 0.39, 0); body.add(wing); return wing;
    }) : [];
    for (const [index, parent] of [body, ...wings].entries())
      addInstancedModelParts(parent, model.filter(part => part[0] === index), palette, 'scriptedWildlife');
    return { root, body, wings, kind };
  }
  part(body, sphere, fur, 0, 0.34, 0, 0.25, 0.25, 0.39);
  const head = part(body, sphere, fur, 0, 0.48, 0.36, 0.2, 0.19, 0.2);
  part(body, sphere, pale, 0, 0.39, 0.52, 0.12, 0.09, 0.09);
  for (const side of [-1, 1]) {
    part(body, sphere, dark, side * 0.16, 0.51, 0.46, 0.035, 0.035, 0.025);
    if (kind !== 'bird') {
      const ear = part(body, sphere, fur, side * 0.1, kind === 'rabbit' ? 0.79 : 0.67, 0.32, 0.07, kind === 'rabbit' ? 0.25 : 0.1, 0.06);
      ear.rotation.z = side * -0.15;
      part(body, sphere, fur, side * 0.16, 0.12, -0.12, 0.09, 0.12, 0.17);
      part(body, sphere, fur, side * 0.15, 0.12, 0.27, 0.06, 0.12, 0.08);
    }
  }
  let wings = [];
  if (kind === 'bird') {
    const beak = part(body, new THREE.ConeGeometry(0.08, 0.2, 8), material('#d69b45'), 0, 0.44, 0.59);
    beak.rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) {
      const wing = new THREE.Group(); wing.position.set(side * 0.2, 0.39, 0); body.add(wing);
      part(wing, sphere, fur, side * 0.2, 0, -0.04, 0.27, 0.06, 0.29);
      wings.push(wing);
    }
    part(body, sphere, fur, 0, 0.34, -0.42, 0.14, 0.04, 0.25);
  } else if (kind === 'squirrel') {
    const tail = part(body, sphere, fur, 0, 0.56, -0.45, 0.2, 0.43, 0.2);
    tail.rotation.x = -0.45;
  } else part(body, sphere, pale, 0, 0.34, -0.41, 0.1, 0.1, 0.1);
  return { root, body, head, wings, kind };
}

export function createNature(scene, models = null, details = null) {
  const group = new THREE.Group(); scene.add(group);
  const treePalette = [bark, green, leaves, material('#6ca55c')];
  for (const [index, tree] of TREES.entries()) {
    const g = new THREE.Group(); g.position.set(tree.x, heightAt(tree.x, tree.z), tree.z); group.add(g);
    part(g, new THREE.CylinderGeometry(0.28, 0.48, 4, 10), bark, 0, 2, 0);
    const pine = index % 3 === 0;
    if (details) {
      const canopy = addInstancedModelParts(g, pine ? details.pine : details.tree, treePalette, 'scriptedTree');
      canopy.userData.species = pine ? 'pine' : 'broadleaf';
      canopy.rotation.y = index * 2.399963;
      canopy.scale.set(0.9 + (index % 4) * 0.06, 0.96 + (index % 3) * 0.04, 0.94 + (index % 5) * 0.035);
    }
    else for (const [x, y, z, r] of [[0, 4.7, 0, 1.8], [-1, 4.3, 0.4, 1.25], [1, 4.5, -0.3, 1.35], [0, 5.7, 0, 1.3]]) {
      part(g, new THREE.IcosahedronGeometry(r, 1), y > 5 ? leaves : green, x, y, z);
    }
    const bx = tree.x + (index % 2 ? 2.2 : -2.2), bz = tree.z + 1.6;
    if (details && isGrassy(bx, bz)) {
      const bush = new THREE.Group(); bush.position.set(bx, heightAt(bx, bz), bz); group.add(bush);
      bush.rotation.y = index * 1.7;
      bush.scale.set(0.85 + (index % 4) * 0.1, 0.85 + (index % 3) * 0.12, 0.9 + (index % 5) * 0.06);
      addInstancedModelParts(bush, details.shrub, treePalette, 'scriptedShrub');
    }
  }
  const pond = new THREE.Group(); pond.position.set(POND.x, heightAt(POND.x, POND.z), POND.z); group.add(pond);
  part(pond, new THREE.CylinderGeometry(POND.r + 0.25, POND.r + 0.25, 0.08, 32), stone, 0, 0.04, 0);
  part(pond, new THREE.CylinderGeometry(POND.r, POND.r, 0.06, 32), water, 0, 0.1, 0);
  const ripples = details ? addModelParts(pond, details.water, [
    material('#a8d7dc', { roughness: 0.3 }), material('#78b8c5', { roughness: 0.3 })
  ], 'scriptedWater') : null;
  const geometry = details ? new THREE.ConeGeometry(1, 2, 4, 1, true) : new THREE.ConeGeometry(0.23, 0.65, 5, 1, true), transform = new THREE.Object3D();
  const palette = [material('#578a37'), material('#76a748'), material('#96b65d')];
  const blades = details ? details.grass : [[0, 0, 0, 0.32, 0, 1, 1, 1, 0]];
  const chunks = new Map();
  GRASS_PATCHES.forEach((patch, i) => {
    const key = `${Math.floor(patch.x / 16)},${Math.floor(patch.z / 16)}`;
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push({ ...patch, i });
  });
  for (const patches of chunks.values()) {
    palette.forEach((mat, color) => {
      const own = blades.filter(p => p[1] === color);
      if (!own.length) return;
      const mesh = new THREE.InstancedMesh(geometry, mat, patches.length * own.length);
      mesh.name = 'scriptedGrass'; mesh.receiveShadow = true;
      let index = 0;
      patches.forEach((patch) => {
        const scale = 0.8 + (patch.i % 5) * 0.12;
        const angle = (patch.i % 17) * Math.PI / 17, cos = Math.cos(angle), sin = Math.sin(angle);
        for (const [, , x, y, z, sx, sy, sz, rotation] of own) {
          const px = patch.x + x * cos - z * sin, pz = patch.z + x * sin + z * cos;
          if (!isGrassy(px, pz)) continue;
          transform.position.set(px, heightAt(px, pz) + y * scale, pz);
          transform.scale.set(sx, sy * scale, sz); transform.rotation.set(0, angle, rotation);
          transform.updateMatrix(); mesh.setMatrixAt(index++, transform.matrix);
        }
      });
      mesh.count = index;
      if (!index) return;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    });
  }

  const flowerColors = [material('#e9b63b'), material('#c77fbb'), material('#f4e3a8')];
  const makeFlower = (x, z, parent = group) => {
    const g = new THREE.Group(); g.position.set(x, heightAt(x, z), z); parent.add(g);
    if (details) {
      addInstancedModelParts(g, details.flower, [green, flowerColors[1], flowerColors[0]], 'scriptedFlower');
      return g;
    }
    part(g, new THREE.CylinderGeometry(0.025, 0.035, 0.55, 6), green, 0, 0.275, 0);
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5;
      part(g, new THREE.SphereGeometry(0.1, 8, 6), flowerColors[1], Math.cos(angle) * 0.1, 0.57, Math.sin(angle) * 0.1, 1, 0.45, 1);
    }
    part(g, new THREE.SphereGeometry(0.08, 8, 6), flowerColors[0], 0, 0.6, 0);
    return g;
  };
  const plantedFlowers = new THREE.Group(); group.add(plantedFlowers); plantedFlowers.visible = false;
  const plantedPair = [makeFlower(0, 0, plantedFlowers), makeFlower(0, 0, plantedFlowers)];
  const sphere = new THREE.SphereGeometry(1, 12, 8);
  const makeBee = () => {
    const bee = new THREE.Group(); group.add(bee);
    part(bee, sphere, flowerColors[0], 0, 0, 0, 0.15, 0.11, 0.2);
    part(bee, sphere, dark, 0, 0, 0, 0.155, 0.115, 0.065);
    const wings = [-1, 1].map(side => part(bee, sphere, flowerColors[2], side * 0.15, 0.1, 0, 0.13, 0.025, 0.1));
    return { bee, wings };
  };

  const animals = [], bees = [], beetles = [], habitats = HABITATS.map((h, hi) => {
    const flowers = FLOWER_OFFSETS.map(o => ({ x: h.x + o.x, z: h.z + o.z }));
    flowers.forEach(f => makeFlower(f.x, f.z));
    const habitatBees = [makeBee(), makeBee()];
    habitatBees.forEach(({ bee }) => bees.push(bee));
    const bx = h.x + BURROW_OFFSET.x, bz = h.z + BURROW_OFFSET.z;
    const burrow = new THREE.Group(); burrow.position.set(bx, heightAt(bx, bz), bz); group.add(burrow);
    part(burrow, new THREE.CylinderGeometry(0.35, 0.42, 0.08, 16), material('#69503b'), 0, 0.04, 0);
    part(burrow, new THREE.CircleGeometry(0.17, 16), dark, 0, 0.09, 0).rotation.x = -Math.PI / 2;
    const habitatBeetles = [0, 1].map(() => {
      const beetle = new THREE.Group(); group.add(beetle); beetles.push(beetle);
      part(beetle, sphere, material('#584731'), 0, 0, 0, 0.15, 0.1, 0.2);
      return beetle;
    });
    const kinds = ['rabbit', 'squirrel', 'bird'];
    const mine = ['rabbit', 'squirrel', 'bird', 'rabbit', 'squirrel', 'bird', 'bird'].map((kind, index) => {
      const i = kinds.indexOf(kind), a = animal(kind, models?.[i]);
      a.habitat = hi; a.slot = i;
      a.phaseOffset = index < 3 ? 0 : kind === 'bird' ? (index - 4) * Math.PI * 2 / 3 : Math.PI;
      group.add(a.root); animals.push(a); return a;
    });
    return { flowers, bees: habitatBees, burrow: { x: bx, z: bz }, beetles: habitatBeetles };
  });

  function update(t, player, reduceMotion = false) {
    animateWaterParts(ripples, details?.water, t, reduceMotion);
    animals.forEach(a => {
      const h = HABITATS[a.habitat], i = a.slot;
      const phase = t * (i === 2 ? 0.45 : 0.18) + i * 2.4 + a.habitat * 1.7 + a.phaseOffset;
      const r = i === 2 ? 3.5 : 1.8 + i * 0.6;
      const x = h.x + 2 + Math.cos(phase) * r, z = h.z + Math.sin(phase) * r;
      const startled = Math.hypot(player.x - x, player.z - z) < 2;
      a.root.position.set(x, heightAt(x, z) + (i === 2 ? 3.4 + (reduceMotion ? 0 : Math.sin(t * 2) * 0.25) : 0), z);
      a.root.rotation.y = -phase;
      a.body.rotation.x = i !== 2 && !startled && Math.sin(t * 0.7 + i) > 0 ? 0.18 : 0;
      a.wings.forEach((wing, j) => { wing.rotation.z = (j ? -1 : 1) * (reduceMotion ? 0.2 : 0.35 + Math.sin(t * 9) * 0.5); });
    });
    habitats.forEach(hab => {
      const { flowers, burrow } = hab;
      hab.bees.forEach(({ bee, wings }, index) => {
        const cycle = (((t + index * 4.5) % 9) + 9) % 9, flowerIndex = Math.floor(cycle / 3);
        const current = flowers[flowerIndex], next = flowers[(flowerIndex + 1) % flowers.length];
        const travel = Math.max(0, (cycle % 3 - 1) / 2);
        const bx = THREE.MathUtils.lerp(current.x, next.x, travel), bz = THREE.MathUtils.lerp(current.z, next.z, travel);
        bee.position.set(bx, heightAt(bx, bz) + 0.76 + (reduceMotion ? 0 : Math.sin(t * 5 + index) * 0.04), bz);
        bee.rotation.y = Math.atan2(next.x - current.x, next.z - current.z);
        wings.forEach((wing, i) => { wing.rotation.z = (i ? -1 : 1) * (reduceMotion ? 0.15 : Math.sin(t * 18 + index) * 0.45); });
      });
      hab.beetles.forEach((beetle, index) => {
        const beetlePhase = (((t + index * 2) % 8) + 8) % 8;
        const distance = beetlePhase < 4 ? beetlePhase * 0.2 : (8 - beetlePhase) * 0.2;
        beetle.position.set(burrow.x + distance, heightAt(burrow.x + distance, burrow.z) + Math.min(0.12, -0.12 + distance * 2.4), burrow.z);
        beetle.rotation.y = beetlePhase < 4 ? Math.PI / 2 : -Math.PI / 2;
      });
    });
  }
  const nearest = (list, position) => list.reduce((best, o) => Math.hypot(o.x - position.x, o.z - position.z) < Math.hypot(best.x - position.x, best.z - position.z) ? o : best);
  function observe(position) {
    const a = nearest(animals.map(an => ({ ...an.root.position, animal: an })), position);
    if (Math.hypot(a.x - position.x, a.z - position.z) > 12) return 'Walk toward a rabbit, squirrel or bird in the park to observe wildlife.';
    const details = {
      rabbit: 'A rabbit noses through the grass. Watch quietly and give it space.',
      squirrel: 'A squirrel searches the ground, its bushy tail raised. Watch quietly and give it space.',
      bird: 'A bird circles above the habitat, flapping its wings. Watch quietly and give it space.'
    };
    return details[a.animal.kind];
  }
  function observeInsects(position) {
    const bee = nearest(bees.map(b => b.position), position);
    if (Math.hypot(bee.x - position.x, bee.z - position.z) > 8) return 'Walk up to a flower bed to observe small creatures.';
    return 'A bee visits flowers; a beetle emerges from a burrow and forages nearby. Watch without disturbing them.';
  }
  function plantDemo(position) {
    plantedPair.forEach((f, i) => {
      const x = position.x + 1.5 + i * 0.5, z = position.z + 1 + i * 0.6;
      f.position.set(x, heightAt(x, z), z);
    });
    plantedFlowers.visible = true;
  }
  update(0, { x: 0, z: 0 });
  return { update, observe, observeInsects, plantDemo, animals, bees, beetles, plantedFlowers };
}
