// EMBERFALL v3 — sound.
// Every sound is synthesized live with WebAudio: no audio files, no network.
// The context is created lazily on the first user gesture; if audio is
// unavailable the game simply plays silent.

let ctx = null;
let master = null;
let muted = false;

export function ensureSound() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.3;
    master.connect(ctx.destination);
  } catch (_err) {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.3;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(f0, f1, dur, type, vol) {
  if (!ctx || muted) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, f0), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  } catch (_err) {
    // Sound is cosmetic; never break the loop over it.
  }
}

function burstNoise(dur, vol, cutoff) {
  if (!ctx || muted) return;
  try {
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt);
    filt.connect(gain);
    gain.connect(master);
    src.start(now);
  } catch (_err) {
    // Sound is cosmetic; never break the loop over it.
  }
}

export function playShot() {
  tone(880, 320, 0.07, 'square', 0.09);
}

export function playPop(kind) {
  if (kind === 'pyre') {
    burstNoise(0.5, 0.32, 700);
    tone(140, 30, 0.5, 'sawtooth', 0.24);
  } else if (kind === 'brute') {
    burstNoise(0.35, 0.3, 900);
    tone(180, 40, 0.3, 'sawtooth', 0.2);
  } else if (kind === 'splitter') {
    burstNoise(0.22, 0.22, 1300);
    tone(520, 130, 0.18, 'triangle', 0.17);
    tone(780, 200, 0.14, 'triangle', 0.12);
  } else if (kind === 'dart') {
    tone(980, 420, 0.08, 'square', 0.11);
  } else if (kind === 'wisp') {
    burstNoise(0.18, 0.2, 1600);
    tone(420, 90, 0.16, 'triangle', 0.16);
  } else {
    tone(660, 180, 0.1, 'triangle', 0.14);
  }
}

export function playHit() {
  burstNoise(0.4, 0.34, 700);
  tone(120, 45, 0.4, 'sawtooth', 0.26);
}

export function playPickup(kind) {
  if (kind === 'heart') {
    tone(523, 523, 0.09, 'sine', 0.18);
    setTimeout(() => tone(784, 784, 0.14, 'sine', 0.18), 90);
  } else {
    tone(520, 1040, 0.16, 'sine', 0.18);
  }
}

export function playHorn() {
  tone(196, 392, 0.45, 'triangle', 0.2);
  setTimeout(() => tone(262, 523, 0.4, 'triangle', 0.16), 160);
}

export function playBossHorn() {
  tone(98, 196, 0.6, 'sawtooth', 0.22);
  setTimeout(() => tone(147, 294, 0.55, 'sawtooth', 0.2), 220);
  setTimeout(() => tone(196, 392, 0.5, 'sawtooth', 0.18), 440);
}

export function playBossDown() {
  tone(392, 784, 0.3, 'triangle', 0.2);
  setTimeout(() => tone(523, 1046, 0.3, 'triangle', 0.2), 180);
  setTimeout(() => tone(659, 1318, 0.4, 'triangle', 0.2), 360);
}

export function playGameOver() {
  tone(392, 392, 0.25, 'triangle', 0.2);
  setTimeout(() => tone(311, 311, 0.25, 'triangle', 0.2), 260);
  setTimeout(() => tone(233, 110, 0.7, 'triangle', 0.22), 520);
}
