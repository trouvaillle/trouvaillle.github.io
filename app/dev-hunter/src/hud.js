// HUD: speedometer, timer ring, score/combo, damage/boost, minimap, screens.
import { CAR_CATALOG, CONFIG, ROAD_HALF } from './config.js';
import { clamp, clamp01, fmtInt, formatDistance, roundRect } from './utils.js';

const $ = (id) => document.getElementById(id);

function setText(el, value) {
  if (el && el.textContent !== value) el.textContent = value;
}

function setStyle(el, prop, value) {
  if (el && el.style[prop] !== value) el.style[prop] = value;
}

export class Hud {
  constructor({ onStart, onSelectCar, onResume, onRestart, onQuit, onMute, getSelectedCar } = {}) {
    this.onStart = onStart;
    this.onSelectCar = onSelectCar;
    this.onResume = onResume;
    this.onRestart = onRestart;
    this.onQuit = onQuit;
    this.onMute = onMute;
    this.getSelectedCar = getSelectedCar;

    this.el = {
      hud: $('hud'),
      districtEn: $('district-en'),
      districtKo: $('district-ko'),
      district: $('district'),
      distance: $('hud-distance'),
      time: $('hud-time'),
      ring: $('ring-progress'),
      score: $('hud-score'),
      combo: $('hud-combo'),
      comboValue: $('hud-combo-val'),
      comboBar: $('hud-combo-bar'),
      best: $('hud-best'),
      speed: $('hud-speed'),
      gear: $('hud-gear'),
      hp: $('hud-hp-fill'),
      hpText: $('hud-hp-text'),
      boost: $('hud-boost-fill'),
      boostText: $('hud-boost-text'),
      checkpointFill: $('checkpoint-fill'),
      checkpointLabel: $('checkpoint-label'),
      mission: $('hud-mission'),
      notices: $('notifications'),
      damage: $('damage-vignette'),
      speedo: $('speedo-canvas'),
      minimap: $('minimap'),
      screenStart: $('screen-start'),
      screenPause: $('screen-pause'),
      screenOver: $('screen-over'),
      loader: $('loader'),
      loaderBar: $('loader-bar'),
      loaderText: $('loader-text'),
      garage: $('garage-list'),
      startBtn: $('btn-start'),
      resumeBtn: $('btn-resume'),
      restartBtns: Array.from(document.querySelectorAll('.js-restart')),
      quitBtns: Array.from(document.querySelectorAll('.js-quit')),
      muteBtn: $('btn-mute'),
      overScore: $('over-score'),
      overBest: $('over-best'),
      overDistance: $('over-distance'),
      overTop: $('over-top'),
      overNear: $('over-near'),
      overChips: $('over-chips'),
      overReason: $('over-reason'),
      overNewBest: $('over-newbest'),
      startBest: $('start-best'),
      startCarName: $('start-car-name'),
      startTabs: Array.from(document.querySelectorAll('.start-tab')),
      startPages: Array.from(document.querySelectorAll('[data-page-panel]')),
      fps: $('hud-fps'),
      touchBoost: $('touch-boost'),
    };

    this.selectedCar = getSelectedCar ? getSelectedCar() : CAR_CATALOG[0].key;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.lastSpeedKmh = -1;
    this.lastGear = '';
    this.lastTime = '';
    this.lastHp = -1;
    this.lastBoost = -1;
    this.noticeCount = 0;
    this.comboTimer = 0;
    this.setupCanvas(this.el.speedo, 280, 280);
    this.setupCanvas(this.el.minimap, 190, 250);
    this.buildGarage();
    this.bindUi();
    this.touch = window.matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('has-touch', this.touch);
  }

  setupCanvas(canvas, width, height) {
    if (!canvas) return;
    // Backing store only: CSS sizes the canvas to its panel (100%), which
    // keeps the speedo/minimap responsive without transform-scaling hacks.
    // Drawing code uses a fixed logical size (width/height) via setTransform.
    canvas.width = Math.round(width * this.dpr);
    canvas.height = Math.round(height * this.dpr);
  }

