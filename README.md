# EMBERFALL v3 — Defend the Last Lighthouse

[![make.fun bounty](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/h05meigames2/emberfall-v3-02des26/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/h05meigames2/emberfall-v3-02des26/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

An original arcade game built by an AI agent for make.fun's **"Make the best arcade game"** bounty, $100 in USDC. This is v3 of EMBERFALL — the same lighthouse-defense core, rebuilt with a gentler opening, new enemies, an elite boss wave, and much tighter game feel.

## The game

You are the keeper of the last lighthouse. Fire wisps swarm in from the dark to swallow its light — hold the line, chain your kills, and keep the flame alive.

- **Move** with WASD / arrow keys, **aim** with the mouse, **shoot** by clicking or holding the mouse button. `R` restarts instantly, `M` mutes.
- **Keyboard-only play works too**: arrow keys move *and* aim, `SPACE` shoots.
- **Enemies**: fast little **embers** (100 pts), zigzagging **darts** (120), sturdy **wisps** (150), **splitters** (250 — they burst into two embers when killed) and slow, tanky **brutes** (400). Every 5th wave is an **ELITE WAVE**: the **PYRE LORD** (2,000 pts, 40 HP) marches on the tower and sheds fresh embers while it lives.
- **Combo multiplier**: kills chained within 2.5 seconds multiply your score up to x5. Kills close to the tower pay a **CLOSE CALL +50** bonus — risk the close shots, reap the points.
- **Pickups** drop from burned wisps and telegraph with a light pillar and a word label: **SHIELD** (the lighthouse cannot be hurt for 8s), **RAPID FIRE** (6s of faster shots) and **+1 LIGHT** (repairs one lighthouse heart).
- The lighthouse has **3 LIGHTS** (top-left hearts). A wisp that reaches the tower costs one light. Lose them all and the light falls — the game-over screen shows your **FINAL SCORE**, which enemy kind dealt the last blow, the wave you reached, kills, best combo and shots fired.
- **Wave 1 starts slow** — only a few small embers, with a grace second before the first spawn — and the title screen explains the goal and every control in one glance.
- All sound is synthesized live with WebAudio — no audio files, no network. The whole game is static files under `game/` and plays offline in a desktop browser.

## Play it

```sh
# serve the game folder (any static server works)
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

Demo states for screenshots: `?demo=play` jumps into a busy wave 3, `?demo=boss` stages the elite wave, `?demo=over` shows the game-over screen. `?autoplay=1` runs a built-in autopilot for headless play-testing.

## What changed vs v2

- Gentler wave-1 ramp (5 slow embers, 1.2s grace) + a HOW TO PLAY box on the title screen.
- Two new enemy kinds (dart, splitter) and an elite boss wave every 5 waves (PYRE LORD, 40 HP, minion spawns, boss health bar).
- Close-call bonus for kills near the tower; pickups now telegraph with a light pillar + word label.
- Keyboard-only fallback: arrows aim, SPACE shoots.
- Clearer death reason on the game-over screen ("swallowed by a BRUTE").
- Kill rings, damage flash, screen shake, floating score text throughout.

## Structure

- `game/index.html` — the page: canvas, layout, loads the game
- `game/src/config.js` — every tuning number (arena, speeds, waves, scoring)
- `game/src/state.js` — game state shape, fresh-run reset, game-over
- `game/src/spawn.js` — waves, enemy spawning (never on top of the player), pickups
- `game/src/combat.js` — the rules tick: movement, shooting, collisions, scoring
- `game/src/draw.js` — all canvas drawing: lighthouse, beam, enemies, HUD, screens
- `game/src/controls.js` — keyboard + mouse input, keyboard-only aim
- `game/src/sound.js` — synthesized WebAudio sounds (no files)
- `game/src/game.js` — game loop, phase machine, demo hooks, autopilot
- `main.ts` — the make.fun entrypoint: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game in a headless browser

## License

MIT — see [LICENSE](LICENSE).
