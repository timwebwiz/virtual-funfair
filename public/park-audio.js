import { PARK_BRAND } from './park-brand.js';

const THEME_NOTES = [392, 494, 587, 784, 659, 587, 494, 392];
const WELCOME_NOTES = [392, 494, 587, 784];

export function createParkAudio(context) {
  let musicEnabled = false;
  let effectsEnabled = false;
  let announcementsEnabled = false;
  let musicTimer = null;
  let noteIndex = 0;
  const dinosaurVoices = new Set();

  const playNote = (frequency, start, duration = 0.32, volume = 0.018) => {
    if (!context || context.state !== 'running') return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  };

  const playWelcomeChime = () => {
    const start = context?.currentTime + 0.04;
    if (!Number.isFinite(start)) return;
    WELCOME_NOTES.forEach((note, index) => playNote(note, start + index * 0.13, 0.38, 0.025));
  };

  const playRideCue = (emergency, ride = 'carousel') => {
    if (!effectsEnabled || !context || context.state !== 'running') return;
    const notes = emergency ? [587, 392, 587] : ride === 'wheel' ? [392, 494, 587] : [523, 659, 784];
    const start = context.currentTime + 0.04;
    notes.forEach((note, index) => playNote(note, start + index * 0.16, 0.2, 0.025));
  };

  const stopDinosaurCalls = () => {
    for (const oscillator of dinosaurVoices) oscillator.stop(context.currentTime);
    dinosaurVoices.clear();
  };

  const playDinosaurCall = (dinosaur, distance) => {
    if (!effectsEnabled || !context || context.state !== 'running' ||
        !Number.isFinite(distance) || distance < 0 || distance >= 35) return;
    const start = context.currentTime + 0.02;
    const volume = 0.025 * (1 - distance / 35);
    for (const multiplier of [1, 1.53]) {
      const oscillator = context.createOscillator(), gain = context.createGain();
      const frequency = (dinosaur % 2 ? 105 : 135) * multiplier;
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.62, start + 0.85);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      oscillator.connect(gain);
      gain.connect(context.destination);
      dinosaurVoices.add(oscillator);
      oscillator.onended = () => dinosaurVoices.delete(oscillator);
      oscillator.start(start);
      oscillator.stop(start + 0.92);
    }
  };

  const setMusicEnabled = async value => {
    if (value === musicEnabled) return musicEnabled;
    if (value && !context) throw new Error('Park audio is not supported in this browser.');
    if (value) {
      if (context.state !== 'running') await context.resume();
      if (context.state !== 'running') throw new Error('Park audio could not be started.');
      musicEnabled = true;
      noteIndex = 0;
      playWelcomeChime();
      musicTimer = setInterval(() => {
        playNote(THEME_NOTES[noteIndex % THEME_NOTES.length], context.currentTime + 0.03, 0.34, 0.009);
        noteIndex++;
      }, 420);
    } else {
      musicEnabled = false;
      clearInterval(musicTimer);
      musicTimer = null;
    }
    return musicEnabled;
  };

  const setEffectsEnabled = async value => {
    if (value === effectsEnabled) return effectsEnabled;
    if (value && !context) throw new Error('Park audio is not supported in this browser.');
    if (value) {
      if (context.state !== 'running') await context.resume();
      if (context.state !== 'running') throw new Error('Park audio could not be started.');
      effectsEnabled = true;
      playNote(784, context.currentTime + 0.04, 0.2, 0.02);
    } else {
      effectsEnabled = false;
      stopDinosaurCalls();
    }
    return effectsEnabled;
  };

  const announceWelcome = () => {
    if (typeof SpeechSynthesisUtterance === 'undefined' || !globalThis.speechSynthesis) return false;
    const announcement = new SpeechSynthesisUtterance(`${PARK_BRAND.name}. ${PARK_BRAND.slogan}`);
    announcement.rate = 0.92;
    announcement.pitch = 1.04;
    announcement.volume = 0.85;
    globalThis.speechSynthesis.speak(announcement);
    playWelcomeChime();
    return true;
  };

  const setAnnouncementsEnabled = value => {
    announcementsEnabled = !!value && typeof SpeechSynthesisUtterance !== 'undefined' && !!globalThis.speechSynthesis;
    return announcementsEnabled;
  };

  const announceRideChange = (rideName, phase) => {
    if (!announcementsEnabled || typeof SpeechSynthesisUtterance === 'undefined' || !globalThis.speechSynthesis) return false;
    const activity = phase === 'running' ? 'is now operating' : 'has stopped';
    globalThis.speechSynthesis.speak(new SpeechSynthesisUtterance(`${rideName} ${activity}. ${PARK_BRAND.slogan}`));
    return true;
  };

  return {
    get enabled() { return musicEnabled; },
    get effectsEnabled() { return effectsEnabled; },
    setMusicEnabled,
    setEffectsEnabled,
    setAnnouncementsEnabled,
    announceWelcome,
    announceRideChange,
    playRideCue,
    playDinosaurCall,
    dispose() {
      musicEnabled = false;
      effectsEnabled = false;
      stopDinosaurCalls();
      clearInterval(musicTimer);
      musicTimer = null;
    }
  };
}
