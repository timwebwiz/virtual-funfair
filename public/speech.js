// Text is the only dialogue source; these are English spelling approximations, not audio phonemes.
const SHAPES = {
  closed: { width: 1, open: 0, jaw: 0 },
  round: { width: 0.55, open: 0.55, jaw: 0.48 },
  wide: { width: 1.2, open: 0.3, jaw: 0.28 },
  open: { width: 1, open: 0.85, jaw: 0.85 },
  teeth: { width: 0.95, open: 0.18, jaw: 0.16 }
};

export function createSpeech(text, start, maxDuration = Infinity) {
  const tokens = String(text).toLowerCase().match(/oo|oh|ou|ow|ee|ea|ey|ch|sh|th|[a-z]|\p{L}|[^\p{L}\p{N}]+|\p{N}/gu) || [];
  const frames = tokens.map(token => {
    let shape = 'teeth', duration = 0.12;
    if (/^[\s\p{P}\p{S}]+$/u.test(token)) { shape = 'closed'; duration = /[.!?,;:]/.test(token) ? 0.2 : 0.08; }
    else if (/^(m|b|p)$/.test(token)) shape = 'closed';
    else if (/^(oo|oh|ou|ow|o|u|w|q)$/.test(token)) { shape = 'round'; duration = 0.18; }
    else if (/^(ee|ea|ey|e|i|y)$/.test(token)) { shape = 'wide'; duration = 0.16; }
    else if (/^(a)$/.test(token)) { shape = 'open'; duration = 0.18; }
    return { ...SHAPES[shape], duration };
  });
  const rawDuration = frames.reduce((sum, frame) => sum + frame.duration, 0);
  const scale = rawDuration > maxDuration ? Math.max(0, maxDuration) / rawDuration : 1;
  return { start, frames, scale, duration: rawDuration * scale };
}

export function speechAt(speech, now) {
  if (!speech || !speech.frames.length || !speech.scale) return null;
  const elapsed = (now - speech.start) / 1000;
  if (elapsed < 0 || elapsed >= speech.duration) return null;
  let time = elapsed / speech.scale;
  for (let i = 0; i < speech.frames.length; i++) {
    const frame = speech.frames[i];
    if (time < frame.duration) {
      const blend = Math.min(1, time / (frame.duration * 0.3));
      const previous = speech.frames[i - 1] || SHAPES.closed;
      const end = i === speech.frames.length - 1 ? Math.min(1, (frame.duration - time) / (frame.duration * 0.3)) : 1;
      return Object.fromEntries(['width', 'open', 'jaw'].map(key => [key, (previous[key] + (frame[key] - previous[key]) * blend) * end + SHAPES.closed[key] * (1 - end)]));
    }
    time -= frame.duration;
  }
  return null;
}
