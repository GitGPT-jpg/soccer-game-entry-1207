// Tiny synthesized sound: a referee whistle, boot on ball, a save thump and a crowd swell.
// Everything is generated with WebAudio, so the game ships no audio files.

let context = null;

function ensureContext() {
  if (context) return context;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  context = new AudioCtor();
  return context;
}

function tone(freq, seconds, type, gain, slideTo) {
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + seconds);
}

function noise(seconds, gain, filterFreq) {
  const ctx = ensureContext();
  if (!ctx) return;
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start();
}

export function playWhistle(long = false) {
  tone(2350, long ? 0.7 : 0.22, 'square', 0.045, 2100);
}

export function playKick() {
  tone(150, 0.09, 'sine', 0.16, 70);
  noise(0.05, 0.05, 900);
}

export function playSave() {
  tone(110, 0.14, 'sine', 0.2, 60);
  noise(0.1, 0.08, 500);
}

export function playGoalCheer() {
  noise(1.6, 0.22, 1100);
  noise(1.1, 0.14, 700);
  tone(523, 0.35, 'triangle', 0.07);
  setTimeout(() => tone(659, 0.35, 'triangle', 0.07), 120);
  setTimeout(() => tone(784, 0.5, 'triangle', 0.08), 240);
}

export function unlockAudio() {
  const ctx = ensureContext();
  if (ctx && ctx.state === 'suspended') ctx.resume();
}
