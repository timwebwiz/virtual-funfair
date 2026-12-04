import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RIDES, RIDE_APPROACHES } from '../public/activities.js';
import { createRideSigns } from '../public/ride-signage.js';
import { heightAt } from '../public/terrain.js';

test('every ride entrance has a themed sign with its name, fare and safety guidance', () => {
  const previousDocument = globalThis.document;
  const canvases = [];
  globalThis.document = {
    createElement() {
      const calls = [];
      const ctx = new Proxy({}, {
        get: (target, method) => target[method] ?? ((...args) => calls.push([method, ...args])),
        set: (target, property, value) => { target[property] = value; calls.push([property, value]); return true; }
      });
      const canvas = { getContext: () => ctx, calls };
      canvases.push(canvas);
      return canvas;
    }
  };
  try {
    const scene = new THREE.Scene();
    const signs = createRideSigns(scene);
    assert.equal(signs.length, Object.keys(RIDES).length);
    const motifShapes = [];
    Object.entries(RIDES).forEach(([key, ride], index) => {
      const sign = signs[index], calls = canvases[index].calls;
      assert.equal(scene.getObjectByName(`rideSafetySign:${key}`), sign);
      assert.equal(sign.position.y, heightAt(sign.position.x, sign.position.z));
      const approach = RIDE_APPROACHES.find(item => item.ride === key);
      assert.ok(sign.position.x - 1.6 > approach.x + approach.width / 2);
      const text = calls.filter(([method]) => method === 'fillText').map(([, value]) => value);
      assert.ok(text.includes(ride.label.toUpperCase()));
      assert.ok(text.includes(ride.theme));
      assert.ok(text.includes(`${ride.ticketCost} VIRTUAL TICKETS PER RIDE`));
      assert.ok(text.includes('Two operators check all restraints'));
      assert.ok(calls.some(([property, value]) => property === 'strokeStyle' && value === ride.themeColor));
      const motifCalls = calls.slice(calls.findIndex(([method]) => method === 'translate'), calls.findIndex(([method]) => method === 'restore'));
      assert.ok(motifCalls.some(([method]) => method === 'fill' || method === 'stroke'));
      motifShapes.push(motifCalls.map(([method]) => method).join(','));
    });
    assert.equal(new Set(motifShapes).size, signs.length);
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});
