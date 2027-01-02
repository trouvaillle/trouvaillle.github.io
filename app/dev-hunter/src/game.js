// Dev Hunter 3D — game orchestration: state machine, driving physics, traffic,
// pickups, checkpoints, scoring, camera, rendering loop.
import * as THREE from 'three';
import {
  CAR_CATALOG,
  CONFIG,
  DISTRICTS,
  LANE_X,
  MISSIONS,
  ROAD_HALF,
  districtForZ,
  weightedTraffic,
} from './config.js';
import { AssetLibrary } from './assets.js';
import { World } from './world.js';
import { CarFactory } from './vehicles.js';
import { ParticleField, PostFX } from './effects.js';
import { GameAudio } from './audio.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { clamp, clamp01, damp, fmtInt, lerp, pick, rand, randInt } from './utils.js';

const STEP = 1 / 120;
const CAR_STORAGE = 'devhunter.car.v2';

const PICKUP_STYLE = {
  chip: { color: 0x5ee7ff, glow: 0x2ad8ff },
  repair: { color: 0x7dffb0, glow: 0x33ff99 },
};

export class Game {
  constructor({ canvas }) {
    this.canvas = canvas;
    this.state = 'loading';
    this.selectedCar = localStorage.getItem(CAR_STORAGE) || CAR_CATALOG[0].key;
    if (!CAR_CATALOG.some((c) => c.key === this.selectedCar)) this.selectedCar = CAR_CATALOG[0].key;
    this.best = Number(localStorage.getItem(CONFIG.storageKey) || 0) || 0;
    this.audio = new GameAudio();
    this.input = new Input(canvas);
    this.clock = { last: 0, acc: 0, time: 0 };
    this.traffic = [];
    this.pickups = [];
    this.shake = 0;
    this.offroad = 0;
    this.boosting = false;
    this.menuAngle = 0;
    this.frames = [];
    this.lastQualityCheck = 0;
    this.lastEventTime = 0;
    this.tmpVec = new THREE.Vector3();
    this.tmpVec2 = new THREE.Vector3();
    this.tmpColor = new THREE.Color();
    this.run = this.freshRun();
  }

