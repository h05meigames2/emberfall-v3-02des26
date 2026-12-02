// EMBERFALL v3 — the rules tick.
// One job: advance the simulation one step — move, shoot, collide, score.
// Drawing lives in draw.js; this file only moves numbers and decides.

import {
  ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R,
  KEEPER, LIGHTS, ENEMY_TYPES, PICKUP_TYPES, SCORING,
} from './config.js';
import { beginWave, spawnFoe, spawnBoss, splitFoe, maybeDrop } from './spawn.js';
import { finishRun } from './state.js';
import {
  playShot, playPop, playHit, playPickup, playBossDown,
} from './sound.js';

function burst(s, x, y, color, n, power) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (0.3 + Math.random() * 0.7) * power;
    s.sparks.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.35 + Math.random() * 0.45, maxLife: 0.8,
      radius: 1.5 + Math.random() * 3, color,
    });
  }
}

function floatText(s, x, y, text, color) {
  s.floats.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
}

function ring(s, x, y, color, maxR) {
  s.sparks.push({ x, y, vx: 0, vy: 0, life: 0.4, maxLife: 0.4, radius: 4, color, ring: true, maxR: maxR || 60 });
}

function scoreKill(s, foe) {
  s.kills += 1;
  s.combo += 1;
  s.comboLeft = SCORING.comboWindow;
  if (s.combo > s.bestCombo) s.bestCombo = s.combo;
  const mult = Math.min(s.combo, SCORING.comboCap);
  let gained = foe.score * mult;
  // Risk pays: a kill close to the lighthouse earns a close-call bonus.
  const dl = Math.hypot(foe.x - LIGHTHOUSE_X, foe.y - LIGHTHOUSE_Y);
  if (dl < SCORING.closeCallRadius) {
    gained += SCORING.closeCallBonus;
    floatText(s, foe.x, foe.y - 20, 'CLOSE CALL +' + SCORING.closeCallBonus, '#7dff9e');
  }
  s.score += gained;
  floatText(s, foe.x, foe.y, '+' + gained, mult > 1 ? '#ffe14d' : '#ffe9a8');
  burst(s, foe.x, foe.y, ENEMY_TYPES[foe.kind].color, foe.kind === 'brute' ? 26 : foe.kind === 'pyre' ? 46 : 12, 175);
  ring(s, foe.x, foe.y, ENEMY_TYPES[foe.kind].color, foe.radius * 3);
  playPop(foe.kind);
  maybeDrop(s, foe.x, foe.y, foe.kind === 'pyre');
  if (foe.kind === 'splitter') splitFoe(s, foe);
  if (foe.kind === 'pyre') {
    playBossDown();
    floatText(s, LIGHTHOUSE_X, LIGHTHOUSE_Y - 90, 'PYRE LORD DOWN! +' + gained, '#ffe14d');
  }
}

function hurtLighthouse(s, foe) {
  const label = ENEMY_TYPES[foe.kind].label;
  if (s.shieldLeft > 0) {
    burst(s, foe.x, foe.y, '#4dd8ff', 14, 150);
    floatText(s, foe.x, foe.y, 'BLOCKED', '#4dd8ff');
    return;
  }
  s.lights -= 1;
  s.shakeLeft = 0.5;
  s.damageFlash = 0.55;
  burst(s, LIGHTHOUSE_X, LIGHTHOUSE_Y, '#ff3b30', 30, 230);
  playHit();
  if (s.lights <= 0) {
    s.lights = 0;
    finishRun(s, label);
  }
}

function shoot(s) {
  const k = s.keeper;
  const gap = s.rapidLeft > 0 ? KEEPER.rapidGap : KEEPER.shotGap;
  if (k.cooldown > 0) return;
  k.cooldown = gap;
  const dx = Math.cos(k.aim);
  const dy = Math.sin(k.aim);
  s.shotsFired.push({
    x: k.x + dx * (KEEPER.radius + 6),
    y: k.y + dy * (KEEPER.radius + 6),
    vx: dx * KEEPER.shotSpeed,
    vy: dy * KEEPER.shotSpeed,
    radius: KEEPER.shotRadius,
    life: KEEPER.shotLife,
  });
  s.shots += 1;
  playShot();
}

