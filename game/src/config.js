// EMBERFALL v3 — tuning table.
// Every number that balances the game lives here and nowhere else, so a
// difficulty tweak is one edit in one place.

export const ARENA_W = 960;
export const ARENA_H = 600;
export const LIGHTHOUSE_X = 480;
export const LIGHTHOUSE_Y = 300;
export const LIGHTHOUSE_R = 42;

export const KEEPER = {
  radius: 14,
  speed: 275,
  shotGap: 0.17,
  rapidGap: 0.075,
  shotSpeed: 560,
  shotRadius: 4,
  shotLife: 0.85,
};

export const LIGHTS = {
  start: 3,
  max: 5,
  shieldSeconds: 8,
  rapidSeconds: 6,
};

// One entry per enemy kind. `kind` is the display name the game-over screen
// uses to explain what killed the lighthouse.
export const ENEMY_TYPES = {
  ember:    { radius: 10, hp: 1, speed: 112, score: 100, color: '#ffb347', core: '#fff3c4', label: 'an EMBER' },
  dart:     { radius: 9,  hp: 1, speed: 205, score: 120, color: '#7dffd4', core: '#eafff6', label: 'a DART' },
  wisp:     { radius: 15, hp: 2, speed: 84,  score: 150, color: '#ff5e3a', core: '#ffd9c4', label: 'a WISP' },
  splitter: { radius: 18, hp: 3, speed: 66,  score: 250, color: '#8fd0ff', core: '#eaf6ff', label: 'a SPLITTER' },
  brute:    { radius: 24, hp: 5, speed: 48,  score: 400, color: '#c86bff', core: '#f2e6ff', label: 'a BRUTE' },
  pyre:     { radius: 46, hp: 40, speed: 30, score: 2000, color: '#ff2e63', core: '#ffe9a8', label: 'the PYRE LORD' },
};

export const PICKUP_TYPES = {
  shield: { radius: 13, color: '#4dd8ff', text: 'S', word: 'SHIELD' },
  rapid:  { radius: 13, color: '#ffe14d', text: 'R', word: 'RAPID FIRE' },
  heart:  { radius: 13, color: '#ff5e7a', text: '+', word: '+1 LIGHT' },
};

export const SCORING = {
  comboWindow: 2.5,
  comboCap: 5,
  clearBonus: 250,
  closeCallRadius: 170,
  closeCallBonus: 50,
};

// Wave n: gentle early ramp, then a steady climb. Every 5th wave is an
// ELITE wave: one PYRE LORD leads the swarm instead of a brute-heavy mix.
export function wavePlan(n) {
  const elite = n % 5 === 0;
  const total = elite ? 6 + n : 5 + n * 2;
  const gap = Math.max(0.55, 1.55 - n * 0.08);
  const speedMul = Math.min(1.6, 0.85 + (n - 1) * 0.05);
  // Mix weights shift as waves go on: darts arrive wave 2, splitters wave 3.
  const mix = { ember: 0.42, dart: 0, wisp: 0.38, splitter: 0, brute: 0 };
  if (n >= 2) { mix.dart = 0.12; mix.ember = 0.34; mix.wisp = 0.34; }
  if (n >= 3) { mix.splitter = 0.10; mix.wisp = 0.28; }
  if (n >= 4) { mix.brute = Math.min(0.22, 0.05 + n * 0.015); mix.ember -= 0.04; }
  return { total, gap, speedMul, mix, elite };
}

export const PALETTE = {
  bg: '#05060f',
  deep: '#0a1030',
  star: '#cdd8ff',
  score: '#ffe9a8',
  dim: '#8fa3cc',
  danger: '#ff3b30',
  ok: '#7dff9e',
};
