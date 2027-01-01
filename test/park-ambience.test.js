import test from 'node:test';
import assert from 'node:assert/strict';
import { createParkAmbience } from '../public/park-ambience.js';

test('ambience plays birds by day, crickets by night and shared park sounds, until turned off', async () => {
  const sources = [];
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param() });
  const source = () => {
    const made = { ...node(), stops: 0, start() {}, stop() { this.stops++; } };
    sources.push(made);
    return made;
  };
  const context = {
    state: 'running', currentTime: 0, sampleRate: 100, destination: {},
    createGain: node, createBiquadFilter: node, createOscillator: source, createBufferSource: source,
    createBuffer: (_, length) => { const data = new Float32Array(length); return { getChannelData: () => data }; }
  };
  const ambience = createParkAmbience(context);
  assert.deepEqual(ambience.update({ clockMin: 720 }), []);
  assert.equal(await ambience.setEnabled(true), true);

  const listen = clockMin => {
    const heard = new Set();
    for (const end = context.currentTime + 60; context.currentTime < end; context.currentTime += 0.25) {
      ambience.update({ clockMin, weather: 'clear', rides: [{ distance: 200, running: false }] }).forEach(cue => heard.add(cue));
    }
    return [...heard].sort();
  };
  assert.deepEqual(listen(720), ['birds', 'clatter', 'gust', 'laughter']);
  assert.deepEqual(listen(1320), ['clatter', 'crickets', 'gust', 'laughter']);

  const continuous = sources.filter(made => made.loop);
  assert.equal(continuous.length, 3, 'wind, leaves and ride hum');
  assert.equal(await ambience.setEnabled(false), false);
  assert.ok(continuous.every(made => made.stops === 1));
  assert.deepEqual(ambience.update({ clockMin: 720 }), []);
});
