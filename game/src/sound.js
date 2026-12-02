// EMBERFALL v3 — synthesized sound (fresh rewrite).
// Every sound is built live with WebAudio oscillators and filtered noise:
// no audio files, no network. The context is created lazily on the first
// user gesture (ensureSound) so autoplay policies never block the game.

let ctx = null;
let master = null;
let muted = false;

export function ensureSound() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch (_err) {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function ready() {
  return ctx && !muted && ctx.state === 'running';
}

// One oscillator note with a fast attack and an exponential decay.
function note(freq, dur, type, vol, slideTo, delay) {
  if (!ready()) return;
  const t0 = ctx.currentTime + (delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// A short burst of white noise through a low-pass filter.
function thud(dur, vol, cutoff) {
  if (!ready()) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff || 900;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

export function playShoot() {
  note(920, 0.07, 'square', 0.055, 540);
}

export function playHit() {
  thud(0.06, 0.10, 1400);
  note(240, 0.05, 'triangle', 0.06, 170);
}

// Pitch follows the victim's size: small embers pop high, the Lord booms.
const KILL_PITCH = { ember: 660, dart: 740, wisp: 520, splitter: 430, brute: 300, pyre: 140 };

export function playKill(kind) {
  const base = KILL_PITCH[kind] || 520;
  note(base, 0.16, 'sawtooth', 0.09, base * 0.45);
  note(base * 1.5, 0.12, 'triangle', 0.07, base * 0.8);
  thud(0.12, 0.12, 1100);
}

export function playPickup() {
  note(523, 0.09, 'sine', 0.11);
  note(659, 0.09, 'sine', 0.11, undefined, 0.07);
  note(784, 0.16, 'sine', 0.12, undefined, 0.14);
}

export function playHurt() {
  note(120, 0.32, 'sawtooth', 0.16, 52);
  thud(0.28, 0.20, 500);
}

export function playHorn() {
  note(196, 0.28, 'triangle', 0.13);
  note(294, 0.42, 'triangle', 0.13, undefined, 0.22);
}

export function playBossHorn() {
  note(65, 0.9, 'sawtooth', 0.16, 49);
  note(98, 0.9, 'sawtooth', 0.10, 73, 0.08);
  thud(0.8, 0.10, 300);
}

export function playWaveClear() {
  const steps = [523, 659, 784, 1047];
  steps.forEach((freq, i) => note(freq, 0.14, 'sine', 0.11, undefined, i * 0.08));
}

export function playGameOver() {
  const steps = [392, 330, 262, 196];
  steps.forEach((freq, i) => note(freq, 0.34, 'triangle', 0.13, undefined, i * 0.22));
  thud(0.9, 0.08, 240);
}
