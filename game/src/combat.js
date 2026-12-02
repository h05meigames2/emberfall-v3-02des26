// EMBERFALL v3 — rules tick (fresh rewrite).
// One job: advance one frame of play — keeper, shots, foes, pickups,
// scoring, waves — and nothing else. Drawing lives in draw.js, sound in
// sound.js, spawning decisions in spawn.js.

import {
  ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R,
  KEEPER, LIGHTS, ENEMY_TYPES, PICKUP_TYPES, SCORING,
} from './config.js';
import { finishRun } from './state.js';
import { spawnFoe, spawnBoss, splitFoe, beginWave, maybeDrop } from './spawn.js';
import {
  playShoot, playHit, playKill, playPickup, playHurt, playWaveClear,
} from './sound.js';

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

// --- keeper ---------------------------------------------------------------

function moveKeeper(s, input, dt) {
  const k = s.keeper;
  k.x += input.moveX * KEEPER.speed * dt;
  k.y += input.moveY * KEEPER.speed * dt;
  if (k.x < KEEPER.radius) k.x = KEEPER.radius;
  if (k.x > ARENA_W - KEEPER.radius) k.x = ARENA_W - KEEPER.radius;
  if (k.y < KEEPER.radius) k.y = KEEPER.radius;
  if (k.y > ARENA_H - KEEPER.radius) k.y = ARENA_H - KEEPER.radius;
  k.aim = input.aimAngle(k);
  // Fading motion trail, newest first.
  k.trail.unshift({ x: k.x, y: k.y });
  if (k.trail.length > 12) k.trail.pop();
}

function fireIfHeld(s, input, dt) {
  const k = s.keeper;
  k.cooldown -= dt;
  if (!input.firing || k.cooldown > 0) return;
  const gap = s.rapidLeft > 0 ? KEEPER.rapidGap : KEEPER.shotGap;
  k.cooldown = gap;
  const nx = Math.cos(k.aim);
  const ny = Math.sin(k.aim);
  s.shotsFired.push({
    x: k.x + nx * (KEEPER.radius + 6),
    y: k.y + ny * (KEEPER.radius + 6),
    vx: nx * KEEPER.shotSpeed,
    vy: ny * KEEPER.shotSpeed,
    life: KEEPER.shotLife,
    r: KEEPER.shotRadius,
  });
  s.shots += 1;
  playShoot();
}

// --- shots ----------------------------------------------------------------

function advanceShots(s, dt) {
  for (const shot of s.shotsFired) {
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
  }
  s.shotsFired = s.shotsFired.filter(
    (shot) => shot.life > 0 && shot.x > -30 && shot.x < ARENA_W + 30
      && shot.y > -30 && shot.y < ARENA_H + 30,
  );
}

// --- foes -----------------------------------------------------------------

function hatchMinion(s, boss) {
  if (s.foes.length >= 42) return;
  const def = ENEMY_TYPES.ember;
  const ang = Math.random() * Math.PI * 2;
  s.foes.push({
    kind: 'ember',
    x: boss.x + Math.cos(ang) * 56,
    y: boss.y + Math.sin(ang) * 56,
    vx: 0, vy: 0,
    radius: def.radius, hp: def.hp, maxHp: def.hp,
    speed: def.speed * s.speedMul * 1.15,
    score: def.score,
    wobble: Math.random() * Math.PI * 2,
    wobbleAmp: 18,
    born: s.clock, flash: 0, minionIn: 0,
  });
}

function advanceFoes(s, dt) {
  for (const foe of s.foes) {
    const dx = LIGHTHOUSE_X - foe.x;
    const dy = LIGHTHOUSE_Y - foe.y;
    const d = Math.hypot(dx, dy) || 1;
    // Sideways sway: darts zigzag hard, the rest drift gently.
    const sway = Math.sin(s.clock * 2.4 + foe.wobble) * foe.wobbleAmp;
    foe.vx = (dx / d) * foe.speed + (-dy / d) * sway;
    foe.vy = (dy / d) * foe.speed + (dx / d) * sway;
    foe.x += foe.vx * dt;
    foe.y += foe.vy * dt;
    if (foe.flash > 0) foe.flash -= dt;
    if (foe.kind === 'pyre') {
      foe.minionIn -= dt;
      if (foe.minionIn <= 0) {
        foe.minionIn = 4;
        hatchMinion(s, foe);
      }
    }
  }
}