  bindUi() {
    const { startBtn, resumeBtn, restartBtns, quitBtns, muteBtn } = this.el;
    startBtn?.addEventListener('click', () => this.onStart?.(this.selectedCar));
    resumeBtn?.addEventListener('click', () => this.onResume?.());
    for (const btn of restartBtns || []) btn.addEventListener('click', () => this.onRestart?.());
    for (const btn of quitBtns || []) btn.addEventListener('click', () => this.onQuit?.());
    muteBtn?.addEventListener('click', () => this.toggleMute());
    // Start-screen depth pages: DRIVE / GARAGE / HOW TO / CREDITS tabs.
    // Only one page is visible at a time, so the first screen always fits
    // 100% x 100% with no scrolling instead of stacking every panel.
    for (const tab of this.el.startTabs) {
      tab.addEventListener('click', () => {
        this.showStartPage(tab.dataset.page);
        this.onMute?.('ui');
      });
    }
    for (const goto of document.querySelectorAll('[data-goto-page]')) {
      goto.addEventListener('click', () => this.showStartPage(goto.dataset.gotoPage));
    }
    // H toggles the help page on the start screen; Esc returns home.
    window.addEventListener('keydown', (event) => {
      if (!this.el.screenStart?.classList.contains('visible')) return;
      if (event.code === 'KeyH') {
        const onHelp = this.el.startPages.some(
          (p) => p.dataset.pagePanel === 'help' && p.classList.contains('is-active')
        );
        this.showStartPage(onHelp ? 'home' : 'help');
      } else if (event.code === 'Escape') {
        this.showStartPage('home');
      }
    });

    const bindHold = (el, name) => {
      if (!el) return;
      const down = (event) => {
        event.preventDefault();
        el.classList.add('active');
        this.onHold?.(name, true);
      };
      const up = (event) => {
        event.preventDefault();
        el.classList.remove('active');
        this.onHold?.(name, false);
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };
    bindHold(this.el.touchBoost, 'boost');
  }

  setHoldHandler(fn) {
    this.onHold = fn;
  }

  buildGarage() {
    const list = this.el.garage;
    if (!list) return;
    list.innerHTML = '';
    for (const car of CAR_CATALOG) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'car-card';
      card.dataset.car = car.key;
      card.style.setProperty('--accent', car.accent);
      const stats = car.stat
        .map((v, i) => `<span class="stat" style="--v:${v}"><i></i><em>${['SPD', 'ACC', 'GRP'][i]}</em></span>`)
        .join('');
      card.innerHTML = `
        <div class="car-card-glow"></div>
        <div class="car-card-head">
          <span class="car-tag">${car.tag}</span>
          <span class="car-han">${car.han}</span>
        </div>
        <strong class="car-name">${car.name}</strong>
        <p class="car-desc">${car.desc}</p>
        <div class="car-stats">${stats}</div>
        <div class="car-check">SELECTED</div>
      `;
      card.addEventListener('click', () => this.selectCar(car.key));
      list.appendChild(card);
    }
    this.selectCar(this.selectedCar, false);
  }

  selectCar(key, notify = true) {
    this.selectedCar = key;
    const car = CAR_CATALOG.find((c) => c.key === key) || CAR_CATALOG[0];
    for (const card of document.querySelectorAll('.car-card')) {
      card.classList.toggle('selected', card.dataset.car === car.key);
    }
    setText(this.el.startCarName, `${car.name} / ${car.han}`);
    this.onSelectCar?.(car.key);
    if (notify) this.onMute?.('ui');
  }

  toggleMute() {
    const muted = this.onMute?.('toggle');
    this.el.muteBtn?.classList.toggle('muted', !!muted);
    this.el.muteBtn?.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
    // The icon must reflect state (was stuck on the sounding speaker).
    if (this.el.muteBtn) this.el.muteBtn.textContent = muted ? '🔇' : '🔊';
    return muted;
  }

