import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createNature } from '../public/nature.js';
import { seasonalGrowth } from '../public/nature-seasons.js';
import { POND, TREES, HABITATS, FLOWER_OFFSETS, GRASS_PATCHES, isGrassy } from '../public/nature-layout.js';
import { createNatureEducation } from '../public/nature-education.js';
import { heightAt } from '../public/terrain.js';
import { blockedPoint, isBlocked } from '../nav.js';
import { readFile } from 'node:fs/promises';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildWildlifeModels, buildParkDetails } from '../public/wildlife-models.js';
import { MEGASAURUS, RIDE_PERIMETERS } from '../public/activities.js';
import { advanceMegasaurus, cabinCounterRotation, createMegasaurusCabin, createMegasaurusSupports, createMegasaurusTheme } from '../public/megasaurus.js';
import { addModelParts } from '../public/model-parts.js';
import { buildAvatar, animateAvatar } from '../public/avatar.js';

test('seasonal growth interpolates across months and the year boundary', () => {
  const january = seasonalGrowth(new Date(2028, 0, 1));
  const winterEnd = seasonalGrowth(new Date(2028, 1, 29));
  const spring = seasonalGrowth(new Date(2028, 4, 1));
  const summer = seasonalGrowth(new Date(2028, 6, 1));
  const autumn = seasonalGrowth(new Date(2028, 9, 1));
  const decemberEnd = seasonalGrowth(new Date(2028, 11, 31));
  assert.ok(winterEnd.snow < january.snow);
  assert.ok(spring.bloom > winterEnd.bloom);
  assert.ok(summer.leaves > spring.leaves);
  assert.ok(autumn.autumn > summer.autumn);
  assert.ok(Math.abs(decemberEnd.leaves - january.leaves) < 0.01);
  assert.ok(Math.abs(decemberEnd.snow - january.snow) < 0.01);
});

test('nature obstacles are shared by player collision and NPC navigation', () => {
  for (const point of [POND, ...TREES]) {
    assert.equal(blockedPoint(point.x, point.z, 0), true);
    assert.equal(isBlocked(point.x, point.z), true);
  }
  for (const h of HABITATS) {
    assert.equal(isBlocked(h.x, h.z), false);
    for (const o of FLOWER_OFFSETS) assert.equal(isBlocked(h.x + o.x, h.z + o.z), false);
  }
});

test('grass covers open lawn without occupying paths or attractions', () => {
  assert.ok(GRASS_PATCHES.length > 10000);
  assert.ok(GRASS_PATCHES.every(p => isGrassy(p.x, p.z)));
  const cells = new Map(GRASS_PATCHES.map(p => [`${Math.round(p.x)},${Math.round(p.z)}`, p]));
  for (let x = -76; x <= 76; x += 2.5) {
    for (let z = -76; z <= 76; z += 2.5) {
      if (!isGrassy(x, z) || ![-1, 1].every(dx => [-1, 1].every(dz => isGrassy(x + dx, z + dz)))) continue;
      const nearest = cells.get(`${Math.round(x)},${Math.round(z)}`);
      assert.ok(nearest && Math.hypot(nearest.x - x, nearest.z - z) < 0.83, `uncovered lawn at ${x}, ${z}`);
    }
  }
  assert.equal(isGrassy(0, 0), false);
  assert.equal(isGrassy(MEGASAURUS.x, MEGASAURUS.z), false);
  assert.equal(isGrassy(POND.x, POND.z), false);
  assert.ok(TREES.length > 30);
  assert.ok(HABITATS.length >= 3);
});

