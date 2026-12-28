import {
  createBall,
  createPlayer,
  expectedLandingX,
  runPhysicsStep,
} from './physics';
import type { Ball, Player } from './physics';
import type { ImageSource } from './render';
import { AudioPlayer } from './audio';
import { Renderer } from './render';

const W = 432;
const H = 304;
const NET_X = 216;
const WIN_SCORE = 15;

export type GameState = 'intro' | 'menu' | 'play' | 'roundEnd' | 'gameEnd';

export interface GameSnapshot {
  state: GameState;
  timer: number;
  p1Score: number;
  p2Score: number;
  serveSide: number;
  selection: number;
  animTimer: number;
}

const imageKeys = {
  logo: 'logo',
  bg2: 'bg2',
  wave: 'wave',
  player2: 'player2',
  cursor: 'cursor',
  menuFooter: 'menuFooter',
  court: 'court',
  shadow: 'shadow',
  player: 'player',
  ball: 'ball',
  digits: 'digits',
} as const;

type Images = Map<typeof imageKeys[keyof typeof imageKeys], ImageSource>;

export class Game {
  private renderer: Renderer;
  private audio: AudioPlayer;
  private players: [Player, Player];
  private ball: Ball;
  private inputs: [{ x: number; y: number; power: number; extra: number }, { x: number; y: number; power: number; extra: number }];
  private tickTimer: number | null = null;
  private p1Score = 0;
  private p2Score = 0;
  private serveSide = 0;
  private selection = 0;
  private animTimer = 0;
  private phaseTimer = 0;
  private state: GameState = 'intro';
  private timer = 0;
  private onChange: (snapshot: GameSnapshot) => void;
  private images: Images | null = null;

  constructor(canvas: HTMLCanvasElement, audio: AudioPlayer, onChange: (snapshot: GameSnapshot) => void) {
    this.renderer = new Renderer(canvas, W, H);
    this.audio = audio;
    this.onChange = onChange;
    this.players = [createPlayer(0, false), createPlayer(1, false)];
    this.ball = createBall(0);
    this.inputs = [
      { x: 0, y: 0, power: 0, extra: 0 },
      { x: 0, y: 0, power: 0, extra: 0 },
    ];
  }

  async start(): Promise<void> {
    const { init, get } = await import('./image');
    await init();
    const images = new Map<typeof imageKeys[keyof typeof imageKeys], ImageSource>();
    for (const [, path] of Object.entries(imageKeys)) {
      images.set(path as any, get(path as any));
    }
    this.images = images;
    this.players = [createPlayer(0, false), createPlayer(1, false)];
    this.ball = createBall(this.serveSide);
    this.tickTimer = window.setInterval(() => this.tick(), 40);
  }

  stop(): void {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  setInputs(p1: { x: number; y: number; power: number; extra: number }, p2: { x: number; y: number; power: number; extra: number }): void {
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
    };
  }

  private sound(name: string): void {
    this.audio.play(name as any);
  }

  private tick(): void {
    switch (this.state) {
      case 'intro':
        this.tickIntro();
        break;
      case 'menu':
        this.tickMenu();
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

  private tickIntro(): void {
    this.timer += 1;
    if (this.timer > 70) {
      this.state = 'menu';
      this.timer = 0;
    }
  }

  private tickMenu(): void {
    this.phaseTimer += 1;
    if (this.phaseTimer > 60) {
      this.p1Score = 0;
      this.p2Score = 0;
      this.serveSide = 0;
      this.resetRound();
    }
  }

  private tickPlay(): void {
    const events: { sound: (name: string) => void } = {
      sound: (name) => void this.sound(name),
    };
    const landed = runPhysicsStep(this.players, this.ball as Ball, this.inputs, events);
    this.ball.landingX = expectedLandingX(this.ball);
    if (landed) {
      const scorer = this.ball.x < NET_X ? 1 : 0;
      if (scorer === 0) this.p1Score += 1;
      else this.p2Score += 1;
      this.sound('score');
      this.state = 'roundEnd';
      this.timer = 0;
    }
    this.render();
    this.onChange(this.snapshot());
  }

  private tickRoundEnd(): void {
    this.timer += 1;
    if (this.timer > 50) {
      if (this.p1Score >= WIN_SCORE || this.p2Score >= WIN_SCORE) {
        this.state = 'gameEnd';
        this.timer = 0;
        this.sound('win');
      } else {
        this.serveSide = this.serveSide === 0 ? 1 : 0;
        this.resetRound();
      }
    }
  }

  private tickGameEnd(): void {
    this.timer += 1;
    if (this.timer > 300) {
      this.state = 'intro';
      this.timer = 0;
    }
  }

  private resetRound(): void {
    this.ball = createBall(this.serveSide);
    this.players = [createPlayer(0, false), createPlayer(1, false)];
    this.state = 'play';
    this.timer = 0;
  }

  private render(): void {
    if (!this.images) return;
    switch (this.state) {
      case 'intro':
        this.renderIntro();
        break;
      case 'menu':
        this.renderMenu();
        break;
      case 'play':
      case 'roundEnd':
      case 'gameEnd':
        this.renderPlay();
        break;
    }
  }

  private img(key: string): ImageSource {
    if (!this.images) throw new Error('images not loaded');
    return this.images.get(key as any) as ImageSource;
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

  private renderMenu(): void {
    this.renderer.clear();
    const bg = this.img('bg2');
    const bgW = bg.element.width;
    const bgH = bg.element.height;
    const scroll = this.phaseTimer % 104;
    for (let row = 0; row < Math.ceil(H / bgH) + 1; row++) {
      for (let col = 0; col < Math.ceil(W / bgW) + 1; col++) {
        const x = col * bgW - scroll;
        const y = row * bgH - scroll;
        this.renderer.draw(bg, 0, 0, bgW, bgH, x, y, bgW, bgH);
      }
    }
    const title = this.img('wave');
    const tw = title.element.width;
    const th = title.element.height;
    this.renderer.draw(title, 0, 0, tw, th, 140, 80, tw, th);
    const subtitle = this.img('player2');
    const sw2 = subtitle.element.width;
    const sh2 = subtitle.element.height;
    this.renderer.draw(subtitle, 0, 0, sw2, sh2, 170, 40, sw2, sh2);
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
    const footer = this.img('menuFooter');
    const fw = footer.element.width;
    const fh = footer.element.height;
    this.renderer.draw(footer, 0, 0, fw, fh, NET_X - fw / 2, H - fh, fw, fh);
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
