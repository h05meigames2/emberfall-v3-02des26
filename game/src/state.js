// EMBERFALL v3 — game state.
// One job: build a fresh state object and reset it. No drawing, no input,
// no rules live here; the other modules read and mutate this shape.

import { ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTS } from './config.js';

export function makeStars(count) {
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * ARENA_W,
      y: Math.random() * ARENA_H,
      r: 0.5 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      rate: 0.4 + Math.random() * 1.2,
    });
  }
  return stars;
}

export function createState() {
  return {
    phase: 'title', // 'title' | 'playing' | 'over'
    clock: 0,
    score: 0,
    wave: 0,
    lights: LIGHTS.start,
    combo: 0,
    comboLeft: 0,
    bestCombo: 0,
    kills: 0,
    shots: 0,
    hits: 0,
    // Wave bookkeeping.
    waveRunning: false,
    spawned: 0,
    toSpawn: 0,
    spawnGap: 1,
    spawnIn: 0,
    speedMul: 1,
    mix: null,
    eliteWave: false,
    bossSpawned: false,
    bossMinionIn: 4,
    banner: '',
    bannerLeft: 0,
    betweenWaves: false,
    betweenIn: 0,
    // Power-ups.
    shieldLeft: 0,
    rapidLeft: 0,
    // Feel: shake magnitude (seconds left) and red damage flash.
    shakeLeft: 0,
    damageFlash: 0,
    // What killed the lighthouse, for the game-over screen.
    deathBy: '',
    keeper: {
      x: LIGHTHOUSE_X,
      y: LIGHTHOUSE_Y + 110,
      aim: -Math.PI / 2,
      cooldown: 0,
      trail: [],
    },
    foes: [],
    shotsFired: [],
    sparks: [],
    floats: [],
    drops: [],
    stars: makeStars(110),
    finalScore: 0,
    finalWave: 0,
  };
}

// Reset `s` in place to a brand-new run and open wave 1.
export function resetRun(s) {
  const fresh = createState();
  for (const key of Object.keys(fresh)) s[key] = fresh[key];
  s.phase = 'playing';
}

export function finishRun(s, deathBy) {
  s.phase = 'over';
  s.deathBy = deathBy || 'the dark';
  s.finalScore = s.score;
  s.finalWave = s.wave;
  s.foes = [];
  s.shotsFired = [];
  s.drops = [];
}
