interface NoteEvent {
  time: number;
  duration: number;
  note: number;
  velocity: number;
}

const SECONDS_PER_TICK = 0.5 / 96;

export function parseMids(buffer: ArrayBuffer): { notes: NoteEvent[]; duration: number } {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  if (view.getUint32(0, true) !== 0x46464952 || view.getUint32(8, true) !== 0x5344494d) {
    throw new Error('not a RIFF MIDS file');
  }
  let pos = 12;
  let dataOffset = -1;
  let dataSize = 0;
  while (pos + 8 <= bytes.length) {
    const id = view.getUint32(pos, true);
    const size = view.getUint32(pos + 4, true);
    if (id === 0x61746164) {
      dataOffset = pos + 8;
      dataSize = size;
      break;
    }
    pos += 8 + size + (size & 1);
  }
  if (dataOffset < 0) throw new Error('missing MIDS data chunk');

  const active = new Map<number, { time: number; velocity: number }>();
  const notes: NoteEvent[] = [];
  let tick = 0;
  const end = Math.min(dataOffset + dataSize, bytes.length);
  for (let p = dataOffset + 16; p + 8 <= end; p += 8) {
    const status = bytes[p];
    const data1 = bytes[p + 1];
    const data2 = bytes[p + 2];
    const delta = view.getUint32(p + 4, true);
    if (status < 0x80) continue;
    tick += delta;
    const cmd = status & 0xf0;
    const key = ((status & 0x0f) << 8) | data1;
    if ((cmd === 0x90 && data2 > 0)) {
      active.set(key, { time: tick, velocity: data2 });
    } else if (cmd === 0x80 || (cmd === 0x90 && data2 === 0)) {
      const start = active.get(key);
      if (start) {
        active.delete(key);
        notes.push({
          time: start.time * SECONDS_PER_TICK,
          duration: Math.max((tick - start.time) * SECONDS_PER_TICK, 0.01),
          note: data1,
          velocity: start.velocity / 127,
        });
      }
    }
  }
  notes.sort((a, b) => a.time - b.time);
  return { notes, duration: tick * SECONDS_PER_TICK };
}

export class BgmPlayer {
  private notes: NoteEvent[] = [];
  private duration = 0;
  private timer: number | null = null;
  private loopStart = 0;
  private cursor = 0;
  private readonly unlock = (): void => {
    this.start();
  };

  constructor(private readonly audio: { getContext(): AudioContext | null }) {
    window.addEventListener('keydown', this.unlock, { once: true });
    window.addEventListener('pointerdown', this.unlock, { once: true });
  }

  async load(url: string): Promise<void> {
    const res = await fetch(url);
    const parsed = parseMids(await res.arrayBuffer());
    this.notes = parsed.notes;
    this.duration = parsed.duration;
  }

  private start(): void {
    if (this.timer !== null || this.notes.length === 0) return;
    const ctx = this.audio.getContext();
    if (!ctx || ctx.state !== 'running') return;
    this.loopStart = ctx.currentTime + 0.05;
    this.cursor = 0;
    this.timer = window.setInterval(() => this.schedule(ctx), 100);
    this.schedule(ctx);
  }

  private schedule(ctx: AudioContext): void {
    const horizon = ctx.currentTime + 0.6;
    let guard = 0;
    while (guard++ < 200) {
      if (this.cursor >= this.notes.length) {
        this.loopStart += this.duration;
        this.cursor = 0;
        if (this.loopStart > horizon) break;
      }
      const note = this.notes[this.cursor];
      const when = this.loopStart + note.time;
      if (when > horizon) break;
      this.playNote(ctx, note, Math.max(when, ctx.currentTime));
      this.cursor += 1;
    }
  }

  private playNote(ctx: AudioContext, note: NoteEvent, when: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freq = 440 * 2 ** ((note.note - 69) / 12);
    const end = when + note.duration;
    osc.type = 'square';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(0.03 * note.velocity, when + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(end + 0.01);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.unlock);
    window.removeEventListener('pointerdown', this.unlock);
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }
}
