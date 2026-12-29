import type { PikaInput } from './physics';

const P1_KEYS: Record<string, number> = {
  a: 0x4,
  A: 0x4,
  d: 0x8,
  D: 0x8,
  w: 0x1,
  W: 0x1,
  s: 0x2,
  S: 0x2,
  z: 0x10,
  Z: 0x10,
  x: 0x20,
  X: 0x20,
};

const P2_KEYS: Record<string, number> = {
  ArrowLeft: 0x4,
  ArrowRight: 0x8,
  ArrowUp: 0x1,
  ArrowDown: 0x2,
  Enter: 0x10,
  Shift: 0x20,
};

export const INPUT_BITS = {
  up: 0x1,
  down: 0x2,
  left: 0x4,
  right: 0x8,
  power: 0x10,
  extra: 0x20,
} as const;

export class PlayerInput {
  private bits = 0;
  private virtual = 0;
  private down = new Set<string>();
  private readonly handlerDown = (e: KeyboardEvent): void => this.on(e.key, true);
  private readonly handlerUp = (e: KeyboardEvent): void => this.on(e.key, false);

  constructor(private readonly map: Record<string, number>) {
    window.addEventListener('keydown', this.handlerDown);
    window.addEventListener('keyup', this.handlerUp);
  }

  setVirtual(bit: number, isDown: boolean): void {
    if (isDown) this.virtual |= bit;
    else this.virtual &= ~bit;
    this.recompute();
  }

  private recompute(): void {
    let b = this.virtual;
    for (const k of this.down) b |= this.map[k];
    this.bits = b;
  }

  private on(key: string, isDown: boolean): void {
    if (this.map[key] === undefined) return;
    if (isDown) this.down.add(key); else this.down.delete(key);
    this.recompute();
  }

  read(): PikaInput {
    const y = this.bits & 0x1 ? -1 : this.bits & 0x2 ? 1 : 0;
    const x = this.bits & 0x4 ? -1 : this.bits & 0x8 ? 1 : 0;
    return {
      x,
      y,
      power: this.bits & 0x10 ? 1 : 0,
      extra: this.bits & 0x20 ? 1 : 0,
    };
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handlerDown);
    window.removeEventListener('keyup', this.handlerUp);
  }
}

export const createP1Input = (): PlayerInput => new PlayerInput(P1_KEYS);
export const createP2Input = (): PlayerInput => new PlayerInput(P2_KEYS);
