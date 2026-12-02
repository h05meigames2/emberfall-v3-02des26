// EMBERFALL v3 — waves and spawning.
// One job: decide what appears, when, and where. Nothing here moves or
// damages anything; it only creates enemies and pickups.

import {
  ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, ENEMY_TYPES, wavePlan,
} from './config.js';
import { playHorn, playBossHorn } from './sound.js';

function rollKind(mix) {
  const r = Math.random();
  let acc = 0;
  for (const kind of ['ember', 'dart', 'wisp', 'splitter', 'brute']) {
    acc += mix[kind] || 0;
    if (r < acc) return kind;
  }
  return 'wisp';
}

function edgePoint() {
  const side = Math.floor(Math.random() * 4);
  const m = 34;
  if (side === 0) return { x: Math.random() * ARENA_W, y: -m };
  if (side === 1) return { x: ARENA_W + m, y: Math.random() * ARENA_H };
  if (side === 2) return { x: Math.random() * ARENA_W, y: ARENA_H + m };
  return { x: -m, y: Math.random() * ARENA_H };
}

function makeFoe(kind, x, y, speedMul) {
  const def = ENEMY_TYPES[kind];
  return {
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: def.radius,
    hp: def.hp,
    maxHp: def.hp,
    speed: def.speed * speedMul * (0.9 + Math.random() * 0.2),
    score: def.score,
    wobble: Math.random() * Math.PI * 2,
    wobbleAmp: kind === 'dart' ? 46 : 12 + Math.random() * 18,
    born: 0,
    flash: 0,
    minionIn: 0,
  };
}

// Pick a spawn point at the arena edge that is never on top of the keeper:
// re-roll while the point is within 210px of the player.
export function spawnFoe(s) {
  const kind = rollKind(s.mix);
  let p = edgePoint();
  let tries = 0;
  while (tries < 6) {
    const dx = p.x - s.keeper.x;
    const dy = p.y - s.keeper.y;
    if (dx * dx + dy * dy > 210 * 210) break;
    p = edgePoint();
    tries += 1;
  }
  const foe = makeFoe(kind, p.x, p.y, s.speedMul);
  foe.born = s.clock;
  s.foes.push(foe);
  return foe;
}

export function spawnBoss(s) {
  const p = edgePoint();
  const boss = makeFoe('pyre', p.x, p.y, s.speedMul);
  boss.born = s.clock;
  boss.minionIn = 4;
  s.foes.push(boss);
  s.bossSpawned = true;
  return boss;
}

// A splitter pops into two small embers where it died.
export function splitFoe(s, foe) {
  // The two children spawn slightly apart so neither lands on the keeper.
  for (let i = 0; i < 2; i++) {
    const child = makeFoe('ember', foe.x + (i === 0 ? -16 : 16), foe.y, s.speedMul);
    child.born = s.clock;
    child.speed *= 1.15;
    s.foes.push(child);
  }
}

export function beginWave(s, n) {
  const plan = wavePlan(n);
  s.wave = n;
  s.waveRunning = true;
  s.spawned = 0;
  s.toSpawn = plan.total;
  s.spawnGap = plan.gap;
  s.spawnIn = 1.2; // grace second: wave 1 never ambushes the player.
  s.speedMul = plan.speedMul;
  s.mix = plan.mix;
  s.eliteWave = plan.elite;
  s.bossSpawned = false;
  s.bossMinionIn = 4;
  s.banner = plan.elite ? 'ELITE WAVE ' + n + ' — THE PYRE LORD' : 'WAVE ' + n;
  s.bannerLeft = 2.4;
  if (plan.elite) playBossHorn();
  else playHorn();
}

// A dead foe sometimes leaves a pickup behind: heart is rare, shield and
// rapid share the rest. The boss always drops a heart.
export function maybeDrop(s, x, y, guaranteedHeart) {
  const roll = Math.random();
  let kind = null;
  if (guaranteedHeart || roll < 0.03) kind = 'heart';
  else if (roll < 0.09) kind = 'shield';
  else if (roll < 0.16) kind = 'rapid';
  if (!kind) return;
  s.drops.push({ kind, x, y, born: s.clock });
}
