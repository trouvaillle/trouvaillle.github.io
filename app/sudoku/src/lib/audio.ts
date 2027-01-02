export type SoundKind =
  | 'tap'
  | 'place'
  | 'note'
  | 'error'
  | 'erase'
  | 'undo'
  | 'redo'
  | 'hint'
  | 'win'
  | 'new';

let context: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!context) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      context = new Ctor();
    } catch {
      return null;
    }
  }
  if (context.state === 'suspended') {
    void context.resume().catch(() => undefined);
  }
  return context;
}

interface ToneOptions {
  type?: OscillatorType;
  gain?: number;
  endFreq?: number;
}

function tone(ctx: AudioContext, frequency: number, offset: number, duration: number, options: ToneOptions = {}): void {
  const { type = 'sine', gain = 0.04, endFreq } = options;
  const oscillator = ctx.createOscillator();
  const amplifier = ctx.createGain();
  const start = ctx.currentTime + offset;
  const end = start + duration;

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(Math.max(20, frequency), start);
  if (endFreq !== undefined) {
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), end);
  }

  amplifier.gain.setValueAtTime(0.0001, start);
  amplifier.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.016, duration * 0.3));
  amplifier.gain.exponentialRampToValueAtTime(0.0001, end);

  oscillator.connect(amplifier);
  amplifier.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(end + 0.03);
}

/** Tiny synthesized sounds, no external audio files. */
export function playSound(kind: SoundKind): void {
  const ctx = getContext();
  if (!ctx) return;

  switch (kind) {
    case 'tap':
      tone(ctx, 460, 0, 0.05, { type: 'sine', gain: 0.03 });
      break;
    case 'place':
      tone(ctx, 620, 0, 0.08, { type: 'triangle', gain: 0.045, endFreq: 860 });
      tone(ctx, 930, 0.035, 0.09, { type: 'sine', gain: 0.028 });
      break;
    case 'note':
      tone(ctx, 720, 0, 0.045, { type: 'triangle', gain: 0.028 });
      break;
    case 'error':
      tone(ctx, 220, 0, 0.2, { type: 'sawtooth', gain: 0.04, endFreq: 132 });
      tone(ctx, 160, 0.02, 0.16, { type: 'triangle', gain: 0.03, endFreq: 110 });
      break;
    case 'erase':
      tone(ctx, 400, 0, 0.07, { type: 'sine', gain: 0.03, endFreq: 240 });
      break;
    case 'undo':
      tone(ctx, 360, 0, 0.075, { type: 'sine', gain: 0.028, endFreq: 260 });
      break;
    case 'redo':
      tone(ctx, 280, 0, 0.075, { type: 'sine', gain: 0.028, endFreq: 410 });
      break;
    case 'hint':
      tone(ctx, 660, 0, 0.09, { type: 'sine', gain: 0.034 });
      tone(ctx, 880, 0.07, 0.11, { type: 'sine', gain: 0.032 });
      tone(ctx, 1175, 0.14, 0.18, { type: 'triangle', gain: 0.028 });
      break;
    case 'new':
      tone(ctx, 330, 0, 0.08, { type: 'triangle', gain: 0.03, endFreq: 494 });
      tone(ctx, 494, 0.07, 0.12, { type: 'sine', gain: 0.028 });
      break;
    case 'win': {
      const fanfare: Array<[number, number]> = [
        [523.25, 0],
        [659.25, 0.09],
        [783.99, 0.18],
        [1046.5, 0.27],
        [1318.5, 0.38],
        [1568.0, 0.49],
      ];
      for (const [frequency, offset] of fanfare) {
        tone(ctx, frequency, offset, 0.34, { type: 'triangle', gain: 0.042 });
        tone(ctx, frequency * 2, offset, 0.22, { type: 'sine', gain: 0.012 });
      }
      tone(ctx, 1046.5, 0.68, 0.7, { type: 'sine', gain: 0.035 });
      tone(ctx, 1318.5, 0.68, 0.7, { type: 'sine', gain: 0.025 });
      break;
    }
    default:
      break;
  }
}
