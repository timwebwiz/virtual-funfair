import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import createRuntime from '../public/angelscript-runtime.mjs';
import { buildParkDetails } from '../public/wildlife-models.js';
import { BUMBLEBEE, WEB_SLINGER, TEA_PARTY, elevatedBoardingHeight } from '../public/activities.js';
import { DECK_HEIGHT, elevatedMotion } from '../public/elevated-platform.js';
import { createBumblebee } from '../public/bumblebee.js';
import { createWebSlinger } from '../public/web-slinger.js';
import { createTeaParty } from '../public/tea-party.js';

test('scripted elevated rides have aligned surrounds, boarding and synchronized moving decks', async () => {
  const [wasmBinary, script] = await Promise.all([
    readFile(new URL('../public/angelscript-runtime.wasm', import.meta.url)),
    readFile(new URL('../public/park-details.as', import.meta.url), 'utf8')
  ]);
  const details = buildParkDetails(await createRuntime({ wasmBinary }), script);
  const cases = [
    ['bumblebee', BUMBLEBEE, createBumblebee, '#111111', ['#171717', '#f3d323'], '#4c9a38', '#f3d323'],
    ['webSlinger', WEB_SLINGER, createWebSlinger, '#c4c6c8', ['#6b1832', '#171717'], '#d6aa39', '#d6aa39'],
    ['teaParty', TEA_PARTY, createTeaParty, '#f5d6e8', ['#e4bfd3', '#b6dadd'], '#171717', '#4c9a38']
  ];
  for (const [name, spec, create, deckColor, panelColors, trimColor, railColor] of cases) {
    for (const source of [details, null]) {
      const scene = new THREE.Scene(), ride = create(scene, source);
      const panels = scene.getObjectsByProperty('name', `${name}SkirtPanel`);
      const steps = scene.getObjectsByProperty('name', `${name}BoardingTread`);
      const rails = scene.getObjectsByProperty('name', `${name}Handrail`);
      const deck = scene.getObjectByName(`${name}NonSlipDeck`);
      assert.equal(panels.length, 24);
      // Neighbouring panels meet edge to edge around the full circle.
      const starts = panels.map(panel => panel.geometry.parameters.thetaStart).sort((a, b) => a - b);
      starts.forEach((start, i) => assert.ok(Math.abs(start - (i - 12) * Math.PI / 12) < 1e-6));
      assert.equal(steps.length, 6);
      assert.equal(rails.length, 88);
      assert.equal(deck.material.color.getHexString(), new THREE.Color(deckColor).getHexString());
      assert.ok(deck.material.map);
      assert.deepEqual([...new Set(panels.map(panel => panel.material.color.getHexString()))].sort(),
        panelColors.map(color => new THREE.Color(color).getHexString()).sort());
      assert.equal(rails[0].material.color.getHexString(), new THREE.Color(railColor).getHexString());
      assert.ok(panels.every(panel => Math.abs(panel.position.y * 2 - DECK_HEIGHT) < 1e-6));
      assert.ok(steps.every(step => step.material.map));
      assert.equal(scene.getObjectsByProperty('name', `${name}BoardingHandrail`).length, 2);
      assert.equal(scene.getObjectsByProperty('name', `${name}BoardingPost`).length, 14);
      const surround = scene.getObjectByName(`${name}ElevatedSurround`);
      assert.equal(surround.children.find(child => child.geometry?.type === 'CylinderGeometry' && child !== panels[0] && child.material?.color?.getHexString() === new THREE.Color(trimColor).getHexString())?.material.color.getHexString(), new THREE.Color(trimColor).getHexString());
      if (name === 'teaParty') {
        assert.equal(scene.getObjectsByProperty('name', 'teaPartySkirtCupPattern').length, 24);
        assert.ok(scene.getObjectsByProperty('name', 'teaPartyDeckCupPattern').length > 20);
      }
      for (let i = 0; i < 6; i++) {
        assert.ok(Math.abs(elevatedBoardingHeight(spec.x, spec.z + spec.radius + (i + 0.5) * 0.6) - (DECK_HEIGHT - i * 0.1524)) < 1e-8);
      }
      const update = elapsed => name === 'teaParty' ? ride.update(elapsed, [0, 0, 0, 0]) : ride.update(elapsed, 1);
      update(0);
      scene.updateMatrixWorld(true);
      const deckTop = deck.localToWorld(new THREE.Vector3(0, deck.geometry.parameters.height / 2, 0));
      assert.ok(Math.abs(deckTop.y - DECK_HEIGHT) < 1e-6);
      for (let i = 0; i <= 100; i++) {
        update(i * spec.cycleSeconds / 100);
        scene.updateMatrixWorld(true);
        const vertices = deck.geometry.attributes.position;
        for (let j = 0; j < vertices.count; j++) {
          const point = deck.localToWorld(new THREE.Vector3().fromBufferAttribute(vertices, j));
          assert.ok(point.y > -0.001, `${name} deck intersects ground at sample ${i}`);
        }
      }
      update(spec.cycleSeconds / 2);
      assert.ok(ride.tilt.position.y > DECK_HEIGHT + 1);
      // The apron's upper edge stays on the raised, tilted deck rim.
      scene.updateMatrixWorld(true);
      const apron = scene.getObjectByName(`${name}SkirtApron`).geometry.attributes.position;
      for (let i = 2; i < apron.count; i += 3) {
        const rim = ride.tilt.worldToLocal(scene.getObjectByName(`${name}SkirtApron`).localToWorld(new THREE.Vector3().fromBufferAttribute(apron, i)));
        assert.ok(Math.abs(Math.hypot(rim.x, rim.z) - (spec.radius - 0.02)) < 1e-4 && Math.abs(rim.y + 0.01) < 1e-4);
        assert.ok(Math.abs(apron.getY(i - 2) - DECK_HEIGHT) < 1e-6);
      }
      assert.ok(ride.seats.every(seat => seat.getWorldPosition(new THREE.Vector3()).y > DECK_HEIGHT));
      update(spec.cycleSeconds);
      assert.ok(Math.abs(ride.tilt.position.y - DECK_HEIGHT) < 1e-6);
    }
  }
  for (let i = 0; i <= 100; i++) {
    const scripted = elevatedMotion(i / 100, 1, details.elevatedMotion);
    const fallback = elevatedMotion(i / 100, 1);
    for (const key of ['lift', 'pitch', 'roll', 'yaw']) assert.ok(Math.abs(scripted[key] - fallback[key]) < 0.0001);
  }
  assert.equal(elevatedBoardingHeight(BUMBLEBEE.x + 2, BUMBLEBEE.z + BUMBLEBEE.radius + 1), 0);
});
