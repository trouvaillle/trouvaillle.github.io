// Dev Hunter 3D — full CDP regression: menus/tabs, garage, drive, steering
// direction (keyboard + pointer drag), HUD overlaps, pause, mute, results,
// mobile portrait + landscape layouts, start-page fit, console/network errors.
//
// Prerequisites (see scripts/dev-hunter/README.md):
//   1. `pnpm content` to stage the site, then serve `stage/` on port 8100
//      (or set DEVHUNTER_URL to wherever the staged app is served).
//   2. Headless Chrome with --remote-debugging-port=9223 (fresh profile).
// Usage: node scripts/dev-hunter/cdp-regression.mjs [cdpPort]
const PORT = Number(process.argv[2] || 9223);
const GAME_URL = process.env.DEVHUNTER_URL || 'http://127.0.0.1:8100/app/dev-hunter.html';
const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const target = targets.find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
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
    try {
      if (await evaluate(expression)) return true;
    } catch { /* page navigating: keep polling */ }
    await sleep(250);
  }
  return false;
};

const errors = [];
const failed = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.method === 'Runtime.exceptionThrown') {
    errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  }
  if (msg.method === 'Network.loadingFailed' && !msg.params.canceled) failed.push(msg.params.errorText);
  if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
    failed.push(`${msg.params.response.status} ${msg.params.response.url}`);
  }
});

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', { width: 1418, height: 746, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: GAME_URL });
const loaded = await waitFor('window.__DEV_HUNTER__?.state === "menu"', 90000);
console.log('menu loaded:', loaded);

// --- menu surfaces -------------------------------------------------------
const menu = await evaluate(`(() => ({
  screen: document.querySelector('.screen.visible')?.id,
  startHidden: document.getElementById('screen-start').getAttribute('aria-hidden'),
  loaderGone: document.getElementById('loader').classList.contains('done'),
  best: document.getElementById('start-best').textContent,
  car: document.getElementById('start-car-name').textContent,
  cards: document.querySelectorAll('#garage-list .car-card').length,
  selected: document.querySelector('#garage-list .car-card.selected')?.dataset.car,
}))()`);
console.log('menu:', JSON.stringify(menu));

await evaluate(`document.getElementById('btn-help').click()`);
await sleep(350);
console.log('help:', JSON.stringify(await evaluate(`({
  page: document.querySelector('[data-page-panel="help"]').classList.contains('is-active'),
  keys: document.querySelectorAll('[data-page-panel="help"] kbd').length,
})`)));
await evaluate(`document.querySelector('.start-tab[data-page="home"]').click()`);
await sleep(250);

await evaluate(`document.getElementById('btn-credits').click()`);
await sleep(400);
console.log('credits:', JSON.stringify(await evaluate(`(() => {
  const p = document.querySelector('[data-page-panel="credits"]');
  const r = p.getBoundingClientRect();
  return { open: p.classList.contains('is-active'), w: Math.round(r.width), h: Math.round(r.height), text: p.textContent.includes('Kenney') && p.textContent.includes('three.js') };
})()`)));
await evaluate(`document.querySelector('.start-tab[data-page="home"]').click()`);
await sleep(300);
console.log('credits closed:', await evaluate(`!document.querySelector('[data-page-panel="credits"]').classList.contains('is-active') && document.querySelector('[data-page-panel="home"]').classList.contains('is-active')`));

// Every start page must fit the viewport with no scroll overflow.
for (const page of ['home', 'garage', 'help', 'credits']) {
  await evaluate(`document.querySelector('.start-tab[data-page="${page}"]').click()`);
  await sleep(200);
  console.log(`desktop page ${page}:`, JSON.stringify(await evaluate(`(() => {
    const p = document.querySelector('[data-page-panel].is-active');
    const s = document.getElementById('screen-start');
    return { active: p?.dataset.pagePanel, noScroll: s.scrollHeight <= s.clientHeight + 1 && p.scrollHeight <= p.clientHeight + 1, overflowX: document.documentElement.scrollWidth > innerWidth };
  })()`)));
}
await evaluate(`document.querySelector('.start-tab[data-page="home"]').click()`);
await sleep(200);

