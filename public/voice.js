export function voiceShape(level, low, high) {
  const open = Math.min(1, Math.max(0, (level - 0.015) * 7));
  if (open < 0.03) return null;
  const round = low > high * 1.5;
  return { width: round ? 0.6 : 1.12, open: open * (round ? 0.7 : 0.55), jaw: open * (round ? 0.6 : 0.5) };
}

function analyzerShape(analyser) {
  const wave = new Float32Array(analyser.fftSize);
  const spectrum = new Uint8Array(analyser.frequencyBinCount);
  analyser.getFloatTimeDomainData(wave); analyser.getByteFrequencyData(spectrum);
  const rms = Math.sqrt(wave.reduce((sum, value) => sum + value * value, 0) / wave.length);
  const bin = analyser.context.sampleRate / analyser.fftSize;
  const average = (from, to) => {
    let sum = 0, count = 0;
    for (let i = Math.max(1, Math.floor(from / bin)); i < Math.min(spectrum.length, Math.ceil(to / bin)); i++) { sum += spectrum[i]; count++; }
    return count ? sum / count : 0;
  };
  return voiceShape(rms, average(200, 800), average(1200, 3000));
}

export function createVoice(ws, onStatus) {
  let context = null, stream = null, capture = null, localAnalyser = null, enabled = false, generation = 0;
  const peers = new Map();
  const status = text => onStatus(text, enabled, !!stream);
  async function enable() {
    if (enabled) return;
    if (ws.readyState !== WebSocket.OPEN) throw new Error('Not connected to the park.');
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) throw new Error('Audio is not supported by this browser.');
    const request = generation, opened = new AudioContext();
    context = opened;
    try { await opened.resume(); } catch (error) { await opened.close(); if (context === opened) context = null; throw error; }
    if (request !== generation || ws.readyState !== WebSocket.OPEN) {
      if (opened.state !== 'closed') await opened.close();
      if (context === opened) context = null;
      throw new Error('Voice connection closed.');
    }
    enabled = true; ws.send(JSON.stringify({ t: 'voice', enabled: true })); status('Voice listening on. Microphone off.');
  }
  async function startMic() {
    if (!enabled) throw new Error('Enable voice listening first.');
    if (stream) return;
    if (!navigator.mediaDevices?.getUserMedia || !context.audioWorklet) throw new Error('Microphone audio requires a secure connection and a supported browser.');
    const request = generation;
    const acquired = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
    try {
      if (!enabled || request !== generation) { acquired.getTracks().forEach(track => track.stop()); return; }
      await context.audioWorklet.addModule('/voice-capture.js');
      if (!enabled || request !== generation) { acquired.getTracks().forEach(track => track.stop()); return; }
      const source = context.createMediaStreamSource(acquired);
      localAnalyser = context.createAnalyser(); localAnalyser.fftSize = 1024;
      capture = new AudioWorkletNode(context, 'voice-capture');
      source.connect(localAnalyser); source.connect(capture); capture.connect(context.destination);
      capture.port.onmessage = event => {
        if (enabled && stream && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 64000) ws.send(event.data);
      };
      stream = acquired;
      acquired.getAudioTracks()[0].addEventListener('ended', stopMic, { once: true });
      status('Voice listening on. Microphone transmitting to players with voice enabled.');
    } catch (error) {
      acquired.getTracks().forEach(track => track.stop());
      if (request === generation) stopMic();
      throw error;
    }
  }
  function stopMic() {
    generation++;
    if (capture) { capture.port.onmessage = null; capture.disconnect(); capture = null; }
    if (localAnalyser) { localAnalyser.disconnect(); localAnalyser = null; }
    if (stream) { const old = stream; stream = null; old.getTracks().forEach(track => track.stop()); }
    if (enabled) status('Voice listening on. Microphone off.');
  }
  function disable() {
    stopMic();
    if (enabled && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'voice', enabled: false }));
    enabled = false;
    for (const peer of peers.values()) peer.analyser.disconnect();
    peers.clear();
    if (context) { context.close(); context = null; }
    status('Voice off.');
  }
  function receive(data) {
    if (!enabled || data.byteLength !== 3204) return;
    const id = new DataView(data).getUint32(0, true);
    let peer = peers.get(id);
    if (!peer) {
      const analyser = context.createAnalyser(); analyser.fftSize = 1024; analyser.connect(context.destination);
      peer = { analyser, next: 0, last: 0 }; peers.set(id, peer);
    }
    const samples = new Int16Array(data, 4), buffer = context.createBuffer(1, samples.length, 16000), channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768;
    const source = context.createBufferSource(); source.buffer = buffer; source.connect(peer.analyser);
    const now = context.currentTime;
    if (peer.next < now || peer.next > now + 0.3) peer.next = now + 0.04;
    source.start(peer.next); peer.next += buffer.duration; peer.last = performance.now();
    source.onended = () => source.disconnect();
  }
  function remove(id) { const peer = peers.get(id); if (peer) { peer.analyser.disconnect(); peers.delete(id); } }
  return {
    enable, startMic, stopMic, disable, receive, remove,
    localShape: () => localAnalyser ? analyzerShape(localAnalyser) : null,
    remoteShape: id => { const peer = peers.get(id); return peer && performance.now() - peer.last < 400 ? analyzerShape(peer.analyser) : null; }
  };
}
