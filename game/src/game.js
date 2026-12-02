// EMBERFALL v3 — entry point: loop, phases, demo hooks, autopilot.
// One job: wire controls + rules + drawing together and keep the frame loop
// alive. Demo hooks (?demo=play / boss / over / title) only stage a scene
// for screenshots; they change no rules. ?autoplay=1 steers the keeper so a
// headless browser can play-test the game with no human at the keys.

import { createState, resetRun } from './state.js';
import { tickGame } from './combat.js';
import { drawScene } from './draw.js';
import { bindControls, takePress, clearPresses } from './controls.js';
import { beginWave, spawnBoss, spawnFoe } from './spawn.js';
import { ensureSound, toggleMute, playGameOver } from './sound.js';
import { ENEMY_TYPES, LIGHTHOUSE_X, LIGHTHOUSE_Y } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = bindControls(canvas);
const state = createState();

function readParam(name) {
  try {
    return new URLSearchParams(window.location.search).get(name) || '';
  } catch (_err) {
    return '';
  }
}

// Stage a busy mid-game scene for the cover screenshot.
function stagePlayScene() {
  resetRun(state);
  beginWave(state, 3);
  state.score = 2450;
  state.kills = 17;
  state.combo = 4;
  state.bestCombo = 4;
  state.comboLeft = 2.0;
  state.shots = 96;
  state.shieldLeft = 9;
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 300 + Math.random() * 140;
    const kind = i % 5 === 0 ? 'brute' : i % 3 === 0 ? 'ember' : 'wisp';
    const def = ENEMY_TYPES[kind];
    state.foes.push({
      kind,
      x: LIGHTHOUSE_X + Math.cos(angle) * dist,
      y: LIGHTHOUSE_Y + Math.sin(angle) * dist * 0.8,
      vx: 0, vy: 0, radius: def.radius, hp: def.hp, maxHp: def.hp,
      speed: 70, score: def.score,
      wobble: Math.random() * Math.PI * 2, wobbleAmp: 20,
      born: state.clock, flash: 0, minionIn: 0,
    });
  }
  state.spawned = 18;
  state.toSpawn = 21;
  state.drops.push({ kind: 'shield', x: 640, y: 420, born: state.clock });
  state.drops.push({ kind: 'rapid', x: 300, y: 440, born: state.clock });
}

// Stage the elite wave: the Pyre Lord plus his swarm.
function stageBossScene() {
  resetRun(state);
  beginWave(state, 5);
  state.score = 8930;
  state.kills = 52;
  state.combo = 5;
  state.bestCombo = 5;
  state.comboLeft = 2.2;
  state.shots = 311;
  spawnBoss(state);
  // Park the Lord well inside the frame, clear of the banner text, so the
  // screenshot shows him whole.
  const lord = state.foes.find((f) => f.kind === 'pyre');
  if (lord) { lord.x = 680; lord.y = 255; }
  // A demo shield keeps the tower untouched while the shot is taken.
  state.shieldLeft = 9;
  for (let i = 0; i < 10; i++) {
    spawnFoe(state);
  }
  state.spawned = 10;
  state.toSpawn = 11;
}

function stageOverScene() {
  state.phase = 'over';
  state.score = 12450;
  state.finalScore = 12450;
  state.finalWave = 7;
  state.wave = 7;
  state.kills = 83;
  state.bestCombo = 5;
  state.shots = 412;
  state.lights = 0;
  state.deathBy = 'a BRUTE';
}

const demo = readParam('demo');
if (demo === 'play') stagePlayScene();
else if (demo === 'boss') stageBossScene();
else if (demo === 'over') stageOverScene();

// Autopilot for headless play-testing: chase the nearest foe, keep a
// standoff from the tower, and fire constantly. It plays by the same rules
// and the same input snapshot a human would use.
const autoplay = readParam('autoplay') === '1';
if (autoplay) {
  input.autopilot = true;
  state.phase = 'playing';
  if (state.wave === 0) beginWave(state, 1);
}

function autopilotStep() {
  if (!input.autopilot || state.phase !== 'playing') return;
  const k = state.keeper;
  let target = null;
  let best = Infinity;
  for (const f of state.foes) {
    const d = Math.hypot(f.x - k.x, f.y - k.y);
    if (d < best) { best = d; target = f; }
  }
  if (target) {
    input.autoAim = Math.atan2(target.y - k.y, target.x - k.x);
    // Strafe: hold a ring ~190px from the target so shots stay short-range.
    const dx = target.x - k.x;
    const dy = target.y - k.y;
    const d = Math.hypot(dx, dy) || 1;
    const want = d > 200 ? 1 : d < 120 ? -1 : 0;
    input.moveX = (dx / d) * want;
    input.moveY = (dy / d) * want;
    // Drift sideways so the keeper does not sit on one spot.
    const side = Math.sin(state.clock * 1.3) * 0.6;
    input.moveX += -dy / d * side;
    input.moveY += dx / d * side;
  } else {
    // No foes: drift back toward the tower and wait for the next wave.
    const dx = LIGHTHOUSE_X - k.x;
    const dy = LIGHTHOUSE_Y + 110 - k.y;
    const d = Math.hypot(dx, dy) || 1;
    input.moveX = d > 30 ? dx / d : 0;
    input.moveY = d > 30 ? dy / d : 0;
    input.autoAim = -Math.PI / 2;
  }
  input.firing = true;
}

// Debug handle for headless play-tests: read-only state snapshot.
window.__emberfall = {
  state,
  input,
  version: 'v3',
};

let lastTime = performance.now();
let wasPlaying = state.phase === 'playing';

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  if (takePress(input, 'KeyM')) toggleMute();

  if (state.phase === 'title') {
    if (takePress(input, 'MouseClick') || takePress(input, 'Enter') || takePress(input, 'Space')) {
      ensureSound();
      resetRun(state);
      beginWave(state, 1);
    }
    state.clock += dt;
  } else if (state.phase === 'playing') {
    ensureSound();
    autopilotStep();
    tickGame(state, input, dt);
    if (state.phase === 'over' && wasPlaying) playGameOver();
    if (takePress(input, 'KeyR')) {
      resetRun(state);
      beginWave(state, 1);
    }
  } else if (state.phase === 'over') {
    state.clock += dt;
    tickGame(state, input, dt);
    if (takePress(input, 'KeyR') || takePress(input, 'MouseClick')) {
      ensureSound();
      resetRun(state);
      beginWave(state, 1);
    }
  }

  wasPlaying = state.phase === 'playing';
  clearPresses(input);
  drawScene(ctx, state);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
