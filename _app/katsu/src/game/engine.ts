import {
  createBall,
  createPlayer,
  emptyInput,
  expectedLandingX,
  runPhysicsStep,
} from './physics';
import type { Ball, PikaInput, Player, SoundEvent } from './physics';
import type { ImageSource } from './render';
import { AudioPlayer } from './audio';
import { Renderer } from './render';

const W = 432;
const H = 304;
const NET_X = 216;

export type GameState = 'menu' | 'intro' | 'play' | 'roundEnd' | 'gameEnd';

export interface GameSnapshot {
  state: GameState;
  timer: number;
  p1Score: number;
  p2Score: number;
  serveSide: number;
  selection: number;
  animTimer: number;
  p1Computer: boolean;
  p2Computer: boolean;
  powerOption: boolean;
  winScore: number;
}

const imageKeys = {
  logo: 'logo',
  bg2: 'bg2',
  bg3: 'bg3',
  wave: 'wave',
  player2: 'player2',
  cursor: 'cursor',
  menuFooter: 'menuFooter',
  court: 'court',
  shadow: 'shadow',
  player: 'player',
  ball: 'ball',
  digits: 'digits',
  powerBar: 'powerBar',
  vshape: 'vshape',
} as const;

type Images = Map<keyof typeof imageKeys, ImageSource>;

export class Game {
  private renderer: Renderer;
  private audio: AudioPlayer;
  private players: [Player, Player];
  private ball: Ball;
  private inputs: [PikaInput, PikaInput];
  private tickTimer: number | null = null;
  private p1Score = 0;
  private p2Score = 0;
  private serveSide = 0;
  private selection = 0;
  private winScore = 15;
  private powerOption = true;
  private p1Computer = false;
  private p2Computer = true;
  private animTimer = 0;
  private phaseTimer = 0;
  private state: GameState = 'menu';
  private timer = 0;
  private demoTimer = 0;
  private prevPower: [boolean, boolean] = [false, false];
  private prevExtra: [boolean, boolean] = [false, false];
  private onChange: (snapshot: GameSnapshot) => void;
  private images: Images | null = null;

  constructor(canvas: HTMLCanvasElement, audio: AudioPlayer, onChange: (snapshot: GameSnapshot) => void) {
    this.renderer = new Renderer(canvas, W, H);
    this.audio = audio;
    this.onChange = onChange;
    this.players = [createPlayer(0, false), createPlayer(1, true)];
    this.ball = createBall(0);
    this.inputs = [emptyInput(), emptyInput()];
  }

  async start(): Promise<void> {
    const { init, get } = await import('./image');
    await init();
    const images = new Map<keyof typeof imageKeys, ImageSource>();
    for (const key of Object.keys(imageKeys) as (keyof typeof imageKeys)[]) {
      images.set(key, get(key));
    }
    this.images = images;
    this.players = [createPlayer(0, false), createPlayer(1, true)];
    this.ball = createBall(this.serveSide);
    this.tickTimer = window.setInterval(() => this.tick(), 40);
  }

