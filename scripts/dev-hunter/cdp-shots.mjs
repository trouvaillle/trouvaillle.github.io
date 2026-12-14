// Dev Hunter 3D — screenshot run: desktop home/garage/help/driving,
// mobile portrait home/garage/driving, landscape home/driving.
//
// Prerequisites: same as cdp-regression.mjs (stage served + headless Chrome
// on the CDP port). Output goes to .cache/dev-hunter-shots/ (gitignored).
// Usage: node scripts/dev-hunter/cdp-shots.mjs [cdpPort]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.argv[2] || 9223);
const GAME_URL = process.env.DEVHUNTER_URL || 'http://127.0.0.1:8100/app/dev-hunter.html';
const OUT_DIR = fileURLToPath(new URL('../../.cache/dev-hunter-shots/', import.meta.url));
mkdirSync(OUT_DIR, { recursive: true });
const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const target = targets.find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const callId = ++id;
  pending.set(callId, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
  ws.send(JSON.stringify({ id: callId, method, params }));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  return res.result.value;
};
const waitFor = async (expression, timeout = 90000) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (await evaluate(expression)) return true; } catch {}
    await sleep(250);
  }
  return false;
};
const shot = async (name) => {
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(OUT_DIR, name), Buffer.from(data, 'base64'));
  console.log('shot', name);
};
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });

await send('Emulation.setDeviceMetricsOverride', { width: 1418, height: 746, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: GAME_URL });
await waitFor('window.__DEV_HUNTER__?.state === "menu"');
await sleep(1500);
await shot('shot-desktop-home.png');
await evaluate(`document.querySelector('.start-tab[data-page="garage"]').click()`);
await sleep(600);
await shot('shot-desktop-garage.png');
await evaluate(`document.querySelector('.start-tab[data-page="help"]').click()`);
await sleep(600);
await shot('shot-desktop-help.png');
await evaluate(`document.querySelector('.start-tab[data-page="home"]').click()`);
await evaluate(`document.getElementById('btn-start').click()`);
await waitFor('window.__DEV_HUNTER__?.state === "playing"');
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', {code:'ArrowUp'})); window.dispatchEvent(new KeyboardEvent('keydown', {code:'Space'}));`);
await sleep(3500);
await shot('shot-desktop-driving.png');
await evaluate(`window.dispatchEvent(new KeyboardEvent('keyup', {code:'ArrowUp'})); window.dispatchEvent(new KeyboardEvent('keyup', {code:'Space'}));`);

await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await evaluate(`window.__navMark = 1`).catch(() => {});
await send('Page.navigate', { url: GAME_URL });
await waitFor(`!window.__navMark && window.__DEV_HUNTER__?.state === "menu"`);
await sleep(1200);
await shot('shot-mobile-home.png');
await evaluate(`document.querySelector('.start-tab[data-page="garage"]').click()`);
await sleep(600);
await shot('shot-mobile-garage.png');
await evaluate(`document.querySelector('.start-tab[data-page="home"]').click()`);
await evaluate(`document.getElementById('btn-start').click()`);
await waitFor('window.__DEV_HUNTER__?.state === "playing"');
await sleep(2500);
await shot('shot-mobile-driving.png');

await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
await evaluate(`window.__navMark = 1`).catch(() => {});
await send('Page.navigate', { url: GAME_URL });
await waitFor(`!window.__navMark && window.__DEV_HUNTER__?.state === "menu"`);
await sleep(1200);
await shot('shot-landscape-home.png');
await evaluate(`document.getElementById('btn-start').click()`);
await waitFor('window.__DEV_HUNTER__?.state === "playing"');
await sleep(2500);
await shot('shot-landscape-driving.png');
ws.close();
