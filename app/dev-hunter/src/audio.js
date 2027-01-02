// Procedural WebAudio: engine, wind, impacts, pickups and UI blips.
// Everything is synthesised, so no audio files are downloaded.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.master = null;
    this.engine = null;
    this.wind = null;
    this.boostLayer = null;
    this.noiseBuffer = null;
    this.enabled = true;
  }

  init() {
    if (this.ready || !this.enabled) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      this.enabled = false;
      return;
    }
    try {
      this.ctx = new Ctx();
    } catch (error) {
      this.enabled = false;
      return;
    }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.65;
    this.master.connect(ctx.destination);

    this.noiseBuffer = this.makeNoise(2.4);
    this.buildEngine();
    this.buildWind();
    this.ready = true;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  makeNoise(seconds) {
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.86 + white * 0.14;
      data[i] = last * 2.2;
    }
    return buffer;
  }

  buildEngine() {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    filter.Q.value = 1.6;

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 58;
    const oscB = ctx.createOscillator();
    oscB.type = 'square';
    oscB.frequency.value = 88;
    const gainB = ctx.createGain();
    gainB.gain.value = 0.35;

    oscA.connect(filter);
    oscB.connect(gainB).connect(filter);
    filter.connect(out).connect(this.master);
    oscA.start();
    oscB.start();

    // turbo hiss
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.noiseBuffer;
    hiss.loop = true;
    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.value = 1800;
    hissFilter.Q.value = 0.7;
    const hissGain = ctx.createGain();
    hissGain.gain.value = 0;
    hiss.connect(hissFilter).connect(hissGain).connect(this.master);
    hiss.start();

    this.engine = { oscA, oscB, filter, out, hissGain, hissFilter };
  }

  buildWind() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    this.wind = { filter, gain };
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.65, this.ctx.currentTime, 0.05);
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  suspend() {
    if (!this.ctx) return;
    this.engine?.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    this.wind?.gain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
  }

  /** Called every frame while driving. */
  update({ speed = 0, throttle = 0.7, boost = 0, offroad = 0 } = {}) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const s = Math.min(1.4, speed);
    const f = 46 + s * 118;
    this.engine.oscA.frequency.setTargetAtTime(f, t, 0.08);
    this.engine.oscB.frequency.setTargetAtTime(f * 1.51, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(420 + s * 1700 + boost * 900, t, 0.12);
    this.engine.out.gain.setTargetAtTime(0.032 + s * 0.05 + boost * 0.014, t, 0.12);
    this.engine.hissGain.gain.setTargetAtTime(0.006 + boost * 0.05 + offroad * 0.05, t, 0.1);
    this.engine.hissFilter.frequency.setTargetAtTime(1200 + s * 1800, t, 0.15);
    this.wind.gain.gain.setTargetAtTime(0.012 + s * s * 0.05, t, 0.15);
    this.wind.filter.frequency.setTargetAtTime(320 + s * 900, t, 0.2);
  }

  tone({ freq = 440, endFreq = null, type = 'sine', dur = 0.14, gain = 0.12, delay = 0, glide = 0.06 }) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + glide + dur * 0.4);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noiseBurst({ dur = 0.35, gain = 0.22, type = 'lowpass', freq = 900, endFreq = 180 } = {}) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0, Math.random() * 1.2, dur + 0.05);
  }

  crash(intensity = 1) {
    if (!this.ready || this.muted) return;
    const k = Math.min(1.6, 0.5 + intensity * 0.9);
    this.noiseBurst({ dur: 0.55, gain: 0.28 * k, type: 'lowpass', freq: 1600, endFreq: 120 });
    this.tone({ freq: 120, endFreq: 42, type: 'sine', dur: 0.5, gain: 0.3 * k, glide: 0.1 });
    this.tone({ freq: 240, endFreq: 90, type: 'square', dur: 0.22, gain: 0.06 * k, glide: 0.05 });
  }

  nearMiss() {
    this.tone({ freq: 620, endFreq: 1180, type: 'triangle', dur: 0.14, gain: 0.07, glide: 0.1 });
    this.noiseBurst({ dur: 0.22, gain: 0.05, type: 'bandpass', freq: 2200, endFreq: 900 });
  }

  pickup() {
    this.tone({ freq: 880, type: 'triangle', dur: 0.1, gain: 0.09 });
    this.tone({ freq: 1320, type: 'triangle', dur: 0.16, gain: 0.08, delay: 0.06 });
  }

  repair() {
    this.tone({ freq: 520, type: 'sine', dur: 0.14, gain: 0.1 });
    this.tone({ freq: 780, type: 'sine', dur: 0.18, gain: 0.1, delay: 0.08 });
    this.tone({ freq: 1040, type: 'sine', dur: 0.24, gain: 0.08, delay: 0.16 });
  }

  checkpoint() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.3, gain: 0.08, delay: i * 0.09 }));
  }

  boostStart() {
    this.noiseBurst({ dur: 0.5, gain: 0.12, type: 'highpass', freq: 400, endFreq: 2400 });
    this.tone({ freq: 180, endFreq: 640, type: 'sawtooth', dur: 0.35, gain: 0.05, glide: 0.2 });
  }

  ui(kind = 'tap') {
    if (kind === 'back') this.tone({ freq: 280, endFreq: 200, type: 'sine', dur: 0.12, gain: 0.07 });
    else if (kind === 'error') this.tone({ freq: 180, endFreq: 120, type: 'square', dur: 0.2, gain: 0.05 });
    else this.tone({ freq: 660, endFreq: 880, type: 'triangle', dur: 0.1, gain: 0.07 });
  }
}