// --- combat ---------------------------------------------------------------

function burstRing(s, x, y, radius, color) {
  s.sparks.push({ x, y, r: radius, max: radius * 3.4, left: 0.45, life: 0.45, color });
}

function floatText(s, x, y, text, color) {
  s.floats.push({ x, y, text, left: 1.0, life: 1.0, color });
}

function awardKill(s, foe) {
  // Chain: a kill inside the window raises the multiplier, capped at x5.
  if (s.comboLeft > 0) s.combo = Math.min(s.combo + 1, SCORING.comboCap);
  else s.combo = 1;
  s.comboLeft = SCORING.comboWindow;
  if (s.combo > s.bestCombo) s.bestCombo = s.combo;

  let points = foe.score * s.combo;
  const nearTower = dist2(foe.x, foe.y, LIGHTHOUSE_X, LIGHTHOUSE_Y)
    < SCORING.closeCallRadius * SCORING.closeCallRadius;
  if (nearTower) points += SCORING.closeCallBonus;
  s.score += points;
  s.kills += 1;
  floatText(s, foe.x, foe.y - foe.radius - 6, '+' + points, '#ffe9a8');
  if (nearTower) floatText(s, foe.x, foe.y - foe.radius - 26, 'CLOSE CALL +50', '#7dff9e');
  burstRing(s, foe.x, foe.y, foe.radius, ENEMY_TYPES[foe.kind].color);
  if (foe.kind === 'splitter') splitFoe(s, foe);
  maybeDrop(s, foe.x, foe.y, foe.kind === 'pyre');
  playKill(foe.kind);
  if (s.shakeLeft < 0.12) s.shakeLeft = 0.12;
}

function resolveShotHits(s) {
  for (const shot of s.shotsFired) {
    if (shot.life <= 0) continue;
    for (const foe of s.foes) {
      if (foe.hp <= 0) continue;
      const rr = foe.radius + shot.r;
      if (dist2(shot.x, shot.y, foe.x, foe.y) < rr * rr) {
        shot.life = 0;
        foe.hp -= 1;
        foe.flash = 0.12;
        s.hits += 1;
        burstRing(s, shot.x, shot.y, 5, '#fff3c4');
        playHit();
        if (foe.hp <= 0) awardKill(s, foe);
        break;
      }
    }
  }
  s.shotsFired = s.shotsFired.filter((shot) => shot.life > 0);
  s.foes = s.foes.filter((foe) => foe.hp > 0);
}

// A foe that touches the tower while the shield holds burns up harmlessly;
// otherwise the tower loses a light.
function resolveTowerHits(s) {
  for (const foe of s.foes) {
    const reach = LIGHTHOUSE_R + foe.radius * 0.75;
    if (dist2(foe.x, foe.y, LIGHTHOUSE_X, LIGHTHOUSE_Y) >= reach * reach) continue;
    if (s.shieldLeft > 0) {
      foe.hp = 0;
      burstRing(s, foe.x, foe.y, foe.radius, '#4dd8ff');
      floatText(s, foe.x, foe.y - 24, 'BLOCKED', '#4dd8ff');
      playHit();
      continue;
    }
    foe.hp = 0;
    s.lights -= 1;
    s.damageFlash = 0.5;
    s.shakeLeft = 0.55;
    burstRing(s, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R, '#ff3b30');
    playHurt();
    if (s.lights <= 0) {
      finishRun(s, ENEMY_TYPES[foe.kind].label);
      return;
    }
  }
  s.foes = s.foes.filter((foe) => foe.hp > 0);
}

