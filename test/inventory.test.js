import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import createRuntime from '../public/angelscript-runtime.mjs';
import { createInventoryModel, inventoryEntries } from '../public/inventory.js';

const read = file => fs.readFileSync(new URL(`../public/${file}`, import.meta.url));

test('AngelScript categorises, filters and sorts the inventory', async () => {
  const runtime = await createRuntime({ wasmBinary: read('angelscript-runtime.wasm') });
  const query = createInventoryModel(runtime, read('inventory.as').toString());
  const entries = inventoryEntries({
    wallets: { armband: { tokens: 10, tickets: 0 }, account: { tokens: 0, tickets: 5 } },
    passes: { full: 1, area: 0, active: [{ kind: 'area', area: 'midway', expiresAt: 500 }] },
    souvenirs: { lemonade: 2, poster: 1, 'shirt-gold': 1, unknown: 3 },
    rewards: { welcome: 1, creative: 2 }
  }, { explorer: true, now: 1000 });
  const names = options => query(entries, options).map(entry => entry.name);
  assert.equal(entries.length, 8, 'empty, expired, unknown and food holdings are left out');
  assert.deepEqual(names(), ['Account tickets', 'Armband tokens', 'Full-day pass',
    'Funfair Flamingo poster', 'Gold park logo shirt', 'Explorer trophy', 'Daily creative reward', 'Welcome gift']);
  assert.deepEqual(names({ sort: 1 }).slice(0, 3), ['Explorer trophy', 'Full-day pass', 'Gold park logo shirt']);
  assert.deepEqual(names({ category: 2, sort: 3 }), ['Funfair Flamingo poster', 'Gold park logo shirt']);
  assert.deepEqual(names({ rarity: 2, usage: 1 }), ['Gold park logo shirt']);
  assert.deepEqual(names({ category: 3, rarity: 0 }), []);
  assert.deepEqual(query([], {}), []);
  assert.deepEqual(inventoryEntries(null).map(entry => entry.type), ['pass-full', 'pass-area']);
});