  stop(): void {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  setInputs(p1: PikaInput, p2: PikaInput): void {
    this.inputs[0] = p1;
    this.inputs[1] = p2;
  }

  snapshot(): GameSnapshot {
    return {
      state: this.state,
      timer: this.timer,
      p1Score: this.p1Score,
      p2Score: this.p2Score,
      serveSide: this.serveSide,
      selection: this.selection,
      animTimer: this.animTimer,
      p1Computer: this.p1Computer,
      p2Computer: this.p2Computer,
      powerOption: this.powerOption,
      winScore: this.winScore,
    };
  }

  private sound(name: SoundEvent, pan = 0): void {
    this.audio.play(name, pan);
  }

  private pressed(index: 0 | 1, field: 'power' | 'extra'): boolean {
    const now = this.inputs[index][field] === 1;
    const prev = field === 'power' ? this.prevPower[index] : this.prevExtra[index];
    if (field === 'power') this.prevPower[index] = now;
    else this.prevExtra[index] = now;
    return now && !prev;
  }

  private tick(): void {
    this.animTimer = (this.animTimer + 1) % 40;
    switch (this.state) {
      case 'menu':
        this.tickMenu();
        break;
      case 'intro':
        this.tickIntro();
        break;
      case 'play':
        this.tickPlay();
        break;
      case 'roundEnd':
        this.tickRoundEnd();
        break;
      case 'gameEnd':
        this.tickGameEnd();
        break;
    }
    this.render();
    this.onChange(this.snapshot());
  }

  private tickMenu(): void {
    this.phaseTimer += 1;
    this.timer = this.phaseTimer;
    const p1Power = this.pressed(0, 'power');
    const p2Power = this.pressed(1, 'power');
    const p1Extra = this.pressed(0, 'extra');
    const p2Extra = this.pressed(1, 'extra');

    if (this.phaseTimer < 30) {
      if (p1Power || p2Power) this.phaseTimer = 30;
      return;
    }

    if (p1Extra || p2Extra) {
      this.powerOption = !this.powerOption;
      this.sound('menu');
    }
    const y = this.inputs[0].y || this.inputs[1].y;
    if (y !== 0) {
      const scores = [5, 10, 15];
      const next = (scores.indexOf(this.winScore) + (y < 0 ? 1 : 2)) % scores.length;
      this.winScore = scores[next];
      this.sound('menu');
    }
    if (this.inputs[0].x !== 0 || this.inputs[1].x !== 0) {
      this.selection = this.inputs[0].x < 0 || this.inputs[1].x < 0 ? 0 : 1;
    }
    if (p1Power || p2Power) {
      if (this.powerOption) this.startMatch(false, false);
      else if (this.selection === 0) this.startMatch(false, true);
      else this.startMatch(true, false);
    } else if (this.phaseTimer > 300) {
      this.startMatch(true, true);
    }
  }

  private startMatch(p1Computer: boolean, p2Computer: boolean): void {
    this.p1Computer = p1Computer;
    this.p2Computer = p2Computer;
    this.demoTimer = p1Computer && p2Computer ? 900 : 0;
    this.p1Score = 0;
    this.p2Score = 0;
    this.serveSide = 0;
    this.players = [createPlayer(0, p1Computer), createPlayer(1, p2Computer)];
    this.ball = createBall(this.serveSide);
    this.state = 'intro';
    this.timer = 0;
    this.sound('special');
  }

  private tickIntro(): void {
    this.timer += 1;
    if (this.timer > 70) {
      this.state = 'play';
      this.timer = 0;
    }
  }

  private tickPlay(): void {
    if (this.demoTimer > 0) {
      this.demoTimer -= 1;
      if (this.demoTimer === 0) {
        this.state = 'gameEnd';
        this.timer = 0;
        return;
      }
    }
    const events = {
      sound: (name: SoundEvent, pan: number) => this.sound(name, pan),
    };
    const landed = runPhysicsStep(this.players, this.ball, this.inputs, events);
    this.ball.landingX = expectedLandingX(this.ball);
    if (landed) {
      const scorer = this.ball.x < NET_X ? 1 : 0;
      if (scorer === 0) this.p1Score += 1;
      else this.p2Score += 1;
      this.serveSide = scorer === 0 ? 0 : 1;
      this.state = this.p1Score >= this.winScore || this.p2Score >= this.winScore ? 'gameEnd' : 'roundEnd';
      this.timer = 0;
    }
  }

  private tickRoundEnd(): void {
    this.timer += 1;
    if (this.timer > 10) {
      this.resetRound();
    }
  }

  private tickGameEnd(): void {
    this.timer += 1;
    if (this.timer > 210 || (this.timer > 70 && (this.pressed(0, 'power') || this.pressed(1, 'power')))) {
      this.state = 'menu';
      this.phaseTimer = 0;
      this.timer = 0;
    }
  }

  private resetRound(): void {
    this.ball = createBall(this.serveSide);
    this.players = [createPlayer(0, this.p1Computer), createPlayer(1, this.p2Computer)];
    this.state = 'play';
    this.timer = 0;
  }

  private render(): void {
    if (!this.images) return;
    switch (this.state) {
      case 'menu':
        this.renderMenu();
        break;
      case 'intro':
        this.renderIntro();
        break;
      case 'play':
      case 'roundEnd':
      case 'gameEnd':
        this.renderPlay();
        break;
    }
  }

  private img(key: keyof typeof imageKeys): ImageSource {
    if (!this.images) throw new Error('images not loaded');
    return this.images.get(key) as ImageSource;
  }

  private renderMenu(): void {
    this.renderer.clear();
    const bg = this.img('bg2');
    const bgW = bg.element.width;
    const bgH = bg.element.height;
    const scroll = this.phaseTimer % bgW;
    for (let row = 0; row < Math.ceil(H / bgH) + 1; row++) {
      for (let col = -1; col < Math.ceil(W / bgW) + 1; col++) {
        const x = col * bgW - scroll;
        const y = row * bgH - scroll;
        this.renderer.draw(bg, 0, 0, bgW, bgH, x, y, bgW, bgH);
      }
    }
    const title = this.img('wave');
    const tw = title.element.width;
    const th = title.element.height;
    const zoom = Math.min(this.phaseTimer, 30) / 30;
    const dw = tw * (0.5 + zoom * 0.5);
    const dh = th * (0.5 + zoom * 0.5);
    this.renderer.draw(title, 0, 0, tw, th, NET_X - dw / 2, 44 - dh / 2 + zoom * 20, dw, dh);
    const subtitle = this.img('player2');
    const sw2 = subtitle.element.width;
    const sh2 = subtitle.element.height;
    const bounce = Math.round(Math.sin((this.phaseTimer % 9) * (Math.PI / 9)) * 10);
    this.renderer.draw(subtitle, 0, 0, sw2, sh2, NET_X - sw2 / 2, 118 + bounce, sw2, sh2);
    const cursor = this.img('cursor');
    for (let i = 0; i < 2; i++) {
      const isSel = this.selection === i;
      const pulse = isSel ? this.animTimer : 0;
      const w = 120 + pulse * 2;
      const h = 20 + pulse * 2;
      const x = NET_X - w / 2;
      const y = 184 + i * 30 - pulse / 2;
      const sy = i === 0 ? 0 : 20;
      this.renderer.draw(cursor, 0, sy, 120, 20, x, y, w, h);
    }
    const powerBar = this.img('powerBar');
    this.renderer.draw(
      powerBar,
      this.powerOption ? 0 : 40,
      0,
      40,
      24,
      NET_X - 40,
      246,
      80,
      24,
    );
    const footer = this.img('menuFooter');
    const fw = footer.element.width;
    const fh = footer.element.height;
    this.renderer.draw(footer, 0, 0, fw, fh, NET_X - fw / 2, H - fh, fw, fh);
  }

  private renderIntro(): void {
    this.renderer.clear();
    const logo = this.img('logo');
    const iw = logo.element.width;
    const ih = logo.element.height;
    const t = Math.min(this.timer, 35);
    const sw = (iw * t) / 35;
    const sh = (ih * t) / 35;
    const dw = sw * 2;
    const dh = sh * 2;
    const x = NET_X - dw / 2;
    const y = 50 + dh / 2;
    this.renderer.clip(0, 0, W, H);
    this.renderer.draw(logo, 0, 0, iw, ih, x, y, dw, dh);
    this.renderer.restore();
  }

  private renderPlay(): void {
    this.renderer.clear();
    const court = this.img('court');
    const cw = court.element.width;
    const ch = court.element.height;
    this.renderer.draw(court, 0, 0, cw, ch, 0, 0, W, (ch * W) / cw);
    this.renderer.fill('#ffffff', NET_X - 25, 176, 50, 16);
    const shadow = this.img('shadow');
    this.renderer.draw(shadow, 0, 0, 32, 8, this.ball.x - 16, 244, 32, 8);
    for (const player of this.players) {
      const sheet = this.img('player');
      const cell = player.frame + player.state * 5;
      const cols = 5;
      const sx = (cell % cols) * 64;
      const sy = Math.floor(cell / cols) * 64;
      const flip = player.state >= 3 && player.state < 5 ? (player.lastDir < 0 ? 1 : 0) : player.side;
      const dx = player.x - 32;
      const dy = player.y - 32;
      if (flip) {
        this.renderer.clip(dx, dy, 64, 64);
        this.renderer.draw(sheet, sx, sy, 64, 64, dx + 64, dy, -64, 64);
        this.renderer.restore();
      } else {
        this.renderer.draw(sheet, sx, sy, 64, 64, dx, dy, 64, 64);
      }
    }
    const ballImg = this.img('ball');
    const frame = Math.min(this.ball.frame, 7);
    const bx = (frame % 5) * 40;
    const by = Math.floor(frame / 5) * 40;
    this.renderer.draw(ballImg, bx, by, 40, 40, this.ball.x - 20, this.ball.y - 20, 40, 40);
    this.renderScore();
  }

  private renderScore(): void {
    const digits = this.img('digits');
    const drawNumber = (n: number, x: number, y: number) => {
      const s = String(n);
      for (let i = 0; i < s.length; i++) {
        const d = s.charCodeAt(i) - 48;
        this.renderer.draw(digits, d * 32, 0, 32, 32, x + i * 32, y, 32, 32);
      }
    };
    drawNumber(this.p1Score, 32, 20);
    drawNumber(this.p2Score, W - 64, 20);
  }
}