  setMutedState(muted) {
    this.el.muteBtn?.classList.toggle('muted', muted);
    if (this.el.muteBtn) this.el.muteBtn.textContent = muted ? '🔇' : '🔊';
  }

  setLoading(pct, label = 'LOADING ASSETS') {
    setStyle(this.el.loaderBar, 'width', `${Math.round(clamp01(pct) * 100)}%`);
    setText(this.el.loaderText, `${label} ${Math.round(clamp01(pct) * 100)}%`);
  }

  loadingDone() {
    this.el.loader?.classList.add('done');
  }

  showStartPage(name) {
    let active = name || 'home';
    for (const page of this.el.startPages) {
      const on = page.dataset.pagePanel === active;
      page.classList.toggle('is-active', on);
      page.setAttribute('aria-hidden', on ? 'false' : 'true');
      if (on) active = page.dataset.pagePanel;
    }
    for (const tab of this.el.startTabs) {
      const on = tab.dataset.page === active;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  showScreen(name) {
    const screens = {
      start: this.el.screenStart,
      pause: this.el.screenPause,
      over: this.el.screenOver,
    };
    for (const [key, el] of Object.entries(screens)) {
      if (!el) continue;
      el.classList.toggle('visible', key === name);
      el.setAttribute('aria-hidden', key === name ? 'false' : 'true');
    }
    document.body.classList.toggle('in-menu', name === 'start');
    document.body.classList.toggle('paused', name === 'pause' || name === 'over');
    if (name === 'start') {
      this.showStartPage('home');
      setTimeout(() => {
        this.el.startBtn?.focus({ preventScroll: true });
      }, 120);
    }
    this.clearNotices();
  }

  setBest(best, isRecord = false) {
    setText(this.el.best, fmtInt(best));
    setText(this.el.startBest, fmtInt(best));
    this.el.overNewBest?.classList.toggle('visible', isRecord);
  }

  setDistrict(district) {
    if (!district) return;
    setText(this.el.districtEn, district.en);
    setText(this.el.districtKo, district.name);
    this.el.district?.style.setProperty('--accent', district.accent);
    document.body.style.setProperty('--district', district.accent);
  }

  notify(text, kind = 'info', sub = '') {
    const host = this.el.notices;
    if (!host) return;
    const el = document.createElement('div');
    el.className = `notice notice-${kind}`;
    el.innerHTML = `<strong>${text}</strong>${sub ? `<span>${sub}</span>` : ''}`;
    host.appendChild(el);
    this.noticeCount += 1;
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => {
      el.classList.remove('in');
      el.classList.add('out');
      setTimeout(() => el.remove(), 320);
    }, 1250);
    while (host.children.length > 3) host.firstElementChild?.remove();
  }

  clearNotices() {
    if (this.el.notices) this.el.notices.innerHTML = '';
  }

  flashHit(intensity = 1) {
    const el = this.el.damage;
    if (!el) return;
    el.style.setProperty('--hit', String(clamp(intensity, 0, 1)));
    el.classList.remove('hit');
    void el.offsetWidth;
    el.classList.add('hit');
  }

  update(s) {
    const kmh = Math.max(0, Math.round(s.speedKmh));
    if (kmh !== this.lastSpeedKmh) {
      setText(this.el.speed, String(kmh));
      this.lastSpeedKmh = kmh;
    }
    const gear = s.gear;
    if (gear !== this.lastGear) {
      setText(this.el.gear, gear);
      this.lastGear = gear;
    }
    setText(this.el.score, fmtInt(s.score));
    setText(this.el.distance, formatDistance(s.distance));
    const secs = Math.max(0, s.timeLeft);
    const timeStr = secs < 10 ? secs.toFixed(1) : String(Math.ceil(secs));
    if (timeStr !== this.lastTime) {
      setText(this.el.time, timeStr);
      this.lastTime = timeStr;
    }
    this.el.time?.parentElement?.classList.toggle('danger', secs < 10);

    const ring = this.el.ring;
    if (ring) {
      const len = 2 * Math.PI * 52;
      const frac = clamp01(s.timeLeft / s.timeMax);
      ring.style.strokeDasharray = `${len}`;
      ring.style.strokeDashoffset = `${len * (1 - frac)}`;
      ring.style.stroke = secs < 10 ? '#ff4d5e' : s.accent;
    }

    const hp = clamp(s.hp / CONFIG.player.maxHp, 0, 1);
    if (Math.round(hp * 100) !== this.lastHp) {
      this.lastHp = Math.round(hp * 100);
      setStyle(this.el.hp, 'width', `${this.lastHp}%`);
      setText(this.el.hpText, `${this.lastHp}%`);
      this.el.hp?.classList.toggle('low', hp < 0.3);
      this.el.hp?.classList.toggle('critical', hp < 0.15);
    }
    const boost = clamp01(s.boost / 100);
    if (Math.round(boost * 100) !== this.lastBoost) {
      this.lastBoost = Math.round(boost * 100);
      setStyle(this.el.boost, 'width', `${this.lastBoost}%`);
      setText(this.el.boostText, `${this.lastBoost}%`);
      this.el.boost?.classList.toggle('ready', this.lastBoost >= 35);
    }
    this.el.boost?.classList.toggle('burning', !!s.boostActive);

    const comboVisible = s.combo > 1;
    this.el.combo?.classList.toggle('visible', comboVisible);
    if (comboVisible) {
      setText(this.el.comboValue, `x${s.combo}`);
      const bar = this.el.comboBar;
      if (bar) bar.style.transform = `scaleX(${clamp01(s.comboTime / CONFIG.gameplay.comboWindow)})`;
    }

    const cpFrac = clamp01(s.checkpointProgress);
    if (this.el.checkpointFill) this.el.checkpointFill.style.transform = `scaleX(${cpFrac})`;
    setText(this.el.checkpointLabel, `NEXT CHECKPOINT ${formatDistance(s.checkpointRemaining)}`);
    setText(this.el.mission, s.missionText || '—');

    this.drawSpeedo(s);
    this.drawMinimap(s);
  }

  drawSpeedo(s) {
    const canvas = this.el.speedo;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = this.dpr;
    const W = canvas.width / dpr;
    const H = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H / 2 + 6;
    const radius = 92;
    const start = Math.PI * 0.78;
    const sweep = Math.PI * 1.44;
    const maxKmh = Math.round(CONFIG.player.boostSpeed * 3.6);

    ctx.lineCap = 'round';
    // outer ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius, start, start + sweep);
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 7;
    ctx.stroke();

    // ticks
    for (let i = 0; i <= 16; i += 1) {
      const t = i / 16;
      const a = start + sweep * t;
      const inner = radius - 13;
      const outer = radius - (i % 4 === 0 ? 21 : 17);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = i % 4 === 0 ? 2.2 : 1.3;
      ctx.stroke();
    }

    // speed arc
    const kmh = Math.max(0, s.speedKmh);
    const frac = clamp01(kmh / maxKmh);
    if (frac > 0.001) {
      const grad = ctx.createLinearGradient(cx - radius, cy, cx + radius, cy);
      grad.addColorStop(0, s.accent || '#5ee7ff');
      grad.addColorStop(0.55, '#9bf0ff');
      grad.addColorStop(1, '#ff5b6e');
      ctx.beginPath();
      ctx.arc(cx, cy, radius, start, start + sweep * frac);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 7;
      ctx.shadowColor = s.accent || '#5ee7ff';
      ctx.shadowBlur = s.boostActive ? 18 : 9;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    // boost ring
    const bFrac = clamp01(s.boost / 100);
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 34, start, start + sweep);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 3;
    ctx.stroke();
    if (bFrac > 0.001) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius - 34, start, start + sweep * bFrac);
      ctx.strokeStyle = bFrac > 0.9 ? '#ffe66d' : 'rgba(120,220,255,0.85)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // needle
    const angle = start + sweep * frac;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 24, cy + Math.sin(angle) * 24);
    ctx.lineTo(cx + Math.cos(angle) * (radius - 24), cy + Math.sin(angle) * (radius - 24));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // hub
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fill();
  }

  drawMinimap(s) {
    const canvas = this.el.minimap;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = this.dpr;
    const W = canvas.width / dpr;
    const H = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const padX = 16;
    const roadW = W - padX * 2;
    const playerZ = 0;
    const viewBehind = 40;
    const viewAhead = 300;
    const zToY = (z) => H - 24 - ((z - playerZ + viewBehind) / (viewAhead + viewBehind)) * (H - 44);

    // road body
    const top = zToY(viewAhead);
    const bottom = zToY(-viewBehind);
    roundRect(ctx, padX, top, roadW, bottom - top, 6);
    ctx.fillStyle = 'rgba(14,20,28,0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // lane lines
    for (let i = 1; i < CONFIG.road.lanes; i += 1) {
      const x = padX + (roadW * i) / CONFIG.road.lanes;
      ctx.beginPath();
      ctx.setLineDash([6, 8]);
      ctx.moveTo(x, top + 4);
      ctx.lineTo(x, bottom - 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // checkpoint gate
    if (typeof s.nextGateZ === 'number') {
      const y = zToY(s.nextGateZ);
      if (y > top - 2 && y < H) {
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(padX + roadW, y);
        ctx.strokeStyle = s.accent || '#5ee7ff';
        ctx.lineWidth = 2;
        ctx.shadowColor = s.accent || '#5ee7ff';
        ctx.shadowBlur = 8;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    }

    // World +X appears on the LEFT of the 3D view (camera faces +Z), so the
    // radar mirrors x to match what the player sees on screen.
    // pickups
    for (const p of s.pickups || []) {
      const y = zToY(p.z);
      if (y < top || y > bottom) continue;
      const x = padX + roadW * (0.5 - p.x / (ROAD_HALF * 2));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = p.type === 'repair' ? '#7dffb0' : '#ffe66d';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 6;
      ctx.fillRect(-2.2, -2.2, 4.4, 4.4);
      ctx.restore();
    }

    // traffic
    for (const car of s.traffic || []) {
      const y = zToY(car.z);
      if (y < top || y > bottom) continue;
      const x = padX + roadW * (0.5 - car.x / (ROAD_HALF * 2));
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = car.color || '#ff8a5c';
      ctx.fill();
    }

    // player
    const py = zToY(playerZ);
    const px = padX + roadW * (0.5 - s.playerX / (ROAD_HALF * 2));
    ctx.beginPath();
    ctx.moveTo(px, py - 6);
    ctx.lineTo(px - 4.4, py + 5);
    ctx.lineTo(px + 4.4, py + 5);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = s.accent || '#5ee7ff';
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;

    // header
    ctx.font = '600 9px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.textAlign = 'left';
    ctx.fillText('RADAR', padX, top - 6);
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(viewAhead)}m`, padX + roadW, top - 6);
  }

  showResults(data) {
    setText(this.el.overScore, fmtInt(data.score));
    setText(this.el.overBest, fmtInt(data.best));
    setText(this.el.overDistance, formatDistance(data.distance));
    setText(this.el.overTop, `${Math.round(data.topSpeed * 3.6)} km/h`);
    setText(this.el.overNear, String(data.nearMisses));
    setText(this.el.overChips, String(data.chips));
    setText(
      this.el.overReason,
      data.missions > 0 ? `${data.reason} · ${data.missions} MISSION${data.missions === 1 ? '' : 'S'}` : data.reason,
    );
    this.el.overNewBest?.classList.toggle('visible', !!data.newBest);
    this.setBest(data.best, data.newBest);
    this.showScreen('over');
  }
}
