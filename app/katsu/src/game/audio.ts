import type { SoundEvent } from './physics';

const WAV: Record<SoundEvent, string> = {
  special: 'wave_140.wav',
  power: 'wave_141.wav',
  jump: 'wave_142.wav',
  hit: 'wave_142.wav',
  menu: 'wave_143.wav',
  spike: 'wave_145.wav',
  score: 'wave_146.wav',
};

const BASE = '/app/katsu/sounds/';

export class AudioPlayer {
  private ctx: AudioContext | null = null;
  private buffers = new Map<SoundEvent, AudioBuffer>();
  private readonly unlock = (): void => {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    void this.preload();
  };

  constructor() {
    window.addEventListener('keydown', this.unlock, { once: true });
    window.addEventListener('pointerdown', this.unlock, { once: true });
  }

  private async preload(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    await Promise.all(
      (Object.keys(WAV) as SoundEvent[]).map(async (name) => {
        if (this.buffers.has(name)) return;
        try {
          const res = await fetch(BASE + WAV[name]);
          const raw = await res.arrayBuffer();
          this.buffers.set(name, await ctx.decodeAudioData(raw));
        } catch {
          // Ignore unavailable sound files.
        }
      }),
    );
  }

  getContext(): AudioContext | null {
    return this.ctx;
  }

  play(name: SoundEvent, pan = 0): void {
    const ctx = this.ctx;
    const buffer = this.buffers.get(name);
    if (!ctx || ctx.state !== 'running' || !buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = 0.5;
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    source.connect(gain);
    gain.connect(panner);
    panner.connect(ctx.destination);
    source.start();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.unlock);
    window.removeEventListener('pointerdown', this.unlock);
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }
}