function moveKeeper(s, input, dt) {
  const k = s.keeper;
  k.x += input.moveX * KEEPER.speed * dt;
  k.y += input.moveY * KEEPER.speed * dt;
  k.x = Math.max(KEEPER.radius + 4, Math.min(ARENA_W - KEEPER.radius - 4, k.x));
  k.y = Math.max(KEEPER.radius + 4, Math.min(ARENA_H - KEEPER.radius - 4, k.y));
  // The keeper cannot walk through the tower.
  const dx = k.x - LIGHTHOUSE_X;
  const dy = k.y - LIGHTHOUSE_Y;
  const dist = Math.hypot(dx, dy);
  const minDist = LIGHTHOUSE_R + KEEPER.radius + 2;
  if (dist < minDist && dist > 0.001) {
    k.x = LIGHTHOUSE_X + (dx / dist) * minDist;
    k.y = LIGHTHOUSE_Y + (dy / dist) * minDist;
  }
  k.aim = input.aimAngle(k);
  k.cooldown -= dt;
  if (input.firing) shoot(s);
  k.trail.unshift({ x: k.x, y: k.y });
  if (k.trail.length > 10) k.trail.pop();
}

function moveFoes(s, dt) {
  for (const f of s.foes) {
    const dx = LIGHTHOUSE_X - f.x;
    const dy = LIGHTHOUSE_Y - f.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    // Sideways wobble keeps the approach readable; darts zigzag hard.
    const wob = Math.sin(s.clock * 2.4 + f.wobble) * f.wobbleAmp;
    const tx = LIGHTHOUSE_X - ny * wob - f.x;
    const ty = LIGHTHOUSE_Y + nx * wob - f.y;
    const td = Math.hypot(tx, ty) || 1;
    f.vx = (tx / td) * f.speed;
    f.vy = (ty / td) * f.speed;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.flash > 0) f.flash -= dt;
    // The Pyre Lord sheds a fresh ember every few seconds.
    if (f.kind === 'pyre') {
      f.minionIn -= dt;
      if (f.minionIn <= 0 && s.foes.length < 30) {
        f.minionIn = 4;
        const a = Math.random() * Math.PI * 2;
        s.foes.push({
          kind: 'ember',
          x: f.x + Math.cos(a) * 50, y: f.y + Math.sin(a) * 50,
          vx: 0, vy: 0, radius: 10, hp: 1, maxHp: 1,
          speed: ENEMY_TYPES.ember.speed * s.speedMul,
          score: 100, wobble: Math.random() * Math.PI * 2, wobbleAmp: 16,
          born: s.clock, flash: 0, minionIn: 0,
        });
        floatText(s, f.x, f.y - 52, 'THE LORD CALLS', '#ff2e63');
      }
    }
  }
}

function moveShots(s, dt) {
  for (const b of s.shotsFired) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  s.shotsFired = s.shotsFired.filter(
    (b) => b.life > 0 && b.x > -20 && b.x < ARENA_W + 20 && b.y > -20 && b.y < ARENA_H + 20,
  );
}

function collideShots(s) {
  const deadShots = new Set();
  const deadFoes = new Set();
  for (let bi = 0; bi < s.shotsFired.length; bi++) {
    const b = s.shotsFired[bi];
    for (let fi = 0; fi < s.foes.length; fi++) {
      if (deadFoes.has(fi)) continue;
      const f = s.foes[fi];
      const dx = b.x - f.x;
      const dy = b.y - f.y;
      const hit = f.radius + b.radius;
      if (dx * dx + dy * dy < hit * hit) {
        deadShots.add(bi);
        f.hp -= 1;
        f.flash = 0.12;
        s.hits += 1;
        burst(s, b.x, b.y, '#ffd27a', 4, 90);
        if (f.hp <= 0) {
          deadFoes.add(fi);
          scoreKill(s, f);
        }
        break;
      }
    }
  }
  s.shotsFired = s.shotsFired.filter((_, i) => !deadShots.has(i));
  s.foes = s.foes.filter((_, i) => !deadFoes.has(i));
}

