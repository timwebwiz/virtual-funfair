import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import createRuntime from '../public/angelscript-runtime.mjs';
import { createShopModels, setShopModels } from '../public/shop-models.js';
import { buildAvatar } from '../public/avatar.js';
import { SHOP_ITEMS } from '../public/shop-catalog.js';
import { createAccounts } from '../accounts.js';
import { World } from '../npc.js';
import { Box3, Vector3 } from 'three';

const origin = 'http://localhost:3000';

test('AngelScript tailors the shirt to each avatar and models every item', async () => {
  const runtime = await createRuntime({ wasmBinary: fs.readFileSync(new URL('../public/angelscript-runtime.wasm', import.meta.url)) });
  const models = createShopModels(runtime, fs.readFileSync(new URL('../public/shop-models.as', import.meta.url), 'utf8'));
  setShopModels(models);
  const dressed = buildAvatar({ souvenirShirt: 'black', shoulders: 1.1 });
  assert.ok(dressed.getObjectByName('souvenirShirt'));
  assert.equal(dressed.getObjectsByProperty('name', 'souvenirShirtSleeve').length, 2);
  assert.equal(buildAvatar({}).getObjectByName('souvenirShirt'), undefined);
  const small = models.fitShirt({ shoulders: 0.85, hips: 0.85, build: 0.8, height: 130 });
  const large = models.fitShirt({ shoulders: 1.15, hips: 1.15, build: 1.3, height: 210 });
  assert.equal(small.size, 'XS');
  assert.equal(large.size, 'XL');
  assert.ok(large.chest > small.chest && large.length > small.length);
  for (const [shoulders, fit] of [[0.85, small], [1.15, large]]) {
    const chest = fit.torso.reduce((best, ring) => Math.abs(ring.y - 1.2) < Math.abs(best.y - 1.2) ? ring : best);
    assert.ok(chest.width > 0.22 * shoulders && chest.width < 0.22 * shoulders + 0.03, 'shirt clears the torso closely');
  }
  for (const item of SHOP_ITEMS.filter(entry => entry.model)) assert.ok(models.item(item.model).length > 4, item.id);
});

test('ride operators and all vendors wear the AngelScript staff uniform', async () => {
  const runtime = await createRuntime({ wasmBinary: fs.readFileSync(new URL('../public/angelscript-runtime.wasm', import.meta.url)) });
  setShopModels(createShopModels(runtime, fs.readFileSync(new URL('../public/shop-models.as', import.meta.url), 'utf8')));
  const staff = new World(new Map(), () => {}).roster().filter(npc => npc.role === 'operator' || npc.role === 'vendor');
  assert.equal(staff.filter(npc => npc.role === 'vendor').length, 6); // two games, three food tents, souvenirs
  for (const { look } of staff) {
    const person = buildAvatar(look);
    const count = name => person.getObjectsByProperty('name', name).length;
    for (const name of ['staffShirt', 'staffShirtLogo', 'staffShirtLettering', 'staffCap', 'staffCapSlogan', 'staffBelt', 'staffBoot']) {
      assert.ok(count(name), name);
    }
    person.updateMatrixWorld(true);
    const centre = name => new Box3().setFromObject(person.getObjectByName(name)).getCenter(new Vector3());
    assert.ok(centre('staffShirtLogo').z > 0.15, 'logo is on the front');
    assert.ok(centre('staffShirtLettering').z < -0.15, '"Staff" is on the back');
    assert.ok(centre('staffCapSlogan').z > 0.15, 'slogan is on the front of the cap');
    assert.ok(Math.abs(new Box3().setFromObject(person).min.y) < 0.02, 'boots stand on the ground');
  }
});

test('vendor purchases need sign-in, charge the set token price and record ownership', async t => {
  const dir = `./test/.shop-data-${process.pid}`;
  const accounts = createAccounts({ dataDir: dir, publicOrigin: origin });
  const server = http.createServer((req, res) => accounts.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => server.close(resolve)); accounts.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const api = async (route, body, cookie) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${route}`, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { origin, 'content-type': 'application/json', ...(cookie && { cookie }) }
    });
    return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
  };
  const email = 'shopper@example.com';
  const { cookie } = await api('/api/register', { email, password: 'long password' });
  const buy = item => api('/api/shop/purchase', { email, item }, cookie);
  assert.equal((await api('/api/shop/purchase', { email, item: 'lemonade' })).status, 401);
  assert.equal((await buy('diamond')).status, 400);

  let balance = (await api('/api/me', null, cookie)).data.balance;
  for (const [item, price] of [['lemonade', 1], ['snack', 2], ['treat', 2], ['poster', 2], ['poster', 2], ['shirt-gold', 5]]) {
    const result = await buy(item);
    assert.equal(result.status, 200);
    assert.equal(result.data.balance, balance -= price, item);
  }
  assert.equal((await buy('shirt-gold')).status, 400);
  const account = (await api('/api/me', null, cookie)).data;
  assert.equal(account.balance, balance, 'a rejected repeat purchase is not charged');
  assert.deepEqual(account.souvenirs, { poster: 2, 'shirt-gold': 1 });
  assert.deepEqual(account.rewards, { welcome: 1, attractions: 0, creative: 0 });
  const userId = accounts.userIdFromRequest({ headers: { cookie } });
  assert.equal(accounts.ownsSouvenir(userId, 'shirt-gold'), true);
  assert.equal(accounts.ownsSouvenir(userId, 'shirt-black'), false);
});