await evaluate(`document.querySelectorAll('#garage-list .car-card')[2].click()`);
await sleep(300);
console.log('garage:', JSON.stringify(await evaluate(`({
  selected: document.querySelector('#garage-list .car-card.selected')?.dataset.car,
  name: document.getElementById('start-car-name').textContent,
  bars: [...document.querySelectorAll('#garage-list .car-card.selected .stat')].map((s) => s.style.getPropertyValue('--v')),
})`)));

// --- run -----------------------------------------------------------------
await evaluate(`document.getElementById('btn-start').click()`);
const playing = await waitFor('window.__DEV_HUNTER__?.state === "playing"', 90000);
console.log('run start:', playing, JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  return { car: g.selectedCar, speed: +g.run.speed.toFixed(2), timeLeft: +g.run.timeLeft.toFixed(1), hudHidden: document.getElementById('hud').getAttribute('aria-hidden') };
})()`)));

await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', {code:'ArrowUp'})); window.dispatchEvent(new KeyboardEvent('keydown', {code:'Space'}));`);
await sleep(2200);
console.log('driving:', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  return {
    speed: +g.run.speed.toFixed(1), boost: +g.run.boost.toFixed(1), z: +g.run.z.toFixed(1),
    boostActive: g.run.boostActive, score: Math.round(g.run.score),
    speedText: document.getElementById('hud-speed').textContent,
    gear: document.getElementById('hud-gear').textContent,
    timer: document.getElementById('hud-time').textContent,
    fps: document.getElementById('hud-fps').textContent,
    minimapPainted: (() => { const c = document.getElementById('minimap'); const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for (let i=3;i<d.length;i+=4) if (d[i]>0) n++; return n; })(),
  };
})()`)));
await evaluate(`window.dispatchEvent(new KeyboardEvent('keyup', {code:'ArrowUp'})); window.dispatchEvent(new KeyboardEvent('keyup', {code:'Space'}));`);

// Steering must be screen-relative: ArrowRight and drag-right move the car
// to the RIGHT of the screen. The chase camera faces +Z, so screen-right
// is world -X (run.x must decrease).
// Deterministic: step the fixed-timestep player update directly (headless
// SwiftShader FPS is too low for wall-clock steering assertions).
const steerSteps = `for (let i = 0; i < 240; i += 1) g.updatePlayer(1/120);`;
console.log('steer keyboard right:', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  const x0 = g.run.x;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight' }));
  const steer = g.input.steer;
  ${steerSteps}
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight' }));
  return { steer, dx: +(g.run.x - x0).toFixed(2) };
})()`)));
console.log('steer drag right:', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  const canvas = document.getElementById('game-canvas');
  const x0 = g.run.x;
  canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, clientX: 200, bubbles: true }));
  canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 7, clientX: 340, bubbles: true }));
  const steer = g.input.pointerSteer;
  ${steerSteps}
  canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, clientX: 340, bubbles: true }));
  return { pointerSteer: +steer.toFixed(2), dx: +(g.run.x - x0).toFixed(2) };
})()`)));
console.log('steer drag left:', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  const canvas = document.getElementById('game-canvas');
  const x0 = g.run.x;
  canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 8, clientX: 340, bubbles: true }));
  canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 8, clientX: 200, bubbles: true }));
  const steer = g.input.pointerSteer;
  ${steerSteps}
  canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 8, clientX: 200, bubbles: true }));
  return { pointerSteer: +steer.toFixed(2), dx: +(g.run.x - x0).toFixed(2) };
})()`)));