// --- pickups --------------------------------------------------------------

function collectDrops(s, dt) {
  const k = s.keeper;
  for (const drop of s.drops) {
    const rr = k.radius + PICKUP_TYPES[drop.kind].radius + 8;
    if (dist2(drop.x, drop.y, k.x, k.y) >= rr * rr) continue;
    drop.taken = true;
    if (drop.kind === 'shield') s.shieldLeft = LIGHTS.shieldSeconds;
    else if (drop.kind === 'rapid') s.rapidLeft = LIGHTS.rapidSeconds;
    else if (drop.kind === 'heart') s.lights = Math.min(LIGHTS.max, s.lights + 1);
    floatText(s, k.x, k.y - 26, PICKUP_TYPES[drop.kind].word, PICKUP_TYPES[drop.kind].color);
    burstRing(s, drop.x, drop.y, 16, PICKUP_TYPES[drop.kind].color);
    playPickup();
  }
  s.drops = s.drops.filter(
    (drop) => !drop.taken && s.clock - drop.born < 12,
  );
}

// --- waves ----------------------------------------------------------------

function updateWaveClock(s, dt) {
  if (s.betweenWaves) {
    s.betweenIn -= dt;
    if (s.betweenIn <= 0) {
      s.betweenWaves = false;
      beginWave(s, s.wave + 1);
    }
    return;
  }
  if (!s.waveRunning) return;
  if (s.spawned < s.toSpawn) {
    s.spawnIn -= dt;
    if (s.spawnIn <= 0) {
      if (s.eliteWave && !s.bossSpawned) spawnBoss(s);
      else spawnFoe(s);
      s.spawned += 1;
      s.spawnIn = s.spawnGap;
    }
  } else if (s.foes.length === 0) {
    // Wave cleared: bonus, banner, breather, then the next wave.
    s.score += SCORING.clearBonus;
    s.waveRunning = false;
    s.betweenWaves = true;
    s.betweenIn = 2.4;
    s.banner = 'WAVE ' + s.wave + ' CLEAR  +' + SCORING.clearBonus;
    s.bannerLeft = 2.2;
    playWaveClear();
  }
}

// --- particles ------------------------------------------------------------

function tickParticles(s, dt) {
  for (const spark of s.sparks) {
    spark.left -= dt;
    spark.r += 130 * dt;
  }
  s.sparks = s.sparks.filter((spark) => spark.left > 0);
  for (const f of s.floats) {
    f.left -= dt;
    f.y -= 34 * dt;
  }
  s.floats = s.floats.filter((f) => f.left > 0);
}

function tickTimers(s, dt) {
  if (s.shieldLeft > 0) s.shieldLeft -= dt;
  if (s.rapidLeft > 0) s.rapidLeft -= dt;
  if (s.shakeLeft > 0) s.shakeLeft -= dt;
  if (s.damageFlash > 0) s.damageFlash -= dt;
  if (s.bannerLeft > 0) s.bannerLeft -= dt;
  if (s.comboLeft > 0) {
    s.comboLeft -= dt;
    if (s.comboLeft <= 0) s.combo = 0;
  }
}

// --- main tick ------------------------------------------------------------

export function tickGame(s, input, dt) {
  if (s.phase === 'over') {
    // The loop keeps calling us on the game-over screen: only the
    // particles keep moving. (game.js owns the clock here.)
    tickParticles(s, dt);
    return;
  }
  if (s.phase !== 'playing') return;

  s.clock += dt;
  tickTimers(s, dt);
  moveKeeper(s, input, dt);
  fireIfHeld(s, input, dt);
  advanceShots(s, dt);
  advanceFoes(s, dt);
  resolveShotHits(s);
  resolveTowerHits(s);
  if (s.phase !== 'playing') return; // the tower just fell
  collectDrops(s, dt);
  updateWaveClock(s, dt);
  tickParticles(s, dt);
}
