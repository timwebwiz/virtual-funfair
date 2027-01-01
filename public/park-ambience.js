// Synthesized park-wide soundscape: no audio files, just the Web Audio API.
export function createParkAmbience(context, random = Math.random) {
  let master = null, loops = [], wind, windFilter, leaves, hum, next = null;

  const between = (low, high) => low + random() * (high - low);

  const noiseBuffer = (seconds, brown = false) => {
    const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
    const samples = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < samples.length; i++) {
      const white = random() * 2 - 1;
      last = brown ? (last + 0.02 * white) / 1.02 : white;
      samples[i] = brown ? last * 3.5 : white;
    }
    return buffer;
  };

  const chain = (source, filterType, frequency, volume) => {
    const filter = context.createBiquadFilter(), gain = context.createGain();
    filter.type = filterType;
    filter.frequency.value = frequency;
    gain.gain.value = volume;
    source.connect(filter); filter.connect(gain); gain.connect(master);
    return { filter, gain };
  };

  const loop = (buffer, filterType, frequency, volume) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const nodes = chain(source, filterType, frequency, volume);
    source.start();
    loops.push(source);
    return nodes;
  };

  // A short enveloped voice: an oscillator sweep, or a noise burst when type is 'noise'.
  const voice = ({ type = 'sine', from, to = from, start, duration, volume, filter = 'lowpass', cutoff = 9000 }) => {
    let source;
    if (type === 'noise') {
      source = context.createBufferSource();
      source.buffer = noiseBuffer(duration);
    } else {
      source = context.createOscillator();
      source.type = type;
      source.frequency.setValueAtTime(from, start);
      source.frequency.exponentialRampToValueAtTime(to, start + duration);
    }
    const { gain } = chain(source, filter, cutoff, 0.0001);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + duration * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.start(start);
    source.stop(start + duration + 0.02);
  };

  const cues = {
    birds(start) {
      const pitch = between(2400, 3900), notes = 2 + Math.floor(random() * 4);
      for (let i = 0; i < notes; i++) {
        voice({ from: pitch * between(0.9, 1.1), to: pitch * between(1.15, 1.5), start: start + i * 0.13, duration: 0.09, volume: 0.022 });
      }
      return between(0.6, 2.8);
    },
    crickets(start) {
      const pitch = between(4200, 4900);
      for (let chirp = 0; chirp < 3; chirp++) {
        for (let pulse = 0; pulse < 4; pulse++) {
          voice({ from: pitch, start: start + chirp * 0.34 + pulse * 0.035, duration: 0.028, volume: 0.012 });
        }
      }
      return between(0.8, 1.4);
    },
    laughter(start) {
      const pitch = between(260, 520), syllables = 4 + Math.floor(random() * 4);
      for (let i = 0; i < syllables; i++) {
        voice({ type: 'sawtooth', from: pitch * (1.15 - i * 0.04), to: pitch * (0.9 - i * 0.04), start: start + i * 0.17, duration: 0.12, volume: 0.012, filter: 'bandpass', cutoff: 950 });
      }
      return between(6, 15);
    },
    clatter(start) {
      for (let i = 0; i < 7; i++) {
        voice({ type: 'noise', start: start + i * 0.14 + (i % 2) * 0.03, duration: 0.05, volume: 0.02 * (1 - i * 0.1), filter: 'bandpass', cutoff: between(900, 1700) });
      }
      return between(3, 7);
    },
    gust(start, rain) {
      const peak = start + 2.2, end = start + 6;
      for (const [param, calm, strong] of [
        [wind.gain.gain, 0.03, rain ? 0.17 : 0.11],
        [windFilter.frequency, 320, 900],
        [leaves.gain.gain, 0.006, 0.022]
      ]) {
        param.cancelScheduledValues(start);
        param.setValueAtTime(calm, start);
        param.linearRampToValueAtTime(strong, peak);
        param.linearRampToValueAtTime(calm, end);
      }
      return between(9, 18);
    }
  };

  const stop = () => {
    for (const source of loops) source.stop();
    loops = [];
    master?.disconnect();
    master = null;
  };

  const start = () => {
    master = context.createGain();
    master.gain.value = 1;
    master.connect(context.destination);
    const windNodes = loop(noiseBuffer(4, true), 'lowpass', 320, 0.03);
    wind = windNodes; windFilter = windNodes.filter;
    leaves = loop(noiseBuffer(3), 'highpass', 2600, 0.006);
    hum = loop(noiseBuffer(3, true), 'lowpass', 140, 0.02);
    const now = context.currentTime;
    next = { birds: now + 0.2, crickets: now + 0.2, laughter: now + 2, clatter: now + 1, gust: now + 3 };
  };

  return {
    get enabled() { return !!master; },
    async setEnabled(value) {
      if (!value) { stop(); return false; }
      if (master) return true;
      if (!context) throw new Error('Park audio is not supported in this browser.');
      if (context.state !== 'running') await context.resume();
      if (context.state !== 'running') throw new Error('Park audio could not be started.');
      if (!master) start();
      return true;
    },
    // rides: [{ distance, running }] from the listener. Returns the cues started by this call.
    update({ clockMin, weather, rides = [] }) {
      if (!master || context.state !== 'running') return [];
      const now = context.currentTime, day = clockMin >= 360 && clockMin <= 1200;
      const nearby = Math.max(0, ...rides.map(({ distance, running }) => (running ? 1 : 0.35) * Math.max(0, 1 - distance / 45)));
      // A faint hum carries everywhere and swells beside operating rides.
      hum.gain.gain.value = 0.02 + 0.09 * nearby;
      const played = [];
      for (const name of Object.keys(next)) {
        if (name === (day ? 'crickets' : 'birds') || now < next[name]) continue;
        next[name] = now + cues[name](now + 0.03, weather === 'rain');
        played.push(name);
      }
      return played;
    }
  };
}