// Vertical drag = speed: push up throttles, pull down brakes (left thumb),
// while the right-thumb BOOST button stays independent.
console.log('speed drag up (throttle):', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  const canvas = document.getElementById('game-canvas');
  g.run.x = 0; g.run.speed = 50;
  canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, clientX: 200, clientY: 420, bubbles: true }));
  canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 9, clientX: 200, clientY: 260, bubbles: true }));
  const axis = g.input.speedAxis;
  ${steerSteps}
  const speedAfter = +g.run.speed.toFixed(1);
  canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9, clientX: 200, clientY: 260, bubbles: true }));
  return { axis: +axis.toFixed(2), released: g.input.pointerSpeed, speedAfter };
})()`)));
console.log('speed drag down (brake):', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  const canvas = document.getElementById('game-canvas');
  g.run.x = 0; g.run.speed = 50;
  canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 10, clientX: 200, clientY: 260, bubbles: true }));
  canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 10, clientX: 200, clientY: 420, bubbles: true }));
  const axis = g.input.speedAxis;
  const brakingBefore = axis;
  ${steerSteps}
  const speedAfter = +g.run.speed.toFixed(1);
  canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 10, clientX: 200, clientY: 420, bubbles: true }));
  return { axis: +axis.toFixed(2), braking: brakingBefore < -0.08 || g.run.braking, speedAfter };
})()`)));
console.log('speed keyboard axis:', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  const fire = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  fire('keydown', 'ArrowUp'); const up = g.input.speedAxis;
  fire('keyup', 'ArrowUp');
  fire('keydown', 'ArrowDown'); const down = g.input.speedAxis;
  fire('keyup', 'ArrowDown');
  return { up, down, neutral: g.input.speedAxis };
})()`)));

// Desktop HUD must have no pairwise overlaps between major zones.
console.log('desktop hud overlaps:', JSON.stringify(await evaluate(`(() => {
  const sels = ['.hud-top', '.speedo-panel', '.minimap-panel', '.hud-bottom', '.combo', '.notifications'];
  const boxes = sels.map((s) => { const el = document.querySelector(s); const b = el.getBoundingClientRect(); return { s, x: b.x, y: b.y, w: b.width, h: b.height, vis: b.width > 0 && b.height > 0 }; }).filter((b) => b.vis);
  const hits = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) hits.push(a.s + ' x ' + b.s);
  }
  return { hits, overflowX: document.documentElement.scrollWidth > innerWidth };
})()`)));

const near = await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  g.run.invuln = 0;
  const car = g.traffic.find((c) => !c.dead);
  if (!car) return null;
  car.z = g.run.z + 0.2; car.x = g.run.x + 1.0; car.speed = 20;
  const before = g.run.nearMiss;
  for (let i = 0; i < 10; i += 1) g.updateTraffic(1/120);
  return { before, after: g.run.nearMiss, combo: g.run.combo, dashCombo: document.getElementById('hud-combo-val').textContent };
})()`);
console.log('near miss:', JSON.stringify(near));

