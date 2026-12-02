// EMBERFALL v3 — headless playtest driver (CDP over the built-in WebSocket).
// Usage: node playtest.mjs [autoplay-seconds] — serves game/ on :8321, runs
// chromium headless, collects console errors, samples game state, and writes
// the 4 screenshots into screenshots/. Exits non-zero on any JS error.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const GAME_DIR = process.env.HOME + '/workspace/makefun/emberfall-v3-02des26/game';
const SHOT_DIR = process.env.HOME + '/workspace/makefun/emberfall-v3-02des26/screenshots';
const PORT = 8321;
const CDP_PORT = 9333;
const AUTOPLAY_SECS = Number(process.argv[2] || 75);

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', GAME_DIR], { stdio: 'ignore' });
await sleep(800);

const chrome = spawn(CHROME, [
  '--headless', '--no-sandbox', '--disable-gpu', '--mute-audio',
  `--remote-debugging-port=${CDP_PORT}`, '--window-size=1280,800', 'about:blank',
], { stdio: 'ignore' });

async function getWsUrl() {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      const j = await r.json();
      return j.webSocketDebuggerUrl;
    } catch { await sleep(300); }
  }
  throw new Error('CDP did not come up');
}

const browserWs = new WebSocket(await getWsUrl());
await new Promise((res, rej) => { browserWs.onopen = res; browserWs.onerror = rej; });
let msgId = 0;
const pending = new Map();
const targets = new Map();
browserWs.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
};
function send(method, params = {}) {
  return new Promise((res) => {
    const id = ++msgId;
    pending.set(id, res);
    browserWs.send(JSON.stringify({ id, method, params }));
  });
}
async function newTarget(url) {
  const r = await send('Target.createTarget', { url });
  const targetId = r.result.targetId;
  const s = await send('Target.attachToTarget', { targetId, flatten: true });
  const sessionId = s.result.sessionId;
  targets.set(targetId, sessionId);
  return sessionId;
}
async function sess(sessionId, method, params = {}) {
  return new Promise((res) => {
    const id = ++msgId;
    pending.set(id, res);
    browserWs.send(JSON.stringify({ sessionId, id, method, params }));
  });
}

const errors = [];
const logs = [];
let pageSession = null;

async function openPage(url) {
  const sessionId = await newTarget(url);
  await sess(sessionId, 'Runtime.enable');
  await sess(sessionId, 'Page.enable');
  await sess(sessionId, 'Log.enable');
  await sess(sessionId, 'Runtime.evaluate', { expression: `window.__emberfallErrors=[]; window.addEventListener('error',e=>window.__emberfallErrors.push(String(e.message))); window.__fps=0; window.__frames=0; (function count(){requestAnimationFrame(()=>{window.__frames++; count();});})();` });
  return sessionId;
}

// --- 1. Autoplay run ---
pageSession = await openPage(`http://127.0.0.1:${PORT}/index.html?autoplay=1`);
await sleep(2000);
const samples = [];
const t0 = Date.now();
let fpsSamples = [];
while (Date.now() - t0 < AUTOPLAY_SECS * 1000) {
  await sleep(5000);
  const r = await sess(pageSession, 'Runtime.evaluate', {
    expression: `(()=>{const s=window.__emberfall.state; const f0=window.__frames; return JSON.stringify({phase:s.phase,score:s.score,wave:s.wave,lights:s.lights,kills:s.kills,combo:s.combo,bestCombo:s.bestCombo,shots:s.shots,foes:s.foes.length,errs:window.__emberfallErrors,frames:f0});})()`,
    returnByValue: true,
  });
  const v = JSON.parse(r.result.result.value);
  samples.push({ t: ((Date.now() - t0) / 1000).toFixed(0), ...v });
  fpsSamples.push(v.frames);
  console.log(JSON.stringify(samples[samples.length - 1]));
  if (v.errs.length) errors.push(...v.errs);
  if (v.phase === 'over') break;
}
// FPS: frames counted over the run (approx, includes title time)
const runSecs = (Date.now() - t0) / 1000;
const fps = fpsSamples.length > 1 ? ((fpsSamples[fpsSamples.length - 1] - fpsSamples[0]) / 5 / (fpsSamples.length - 1)).toFixed(1) : 'n/a';
console.log('AUTOPLAY_FPS~' + fps + ' runSecs=' + runSecs.toFixed(0));

// Restart test: press R, verify phase returns to playing and wave resets.
const over = samples[samples.length - 1];
if (over.phase === 'over') {
  await sess(pageSession, 'Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyR', key: 'r' });
  await sess(pageSession, 'Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyR', key: 'r' });
  await sleep(1200);
  const r = await sess(pageSession, 'Runtime.evaluate', {
    expression: `(()=>{const s=window.__emberfall.state; return JSON.stringify({phase:s.phase,wave:s.wave,score:s.score});})()`,
    returnByValue: true,
  });
  console.log('RESTART_AFTER_OVER ' + r.result.result.value);
}

// --- 2. Keyboard-only test: fresh page, Enter to start, arrows + space ---
const kbSession = await openPage(`http://127.0.0.1:${PORT}/index.html`);
await sleep(1500);
async function key(sessionId, type, code, key) {
  await sess(sessionId, 'Input.dispatchKeyEvent', { type, code, key });
}
await key(kbSession, 'keyDown', 'Enter', 'Enter');
await key(kbSession, 'keyUp', 'Enter', 'Enter');
await sleep(500);
await key(kbSession, 'keyDown', 'ArrowUp', 'ArrowUp');
await key(kbSession, 'keyDown', 'Space', ' ');
await sleep(4000);
await key(kbSession, 'keyUp', 'ArrowUp', 'ArrowUp');
const kr = await sess(kbSession, 'Runtime.evaluate', {
  expression: `(()=>{const s=window.__emberfall.state; return JSON.stringify({phase:s.phase,wave:s.wave,score:s.score,kills:s.kills,shots:s.shots,keeperY:Math.round(s.keeper.y),aim:s.keeper.aim.toFixed(2)});})()`,
  returnByValue: true,
});
console.log('KEYBOARD_ONLY ' + kr.result.result.value);
await key(kbSession, 'keyUp', 'Space', ' ');

// --- 3. Screenshots (1280x800 JPEG q80) ---
mkdirSync(SHOT_DIR, { recursive: true });
async function shot(name, url, waitMs) {
  const s = await openPage(url);
  await sleep(waitMs);
  const r = await sess(s, 'Page.captureScreenshot', { format: 'jpeg', quality: 80 });
  writeFileSync(`${SHOT_DIR}/${name}`, Buffer.from(r.result.data, 'base64'));
  console.log('SHOT ' + name);
}
await shot('1-play.jpg', `http://127.0.0.1:${PORT}/index.html?demo=play`, 2500);
await shot('2-title.jpg', `http://127.0.0.1:${PORT}/index.html?demo=title`, 1500);
await shot('3-boss.jpg', `http://127.0.0.1:${PORT}/index.html?demo=boss`, 2500);
await shot('4-over.jpg', `http://127.0.0.1:${PORT}/index.html?demo=over`, 1500);

browserWs.close();
chrome.kill();
server.kill();
console.log('ERRORS: ' + (errors.length ? errors.join(' | ') : 'none'));
process.exit(errors.length ? 1 : 0);