  freshRun() {
    return {
      x: 0,
      z: 0,
      speed: 0,
      lateral: 0,
      hp: CONFIG.player.maxHp,
      boost: 40,
      boostActive: false,
      timeLeft: CONFIG.gameplay.startTime,
      score: 0,
      combo: 1,
      comboTimer: 0,
      distance: 0,
      nearMisses: 0,
      chips: 0,
      topSpeed: 0,
      gateIndex: 0,
      invuln: 0,
      startZ: 0,
      braking: false,
      speedAxis: 0,
      boostSound: false,
      nextPickupZ: 150,
      hitCooldown: 0,
      mission: null,
      missionsDone: 0,
      crashedSinceGate: false,
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Boot                                                                     */
  /* ------------------------------------------------------------------------ */

  async init() {
    this.detectQuality();
    this.setupRenderer();
    this.setupScene();
    this.setupPost();
    this.setupHud();
    this.bindInput();

    this.assets = new AssetLibrary(this.renderer);
    await this.assets.load((pct) => this.hud.setLoading(pct * 0.94, 'LOADING CITY'));

    this.world = new World({
      scene: this.scene,
      assets: this.assets,
      quality: this.quality,
      renderer: this.renderer,
    });
    this.world.init(0);

    this.factory = new CarFactory(this.assets);
    this.buildPickupTemplates();

    this.hud.setLoading(0.98, 'BUILDING WORLD');
    this.hud.setBest(this.best);
    this.hud.setDistrict(DISTRICTS[0]);

    this.createPreviewCar(this.selectedCar);
    this.hud.loadingDone();
    this.state = 'menu';
    this.hud.showScreen('start');
    this.hud.setMutedState(this.audio.muted);

    if (this.assets.failed.length) {
      console.warn('[dev-hunter] some assets failed to load', JSON.stringify(this.assets.failed));
    }

    window.addEventListener('resize', () => this.handleResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });
    this.handleResize();
    this.clock.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  detectQuality() {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const dpr = window.devicePixelRatio || 1;
    let name = 'high';
    if (coarse || small) name = 'medium';
    if (coarse && small && dpr > 2.5) name = 'low';
    this.qualityName = name;
    this.quality = CONFIG.quality[name];
  }

  setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.info.autoReset = true;
  }

  setupScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      CONFIG.camera.fov,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.5,
      1400,
    );
    this.camera.position.set(0, CONFIG.camera.height, -CONFIG.camera.back);
    this.camera.lookAt(0, 1, 20);
    this.cameraTarget = this.camera.position.clone();
    this.cameraLook = new THREE.Vector3(0, 1, 20);
  }

  setupHud() {
    this.hud = new Hud({
      getSelectedCar: () => this.selectedCar,
      onStart: (key) => this.startRun(key),
      onSelectCar: (key) => this.chooseCar(key),
      onResume: () => this.resume(),
      onRestart: () => this.startRun(this.selectedCar),
      onQuit: () => this.quitToMenu(),
      onMute: (kind) => {
        if (kind === 'toggle') {
          const muted = this.audio.toggleMute();
          return muted;
        }
        if (kind === 'ui') this.audio.ui('tap');
        return undefined;
      },
    });
    this.hud.setHoldHandler((name, value) => {
      this.audio.init();
      this.input.setButton(name, value);
    });
    this.countdownEl = document.getElementById('countdown');
  }

  bindInput() {
    this.input.on('pause', () => {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
    });
    this.input.on('restart', () => {
      if (this.state === 'over' || this.state === 'paused') this.startRun(this.selectedCar);
    });
    this.input.on('confirm', () => {
      if (this.state === 'menu' || this.state === 'over') this.startRun(this.selectedCar);
      else if (this.state === 'paused') this.resume();
    });
    this.input.on('mute', () => {
      this.hud.toggleMute();
    });
    this.input.on('boostPressed', () => {
      this.audio.init();
    });
    this.input.on('pointerdown', () => {
      this.audio.init();
    });
  }

  chooseCar(key) {
    this.selectedCar = key;
    localStorage.setItem(CAR_STORAGE, key);
    if (this.state === 'menu') this.createPreviewCar(key);
  }

  /* ------------------------------------------------------------------------ */
  /* Cars                                                                     */
  /* ------------------------------------------------------------------------ */

  createPreviewCar(key) {
    if (this.player) {
      this.scene.remove(this.player.group);
      this.player = null;
    }
    const spec = CAR_CATALOG.find((c) => c.key === key) || CAR_CATALOG[0];
    const instance = this.factory.create(key, { player: true, accent: spec.accent });
    instance.group.position.set(0, 0, 0);
    instance.group.rotation.y = Math.PI * 0.16;
    this.scene.add(instance.group);
    this.player = instance;
    this.previewSpin = 0;
  }

  createPlayerCar(key) {
    if (this.player) this.scene.remove(this.player.group);
    const spec = CAR_CATALOG.find((c) => c.key === key) || CAR_CATALOG[0];
    this.playerSpec = spec;
    const instance = this.factory.create(key, { player: true, accent: spec.accent });
    instance.group.position.set(0, 0, 0);
    this.scene.add(instance.group);
    this.player = instance;
  }

  /* ------------------------------------------------------------------------ */
  /* Pickups                                                                  */
  /* ------------------------------------------------------------------------ */

  buildPickupTemplates() {
    const geo = new THREE.OctahedronGeometry(0.62, 0);
    const ringGeo = new THREE.TorusGeometry(0.95, 0.045, 6, 24);
    this.pickupTemplates = {};
    for (const [type, style] of Object.entries(PICKUP_STYLE)) {
      const core = new THREE.MeshStandardMaterial({
        color: style.color,
        emissive: style.color,
        emissiveIntensity: 1.6,
        roughness: 0.25,
        metalness: 0.4,
        toneMapped: true,
      });
      const ring = new THREE.MeshBasicMaterial({ color: style.glow, transparent: true, opacity: 0.75, toneMapped: false });
      this.pickupTemplates[type] = { core, ring, geo, ringGeo };
    }
    this.pickupGlow = new THREE.SpriteMaterial({
      map: this.makeGlowTexture(),
      color: 0x7fe9ff,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.pickupGlowGreen = this.pickupGlow.clone();
    this.pickupGlowGreen.color.set(0x7dffb0);
  }

  makeGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  spawnPickup(type, lane, z) {
    const template = this.pickupTemplates[type];
    const group = new THREE.Group();
    const core = new THREE.Mesh(template.geo, template.core);
    core.castShadow = false;
    group.add(core);
    const ring = new THREE.Mesh(template.ringGeo, template.ring);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    const sprite = new THREE.Sprite(type === 'repair' ? this.pickupGlowGreen : this.pickupGlow);
    sprite.scale.set(3.4, 3.4, 1);
    group.add(sprite);
    group.position.set(LANE_X[lane], 1.15, z);
    this.scene.add(group);
    this.pickups.push({ group, type, lane, z, spin: Math.random() * 6, taken: false });
  }

  ensurePickups() {
    const r = this.run;
    const ahead = r.z + 620;
    while (r.nextPickupZ < ahead) {
      const z = r.nextPickupZ;
      const roll = Math.random();
      const lane = randInt(0, CONFIG.road.lanes - 1);
      if (roll < 0.2) {
        this.spawnPickup('repair', lane, z);
      } else if (roll < 0.6) {
        for (let i = 0; i < 4; i += 1) this.spawnPickup('chip', lane, z + i * 7);
      } else {
        this.spawnPickup('chip', lane, z);
        if (Math.random() < 0.5) this.spawnPickup('chip', (lane + 1) % CONFIG.road.lanes, z + 4);
      }
      r.nextPickupZ += CONFIG.gameplay.pickupSpacing * rand(0.85, 1.2);
    }
    if (this.pickups.length > 60) {
      for (const p of this.pickups.splice(0, this.pickups.length - 60)) {
        this.scene.remove(p.group);
      }
    }
  }

  updatePickups(dt, time) {
    const r = this.run;
    const px = r.x;
    const pz = r.z;
    const halfW = this.player.width * 0.5 + 0.9;
    for (let i = this.pickups.length - 1; i >= 0; i -= 1) {
      const p = this.pickups[i];
      p.spin += dt * 1.8;
      p.group.rotation.y = p.spin;
      p.group.rotation.z = Math.sin(time * 1.6 + p.z) * 0.2;
      p.group.position.y = 1.15 + Math.sin(time * 2.2 + p.z * 0.4) * 0.22;

      if (p.z < pz - 30) {
        this.scene.remove(p.group);
        this.pickups.splice(i, 1);
        continue;
      }
      if (p.taken) continue;

      const dz = p.z - pz;
      if (dz < 3.4 && dz > -2.6 && Math.abs(p.group.position.x - px) < halfW) {
        p.taken = true;
        this.scene.remove(p.group);
        this.pickups.splice(i, 1);
        this.collectPickup(p);
      }
    }
  }

  collectPickup(pickup) {
    const r = this.run;
    const pos = this.tmpVec.copy(pickup.group.position);
    if (pickup.type === 'repair') {
      r.hp = Math.min(CONFIG.player.maxHp, r.hp + CONFIG.gameplay.repairHp);
      this.particles.emit(pos, { count: 22, color: [0x7dffb0, 0xc8ffe0], speed: 5, size: 18, life: 0.7, gravity: -2 });
      this.audio.repair();
      this.hud.notify('REPAIR', 'repair', `+${CONFIG.gameplay.repairHp} HULL`);
    } else {
      const gain = Math.round(CONFIG.gameplay.chipScore * r.combo);
      r.score += gain;
      r.chips += 1;
      r.boost = Math.min(100, r.boost + CONFIG.gameplay.chipBoost);
      r.combo = Math.min(CONFIG.gameplay.comboMax, r.combo + 1);
      r.comboTimer = CONFIG.gameplay.comboWindow;
      this.particles.emit(pos, { count: 20, color: [0x5ee7ff, 0xd8fbff, 0x7dffb0], speed: 5.5, size: 15, life: 0.6, gravity: -3 });
      this.audio.pickup();
      this.hud.notify(`DATA +${gain}`, 'chip', '+BOOST');
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Traffic                                                                  */
  /* ------------------------------------------------------------------------ */

  clearTraffic() {
    for (const car of this.traffic) this.scene.remove(car.group);
    this.traffic.length = 0;
  }

  laneFree(lane, z, ignore = null, gap = 22) {
    for (const car of this.traffic) {
      if (car === ignore || car.dead) continue;
      if (car.lane === lane && Math.abs(car.z - z) < gap) return false;
    }
    return true;
  }

  spawnTraffic(z, laneHint = null) {
    const type = weightedTraffic(Math.random);
    let lane = laneHint !== null ? laneHint : randInt(0, CONFIG.road.lanes - 1);
    let attempts = 0;
    while (!this.laneFree(lane, z, null, 26) && attempts < 8) {
      lane = randInt(0, CONFIG.road.lanes - 1);
      attempts += 1;
    }
    if (attempts >= 8) return false;
    const instance = this.factory.create(type.key);
    this.factory.decorateTraffic(instance.group);
    instance.group.position.set(LANE_X[lane], 0, z);
    this.scene.add(instance.group);
    this.traffic.push({
      instance,
      group: instance.group,
      width: instance.width,
      length: instance.length,
      lane,
      x: LANE_X[lane],
      z,
      speed: rand(type.speed[0], type.speed[1]),
      baseSpeed: 0,
      passed: false,
      dead: false,
      laneTimer: rand(3, 10) / (1 + (this.run?.gateIndex || 0) * 0.05),
      spin: 0,
      brakeTimer: rand(1, 4),
      braking: false,
    });
    const car = this.traffic[this.traffic.length - 1];
    car.baseSpeed = car.speed;
    return true;
  }

  spawnInitialTraffic() {
    const r = this.run;
    for (let i = 0; i < CONFIG.traffic.countStart; i += 1) {
      const z = r.z + 100 + i * 34 + rand(-8, 8);
      this.spawnTraffic(z);
    }
  }

  updateTraffic(dt) {
    const r = this.run;
    const desired = Math.min(
      CONFIG.traffic.countMax,
      Math.round(
        CONFIG.traffic.countStart +
          (r.distance / 1000) * CONFIG.traffic.countPerKm +
          r.gateIndex * CONFIG.gameplay.heatPerGate,
      ),
    );
    let alive = 0;
    for (const car of this.traffic) if (!car.dead) alive += 1;

    if (alive < desired) {
      const z = r.z + rand(CONFIG.traffic.spawnMin, CONFIG.traffic.spawnMax);
      this.spawnTraffic(z);
    }

    for (let i = this.traffic.length - 1; i >= 0; i -= 1) {
      const car = this.traffic[i];
      if (car.dead) {
        car.deathTimer -= dt;
        car.group.position.addScaledVector(car.velocity, dt);
        car.velocity.y -= 14 * dt;
        if (car.group.position.y < 0) {
          car.group.position.y = 0;
          car.velocity.y *= -0.35;
          car.velocity.x *= 0.7;
          car.velocity.z *= 0.7;
        }
        car.group.rotation.x += car.spinX * dt;
        car.group.rotation.y += car.spinY * dt;
        car.group.rotation.z += car.spinZ * dt;
        if (car.deathTimer <= 0) {
          this.scene.remove(car.group);
          this.traffic.splice(i, 1);
        }
        continue;
      }

      car.z += car.speed * dt;

      // follow the car in front a little
      let gapAhead = Infinity;
      for (const other of this.traffic) {
        if (other === car || other.dead || other.lane !== car.lane) continue;
        const dz = other.z - car.z;
        if (dz > 0 && dz < gapAhead) gapAhead = dz;
      }
      const targetSpeed = gapAhead < 14 ? Math.max(8, car.baseSpeed * 0.55) : car.baseSpeed;
      car.speed = damp(car.speed, targetSpeed, 2.4, dt);
      const braking = targetSpeed < car.baseSpeed - 0.6;
      if (braking !== car.braking) {
        car.braking = braking;
        this.factory.setBrake(car.instance, braking);
      }

      // occasional lane change
      car.laneTimer -= dt;
      if (car.laneTimer <= 0) {
        car.laneTimer = rand(5, 14) / (1 + r.gateIndex * 0.05);
        if (Math.random() < 0.4) {
          const dir = Math.random() < 0.5 ? -1 : 1;
          const next = clamp(car.lane + dir, 0, CONFIG.road.lanes - 1);
          if (next !== car.lane && this.laneFree(next, car.z, car, 30)) car.lane = next;
        }
      }
      car.x = damp(car.x, LANE_X[car.lane], 2.6, dt);
      car.group.position.x = car.x;
      car.group.position.z = car.z;
      car.group.rotation.z = damp(car.group.rotation.z, clamp((LANE_X[car.lane] - car.x) * -0.05, -0.08, 0.08), 4, dt);
      this.factory.spin(car.instance, car.speed, dt);

      if (car.z < r.z - CONFIG.traffic.despawnBehind || car.z > r.z + CONFIG.traffic.despawnAhead) {
        this.scene.remove(car.group);
        this.traffic.splice(i, 1);
      }
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Run lifecycle                                                            */
  /* ------------------------------------------------------------------------ */

  async startRun(carKey) {
    this.audio.init();
    this.audio.resume();
    this.selectedCar = carKey;
    localStorage.setItem(CAR_STORAGE, carKey);

    this.clearTraffic();
    for (const p of this.pickups) this.scene.remove(p.group);
    this.pickups.length = 0;
    if (this.particles) this.particles.clear();

    this.createPlayerCar(carKey);
    this.run = this.freshRun();
    this.run.startZ = 0;
    this.run.z = 0;
    this.run.speed = CONFIG.player.startSpeed;
    this.run.boost = 40;
    this.run.mission = this.newMission(null);

    this.world.update(0, 0, 0);
    this.spawnInitialTraffic();
    this.run.nextPickupZ = 160;
    this.ensurePickups();

    this.hud.showScreen(null);
    this.hud.setDistrict(DISTRICTS[0]);
    this.hud.clearNotices();

    this.countdownT = 2.5;
    this.state = 'countdown';
    if (this.countdownEl) {
      this.countdownEl.classList.add('show');
      this.countdownEl.querySelector('.countdown-text').textContent = '3';
    }
    this.boosting = false;
    this.shake = 0;
    this.offroad = 0;
    this.menuAngle = 0;
    this.camera.position.set(this.run.x * 0.7, CONFIG.camera.height + 1.2, -CONFIG.camera.back - 2);
    this.cameraLook.set(0, 1.2, 18);
    this.hud.update(this.hudState());
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.audio.suspend();
    this.postFX?.setSpeed({ speed: 0, boost: 0, damage: 0, time: this.clock.time });
    this.hud.showScreen('pause');
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.audio.resume();
    this.hud.showScreen(null);
    this.clock.last = performance.now();
    this.clock.acc = 0;
  }

  quitToMenu() {
    this.state = 'menu';
    this.clearTraffic();
    for (const p of this.pickups) this.scene.remove(p.group);
    this.pickups.length = 0;
    this.run = this.freshRun();
    this.createPreviewCar(this.selectedCar);
    this.world.update(0, 0, 0);
    this.hud.showScreen('start');
    this.hud.setBest(this.best);
    this.hud.setDistrict(DISTRICTS[0]);
    this.audio.suspend();
    this.countdownEl?.classList.remove('show');
    this.postFX?.setSpeed({ speed: 0, boost: 0, damage: 0, time: this.clock.time });
  }

  endRun(reason) {
    if (this.state === 'over') return;
    this.state = 'over';
    this.audio.suspend();
    this.run.boostActive = false;
    this.postFX?.setSpeed({ speed: 0, boost: 0, damage: 0, time: this.clock.time });
    const score = Math.round(this.run.score);
    const newBest = score > this.best;
    if (newBest) {
      this.best = score;
      localStorage.setItem(CONFIG.storageKey, String(score));
    }
    this.hud.showResults({
      score,
      best: this.best,
      distance: this.run.distance,
      topSpeed: this.run.topSpeed,
      nearMisses: this.run.nearMisses,
      chips: this.run.chips,
      missions: this.run.missionsDone,
      heat: this.run.gateIndex,
      reason,
      newBest,
    });
  }

  /* ------------------------------------------------------------------------ */
  /* Simulation                                                               */
  /* ------------------------------------------------------------------------ */

  update(dt) {
    this.clock.time += dt;
    const r = this.run;

    if (this.state === 'countdown') {
      this.countdownT -= dt;
      const n = Math.ceil(this.countdownT / 0.82);
      const label = this.countdownT <= 0.6 ? 'GO' : String(Math.max(1, Math.min(3, n - 1)));
      const el = this.countdownEl?.querySelector('.countdown-text');
      if (el && el.textContent !== label) {
        el.textContent = label;
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
        if (label === 'GO') this.audio.checkpoint();
        else this.audio.ui('tap');
      }
      if (this.countdownT <= 0) {
        this.state = 'playing';
        this.countdownEl?.classList.remove('show');
        this.audio.resume();
        if (this.run.mission) this.hud.notify('MISSION', 'info', this.missionText());
      }
      this.updateMenuCamera(dt, true);
      this.world.update(r.z, dt, this.clock.time);
      this.updatePlayerVisual(dt);
      this.updateHud();
      return;
    }

    if (this.state === 'menu') {
      this.menuAngle += dt * 0.22;
      this.updateMenuCamera(dt, false);
      this.world.update(0, dt, this.clock.time);
      if (this.player) {
        this.player.group.rotation.y = Math.PI * 0.16;
        this.factory.spin(this.player, 0, dt);
        const glow = this.player.group.userData.underglow;
        if (glow) glow.material.opacity = 0.42 + Math.sin(this.clock.time * 2) * 0.12;
      }
      return;
    }

    if (this.state !== 'playing') {
      if (this.state === 'over') this.updateMenuCamera(dt, true);
      return;
    }

    this.updatePlayer(dt);
    this.updateTraffic(dt);
    this.updatePickups(dt, this.clock.time);
    this.ensurePickups();
    this.checkCollisions(dt);
    this.checkCheckpoints();
    this.updatePlayerVisual(dt);
    this.updateEffects(dt);
    this.updateCamera(dt);

    r.timeLeft -= dt;
    r.distance = Math.max(0, r.z - r.startZ);
    r.topSpeed = Math.max(r.topSpeed, r.speed);
    r.comboTimer -= dt;
    if (r.comboTimer <= 0 && r.combo > 1) {
      r.combo = 1;
      r.comboTimer = 0;
    }
    r.score +=
      r.speed *
      dt *
      CONFIG.gameplay.scorePerMetre *
      (1 + (r.combo - 1) * 0.12) *
      (1 + r.gateIndex * CONFIG.gameplay.heatScorePerGate);
    this.updateMission();
    r.boost = Math.min(100, r.boost + CONFIG.gameplay.boostRegen * dt);
    r.invuln = Math.max(0, r.invuln - dt);
    r.hitCooldown = Math.max(0, r.hitCooldown - dt);

    this.audio.update({
      speed: r.speed / CONFIG.player.maxSpeed,
      throttle: clamp01(0.55 + (r.speedAxis || 0) * 0.45),
      boost: r.boostActive ? 1 : 0,
      offroad: this.offroad,
    });

    this.world.update(r.z, dt, this.clock.time);

    if (r.timeLeft <= 0) {
      this.endRun('TIME UP');
      return;
    }

    this.updateHud();
  }

  updatePlayer(dt) {
    const r = this.run;
    const p = CONFIG.player;
    const input = this.input;
    const spec = this.playerSpec || CAR_CATALOG[0];
    const grips = spec.grips || 1;

    const steer = input.steer;
    const speedRatio = clamp01(r.speed / p.maxSpeed);
    const authority = lerp(1.05, 0.52, speedRatio);
    // Input steer is screen-relative (+1 = screen right). The chase camera
    // looks along +Z, so screen-right is world -X; invert here so ArrowRight
    // / D, gamepad-right and drag-right all move the car right on screen.
    const targetLateral = -steer * p.maxLateral * authority * grips;
    r.lateral = damp(r.lateral, targetLateral, 9, dt);
    r.x += r.lateral * dt;

    const edge = p.offroadLimit;
    if (r.x < -edge) {
      r.x = -edge;
      r.lateral = Math.max(0, r.lateral) * 0.4;
    } else if (r.x > edge) {
      r.x = edge;
      r.lateral = Math.min(0, r.lateral) * 0.4;
    }

    const outside = Math.abs(r.x) > ROAD_HALF - 0.7;
    const fullyOff = Math.abs(r.x) > ROAD_HALF + 0.15;
    this.offroad = damp(this.offroad, fullyOff ? 1 : 0, 6, dt);

    // Read the speed axis before boost so braking (drag down) wins over boost.
    const axis = input.speedAxis;
    r.boostActive = input.boost && r.boost > 0.6 && axis >= -0.08;
    if (r.boostActive) {
      r.boost = Math.max(0, r.boost - CONFIG.gameplay.boostDrain * dt);
      if (!r.boostSound) {
        r.boostSound = true;
        this.audio.boostStart();
      }
    } else {
      r.boostSound = false;
    }

    if (r.invuln > 0) r.boostActive = r.boostActive && input.boost;

    // Analog speed axis: +1 full throttle (drag up / W), -1 full brake
    // (drag down / S), 0 neutral cruise. Target speed interpolates between
    // brake crawl, cruise and full-throttle top speed. The BOOST button
    // (right thumb) raises the target to boost speed while its meter drains,
    // unless the left thumb is braking.
    r.speedAxis = axis;
    r.braking = axis < -0.08;
    let target;
    if (r.boostActive) target = p.boostSpeed;
    else if (axis > 0) target = lerp(p.cruiseSpeed, p.maxSpeed, axis);
    else if (axis < 0) target = lerp(p.cruiseSpeed, 9, -axis);
    else target = p.cruiseSpeed;
    if (fullyOff) target = Math.min(target, 24);
    else if (outside) target = Math.min(target, 40);

    const accel = r.boostActive
      ? p.boostAccel
      : axis > 0
        ? lerp(p.accel, p.boostAccel, axis * 0.6)
        : p.accel;
    const decel = axis < 0 ? lerp(p.coast, p.brake, -axis) : outside ? 18 : p.coast;
    if (target > r.speed) r.speed = Math.min(target, r.speed + accel * dt);
    else r.speed = Math.max(target, r.speed - decel * dt);

    r.z += r.speed * dt;
    this.factory.setBrake(this.player, r.braking);

    if (fullyOff) {
      this.damage(CONFIG.gameplay.offroadDps * dt, { silent: true, shake: 0.06 });
      r.speed = Math.max(12, r.speed - 10 * dt);
      if (Math.random() < 0.5) {
        this.particles.emit(this.tmpVec.set(r.x, 0.15, r.z), {
          count: 1,
          color: [0x9a8f74, 0xb5a98c],
          speed: 2.4,
          size: 22,
          life: 0.55,
          gravity: -1,
          growth: 14,
          spread: 1.4,
        });
      }
    } else if (outside && r.speed > 35) {
      this.shake = Math.max(this.shake, 0.05);
    }

    // exhaust / boost flames
    if (r.boostActive && Math.random() < 0.8) {
      this.particles.emit(this.tmpVec.set(r.x - 0.4, 0.5, r.z - this.player.length * 0.5), {
        count: 1,
        color: [0xffc46b, 0xff7a3c, 0x5ee7ff],
        speed: 3.5,
        size: 16,
        life: 0.28,
        gravity: 2,
        up: 0.2,
        spread: 0.7,
        forward: r.speed * 0.15,
      });
    }
  }

  updatePlayerVisual(dt) {
    const r = this.run;
    if (!this.player) return;
    this.player.group.position.x = r.x;
    this.player.group.position.z = r.z;
    const roll = clamp(-r.lateral / CONFIG.player.maxLateral * 0.09, -0.11, 0.11);
    this.factory.setPlayerTilt(this.player, roll, clamp((r.speed - CONFIG.player.cruiseSpeed) * 0.0006, -0.04, 0.03));
    this.factory.spin(this.player, r.speed, dt);
    if (r.invuln > 0) {
      this.player.group.visible = Math.floor(this.clock.time * 14) % 2 === 0;
    } else {
      this.player.group.visible = true;
    }
    const glow = this.player.group.userData.underglow;
    if (glow) glow.material.opacity = (r.boostActive ? 0.85 : 0.5) + Math.sin(this.clock.time * 3) * 0.06;
  }

  updateEffects(dt) {
    const r = this.run;
    const speedRatio = clamp01(r.speed / CONFIG.player.boostSpeed);
    this.postFX.setSpeed({
      speed: speedRatio,
      boost: r.boostActive ? 1 : 0,
      damage: clamp01((1 - r.hp / CONFIG.player.maxHp) * 0.9) * (r.hp < 40 ? 1 : 0.35),
      time: this.clock.time,
    });
    this.particles.update(dt);
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }

  updateCamera(dt) {
    const r = this.run;
    const c = CONFIG.camera;
    const speedRatio = clamp01(r.speed / CONFIG.player.maxSpeed);
    const back = c.back + speedRatio * 2.2 + (r.boostActive ? 1.6 : 0);
    const height = c.height + speedRatio * 0.9 + (r.boostActive ? 0.35 : 0);
    const targetX = clamp(r.x * 0.78, -ROAD_HALF * 0.72, ROAD_HALF * 0.72);
    const target = this.tmpVec.set(targetX, height, r.z - back);
    this.camera.position.x = damp(this.camera.position.x, target.x, c.damping, dt);
    this.camera.position.y = damp(this.camera.position.y, target.y, c.damping * 0.8, dt);
    this.camera.position.z = damp(this.camera.position.z, target.z, c.damping * 1.4, dt);

    const look = this.tmpVec2.set(r.x * 0.9, 1.15, r.z + c.lookAhead);
    this.cameraLook.x = damp(this.cameraLook.x, look.x, c.damping, dt);
    this.cameraLook.y = damp(this.cameraLook.y, look.y, c.damping, dt);
    this.cameraLook.z = damp(this.cameraLook.z, look.z, c.damping * 1.6, dt);

    this.camera.lookAt(this.cameraLook);
    const fov = c.fov + speedRatio * 9 + (r.boostActive ? 9 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = damp(this.camera.fov, fov, 3.2, dt);
      this.camera.updateProjectionMatrix();
    }
    if (this.shake > 0.001) {
      const s = this.shake * 0.5;
      this.camera.position.x += rand(-s, s);
      this.camera.position.y += rand(-s, s);
      this.camera.rotation.z += rand(-s, s) * 0.02;
    }
  }

  updateMenuCamera(dt, chase) {
    if (chase && this.state !== 'menu') {
      this.updateCamera(dt);
      return;
    }
    const radius = 10.5;
    const angle = this.menuAngle;
    const target = this.tmpVec.set(
      2.6 + Math.cos(angle) * radius,
      2.9 + Math.sin(this.clock.time * 0.4) * 0.25,
      -3.4 + Math.sin(angle) * radius,
    );
    this.camera.position.x = damp(this.camera.position.x, target.x, 2.2, dt);
    this.camera.position.y = damp(this.camera.position.y, target.y, 2.2, dt);
    this.camera.position.z = damp(this.camera.position.z, target.z, 2.2, dt);
    this.cameraLook.x = damp(this.cameraLook.x, 0.6, 2.2, dt);
    this.cameraLook.y = damp(this.cameraLook.y, 0.85, 2.2, dt);
    this.cameraLook.z = damp(this.cameraLook.z, 0, 2.2, dt);
    this.camera.lookAt(this.cameraLook);
    const fov = 46;
    if (Math.abs(this.camera.fov - fov) > 0.08) {
      this.camera.fov = damp(this.camera.fov, fov, 3, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  checkCollisions(dt) {
    const r = this.run;
    const halfW = this.player.width * 0.5;
    const halfL = this.player.length * 0.5;

    for (const car of this.traffic) {
      if (car.dead) continue;
      const carHalfW = car.width * 0.5;
      const carHalfL = car.length * 0.5;

      const dx = Math.abs(car.x - r.x);
      const dz = Math.abs(car.z - r.z);

      if (dx < (halfW + carHalfW) * 0.92 && dz < (halfL + carHalfL) * 0.9) {
        if (r.invuln > 0) continue;
        const relSpeed = Math.max(0, r.speed - car.speed);
        const force = clamp(0.35 + relSpeed / 30, 0.4, 1.6);
        this.crash(car, force);
        continue;
      }

      if (!car.passed && car.z < r.z - 0.4) {
        car.passed = true;
        const gap = dx - (halfW + carHalfW);
        if (gap < CONFIG.gameplay.nearMissGap && gap > -0.1 && relSpeedOf(r, car) > 3) {
          this.nearMiss(car, gap);
        }
      }
    }
  }

  crash(car, force) {
    const r = this.run;
    const damage = clamp(9 + force * 22, 9, 38);
    r.hp = Math.max(0, r.hp - damage);
    r.speed *= 0.52;
    r.boost = Math.max(0, r.boost - 18);
    r.combo = 1;
    r.comboTimer = 0;
    r.crashedSinceGate = true;
    r.invuln = CONFIG.player.invuln;
    r.timeLeft = Math.max(0, r.timeLeft - 1.6);
    this.shake = Math.min(1.4, 0.7 + force * 0.4);
    this.hud.flashHit(clamp01(force));

    const impact = this.tmpVec.set(
      (r.x + car.x) * 0.5,
      0.75,
      (r.z + car.z) * 0.5,
    );
    this.particles.emit(impact, { count: Math.round(16 + force * 18), color: [0xffd27a, 0xff8a3d, 0xffffff], speed: 10 * force, size: 20, life: 0.85, gravity: -14, drag: 0.6 });
    this.particles.emit(impact, { count: 10, color: [0x9aa0a6, 0x53575c], speed: 4, size: 30, life: 1.2, gravity: -1, growth: 22, drag: 2 });
    this.audio.crash(force);

    // knock the traffic car out of the way
    car.dead = true;
    car.deathTimer = 2.4;
    car.velocity = new THREE.Vector3(rand(-4, 4) + (car.x - r.x) * 1.4, rand(4, 8), r.speed * 0.35 + rand(-2, 2));
    car.spinX = rand(-6, 6);
    car.spinY = rand(-5, 5);
    car.spinZ = rand(-7, 7);
    this.factory.setBrake(car.instance, false);

    if (r.hp <= 0) {
      this.endRun('WRECKED');
    } else if (r.hp < 30) {
      this.hud.notify('HULL CRITICAL', 'danger', 'FIND A REPAIR');
    }
  }

  damage(amount, { silent = false, shake = 0 } = {}) {
    const r = this.run;
    r.hp = Math.max(0, r.hp - amount);
    if (shake) this.shake = Math.max(this.shake, shake);
    if (silent && Math.random() < 0.02) this.hud.flashHit(0.25);
    if (r.hp <= 0) this.endRun('WRECKED');
  }

  nearMiss(car, gap) {
    const r = this.run;
    r.combo = Math.min(CONFIG.gameplay.comboMax, r.combo + 1);
    r.comboTimer = CONFIG.gameplay.comboWindow;
    const points = Math.round(CONFIG.gameplay.nearMissScore * r.combo);
    r.score += points;
    r.boost = Math.min(100, r.boost + CONFIG.gameplay.nearMissBoost);
    r.nearMisses += 1;
    this.shake = Math.max(this.shake, 0.07);
    this.audio.nearMiss();
    const closeness = clamp(1 - gap / CONFIG.gameplay.nearMissGap, 0, 1);
    this.hud.notify(closeness > 0.6 ? 'CLOSE CALL' : 'NEAR MISS', 'miss', `+${fmtInt(points)}  x${r.combo}`);
    this.particles.emit(this.tmpVec.set(car.x, 0.7, car.z), {
      count: 6,
      color: [0x5ee7ff, 0xffffff],
      speed: 4,
      size: 10,
      life: 0.4,
      gravity: 0,
      spread: 0.6,
    });
  }

  /* ------------------------------------------------------------------------ */
  /* Missions (rotating run objectives)                                       */
  /* ------------------------------------------------------------------------ */

  newMission(prevKey) {
    const r = this.run;
    const pool = MISSIONS.filter((m) => m.key !== prevKey);
    const base = pool[Math.floor(Math.random() * pool.length)];
    return {
      ...base,
      peak: 0,
      peakCombo: 1,
      startDistance: r.distance,
      startNear: r.nearMisses,
      startChips: r.chips,
    };
  }

  missionProgress() {
    const r = this.run;
    const m = r.mission;
    if (!m) return 0;
    switch (m.key) {
      case 'nearMiss':
        return r.nearMisses - m.startNear;
      case 'chips':
        return r.chips - m.startChips;
      case 'speed':
        return m.peak || 0;
      case 'distance':
        return Math.max(0, r.distance - m.startDistance);
      case 'combo':
        return m.peakCombo || 1;
      default:
        return 0;
    }
  }

  missionText() {
    const m = this.run.mission;
    if (!m) return '';
    const p = this.missionProgress();
    if (m.key === 'speed') {
      // No unit suffix: the line must stay readable in the narrowest HUD.
      return `${m.label} ${Math.round(p * 3.6)}/${Math.round(m.target * 3.6)}`;
    }
    if (m.key === 'distance') {
      return `${m.label} ${Math.floor(p)}/${m.target}M`;
    }
    if (m.key === 'combo') {
      return `${m.label} x${Math.min(Math.floor(p), m.target)}/${m.target}`;
    }
    return `${m.label} ${Math.floor(p)}/${m.target}`;
  }

  updateMission() {
    const r = this.run;
    const m = r.mission;
    if (!m) return;
    m.peak = Math.max(m.peak || 0, r.speed);
    m.peakCombo = Math.max(m.peakCombo || 1, r.combo);
    if (this.missionProgress() < m.target) return;

    const gp = CONFIG.gameplay;
    r.missionsDone += 1;
    r.timeLeft = Math.min(99, r.timeLeft + gp.missionTime);
    r.score += gp.missionScore;
    r.boost = Math.min(100, r.boost + gp.missionBoost);
    this.audio.checkpoint();
    this.hud.notify(
      'MISSION CLEAR',
      'checkpoint',
      `+${gp.missionTime}s  +${fmtInt(gp.missionScore)}  BOOST +${gp.missionBoost}`,
    );
    this.particles.emit(this.tmpVec.set(r.x, 1.3, r.z), {
      count: 26,
      color: [0xffd36b, 0x5ee7ff, 0xffffff],
      speed: 8,
      size: 18,
      life: 0.9,
      gravity: -3,
      spread: 1.4,
    });
    r.mission = this.newMission(m.key);
    this.hud.notify('MISSION', 'info', this.missionText());
  }

  checkCheckpoints() {
    const r = this.run;
    const next = (r.gateIndex + 1) * CONFIG.gameplay.checkpointEvery;
    if (r.z >= next) {
      r.gateIndex += 1;
      const gp = CONFIG.gameplay;
      let bonusTime = gp.checkpointTime;
      let bonusScore = gp.checkpointScore;
      const tags = [];
      // FLOW: cross the gate at boost pace. CLEAN: no crash since last gate
      // (skipped on the first gate so it is earned, not gifted).
      if (r.speed >= gp.flowSpeed) {
        bonusTime += gp.flowTime;
        bonusScore += gp.flowScore;
        tags.push('FLOW');
      }
      if (!r.crashedSinceGate && r.gateIndex >= 2) {
        bonusScore += gp.cleanScore;
        tags.push('CLEAN');
      }
      r.crashedSinceGate = false;
      r.timeLeft = Math.min(99, r.timeLeft + bonusTime);
      r.score += bonusScore;
      r.hp = Math.min(CONFIG.player.maxHp, r.hp + gp.checkpointRepair);
      this.audio.checkpoint();
      this.hud.notify(
        'CHECKPOINT',
        'checkpoint',
        `+${bonusTime}s  +${fmtInt(bonusScore)}${tags.length ? `  ${tags.join(' + ')}` : ''}  HEAT ${r.gateIndex}`,
      );
      this.particles.emit(this.tmpVec.set(r.x, 1.4, next), {
        count: 30,
        color: [0x5ee7ff, 0xffffff, 0x7dffb0],
        speed: 9,
        size: 18,
        life: 0.9,
        gravity: -3,
        spread: 1.6,
      });
    }
  }

  /* ------------------------------------------------------------------------ */
  /* HUD                                                                      */
  /* ------------------------------------------------------------------------ */

  hudState() {
    const r = this.run;
    const district = districtForZ(r.z);
    const nextGate = (r.gateIndex + 1) * CONFIG.gameplay.checkpointEvery;
    const gear = r.speed < 0.5 ? 'N' : String(Math.min(6, Math.floor((r.speed / CONFIG.player.maxSpeed) * 6) + 1));
    const traffic = [];
    const pickups = [];
    for (const car of this.traffic) {
      if (car.dead) continue;
      const dz = car.z - r.z;
      if (dz < -60 || dz > 320) continue;
      traffic.push({ x: car.x, z: dz, color: car.speed < 22 ? '#ffb36b' : '#ff7a6b' });
    }
    for (const p of this.pickups) {
      const dz = p.z - r.z;
      if (dz < -20 || dz > 320) continue;
      pickups.push({ x: LANE_X[p.lane], z: dz, type: p.type });
    }
    return {
      score: r.score,
      best: this.best,
      combo: r.combo,
      comboTime: r.comboTimer,
      distance: r.distance,
      speedKmh: r.speed * 3.6,
      gear,
      timeLeft: r.timeLeft,
      timeMax: CONFIG.gameplay.startTime,
      hp: r.hp,
      boost: r.boost,
      boostActive: r.boostActive,
      accent: district.accent,
      checkpointProgress: clamp01(1 - (nextGate - r.z) / CONFIG.gameplay.checkpointEvery),
      checkpointRemaining: Math.max(0, nextGate - r.z),
      heat: r.gateIndex,
      missionText: this.missionText(),
      nextGateZ: nextGate - r.z,
      playerX: r.x,
      traffic,
      pickups,
    };
  }

  updateHud() {
    this.hud.update(this.hudState());
    const district = districtForZ(this.run.z);
    if (this.lastDistrictKey !== district.key) {
      this.lastDistrictKey = district.key;
      this.hud.setDistrict(district);
      if (this.run.distance > 30) this.hud.notify(district.en, 'district', district.name);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Frame loop                                                               */
  /* ------------------------------------------------------------------------ */

  handleResize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pr = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.postFX?.resize(w, h, pr);
    this.particles?.setViewport(h, pr);
  }

  adaptQuality(avgMs) {
    const now = this.clock.time;
    if (now - this.lastQualityCheck < 2.5) return;
    this.lastQualityCheck = now;
    if (avgMs < 23 || this.qualityName === 'low') return;
    const next = this.qualityName === 'high' ? 'medium' : 'low';
    this.qualityName = next;
    this.quality = CONFIG.quality[next];
    const pr = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(window.innerWidth, Math.max(1, window.innerHeight), false);
    this.postFX?.setQuality(this.quality);
    this.postFX?.resize(window.innerWidth, window.innerHeight, pr);
    this.world?.setQuality(this.quality);
    this.particles?.setViewport(window.innerHeight, pr);
    console.info(`[dev-hunter] quality lowered to ${next}`);
  }

  setupPost() {
    this.particles = new ParticleField(this.scene, this.qualityName === 'low' ? 360 : 720);
    this.particles.setViewport(window.innerHeight, this.renderer.getPixelRatio());
    this.postFX = new PostFX(this.renderer, this.scene, this.camera, this.quality);
  }

  loop(now) {
    const delta = Math.min(0.1, Math.max(0, (now - this.clock.last) / 1000));
    this.clock.last = now;
    this.clock.acc += delta;
    let steps = 0;
    while (this.clock.acc >= STEP && steps < 10) {
      this.update(STEP);
      this.clock.acc -= STEP;
      steps += 1;
    }
    if (steps === 10) this.clock.acc = 0;

    if (this.postFX) {
      const shakeX = this.shake > 0.001 ? rand(-1, 1) * this.shake * 0.01 : 0;
      if (shakeX) {
        this.camera.rotation.z += shakeX;
      }
      this.postFX.render(delta);
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.frames.push(delta * 1000);
    if (this.frames.length > 90) {
      this.frames.shift();
      const avg = this.frames.reduce((a, b) => a + b, 0) / this.frames.length;
      this.adaptQuality(avg);
      if (this.hud.el.fps) this.hud.el.fps.textContent = `${Math.round(1000 / Math.max(1, avg))} FPS`;
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}

function relSpeedOf(run, car) {
  return run.speed - car.speed;
}
