// EMBERFALL v3 — retake one screenshot via CDP (same driver as playtest.mjs).
// Usage: node shots.mjs <name> <url-path> <wait-ms>
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';
const GAME_DIR = process.env.HOME + '/workspace/makefun/emberfall-v3-02des26/game';
const SHOT_DIR = process.env.HOME + '/workspace/makefun/emberfall-v3-02des26/screenshots';
const [name, path, waitMs] = process.argv.slice(2);

const server = spawn('python3', ['-m', 'http.server', '8324', '--directory', GAME_DIR], { stdio: 'ignore' });
await sleep(800);
const chrome = spawn(CHROME, [
  '--headless', '--no-sandbox', '--disable-gpu', '--mute-audio',
  '--remote-debugging-port=9334', '--window-size=1280,800', 'about:blank',
], { stdio: 'ignore' });

async function getWsUrl() {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9334/json/version');
      return (await r.json()).webSocketDebuggerUrl;
    } catch { await sleep(300); }
  }
  throw new Error('CDP did not come up');
}
const ws = new WebSocket(await getWsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let msgId = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
};
function send(method, params = {}, sessionId) {
  return new Promise((res) => {
    const id = ++msgId;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}
const t = await send('Target.createTarget', { url: `http://127.0.0.1:8324${path}` });
const s = await send('Target.attachToTarget', { targetId: t.result.targetId, flatten: true });
const sessionId = s.result.sessionId;
await send('Page.enable', {}, sessionId);
await sleep(Number(waitMs));
const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }, sessionId);
writeFileSync(`${SHOT_DIR}/${name}`, Buffer.from(r.result.data, 'base64'));
console.log('SHOT ' + name);
ws.close();
chrome.kill();
server.kill();
process.exit(0);
