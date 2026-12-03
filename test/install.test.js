import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('app manifest supplies correctly sized install icons', async () => {
  const manifest = JSON.parse(await readFile(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'standalone');
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(item => item.sizes === `${size}x${size}`);
    assert.ok(icon);
    const png = await readFile(new URL(`../public${icon.src}`, import.meta.url));
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
});

test('service worker uses network and displays an offline message only for navigations', async () => {
  const handlers = {};
  let offline = false;
  const networkResponse = new Response('online');
  runInNewContext(await readFile(new URL('../public/service-worker.js', import.meta.url), 'utf8'), {
    self: { addEventListener: (name, handler) => { handlers[name] = handler; } },
    fetch: async () => { if (offline) throw new Error('offline'); return networkResponse; },
    Response
  });
  let response;
  const event = { request: { mode: 'navigate' }, respondWith: value => { response = value; } };
  handlers.fetch(event);
  assert.equal(await response, networkResponse);
  offline = true;
  handlers.fetch(event);
  const fallback = await response;
  assert.equal(fallback.status, 503);
  assert.match(await fallback.text(), /internet connection is required/i);
  response = null;
  handlers.fetch({ ...event, request: { mode: 'cors' } });
  assert.equal(response, null);
});