function collideFoesWithTower(s) {
  const eaten = new Set();
  for (let i = 0; i < s.foes.length; i++) {
    const f = s.foes[i];
    const dx = f.x - LIGHTHOUSE_X;
    const dy = f.y - LIGHTHOUSE_Y;
    const hit = LIGHTHOUSE_R + f.radius * 0.5;
    if (dx * dx + dy * dy < hit * hit) {
      eaten.add(i);
      hurtLighthouse(s, f);
      if (s.phase !== 'playing') return;
    }
  }
  s.foes = s.foes.filter((_, i) => !eaten.has(i));
}

function applyDrop(s, kind) {
  const k = s.keeper;
  if (kind === 'shield') {
    s.shieldLeft = LIGHTS.shieldSeconds;
    floatText(s, k.x, k.y - 26, 'SHIELD UP', '#4dd8ff');
  } else if (kind === 'rapid') {
    s.rapidLeft = LIGHTS.rapidSeconds;
    floatText(s, k.x, k.y - 26, 'RAPID FIRE', '#ffe14d');
  } else if (kind === 'heart') {
    s.lights = Math.min(LIGHTS.max, s.lights + 1);
    floatText(s, k.x, k.y - 26, '+1 LIGHT', '#ff5e7a');
  }
  playPickup(kind);
}

function collideKeeperWithDrops(s) {
  const k = s.keeper;
  const taken = new Set();
  for (let i = 0; i < s.drops.length; i++) {
    const d = s.drops[i];
    const dx = k.x - d.x;
    const dy = k.y - d.y;
    const hit = KEEPER.radius + PICKUP_TYPES[d.kind].radius + 4;
    if (dx * dx + dy * dy < hit * hit) {
      taken.add(i);
      applyDrop(s, d.kind);
    }
  }
  s.drops = s.drops.filter((_, i) => !taken.has(i));
}

function tickFx(s, dt) {
  for (const p of s.sparks) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt;
  }
  s.sparks = s.sparks.filter((p) => p.life > 0);
  for (const f of s.floats) {
    f.y -= 34 * dt;
    f.life -= dt;
  }
  s.floats = s.floats.filter((f) => f.life > 0);
}

function tickWaves(s, dt) {
  if (!s.waveRunning) return;
  if (s.eliteWave && !s.bossSpawned) {
    spawnBoss(s);
  }
  if (s.spawned < s.toSpawn) {
    s.spawnIn -= dt;
    if (s.spawnIn <= 0) {
      s.spawnIn = s.spawnGap;
      s.spawned += 1;
      spawnFoe(s);
    }
  } else if (s.foes.length === 0) {
    s.waveRunning = false;
    const bonus = SCORING.clearBonus * s.wave;
    s.score += bonus;
    floatText(s, LIGHTHOUSE_X, LIGHTHOUSE_Y - 74, 'WAVE CLEAR +' + bonus, '#7dff9e');
    s.betweenWaves = true;
    s.betweenIn = 1.6;
  }
}

// Advance one simulation step. dt is clamped by the caller.
export function tickGame(s, input, dt) {
  s.clock += dt;
  if (s.shakeLeft > 0) s.shakeLeft -= dt;
  if (s.damageFlash > 0) s.damageFlash -= dt;
  if (s.bannerLeft > 0) s.bannerLeft -= dt;
  if (s.comboLeft > 0) {
    s.comboLeft -= dt;
    if (s.comboLeft <= 0) s.combo = 0;
  }
  if (s.shieldLeft > 0) s.shieldLeft -= dt;
  if (s.rapidLeft > 0) s.rapidLeft -= dt;
  if (s.phase !== 'playing') {
    tickFx(s, dt);
    return;
  }
  moveKeeper(s, input, dt);
  moveFoes(s, dt);
  moveShots(s, dt);
  collideShots(s);
  collideFoesWithTower(s);
  if (s.phase !== 'playing') return;
  collideKeeperWithDrops(s);
  tickFx(s, dt);
  if (s.betweenWaves) {
    s.betweenIn -= dt;
    if (s.betweenIn <= 0) {
      s.betweenWaves = false;
      beginWave(s, s.wave + 1);
    }
    return;
  }
  tickWaves(s, dt);
}

export function foesLeft(s) {
  return s.foes.length + (s.toSpawn - s.spawned);
}