test('wildlife roams in every habitat and can be observed near any animal', () => {
  const previousDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  try {
    const scene = new THREE.Scene();
    const nature = createNature(scene);
    for (const [kind, count] of [['rabbit', 2], ['squirrel', 2], ['bird', 3]]) {
      for (let habitat = 0; habitat < HABITATS.length; habitat++) {
        const animals = nature.animals.filter(a => a.kind === kind && a.habitat === habitat);
        assert.equal(animals.length, count);
        assert.equal(new Set(animals.map(a => a.root.position.toArray().join(','))).size, count);
      }
    }
    assert.equal(nature.bees.length, HABITATS.length * 2);
    assert.equal(nature.beetles.length, HABITATS.length * 2);
    assert.notDeepEqual(nature.bees[0].position.toArray(), nature.bees[1].position.toArray());
    assert.notDeepEqual(nature.beetles[0].position.toArray(), nature.beetles[1].position.toArray());
    assert.match(nature.observe({ x: 0, z: 0 }), /Walk toward a rabbit/);
    const [rabbit, squirrel, bird] = nature.animals;
    assert.match(nature.observe(rabbit.root.position), /rabbit/i);
    const far = nature.animals[nature.animals.length - 1];
    assert.match(nature.observe(far.root.position), /bird|rabbit|squirrel/i);
    const before = bird.root.position.clone();
    nature.update(3, { x: 0, z: 0 });
    assert.notDeepEqual(bird.root.position.toArray(), before.toArray());
    assert.ok(bird.root.position.y > heightAt(bird.root.position.x, bird.root.position.z) + 3);
    assert.notEqual(bird.wings[0].rotation.z, bird.wings[1].rotation.z);
    for (const a of [rabbit, squirrel]) {
      assert.equal(a.root.position.y, heightAt(a.root.position.x, a.root.position.z));
      assert.ok(Math.hypot(a.root.position.x - HABITATS[0].x - 2, a.root.position.z - HABITATS[0].z) < 3);
    }
    nature.update(4, { x: 0, z: 0 }, true);
    assert.equal(bird.wings[0].rotation.z, 0.2);
    assert.match(nature.observeInsects({ x: 0, z: 0 }), /Walk up to a flower bed/);
    const bed = { x: HABITATS[1].x + FLOWER_OFFSETS[0].x, z: HABITATS[1].z + FLOWER_OFFSETS[0].z };
    assert.match(nature.observeInsects(bed), /bee.*beetle/i);
    nature.update(0, bed);
    const [bee] = nature.bees, [beetle] = nature.beetles;
    const secondBeeAtFlower = nature.bees[1].position.clone(), secondBeetleAtBurrow = nature.beetles[1].position.clone();
    const beeAtFlower = bee.position.clone(), beetleUnderground = beetle.position.y;
    nature.update(3, bed);
    assert.notDeepEqual(bee.position.toArray(), beeAtFlower.toArray());
    assert.notDeepEqual(nature.bees[1].position.toArray(), secondBeeAtFlower.toArray());
    assert.notDeepEqual(nature.beetles[1].position.toArray(), secondBeetleAtBurrow.toArray());
    assert.ok(beetle.position.y > beetleUnderground);
    nature.update(8, bed);
    assert.equal(beetle.position.y, beetleUnderground);
    assert.equal(nature.plantedFlowers.visible, false);
    nature.plantDemo(bed);
    assert.equal(nature.plantedFlowers.visible, true);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('nature exhibits, tour and workshop work near nature features without a dedicated area', () => {
  const education = createNatureEducation();
  const away = { x: 0, z: 0 }, bed = { x: HABITATS[2].x + 4.3, z: HABITATS[2].z + 7.3 };
  assert.match(education.exhibit(away), /Walk up to wildlife/);
  assert.match(education.exhibit(bed), /pollen/);
  assert.match(education.exhibit(POND), /Ponds/);
  assert.match(education.continueTour(away), /Start the guided tour/);
  assert.match(education.startTour(away), /Continue tour/);
  assert.match(education.continueTour(away), /Bees visit/);
  assert.match(education.continueTour(away), /Ponds/);
  assert.match(education.continueTour(away), /Start the guided tour/);
  assert.match(education.startWorkshop(away), /beside a flower bed/);
  assert.match(education.workshopStep(bed), /beside a flower bed first/);
  assert.match(education.startWorkshop(bed), /watch the bee/);
  assert.match(education.workshopStep(away), /Return to a flower bed/);
  assert.match(education.workshopStep(bed), /pollen/);
  assert.equal(education.planted, false);
  assert.match(education.workshopStep(bed), /flowers planted/);
  assert.equal(education.planted, true);
  assert.match(education.workshopStep(bed), /Workshop complete/);
});

test('AngelScript builds usable animated wildlife and reports script errors', async () => {
  const [wasm, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/wildlife.as', import.meta.url), 'utf8')
  ]);
  const runtime = await createRuntime({ wasmBinary: wasm });
  const models = buildWildlifeModels(runtime, script);
  assert.equal(models.length, 3);
  assert.ok(models.every(model => model.length >= 18));
  assert.ok(models[0].length > 70 && models[1].length > models[0].length);
  assert.ok(models[2].some(part => part[0] === 1));
  assert.ok(models[2].some(part => part[0] === 2));
  assert.throws(() => buildWildlifeModels(runtime, 'void build(int kind) { invalid(); }'), /wildlife.*No matching symbol/i);
  assert.throws(() => buildWildlifeModels(runtime, 'void build(int kind) { part(0, 0, 0, 0, 0, -1, 1, 1, 0); }'), /invalid model part/);
  assert.throws(() => buildWildlifeModels(runtime, 'void build(int kind) { part(1, 0, 0, 0, 0, 1, 1, 1, 0); }'), /invalid model part/);

  const previousDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  try {
    const nature = createNature(new THREE.Scene(), models);
    for (const animal of nature.animals) {
      const model = models[['rabbit', 'squirrel', 'bird'].indexOf(animal.kind)];
      const meshes = animal.body.children.find(child => child.name === 'scriptedWildlife').children;
      assert.ok(meshes.every(mesh => mesh.isInstancedMesh));
      assert.equal(meshes.reduce((sum, mesh) => sum + mesh.count, 0), model.filter(part => part[0] === 0).length);
    }
    nature.update(3, { x: 0, z: 0 });
    assert.notEqual(nature.animals[2].wings[0].rotation.z, nature.animals[2].wings[1].rotation.z);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('AngelScript details attach to nature, avatar rigs and rotating rides', async () => {
  const [wasm, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const runtime = await createRuntime({ wasmBinary: wasm });
  const details = buildParkDetails(runtime, script);
  for (const kind of ['grass', 'tree', 'water', 'avatar', 'wheel', 'carousel', 'entrance']) assert.ok(details[kind].length > 0);
  assert.equal(details.grass.length, 48);
  assert.equal(details.tree.length, 912 * 2);
  assert.equal(details.tree.filter(part => part[1] === 0).length, 78 * 2);
  assert.equal(details.pine.filter(part => part[1] === 0).length, 1 + 168 * 2);
  assert.equal(details.pine.filter(part => part[1] > 0).length, 720 * 2);
  assert.equal(details.shrub.length, 288 * 2);
  assert.equal(details.shrub.filter(part => part[1] === 0).length, 32 * 2);
  for (const [parts, first, second] of [[details.grass, 0, 24], [details.tree, 0, 912], [details.pine, 1, 889], [details.shrub, 0, 288]])
    assert.notDeepEqual(parts[first].slice(2, 5), parts[second].slice(2, 5));
  assert.ok(details.flower.length >= 12);
  for (const kind of ['tree', 'pine', 'shrub'])
    assert.ok(details[kind].some(part => part[1] === 0) && details[kind].some(part => part[1] > 0));
  assert.equal(details.flower.filter(part => part[1] === 1).length, 8);
  for (const [kind, bands] of [['tree', [2.4, 3.4, 4.2, 5]], ['pine', [1.6, 3.2, 4.8, 5.5]], ['shrub', [0.4, 0.8]]]) {
    for (const y of bands) {
      const foliage = details[kind].filter(part => part[1] > 0 && Math.abs(part[3] - y) < 0.4);
      assert.ok(foliage.length >= 20, `${kind} foliage at height ${y}`);
      assert.ok(foliage.some(part => part[2] > 0.1) && foliage.some(part => part[2] < -0.1));
      assert.ok(foliage.some(part => part[4] > 0.1) && foliage.some(part => part[4] < -0.1));
    }
  }
  assert.ok(details.prehistoricLandscape.length > 20);
  assert.deepEqual([...new Set(details.dinosaur.map(part => part[0]))].sort(), [0, 1, 2, 3]);
  assert.ok(details.dinosaur.length > 30);
  const themedScene = new THREE.Scene(), calls = [];
  const theme = createMegasaurusTheme(themedScene, details, (index, distance) => calls.push({ index, distance }));
  assert.equal(theme.dinosaurs.length, 2);
  assert.equal(themedScene.getObjectsByProperty('name', 'prehistoricLandscape').length, 2);
  const perimeter = RIDE_PERIMETERS.find(p => p.ride === 'wheel');
  themedScene.updateMatrixWorld(true);
  for (const display of themedScene.children) {
    const bounds = new THREE.Box3().setFromObject(display);
    assert.ok(bounds.min.x > perimeter.x - perimeter.halfWidth && bounds.max.x < perimeter.x + perimeter.halfWidth);
    assert.ok(bounds.min.z > perimeter.z - perimeter.halfDepth && bounds.max.z < perimeter.z + perimeter.halfDepth);
  }
  const dinosaur = theme.dinosaurs[0], listener = dinosaur.root.position;
  for (const [group, pivot] of [dinosaur.root, dinosaur.head, dinosaur.jaw, dinosaur.tail].entries()) {
    assert.equal(pivot.getObjectByName(`dinosaurPart${group}`).children.length, details.dinosaur.filter(part => part[0] === group).length);
  }
  theme.update(0, listener);
  theme.update(2, listener);
  assert.notEqual(dinosaur.head.rotation.y, 0);
  assert.ok(dinosaur.jaw.rotation.x > 0);
  assert.notEqual(dinosaur.tail.rotation.y, 0);
  assert.deepEqual(calls, [{ index: 0, distance: 0 }]);
  theme.update(3, listener);
  assert.equal(calls.length, 1);
  theme.update(4, listener, true);
  assert.equal(dinosaur.head.rotation.y, 0);
  assert.equal(dinosaur.jaw.rotation.x, 0);
  assert.equal(dinosaur.tail.rotation.y, 0);
  const fallbackScene = new THREE.Scene();
  const fallbackTheme = createMegasaurusTheme(fallbackScene, null);
  fallbackTheme.update(2, listener);
  assert.ok(fallbackTheme.dinosaurs[0].jaw.children.length > 0);
  assert.ok(fallbackScene.getObjectByName('prehistoricLandscape').children.length > 0);
  assert.ok(details.grass.length >= 17);
  assert.ok(details.grass.some(([, , , , , sx]) => sx >= 0.057));
  const { cabin } = createMegasaurusCabin(details.wheelCabin);
  const shell = cabin.getObjectByName('megasaurusPanoramicShell');
  assert.ok(shell && shell.geometry.type === 'CapsuleGeometry' && shell.material.transparent);
  const mount = new THREE.Group(), wheelRoot = new THREE.Group();
  mount.rotation.y = MEGASAURUS.yaw;
  mount.add(wheelRoot); wheelRoot.add(cabin);
  for (const angle of [0, 0.3, Math.PI / 2, Math.PI, 2 * Math.PI - 0.01, 2 * Math.PI + 0.01]) {
    wheelRoot.rotation.z = angle;
    cabin.rotation.z = cabinCounterRotation(angle, details.cabinMotion);
    mount.updateMatrixWorld(true);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(cabin.matrixWorld);
    assert.ok(up.distanceTo(new THREE.Vector3(0, 1, 0)) < 0.00001);
  }
  wheelRoot.rotation.z = 0;
  const target = advanceMegasaurus(wheelRoot, [cabin], 0, true, 0.1, details.cabinMotion);
  assert.ok(wheelRoot.rotation.z > 0);
  assert.ok(Math.abs(cabin.rotation.z + wheelRoot.rotation.z) < 0.00001);
  const stoppedAngle = wheelRoot.rotation.z;
  advanceMegasaurus(wheelRoot, [cabin], target, false, 0.1, details.cabinMotion);
  assert.ok(Math.abs(wheelRoot.rotation.z - stoppedAngle) < 0.001);
  assert.ok(details.entrance.length > 30);
  assert.ok(details.mascot.body.length > 10 && details.mascot.wing.length === 5);
  assert.throws(() => buildParkDetails(runtime, 'void build(int kind) { part(0, 5, 0, 0, 0, 1, 1, 1, 0); }'), /invalid model part/);
  const previousDocument = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }) };
  try {
    const scene = new THREE.Scene(), nature = createNature(scene, null, details);
    nature.setSeason(new Date(2027, 6, 1));
    const grass = scene.getObjectsByProperty('name', 'scriptedGrass');
    assert.ok(grass.length > 3);
    assert.ok(grass.every(mesh => mesh.isInstancedMesh && mesh.count > 0));
    assert.ok(grass.every(mesh => mesh.receiveShadow && mesh.frustumCulled && mesh.boundingSphere && mesh.geometry.parameters.openEnded));
    const grassCount = grass.reduce((total, mesh) => total + mesh.count, 0);
    assert.ok(grassCount > GRASS_PATCHES.length * details.grass.length * 0.9);
    assert.ok(grassCount <= GRASS_PATCHES.length * details.grass.length);
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3();
    for (const mesh of grass) {
      for (let i = 0; i < mesh.count; i += 73) {
        mesh.getMatrixAt(i, matrix); position.setFromMatrixPosition(matrix);
        assert.ok(isGrassy(position.x, position.z));
        assert.ok(position.y >= heightAt(position.x, position.z));
      }
    }
    assert.equal(scene.getObjectsByProperty('name', 'scriptedTree').length, TREES.length);
    const trees = scene.getObjectsByProperty('name', 'scriptedTree');
    assert.deepEqual(new Set(trees.map(tree => tree.userData.species)), new Set(['pine', 'broadleaf']));
    for (const tree of trees) {
      const model = tree.userData.species === 'pine' ? details.pine : details.tree;
      assert.ok(tree.children.every(mesh => mesh.isInstancedMesh));
      assert.equal(tree.children.reduce((sum, mesh) => sum + mesh.count, 0), model.length);
    }
    const broadleaf = trees.find(tree => tree.userData.species === 'broadleaf');
    const pine = trees.find(tree => tree.userData.species === 'pine');
    const counts = tree => tree.children.map(mesh => mesh.count);
    const broadSummer = counts(broadleaf), pineSummer = counts(pine);
    const flower = scene.getObjectByName('scriptedFlower').parent;
    const summerBloom = flower.scale.x;
    nature.setSeason(new Date(2027, 9, 15));
    assert.ok(counts(broadleaf).reduce((a, b) => a + b) < broadSummer.reduce((a, b) => a + b));
    assert.deepEqual(counts(pine), pineSummer);
    assert.ok(scene.getObjectByName('fallenLeaves').count > 0);
    assert.equal(scene.getObjectByName('fallingLeaves').visible, true);
    nature.update(2, { x: 0, z: 0 });
    const falling = scene.getObjectByName('fallingLeaves').geometry.attributes.position;
    assert.ok(falling.array.some(value => value !== 0));
    const autumnLeaf = broadleaf.children.find(mesh => mesh.material.color.r > mesh.material.color.g);
    assert.ok(autumnLeaf, 'autumn foliage includes red and orange leaves');
    const winter = nature.setSeason(new Date(2027, 0, 1));
    nature.update(3, { x: 0, z: 0 });
    assert.equal(winter.snow, 1);
    assert.ok(grass.every(mesh => !mesh.visible));
    assert.ok(scene.getObjectsByProperty('name', 'winterSteam').every(puff => puff.visible));
    assert.ok(flower.scale.x < summerBloom);
    assert.deepEqual(counts(pine), pineSummer);
    nature.setSeason(new Date(2027, 4, 1));
    assert.ok(flower.scale.x > 0.9);
    assert.ok(grass.every(mesh => mesh.visible));
    nature.setSeason(new Date(2027, 6, 1));
    assert.ok(scene.getObjectsByProperty('name', 'scriptedShrub').length > 10);
    assert.equal(scene.getObjectsByProperty('name', 'scriptedFlower').length, HABITATS.length * FLOWER_OFFSETS.length + 2);
    const ripples = scene.getObjectByName('scriptedWater');
    nature.update(0, { x: 0, z: 0 });
    const before = ripples.children[0].scale.x;
    nature.update(1, { x: 0, z: 0 });
    assert.notEqual(ripples.children[0].scale.x, before);
    nature.update(1, { x: 0, z: 0 }, true);
    assert.equal(ripples.children[0].scale.x, details.water[0][5]);

    const avatar = buildAvatar({}, null, details.avatar);
    const trim = avatar.getObjectByName('scriptedAvatarDetail');
    assert.ok(trim);
    assert.equal(trim.parent.parent.name, 'waist');
    animateAvatar(avatar, 2, { moving: true, speed: 8 });
    assert.ok(avatar.getObjectByName('armL'));

    const wheel = new THREE.Group(), carousel = new THREE.Group();
    const palette = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()];
    const wheelTrim = addModelParts(wheel, details.wheel, palette, 'scriptedWheel');
    const carouselTrim = addModelParts(carousel, details.carousel, palette, 'scriptedCarousel');
    wheel.rotation.z = Math.PI / 2; carousel.rotation.y = Math.PI / 2;
    wheel.updateMatrixWorld(true); carousel.updateMatrixWorld(true);
    assert.ok(Math.abs(wheelTrim.children[2].getWorldPosition(new THREE.Vector3()).y - 9.25) < 0.01);
    assert.ok(Math.abs(carouselTrim.children[1].getWorldPosition(new THREE.Vector3()).z + 5.4) < 0.01);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('Megasaurus outriggers and stays are grounded, connected and stationary', async () => {
  const [wasm, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const runtime = await createRuntime({ wasmBinary: wasm });
  const details = buildParkDetails(runtime, script);
  const perimeter = RIDE_PERIMETERS.find(p => p.ride === 'wheel');

  for (const parts of [details.wheelSupports, undefined]) {
    const mount = new THREE.Group(), wheel = new THREE.Group();
    mount.position.set(MEGASAURUS.x, MEGASAURUS.height, MEGASAURUS.z);
    mount.rotation.y = MEGASAURUS.yaw;
    mount.add(wheel);
    const supports = createMegasaurusSupports(mount, parts);
    const beams = supports.getObjectsByProperty('name', 'megasaurusOutrigger');
    const stays = supports.getObjectsByProperty('name', 'megasaurusStay');
    const pads = supports.getObjectsByProperty('name', 'megasaurusAnchor');
    assert.equal(beams.length, 4);
    assert.equal(stays.length, 2);
    assert.equal(pads.length, 6);
    assert.equal(new Set(beams.map(mesh => `${Math.sign(mesh.userData.start[0])},${Math.sign(mesh.userData.start[2])}`)).size, 4);
    assert.deepEqual(new Set(stays.map(mesh => Math.sign(mesh.userData.start[2]))), new Set([-1, 1]));

    for (const mesh of [...beams, ...stays]) {
      const start = new THREE.Vector3().fromArray(mesh.userData.start);
      const end = new THREE.Vector3().fromArray(mesh.userData.end);
      const halfAxis = new THREE.Vector3(0, mesh.geometry.parameters.height / 2, 0).applyQuaternion(mesh.quaternion);
      assert.ok(mesh.position.clone().sub(halfAxis).distanceTo(start) < 0.00001);
      assert.ok(mesh.position.clone().add(halfAxis).distanceTo(end) < 0.00001);
      assert.ok(Math.abs(end.x) < 0.001);
      const legZ = Math.sign(end.z) * (2 + (end.y - MEGASAURUS.height) * Math.tan(0.15));
      assert.ok(Math.abs(end.z - legZ) < 0.01);
      assert.ok(pads.some(pad => Math.hypot(pad.position.x - start.x, pad.position.z - start.z) < 0.001 &&
        Math.abs(pad.position.y + pad.geometry.parameters.height / 2 - start.y) < 0.00001));
      const radius = mesh.geometry.parameters.radiusTop;
      for (let step = 0; step <= 100; step++) {
        const point = start.clone().lerp(end, step / 100);
        for (let sample = 0; sample < 360; sample++) {
          const angle = sample * Math.PI / 180;
          const cabinBox = new THREE.Box3(
            new THREE.Vector3(10 * Math.cos(angle) - 1.9, MEGASAURUS.height + 10 * Math.sin(angle) - 1.35, MEGASAURUS.cabinOffset - 1.15),
            new THREE.Vector3(10 * Math.cos(angle) + 1.9, MEGASAURUS.height + 10 * Math.sin(angle) + 1.35, MEGASAURUS.cabinOffset + 1.15)
          );
          assert.ok(cabinBox.distanceToPoint(point) > radius, 'support intersects a cabin envelope');
        }
      }
    }

    mount.updateMatrixWorld(true);
    const scenery = new THREE.Scene();
    createMegasaurusTheme(scenery, details);
    scenery.updateMatrixWorld(true);
    const sceneryBounds = [];
    scenery.traverse(object => { if (object.isMesh) sceneryBounds.push(new THREE.Box3().setFromObject(object)); });
    for (const pad of pads) {
      const bounds = new THREE.Box3().setFromObject(pad);
      assert.ok(Math.abs(bounds.min.y) < 0.00001);
      assert.ok(bounds.min.x > perimeter.x - perimeter.halfWidth && bounds.max.x < perimeter.x + perimeter.halfWidth);
      assert.ok(bounds.min.z > perimeter.z - perimeter.halfDepth && bounds.max.z < perimeter.z + perimeter.halfDepth);
      assert.ok(sceneryBounds.every(box => !box.intersectsBox(bounds)), 'anchor overlaps dinosaur scenery');
    }
    const before = supports.matrixWorld.clone();
    wheel.rotation.z = Math.PI / 3;
    mount.updateMatrixWorld(true);
    assert.ok(supports.matrixWorld.equals(before));
    assert.equal(supports.parent, mount);
  }
});

test('sun, moon phases and night amount follow the clock and calendar', async () => {
  const { moonPhase, moonPhaseName, bodyDirection, nightAmount } = await import('../public/sky.js');
  assert.ok(bodyDirection(720).y > 0.9);
  assert.ok(bodyDirection(0).y < -0.9);
  assert.ok(Math.abs(bodyDirection(360).y) < 0.01);
  assert.equal(nightAmount(0), 1);
  assert.equal(nightAmount(720), 0);
  assert.ok(nightAmount(1170) > 0 && nightAmount(1170) < 1);
  const newMoon = Date.UTC(2000, 0, 6, 18, 14);
  assert.ok(moonPhase(newMoon) < 0.001);
  assert.equal(moonPhaseName(moonPhase(newMoon + 14.77 * 86400000)), 'Full moon');
  assert.equal(moonPhaseName(moonPhase(newMoon + 7.4 * 86400000)), 'First quarter');
  assert.equal(moonPhaseName(moonPhase(newMoon + 22.1 * 86400000)), 'Last quarter');
  // A full moon rises as the sun sets, so it is high at midnight.
  assert.ok(bodyDirection(0, 0.5).y > 0.9);
});

test('sun and moon shadow frustums cover the park from ground to ride height', async () => {
  const { bodyDirection, shadowLightPosition } = await import('../public/sky.js');
  const light = new THREE.DirectionalLight();
  Object.assign(light.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 1, far: 450 });
  light.shadow.camera.updateProjectionMatrix();
  for (const [clock, phase] of [[360, 0], [720, 0], [1080, 0], [0, 0.5], [0, 0]]) {
    light.position.copy(shadowLightPosition(bodyDirection(clock, phase)));
    light.updateMatrixWorld(true);
    light.target.updateMatrixWorld(true);
    light.shadow.updateMatrices(light);
    const camera = light.shadow.camera;
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    );
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
      for (const y of [0, 30]) {
        assert.ok(frustum.containsPoint(new THREE.Vector3(80 * Math.cos(angle), y, 80 * Math.sin(angle))), `shadow coverage at ${clock}, phase ${phase}`);
      }
    }
  }
});
