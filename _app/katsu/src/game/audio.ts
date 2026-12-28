import type { SoundEvent } from './physics';

const WAV: Record<SoundEvent, string> = {
  hit: 'wave_140.wav',
  power: 'wave_141.wav',
  jump: 'wave_142.wav',
  score: 'wave_143.wav',
  wall: 'wave_144.wav',
  net: 'wave_145.wav',
  win: 'wave_146.wav',
};

export class AudioPlayer {
  private cache = new Map<string, HTMLAudioElement[]>();

  play(name: SoundEvent): void {
    const src = `/app/katsu/assets/sounds/${WAV[name]}`;
    let pool = this.cache.get(src);
    if (!pool) {
      pool = [];
      this.cache.set(src, pool);
    }
    let audio = pool.find((a) => a.paused);
    if (!audio) {
      if (pool.length >= 8) pool.shift();
      audio = new Audio(src);
      audio.volume = 0.5;
      pool.push(audio);
    }
    audio.currentTime = 0;
    void audio.play().catch(() => undefined);
  }
}
