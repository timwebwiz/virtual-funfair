import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildParkDetails } from '../public/wildlife-models.js';
import { RIDES } from '../public/activities.js';
import { createParkLights } from '../public/ride-lights.js';

test('every ride and attraction, including future rides, gets multicolour chasing lights', async () => {
  const [wasmBinary, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const { parkLights } = buildParkDetails(await createRuntime({ wasmBinary }), script);
  const rides = { ...RIDES, futureRide: { x: 5, z: 5 } };
  const mounts = Object.fromEntries(['wheel', 'carousel', 'bumblebee', 'webSlinger', 'teaParty']
    .map(name => [name, { 0: new THREE.Group(), 1: new THREE.Group() }]));

  for (const layouts of [parkLights, undefined]) {
    const scene = new THREE.Scene();
    const lights = createParkLights(scene, mounts, layouts, rides);
    const sites = new Set(lights.strings.map(string => string.site));
    for (const name of [...Object.keys(rides), 'entrance', 'stage', 'game', 'sport']) assert.ok(sites.has(name), name);
    assert.ok([...sites].some(name => name.startsWith('foodTent:')));
    assert.ok(mounts.wheel[1].getObjectByName('wheelChaseBulbs'), 'wheel lights turn with the wheel');
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3();
    for (const [name, reach] of [['wheel', 10], ['carousel', 10.7]]) {
      const bulbs = mounts[name][1].getObjectByName(`${name}ChaseBulbs`);
      for (let i = 0; i < bulbs.count; i++) {
        bulbs.getMatrixAt(i, matrix);
        position.setFromMatrixPosition(matrix);
        assert.ok(Math.hypot(position.x, name === 'wheel' ? position.y : position.z) <= reach, `${name} bulbs stay on the ride`);
      }
    }

    const snapshot = () => lights.strings.map(({ bulbs }) => [...bulbs.instanceColor.array]);
    const hues = new Set();
    const color = new THREE.Color();
    for (let i = 0; i < lights.strings[0].bulbs.count; i++) {
      lights.strings[0].bulbs.getColorAt(i, color);
      hues.add(Math.round(color.getHSL({}).h * 20));
    }
    assert.ok(hues.size >= 5, 'multicoloured');
    const start = snapshot();
    lights.update(0.4);
    assert.notDeepEqual(snapshot(), start, 'lights chase');
    lights.update(3, true);
    const still = snapshot();
    lights.update(11, true);
    assert.deepEqual(snapshot(), still, 'reduced motion holds the lights steady');
  }
});