// --- Loop depth: rotating missions, checkpoint FLOW/CLEAN, HEAT --------
// Snapshot so the run continues undisturbed afterwards.
const loopSnap = `const snap = { z: g.run.z, gateIndex: g.run.gateIndex, score: g.run.score, timeLeft: g.run.timeLeft, speed: g.run.speed, crashed: g.run.crashedSinceGate, mission: g.run.mission, missionsDone: g.run.missionsDone, nearMisses: g.run.nearMisses, chips: g.run.chips, combo: g.run.combo };`;
console.log('mission nearMiss clear:', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  ${loopSnap}
  const done0 = g.run.missionsDone;
  const fake = { x: g.run.x, z: g.run.z + 6 };
  g.run.mission = { key: 'nearMiss', label: 'NEAR MISS', target: 2, peak: 0, peakCombo: 1, startDistance: g.run.distance, startNear: g.run.nearMisses, startChips: g.run.chips };
  g.nearMiss(fake, 0.4);
  g.updateMission();
  const midProgress = g.missionProgress();
  g.nearMiss(fake, 0.4);
  g.updateMission();
  const out = {
    midProgress,
    missionsDelta: g.run.missionsDone - done0,
    nextKey: g.run.mission?.key,
    hudMission: document.getElementById('hud-mission')?.textContent,
    restored: (Object.assign(g.run, snap), true),
  };
  return out;
})()`)));
console.log('mission speed clear:', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  const done0 = g.run.missionsDone;
  g.run.mission = { key: 'speed', label: 'TOP SPEED', target: 64, peak: 0, peakCombo: 1, startDistance: g.run.distance, startNear: g.run.nearMisses, startChips: g.run.chips };
  g.run.speed = 70;
  g.updateMission();
  const out = { missionsDelta: g.run.missionsDone - done0, nextKey: g.run.mission?.key };
  g.run.speed = 50;
  return out;
})()`)));
console.log('checkpoint FLOW+CLEAN+HEAT:', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  const s0 = g.run.score;
  g.run.gateIndex = 1;
  g.run.z = 1005;
  g.run.speed = 70;
  g.run.crashedSinceGate = false;
  g.run.timeLeft = 20;
  g.checkCheckpoints();
  const out = {
    gateIndex: g.run.gateIndex,
    timeLeft: g.run.timeLeft,
    scoreDelta: Math.round(g.run.score - s0),
    heat: g.hudState().heat,
    missionText: g.hudState().missionText,
  };
  g.run.gateIndex = 0;
  g.run.z = 60;
  g.run.speed = 50;
  g.run.timeLeft = 30;
  return out;
})()`)));

// Restore a sane mission for the pause/results tail of the run.
await evaluate(`(() => { const g = window.__DEV_HUNTER__; if (!g.run.mission) g.run.mission = g.newMission(null); return g.run.mission.key; })()`);

await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyP'}))`);
await sleep(500);
console.log('pause:', JSON.stringify(await evaluate(`({ state: window.__DEV_HUNTER__.state, screen: document.querySelector('.screen.visible')?.id })`)));
await evaluate(`document.getElementById('btn-resume').click()`);
await sleep(400);
console.log('resume:', await evaluate(`window.__DEV_HUNTER__.state`));

console.log('mute:', JSON.stringify(await evaluate(`(() => { window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyM'})); return { muted: window.__DEV_HUNTER__.audio.muted, badge: document.getElementById('btn-mute').textContent, aria: document.getElementById('btn-mute').getAttribute('aria-label') }; })()`)));
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyM'}))`);

console.log('results:', JSON.stringify(await (async () => {
  await evaluate(`window.__DEV_HUNTER__.run.timeLeft = 0.02`);
  await waitFor('window.__DEV_HUNTER__?.state === "over"', 20000);
  await sleep(350);
  return evaluate(`(() => {
    const vis = document.getElementById('screen-over');
    const r = vis.getBoundingClientRect();
    return {
      state: window.__DEV_HUNTER__.state,
      reason: document.getElementById('over-reason').textContent,
      score: document.getElementById('over-score').textContent,
      best: document.getElementById('over-best').textContent,
      distance: document.getElementById('over-distance').textContent,
      top: document.getElementById('over-top').textContent,
      near: document.getElementById('over-near').textContent,
      chips: document.getElementById('over-chips').textContent,
      fits: r.top >= 0 && r.bottom <= innerHeight + 1,
    };
  })()`);
})()));

await evaluate(`document.querySelector('#screen-over .js-quit').click()`);
await sleep(600);
console.log('garage return:', JSON.stringify(await evaluate(`({ state: window.__DEV_HUNTER__.state, screen: document.querySelector('.screen.visible')?.id })`)));

// Keyboard activation on focused buttons: Enter on a garage card must only
// select the car (not start the run); Space on START must start it natively.
await evaluate(`document.querySelector('.start-tab[data-page="garage"]').click()`);
await sleep(250);
await evaluate(`document.querySelector('.car-card[data-car="race"]').focus()`);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
await sleep(400);
console.log('enter on garage card:', JSON.stringify(await evaluate(`({ state: window.__DEV_HUNTER__.state, selected: window.__DEV_HUNTER__.selectedCar })`)));
await evaluate(`document.querySelector('.start-tab[data-page="home"]').click(); document.getElementById('btn-start').focus();`);
await sleep(200);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 });
const spaceStarted = await waitFor('window.__DEV_HUNTER__?.state === "countdown" || window.__DEV_HUNTER__?.state === "playing"', 15000);
console.log('space on START:', JSON.stringify({ spaceStarted, state: await evaluate(`window.__DEV_HUNTER__?.state`) }));

