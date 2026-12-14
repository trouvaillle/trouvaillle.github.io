// Unified input: keyboard (WASD + arrows), pointer drag, on-screen buttons, gamepad.

const KEY_LEFT = new Set(['ArrowLeft', 'KeyA']);
const KEY_RIGHT = new Set(['ArrowRight', 'KeyD']);
const KEY_BRAKE = new Set(['ArrowDown', 'KeyS']);
const KEY_THROTTLE = new Set(['ArrowUp', 'KeyW']);
const KEY_BOOST = new Set(['Space', 'ShiftLeft', 'ShiftRight']);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pointerSteer = 0;
    this.pointerActive = false;
    this.pointerAnchor = 0;
    this.pointerId = null;
    this.buttonBoost = false;
    this.buttonBrake = false;
    this.gamepadSteer = 0;
    this.gamepadBoost = false;
    this.gamepadBrake = false;
    this.actions = new Map();
    this.boostHeld = false;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._onKeyDown = this.onKeyDown.bind(this);
    this._onKeyUp = this.onKeyUp.bind(this);
    this._onBlur = () => this.reset();
    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    if (canvas) this.bindPointer(canvas);
  }

  on(action, handler) {
    if (!this.actions.has(action)) this.actions.set(action, []);
    this.actions.get(action).push(handler);
    return this;
  }

  emit(action, payload) {
    const handlers = this.actions.get(action);
    if (handlers) for (const fn of handlers) fn(payload);
  }

  onKeyDown(event) {
    const code = event.code;
    if (KEY_LEFT.has(code) || KEY_RIGHT.has(code) || KEY_BRAKE.has(code) || KEY_THROTTLE.has(code) || KEY_BOOST.has(code)) {
      if (!event.repeat) {
        if (KEY_BOOST.has(code)) this.emit('boostPressed');
      }
      this.keys.add(code);
      if (code === 'Space') event.preventDefault();
      if (code.startsWith('Arrow')) event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (code === 'Escape' || code === 'KeyP') this.emit('pause');
    else if (code === 'KeyR') this.emit('restart');
    else if (code === 'KeyM') this.emit('mute');
    else if (code === 'Enter' || code === 'NumpadEnter') this.emit('confirm');
    else if (code === 'KeyH') this.emit('help');
  }

  onKeyUp(event) {
    this.keys.delete(event.code);
  }

  bindPointer(canvas) {
    const down = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      this.pointerActive = true;
      this.pointerId = event.pointerId;
      this.pointerAnchor = event.clientX;
      this.pointerSteer = 0;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (error) {
        /* ignore */
      }
      this.emit('pointerdown');
    };
    const move = (event) => {
      if (!this.pointerActive || event.pointerId !== this.pointerId) return;
      const span = Math.max(120, window.innerWidth * 0.16);
      // Screen-relative: dragging right (+clientX) must steer right (+1).
      // game.js maps steer +1 to world -X because the chase camera faces
      // +Z, which makes world -X appear on the right side of the screen.
      this.pointerSteer = Math.max(-1, Math.min(1, (event.clientX - this.pointerAnchor) / span));
      if (Math.abs(event.clientX - this.pointerAnchor) > span) {
        this.pointerAnchor = event.clientX - Math.sign(event.clientX - this.pointerAnchor) * span;
      }
    };
    const up = (event) => {
      if (event.pointerId !== this.pointerId) return;
      this.pointerActive = false;
      this.pointerSteer = 0;
      this.pointerId = null;
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', up);
    this.canvasCleanup = () => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('pointerleave', up);
    };
  }

  setButton(name, value) {
    if (name === 'boost') this.buttonBoost = value;
    if (name === 'brake') this.buttonBrake = value;
  }

  pollGamepad() {
    this.gamepadSteer = 0;
    this.gamepadBoost = false;
    this.gamepadBrake = false;
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const axis = pad.axes[0] || 0;
      this.gamepadSteer = Math.abs(axis) > 0.16 ? axis : 0;
      this.gamepadBoost = !!(pad.buttons[0] && pad.buttons[0].pressed);
      this.gamepadBrake = !!(pad.buttons[1] && pad.buttons[1].pressed);
      if (this.gamepadBoost && !this.prevGamepadBoost) this.emit('boostPressed');
      if (pad.buttons[9] && pad.buttons[9].pressed && !this.prevGamepadStart) this.emit('pause');
      this.prevGamepadBoost = this.gamepadBoost;
      this.prevGamepadStart = !!(pad.buttons[9] && pad.buttons[9].pressed);
      break;
    }
  }

  get steer() {
    let value = this.pointerSteer + this.gamepadSteer;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) value -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) value += 1;
    return Math.max(-1, Math.min(1, value));
  }

  get brake() {
    return (
      this.buttonBrake ||
      this.gamepadBrake ||
      this.keys.has('ArrowDown') ||
      this.keys.has('KeyS')
    );
  }

  get throttle() {
    return this.keys.has('ArrowUp') || this.keys.has('KeyW');
  }

  get boost() {
    const held =
      this.buttonBoost ||
      this.gamepadBoost ||
      this.keys.has('Space') ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight');
    if (held && !this.boostHeld) this.emit('boostPressed');
    this.boostHeld = held;
    return held;
  }

  reset() {
    this.keys.clear();
    this.pointerActive = false;
    this.pointerSteer = 0;
    this.buttonBoost = false;
    this.buttonBrake = false;
    this.gamepadSteer = 0;
    this.gamepadBoost = false;
    this.gamepadBrake = false;
    this.boostHeld = false;
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    if (this.canvasCleanup) this.canvasCleanup();
  }
}
