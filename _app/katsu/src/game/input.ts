import type { PikaInput } from './physics';

export const INPUT_BITS = {
  up: 0x1,
  down: 0x2,
  left: 0x4,
  right: 0x8,
  power: 0x10,
  extra: 0x20,
} as const;

const P1_KEYS: Record<string, number> = {
  d: INPUT_BITS.left,
  g: INPUT_BITS.right,
  r: INPUT_BITS.up,
  f: INPUT_BITS.down,
  z: INPUT_BITS.power,
  x: INPUT_BITS.extra,
  v: INPUT_BITS.extra,
};

const P2_KEYS: Record<string, number> = {
  ArrowLeft: INPUT_BITS.left,
  ArrowRight: INPUT_BITS.right,
  ArrowUp: INPUT_BITS.up,
  ArrowDown: INPUT_BITS.down,
  Numpad4: INPUT_BITS.left,
  Numpad6: INPUT_BITS.right,
  Numpad8: INPUT_BITS.up,
  Numpad2: INPUT_BITS.down,
  Enter: INPUT_BITS.power,
  Numpad0: INPUT_BITS.power,
  m: INPUT_BITS.power,
  Shift: INPUT_BITS.extra,
  NumpadDecimal: INPUT_BITS.extra,
  n: INPUT_BITS.extra,
};

export class PlayerInput {
  private bits = 0;
  private virtual = 0;
  private down = new Set<string>();
  private readonly handlerDown = (e: KeyboardEvent): void => this.on(e, true);
  private readonly handlerUp = (e: KeyboardEvent): void => this.on(e, false);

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

  private on(e: KeyboardEvent, isDown: boolean): void {
    const key = e.code.startsWith('Numpad') ? e.code : e.key.length === 1 ? e.key.toLowerCase() : e.key;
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