// --- mobile layout (fresh load with touch emulation) ----------------------
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
// Same occasional headless boot stall as the landscape re-navigation: retry.
let mobileReady = false;
for (let attempt = 0; attempt < 3 && !mobileReady; attempt += 1) {
  await evaluate(`window.__navMark = 1`).catch(() => {});
  await send('Page.navigate', { url: GAME_URL });
  mobileReady = await waitFor(`!window.__navMark && window.__DEV_HUNTER__?.state === "menu"`, 45000);
  if (!mobileReady) console.log(`mobile nav attempt ${attempt + 1}: not ready`);
}
console.log('mobile ready:', mobileReady);
await sleep(500);
console.log('mobile menu:', JSON.stringify(await evaluate(`(() => {
  const s = document.getElementById('screen-start');
  const shell = document.querySelector('.start-shell').getBoundingClientRect();
  return {
    touch: document.body.classList.contains('has-touch'),
    w: innerWidth, h: innerHeight,
    fits: shell.top >= 0 && shell.bottom <= innerHeight + 1 && shell.left >= 0 && shell.right <= innerWidth + 1,
    noScroll: s.scrollHeight <= s.clientHeight + 1,
    overflowX: document.documentElement.scrollWidth > innerWidth,
    startVisible: s.classList.contains('visible'),
  };
})()`)));

// Every start page must also fit on mobile (no scroll overflow).
for (const page of ['home', 'garage', 'help', 'credits']) {
  await evaluate(`document.querySelector('.start-tab[data-page="${page}"]').click()`);
  await sleep(200);
  console.log(`mobile page ${page}:`, JSON.stringify(await evaluate(`(() => {
    const p = document.querySelector('[data-page-panel].is-active');
    return { active: p?.dataset.pagePanel, noScroll: p.scrollHeight <= p.clientHeight + 1, overflowX: document.documentElement.scrollWidth > innerWidth };
  })()`)));
}
await evaluate(`document.querySelector('.start-tab[data-page="home"]').click()`);
await sleep(200);

await evaluate(`document.getElementById('btn-start').click()`);
await waitFor('window.__DEV_HUNTER__?.state === "playing"', 90000);
await sleep(900);
console.log('mobile hud:', JSON.stringify(await evaluate(`(() => {
  const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
  const overlap = (a, b) => a && b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const meters = r('.hud-bottom');
  const sels = ['.hud-top', '.speedo-panel', '.minimap-panel', '.hud-bottom', '#touch-boost', '.combo', '.notifications'];
  const boxes2 = sels.map((s) => { const b = r(s); return b && b.w > 0 ? { s, ...b } : null; }).filter(Boolean);
  const hits = [];
  for (let i = 0; i < boxes2.length; i++) for (let j = i + 1; j < boxes2.length; j++) if (overlap(boxes2[i], boxes2[j])) hits.push(boxes2[i].s + ' x ' + boxes2[j].s);
  return {
    touch: document.body.classList.contains('has-touch'),
    speedo: r('.speedo-panel'), minimap: r('.minimap-panel'), meters,
    noBrakeBtn: !document.getElementById('touch-brake'),
    boost: r('#touch-boost'),
    boostOnRight: (() => { const b = r('#touch-boost'); return b && b.x > innerWidth * 0.5; })(),
    meterOverlapsBoost: overlap(meters, r('#touch-boost')),
    hudOverlaps: hits,
    speedoOffscreen: (() => { const b = r('.speedo-panel'); return !b || b.x < 0 || b.x + b.w > innerWidth; })(),
    overflowX: document.documentElement.scrollWidth > innerWidth,
  };
})()`)));

