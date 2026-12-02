// EMBERFALL v3 — renderer.
// One job: turn state into a readable neon scene on one canvas.
// No rules live here; every number it needs comes from state/config.

import {
  ARENA_W, ARENA_H, LIGHTHOUSE_X, LIGHTHOUSE_Y, LIGHTHOUSE_R,
  KEEPER, ENEMY_TYPES, PICKUP_TYPES, PALETTE, SCORING,
} from './config.js';
import { foesLeft } from './combat.js';

function glowCircle(ctx, x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 1, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSky(ctx, s) {
  const g = ctx.createRadialGradient(
    LIGHTHOUSE_X, LIGHTHOUSE_Y, 40, LIGHTHOUSE_X, LIGHTHOUSE_Y, 640,
  );
  g.addColorStop(0, '#131a3d');
  g.addColorStop(0.55, PALETTE.deep);
  g.addColorStop(1, PALETTE.bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  for (const st of s.stars) {
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(s.clock * st.rate + st.phase));
    ctx.globalAlpha = tw * 0.8;
    ctx.fillStyle = PALETTE.star;
    ctx.beginPath();
    ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Faint ember rain, decorative only.
  ctx.save();
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 24; i++) {
    const x = (i * 97 + s.clock * 12) % ARENA_W;
    const y = (i * 173 + s.clock * 34) % ARENA_H;
    ctx.fillStyle = i % 3 === 0 ? '#ffb347' : '#ff5e3a';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();
  // Close-call ring: kills inside it pay a bonus. Dashed so it reads as a zone.
  ctx.save();
  ctx.strokeStyle = 'rgba(125, 255, 158, 0.16)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 10]);
  ctx.beginPath();
  ctx.arc(LIGHTHOUSE_X, LIGHTHOUSE_Y, SCORING.closeCallRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawBeam(ctx, s) {
  const cx = LIGHTHOUSE_X;
  const cy = LIGHTHOUSE_Y;
  const angle = s.clock * 0.55;
  const beamGrad = ctx.createLinearGradient(0, 0, 280, 0);
  beamGrad.addColorStop(0, 'rgba(255,233,168,0.30)');
  beamGrad.addColorStop(1, 'rgba(255,233,168,0)');
  ctx.save();
  ctx.translate(cx, cy);
  for (const flip of [0, Math.PI]) {
    ctx.save();
    ctx.rotate(angle + flip);
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(280, -46);
    ctx.lineTo(280, 46);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  glowCircle(ctx, cx, cy, 190, 'rgba(255,190,90,0.28)', 1);
  if (s.shieldLeft > 0) {
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(s.clock * 6);
    ctx.strokeStyle = '#4dd8ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, LIGHTHOUSE_R + 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawTower(ctx, s) {
  const cx = LIGHTHOUSE_X;
  const cy = LIGHTHOUSE_Y;
  const flicker = 0.85 + 0.15 * Math.sin(s.clock * 9);
  ctx.save();
  // Striped tower body.
  ctx.fillStyle = '#e8e2d4';
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy + 34);
  ctx.lineTo(cx - 18, cy - 26);
  ctx.lineTo(cx + 18, cy - 26);
  ctx.lineTo(cx + 26, cy + 34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff5e3a';
  ctx.beginPath();
  ctx.moveTo(cx - 23, cy + 12);
  ctx.lineTo(cx - 20, cy - 8);
  ctx.lineTo(cx + 20, cy - 8);
  ctx.lineTo(cx + 23, cy + 12);
  ctx.closePath();
  ctx.fill();
  // Lamp room + flame.
  ctx.fillStyle = '#2a2f45';
  ctx.fillRect(cx - 16, cy - 44, 32, 18);
  glowCircle(ctx, cx, cy - 34, 18, `rgba(255,180,60,${0.8 * flicker})`, 1);
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.arc(cx, cy - 34, 6, 0, Math.PI * 2);
  ctx.fill();
  // Base rock.
  ctx.fillStyle = '#3a3f5c';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 36, 46, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFoe(ctx, s, f) {
  const def = ENEMY_TYPES[f.kind];
  const flick = 0.8 + 0.2 * Math.sin(s.clock * 11 + f.wobble * 3);
  glowCircle(ctx, f.x, f.y, f.radius * 2.4, def.color, flick * 0.9);
  ctx.save();
  ctx.fillStyle = def.core;
  ctx.beginPath();
  if (f.kind === 'dart') {
    // Darts are diamonds: fast reads as sharp.
    const a = Math.atan2(f.vy, f.vx);
    ctx.moveTo(f.x + Math.cos(a) * f.radius * 1.4, f.y + Math.sin(a) * f.radius * 1.4);
    ctx.lineTo(f.x + Math.cos(a + 2.4) * f.radius, f.y + Math.sin(a + 2.4) * f.radius);
    ctx.lineTo(f.x + Math.cos(a - 2.4) * f.radius, f.y + Math.sin(a - 2.4) * f.radius);
    ctx.closePath();
  } else if (f.kind === 'splitter') {
    // Splitters are hexagons: two embers hiding inside.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + s.clock * 0.8;
      const px = f.x + Math.cos(a) * f.radius;
      const py = f.y + Math.sin(a) * f.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (f.kind === 'pyre') {
    // The Pyre Lord wears a crown of flame spikes.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + s.clock * 0.5;
      const px = f.x + Math.cos(a) * (f.radius + 10);
      const py = f.y + Math.sin(a) * (f.radius + 10);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else {
    ctx.arc(f.x, f.y, Math.max(3, f.radius * 0.45), 0, Math.PI * 2);
  }
  ctx.fill();
  // Angry eyes point at the lighthouse.
  const la = Math.atan2(LIGHTHOUSE_Y - f.y, LIGHTHOUSE_X - f.x);
  const ex = Math.cos(la);
  const ey = Math.sin(la);
  const px = -ey;
  const py = ex;
  ctx.fillStyle = '#1a0b00';
  const eo = f.radius * 0.34;
  const er = Math.max(1.6, f.radius * 0.13);
  ctx.beginPath();
  ctx.arc(f.x + ex * 5 + px * eo, f.y + ey * 5 + py * eo, er, 0, Math.PI * 2);
  ctx.arc(f.x + ex * 5 - px * eo, f.y + ey * 5 - py * eo, er, 0, Math.PI * 2);
  ctx.fill();
  // Hit flash.
  if (f.flash > 0) {
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Health bar for anything tougher than one hit.
  if (f.maxHp > 1) {
    const w = f.radius * 2;
    ctx.fillStyle = '#0b0b18';
    ctx.fillRect(f.x - f.radius, f.y - f.radius - 12, w, 5);
    ctx.fillStyle = f.kind === 'pyre' ? '#ff2e63' : '#ff5e7a';
    ctx.fillRect(f.x - f.radius, f.y - f.radius - 12, (w * f.hp) / f.maxHp, 5);
  }
  ctx.restore();
}

function drawKeeper(ctx, s) {
  const k = s.keeper;
  ctx.save();
  for (let i = 0; i < k.trail.length; i++) {
    const t = k.trail[i];
    ctx.globalAlpha = 0.28 * (1 - i / k.trail.length);
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.arc(t.x, t.y, KEEPER.radius * (1 - i / (k.trail.length * 1.6)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  glowCircle(ctx, k.x, k.y, 46, 'rgba(255,210,122,0.5)', 1);
  ctx.fillStyle = '#2f6db3';
  ctx.beginPath();
  ctx.arc(k.x, k.y, KEEPER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#bfe0ff';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Lantern barrel toward the aim.
  const bx = k.x + Math.cos(k.aim) * (KEEPER.radius + 10);
  const by = k.y + Math.sin(k.aim) * (KEEPER.radius + 10);
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(k.x + Math.cos(k.aim) * KEEPER.radius, k.y + Math.sin(k.aim) * KEEPER.radius);
  ctx.lineTo(bx, by);
  ctx.stroke();
  // Eyes toward the aim.
  ctx.fillStyle = '#ffffff';
  const ex = Math.cos(k.aim);
  const ey = Math.sin(k.aim);
  const px = -ey;
  const py = ex;
  ctx.beginPath();
  ctx.arc(k.x + ex * 5 + px * 5, k.y + ey * 5 + py * 5, 2.4, 0, Math.PI * 2);
  ctx.arc(k.x + ex * 5 - px * 5, k.y + ey * 5 - py * 5, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShots(ctx, s) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const b of s.shotsFired) {
    const tx = b.x - b.vx * 0.028;
    const ty = b.y - b.vy * 0.028;
    ctx.strokeStyle = 'rgba(255,233,168,0.35)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDrops(ctx, s) {
  for (const d of s.drops) {
    const def = PICKUP_TYPES[d.kind];
    const bob = Math.sin(s.clock * 4 + d.born * 5) * 3;
    const y = d.y + bob;
    const pulse = 1 + 0.12 * Math.sin(s.clock * 6);
    // Telegraph: a light pillar so the pickup is visible from anywhere.
    ctx.save();
    const pillar = ctx.createLinearGradient(0, y - 90, 0, y + 10);
    pillar.addColorStop(0, 'rgba(0,0,0,0)');
    pillar.addColorStop(1, def.color);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = pillar;
    ctx.fillRect(d.x - 3, y - 90, 6, 100);
    ctx.globalAlpha = 1;
    glowCircle(ctx, d.x, y, 30, def.color, 0.55);
    ctx.fillStyle = '#0b0b18';
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(d.x, y, def.radius * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = def.color;
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.text, d.x, y + 0.5);
    // Word label under the orb, so the reward is never a mystery.
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.fillText(def.word, d.x, y + def.radius + 14);
    ctx.restore();
  }
}

function drawFx(ctx, s) {
  for (const p of s.sparks) {
    ctx.save();
    if (p.ring) {
      const prog = 1 - p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + prog * p.maxR, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of s.floats) {
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.font = 'bold 16px Verdana, sans-serif';
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

function drawHeartRow(ctx, x, y, count, max) {
  ctx.save();
  for (let i = 0; i < max; i++) {
    const hx = x + i * 26;
    ctx.fillStyle = i < count ? '#ff5e7a' : 'rgba(255,94,122,0.22)';
    ctx.beginPath();
    ctx.moveTo(hx, y + 7);
    ctx.bezierCurveTo(hx - 9, y - 2, hx - 5, y - 10, hx, y - 4);
    ctx.bezierCurveTo(hx + 5, y - 10, hx + 9, y - 2, hx, y + 7);
    ctx.fill();
  }
  ctx.restore();
}

function drawHud(ctx, s) {
  const w = ARENA_W;
  ctx.save();
  ctx.textBaseline = 'top';
  // Score, dead centre, biggest text on the screen.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.dim;
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.fillText('SCORE', w / 2 - 62, 10);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.score;
  ctx.font = 'bold 34px Verdana, sans-serif';
  ctx.fillText(String(s.score).padStart(6, '0'), w / 2, 20);
  // Lights (lives) top-left.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.dim;
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.fillText('LIGHT', 18, 10);
  drawHeartRow(ctx, 26, 30, s.lights, Math.max(3, s.lights));
  // Wave top-right.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.dim;
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.fillText('WAVE', w - 18, 10);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 34px Verdana, sans-serif';
  ctx.fillText(String(Math.max(1, s.wave)), w - 18, 20);
  // Boss health bar, centre under the score, only while the Lord lives.
  const boss = s.foes.find((f) => f.kind === 'pyre');
  if (boss) {
    const bw = 320;
    const bx = w / 2 - bw / 2;
    const by = 62;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff2e63';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText('PYRE LORD', w / 2, by);
    ctx.fillStyle = '#0b0b18';
    ctx.fillRect(bx, by + 16, bw, 9);
    ctx.fillStyle = '#ff2e63';
    ctx.fillRect(bx, by + 16, (bw * boss.hp) / boss.maxHp, 9);
    ctx.strokeStyle = '#ff8fb0';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by + 16, bw, 9);
  }
  // Second row: combo, timers, foes left, kills.
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px Verdana, sans-serif';
  let lineY = 66;
  if (s.combo >= 2) {
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('COMBO x' + Math.min(s.combo, 5) + '  (' + s.combo + ' KILLS)', 18, lineY);
    lineY += 18;
  }
  if (s.shieldLeft > 0) {
    ctx.fillStyle = '#4dd8ff';
    ctx.fillText('SHIELD ' + Math.ceil(s.shieldLeft) + 's', 18, lineY);
    lineY += 18;
  }
  if (s.rapidLeft > 0) {
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('RAPID ' + Math.ceil(s.rapidLeft) + 's', 18, lineY);
    lineY += 18;
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.dim;
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('FOES LEFT: ' + foesLeft(s), w - 18, 66);
  ctx.fillText('KILLS: ' + s.kills, w - 18, 84);
  // Wave banner.
  if (s.bannerLeft > 0) {
    ctx.globalAlpha = Math.min(1, s.bannerLeft);
    ctx.textAlign = 'center';
    ctx.fillStyle = s.eliteWave ? '#ff2e63' : '#ffe9a8';
    ctx.font = 'bold 44px Verdana, sans-serif';
    ctx.fillText(s.banner, w / 2, 150);
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillStyle = PALETTE.dim;
    ctx.fillText(s.eliteWave ? 'BURN THE PYRE LORD — 2000 PTS' : 'DEFEND THE LIGHTHOUSE', w / 2, 202);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawTitle(ctx, s) {
  ctx.save();
  ctx.fillStyle = 'rgba(5,6,15,0.62)';
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 68px Verdana, sans-serif';
  ctx.fillText('EMBERFALL', ARENA_W / 2, 96);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 20px Verdana, sans-serif';
  ctx.fillText('DEFEND THE LAST LIGHTHOUSE', ARENA_W / 2, 168);
  // HOW TO PLAY box: goal + controls in one glance.
  ctx.fillStyle = 'rgba(10,16,48,0.85)';
  ctx.strokeStyle = '#3a4a78';
  ctx.lineWidth = 2;
  const bx = ARENA_W / 2 - 330;
  const by = 196;
  const bw = 660;
  const bh = 168;
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeRect(bx, by, bw, bh);
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillText('HOW TO PLAY', ARENA_W / 2, by + 16);
  ctx.fillStyle = '#e8e2d4';
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillText('GOAL: fire wisps burn out before they touch the lighthouse.', ARENA_W / 2, by + 48);
  ctx.fillText('Lose all 3 LIGHTS (top-left hearts) and the light falls.', ARENA_W / 2, by + 72);
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText('WASD / ARROWS — MOVE      MOUSE — AIM      CLICK / HOLD — SHOOT', ARENA_W / 2, by + 106);
  ctx.fillText('KEYBOARD ONLY: ARROWS AIM + SPACE SHOOTS', ARENA_W / 2, by + 130);
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText('Chain kills within 2.5s for COMBO up to x5. Kills near the tower pay +50.', ARENA_W / 2, by + 154);
  const blink = 0.55 + 0.45 * Math.sin(s.clock * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 26px Verdana, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER TO START', ARENA_W / 2, 428);
  ctx.globalAlpha = 1;
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillText('WAVE 1 starts slow — only small embers.  R restarts instantly  ·  M mutes', ARENA_W / 2, 478);
  ctx.restore();
}

function drawOver(ctx, s) {
  ctx.save();
  ctx.fillStyle = 'rgba(5,6,15,0.74)';
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff3b30';
  ctx.font = 'bold 52px Verdana, sans-serif';
  ctx.fillText('THE LIGHT HAS FALLEN', ARENA_W / 2, 96);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '18px Verdana, sans-serif';
  ctx.fillText('The last light was swallowed by ' + s.deathBy + '.', ARENA_W / 2, 158);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText('FINAL SCORE', ARENA_W / 2, 196);
  ctx.fillStyle = PALETTE.score;
  ctx.font = 'bold 66px Verdana, sans-serif';
  ctx.fillText(String(s.finalScore).padStart(6, '0'), ARENA_W / 2, 268);
  ctx.fillStyle = '#e8e2d4';
  ctx.font = 'bold 21px Verdana, sans-serif';
  ctx.fillText('WAVE REACHED: ' + s.finalWave + '    ·    WISPS BURNED: ' + s.kills, ARENA_W / 2, 330);
  ctx.fillText('BEST COMBO: x' + Math.min(s.bestCombo, 5) + '    ·    SHOTS FIRED: ' + s.shots, ARENA_W / 2, 362);
  const blink = 0.55 + 0.45 * Math.sin(s.clock * 4);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 26px Verdana, sans-serif';
  ctx.fillText('PRESS R TO RESTART', ARENA_W / 2, 436);
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function drawScene(ctx, s) {
  ctx.save();
  if (s.shakeLeft > 0) {
    const mag = s.shakeLeft * 14;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }
  drawSky(ctx, s);
  drawBeam(ctx, s);
  drawDrops(ctx, s);
  drawTower(ctx, s);
  for (const f of s.foes) drawFoe(ctx, s, f);
  if (s.phase !== 'title') drawKeeper(ctx, s);
  drawShots(ctx, s);
  drawFx(ctx, s);
  if (s.phase === 'playing') drawHud(ctx, s);
  if (s.phase === 'title') drawTitle(ctx, s);
  if (s.phase === 'over') {
    drawHud(ctx, s);
    drawOver(ctx, s);
  }
  if (s.damageFlash > 0) {
    ctx.globalAlpha = Math.min(0.35, s.damageFlash);
    ctx.fillStyle = '#ff3b30';
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
