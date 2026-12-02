import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';

test('voice relay requires opt-in, routes audio and poses, and stops after disabling', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'funfair-voice-'));
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0', DATA_DIR: dir }, stdio: ['ignore', 'pipe', 'pipe'] });
  const clients = [];
  t.after(async () => {
    clients.forEach(ws => ws.terminate());
    if (server.exitCode === null) { server.kill(); await once(server, 'exit'); }
    await rm(dir, { recursive: true, force: true });
  });
  const [output] = await once(server.stdout, 'data');
  const port = /localhost:(\d+)/.exec(String(output))?.[1];
  assert.ok(port);
  async function connect() {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`); clients.push(ws);
    await once(ws, 'open');
    const welcome = new Promise(resolve => {
      ws.on('message', (data, binary) => {
        if (!binary) { const msg = JSON.parse(data); if (msg.t === 'welcome') resolve(msg); }
      });
    });
    ws.send(JSON.stringify({ t: 'join', name: 'Voice test' }));
    return [ws, (await welcome).id];
  }
  const [speaker, id] = await connect(), [listener] = await connect(), [observer] = await connect();
  const packets = [], poses = [], observedPackets = [], observedPoses = [];
  listener.on('message', (data, binary) => { if (binary) packets.push(Buffer.from(data)); else { const m = JSON.parse(data); if (m.t === 'voicePose') poses.push(m); } });
  observer.on('message', (data, binary) => { if (binary) observedPackets.push(data); else { const m = JSON.parse(data); if (m.t === 'voicePose') observedPoses.push(m); } });
  const send = (ws, message) => ws.send(JSON.stringify(message));
  send(listener, { t: 'voice', enabled: true });
  send(speaker, { t: 'voice', enabled: true });
  await new Promise(resolve => setTimeout(resolve, 100));
  const audio = Buffer.alloc(3200, 7);
  speaker.send(audio);
  send(speaker, { t: 'voicePose', shape: { width: 0.6, open: 0.5, jaw: 0.4 } });
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(packets.length, 1);
  assert.equal(packets[0].readUInt32LE(0), id);
  assert.deepEqual(packets[0].subarray(4), audio);
  assert.equal(observedPackets.length, 0);
  assert.equal(poses[0].id, id);
  assert.equal(observedPoses[0].shape.width, 0.6);
  send(listener, { t: 'voice', enabled: false });
  await new Promise(resolve => setTimeout(resolve, 100));
  speaker.send(audio);
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(packets.length, 1);
  send(speaker, { t: 'voice', enabled: false });
  send(listener, { t: 'voice', enabled: true });
  await new Promise(resolve => setTimeout(resolve, 100));
  speaker.send(audio);
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(packets.length, 1);
});