console.log('touch buttons:', JSON.stringify(await evaluate(`(async () => {
  const btn = document.getElementById('touch-boost');
  const fire = (type) => btn.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'touch' }));
  fire('pointerdown'); await new Promise((r) => setTimeout(r, 200));
  const held = window.__DEV_HUNTER__.input.buttonBoost;
  fire('pointerup'); await new Promise((r) => setTimeout(r, 200));
  return { held, released: window.__DEV_HUNTER__.input.buttonBoost };
})()`)));

// Two-thumb play: left-thumb drag (steer + throttle) while right thumb holds BOOST.
console.log('two-thumb drag+boost:', JSON.stringify(await evaluate(`(() => {
  const g = window.__DEV_HUNTER__;
  const canvas = document.getElementById('game-canvas');
  const boostBtn = document.getElementById('touch-boost');
  canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 11, clientX: 140, clientY: 500, pointerType: 'touch', bubbles: true }));
  canvas.dispatchEvent(new PointerEvent('pointermove', { pointerId: 11, clientX: 190, clientY: 360, pointerType: 'touch', bubbles: true }));
  boostBtn.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 12, pointerType: 'touch', bubbles: true }));
  const out = { steer: g.input.steer, speedAxis: g.input.speedAxis, buttonBoost: g.input.buttonBoost };
  boostBtn.dispatchEvent(new PointerEvent('pointerup', { pointerId: 12, pointerType: 'touch', bubbles: true }));
  canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 11, clientX: 190, clientY: 360, pointerType: 'touch', bubbles: true }));
  out.released = !g.input.buttonBoost && g.input.pointerSpeed === 0;
  return out;
})()`)));

console.log('mobile results:', JSON.stringify(await (async () => {
  await evaluate(`window.__DEV_HUNTER__.run.timeLeft = 0.02`);
  await waitFor('window.__DEV_HUNTER__?.state === "over"', 20000);
  await sleep(350);
  return evaluate(`(() => {
    const r = document.getElementById('screen-over').getBoundingClientRect();
    return { fits: r.top >= 0 && r.bottom <= innerHeight + 1, overflowX: document.documentElement.scrollWidth > innerWidth };
  })()`);
})()));

// --- smallest phones (320px): mission line must not truncate -------------
await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
let smallReady = false;
for (let attempt = 0; attempt < 3 && !smallReady; attempt += 1) {
  await evaluate(`window.__navMark = 1`).catch(() => {});
  await send('Page.navigate', { url: GAME_URL });
  smallReady = await waitFor(`!window.__navMark && window.__DEV_HUNTER__?.state === "menu"`, 45000);
  if (!smallReady) console.log(`small nav attempt ${attempt + 1}: not ready`);
}
console.log('small ready:', smallReady);
await sleep(600);
await evaluate(`document.getElementById('btn-start').click()`);
await waitFor('window.__DEV_HUNTER__?.state === "playing"', 45000);
await evaluate(`(() => { const g = window.__DEV_HUNTER__; g.run.mission = { key: 'speed', label: 'TOP SPEED', target: 64, peak: 21.4, peakCombo: 1, startDistance: 0, startNear: 0, startChips: 0 }; g.run.speed = 21.4; })()`);
await sleep(900);
console.log('small hud:', JSON.stringify(await evaluate(`(() => {
  const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
  const overlap = (a, b) => a && b && a.w > 0 && b.w > 0 && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const sels = ['.hud-top', '.speedo-panel', '.hud-bottom', '#touch-boost', '.combo', '.notifications'];
  const boxes = sels.map((s) => { const b = r(s); return b && b.w > 0 ? { s, ...b } : null; }).filter(Boolean);
  const hits = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i], boxes[j])) hits.push(boxes[i].s + ' x ' + boxes[j].s);
  const mt = document.querySelector('.mission-text');
  return { hits, missionTruncated: mt ? mt.scrollWidth > mt.clientWidth + 1 : null, missionText: mt?.textContent, overflowX: document.documentElement.scrollWidth > innerWidth };
})()`)));
await evaluate(`window.__DEV_HUNTER__.run.timeLeft = 0.02`);
await waitFor('window.__DEV_HUNTER__?.state === "over"', 20000);
await sleep(350);
console.log('small results:', JSON.stringify(await evaluate(`(() => {
  const btnsInView = [...document.querySelectorAll('#screen-over button')].every((b) => { const r = b.getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1; });
  return { btnsInView };
})()`)));

// --- landscape phone (short height): start pages + pause/results fit -----
await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
// Re-navigating right after the mobile run can occasionally stall module
// boot in headless SwiftShader; retry the navigation a few times.
let landscapeReady = false;
for (let attempt = 0; attempt < 3 && !landscapeReady; attempt += 1) {
  await evaluate(`window.__navMark = 1`).catch(() => {});
  await send('Page.navigate', { url: GAME_URL });
  landscapeReady = await waitFor(`!window.__navMark && window.__DEV_HUNTER__?.state === "menu"`, 45000);
  if (!landscapeReady) console.log(`landscape nav attempt ${attempt + 1}: not ready`);
}
console.log('landscape ready:', landscapeReady, JSON.stringify(await evaluate(`({
  dh: !!window.__DEV_HUNTER__, state: window.__DEV_HUNTER__?.state,
  err: document.querySelector('.error-panel')?.innerText?.slice(0, 300),
})`).catch(() => ({}))));
await sleep(1200);
for (const page of ['home', 'garage', 'help', 'credits']) {
  await evaluate(`document.querySelector('.start-tab[data-page="${page}"]').click()`);
  await sleep(200);
  console.log(`landscape page ${page}:`, JSON.stringify(await evaluate(`(() => {
    const p = document.querySelector('[data-page-panel].is-active');
    const s = document.getElementById('screen-start');
    return { active: p?.dataset.pagePanel, noScroll: s.scrollHeight <= s.clientHeight + 1 && p.scrollHeight <= p.clientHeight + 1, overflowX: document.documentElement.scrollWidth > innerWidth };
  })()`)));
}
await evaluate(`document.querySelector('.start-tab[data-page="home"]').click()`);
await evaluate(`document.getElementById('btn-start').click()`);
const landscapePlaying = await waitFor('window.__DEV_HUNTER__?.state === "playing"', 90000);
console.log('landscape playing:', landscapePlaying);
await sleep(800);
console.log('landscape hud:', JSON.stringify(await evaluate(`(() => {
  const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
  const overlap = (a, b) => a && b && a.w > 0 && b.w > 0 && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const sels = ['.hud-top', '.speedo-panel', '.minimap-panel', '.hud-bottom', '#touch-boost'];
  const boxes = sels.map((s) => { const b = r(s); return b && b.w > 0 ? { s, ...b } : null; }).filter(Boolean);
  const hits = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlap(boxes[i], boxes[j])) hits.push(boxes[i].s + ' x ' + boxes[j].s);
  return { hits, speedo: r('.speedo-panel'), minimap: r('.minimap-panel'), meters: r('.hud-bottom') };
})()`)));
await evaluate(`if (window.__DEV_HUNTER__?.run) window.__DEV_HUNTER__.run.timeLeft = 0.02`);
await waitFor('window.__DEV_HUNTER__?.state === "over"', 20000);
await sleep(350);
console.log('landscape results panel:', JSON.stringify(await evaluate(`(() => {
  const p = document.querySelector('.panel-results').getBoundingClientRect();
  // Buttons must be inside the viewport, not just the panel box: at short
  // heights a centered flex panel with overflow hidden clipped them away.
  const btnsInView = [...document.querySelectorAll('#screen-over button')].every((b) => {
    const r = b.getBoundingClientRect();
    return r.top >= -1 && r.bottom <= innerHeight + 1;
  });
  return { top: Math.round(p.top), bottom: Math.round(p.bottom), fits: p.top >= 0 && p.bottom <= innerHeight + 1, btnsInView };
})()`)));

console.log('console errors:', errors.length, JSON.stringify(errors.slice(0, 6)));
console.log('failed requests:', failed.length, JSON.stringify(failed.slice(0, 6)));
ws.close();
