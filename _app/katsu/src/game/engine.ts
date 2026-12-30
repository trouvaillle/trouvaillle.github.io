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
  sky: 'sky',
  ball: 'ball',
  shadow: 'shadow',
  player: 'player',
  menuLogo: 'menuLogo',
  digits: 'digits',
  title: 'title',
  ready: 'ready',
  menuChar1: 'menuChar1',
  menuChar2: 'menuChar2',
  menuItem: 'menuItem',
  cursor: 'cursor',
  menuFooter: 'menuFooter',
  menuText1: 'menuText1',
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
  private powerOption = false;
  private p1Computer = false;
  private p2Computer = true;
  private animTimer = 0;
  private phaseTimer = 0;
  private state: GameState = 'menu';
  private timer = 0;
  private demoTimer = 0;
  private cloudTick = 0;
  private prevPower: [boolean, boolean] = [false, false];
  private prevExtra: [boolean, boolean] = [false, false];
  private lastX: [number, number] = [0, 0];
  private lastY: [number, number] = [0, 0];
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
    this.cloudTick += 1;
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

    const yNow: [number, number] = [this.inputs[0].y, this.inputs[1].y];
    const xNow: [number, number] = [this.inputs[0].x, this.inputs[1].x];

    if (this.phaseTimer >= 4) {
      if (p1Extra || p2Extra) {
        this.powerOption = !this.powerOption;
        this.sound('menu');
      }
      const yEdge = (yNow[0] !== 0 && yNow[0] !== this.lastY[0]) ? yNow[0] : (yNow[1] !== 0 && yNow[1] !== this.lastY[1]) ? yNow[1] : 0;
      if (yEdge !== 0) {
        this.selection = this.selection === 0 ? 1 : 0;
        this.sound('menu');
      }
      const xEdge = (xNow[0] !== 0 && xNow[0] !== this.lastX[0]) ? xNow[0] : (xNow[1] !== 0 && xNow[1] !== this.lastX[1]) ? xNow[1] : 0;
      if (xEdge !== 0) {
        const scores = [5, 10, 15];
        const dir = xEdge < 0 ? -1 : 1;
        const next = (scores.indexOf(this.winScore) + dir + scores.length) % scores.length;
        this.winScore = scores[next];
        this.sound('menu');
      }
      if (p1Power || p2Power) {
        if (this.powerOption) this.startMatch(false, false);
        else if (this.selection === 0) this.startMatch(false, true);
        else this.startMatch(true, false);
      } else if (this.phaseTimer > 600) {
        this.startMatch(true, true);
      }
    }
    this.lastX = xNow;
    this.lastY = yNow;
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
    const sky = this.img('sky');
    const cloud = sky;
    const cw = 48;
    const ch = 24;
    const cx = -((this.phaseTimer * 2) % (W + cw));
    for (let i = -1; i < 3; i++) this.renderer.draw(cloud, 0, 16, cw, ch, cx + i * (W + cw), 4, cw, ch);
    const title = this.img('title');
    const tw = title.element.width;
    const th = title.element.height;
    const bob = Math.round(Math.sin((this.phaseTimer % 18) * (Math.PI / 9)) * 4);
    this.renderer.draw(title, 0, 0, tw, th, NET_X - tw / 2, 20 + bob, tw, th);

    const c1 = this.img('menuChar1');
    const c2 = this.img('menuChar2');
    this.renderer.draw(c1, 0, 0, c1.element.width, c1.element.height, 36, 110, c1.element.width, c1.element.height);
    this.renderer.draw(c2, 0, 0, c2.element.width, c2.element.height, W - 36 - c2.element.width, 110, c2.element.width, c2.element.height);

    const ctx = this.renderer.ctx;
    ctx.save();
    ctx.textAlign = 'center';
    const items = ['1P vs CPU', 'CPU vs 2P'];
    const cursor = this.img('cursor');
    const pulse = 1 + 0.06 * Math.sin((this.animTimer % 20) * (Math.PI / 10));
    for (let i = 0; i < items.length; i++) {
      const selected = this.selection === i;
      const w = selected ? 120 * pulse : 120;
      const h = selected ? 28 * pulse : 28;
      const x = NET_X - w / 2;
      const y = 164 + i * 34 - (h - 28) / 2;
      this.renderer.draw(cursor, 0, i * 28, 120, 28, x, y, w, h);
      ctx.fillStyle = selected ? '#ffff66' : '#ffffff';
      ctx.font = selected ? 'bold 14px monospace' : '13px monospace';
      ctx.fillText(items[i], NET_X, y + h / 2 + 5);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px monospace';
    ctx.fillText(`${this.winScore}점 · ${this.powerOption ? '2P vs 2P' : '1P/2P 대전'}`, NET_X, 240);
    ctx.font = '9px monospace';
    ctx.fillStyle = '#cccccc';
    ctx.fillText('↑/↓ 모드 · ←/→ 점수 · Z/Enter 시작', NET_X, 266);
    ctx.restore();

    const footer = this.img('menuFooter');
    this.renderer.draw(footer, 0, 0, footer.element.width, footer.element.height, NET_X - footer.element.width / 2, H - footer.element.height - 2, footer.element.width, footer.element.height);

  }

  private renderIntro(): void {
    this.renderBackground();
    const ready = this.img('ready');
    const w = ready.element.width;
    const h = ready.element.height;
    const t = Math.min(this.timer, 30);
    const scale = 0.6 + (t / 30) * 0.6;
    this.renderer.draw(ready, 0, 0, w, h, NET_X - (w * scale) / 2, 70 - (h * scale) / 2, w * scale, h * scale);
  }

  private renderBackground(): void {
    this.renderer.clear();
    const sky = this.img('sky');

    // FUN_00404530: tile background from bmp_106
    // fill rows y=0..0x120 step 16 with 16x16 tiles starting at src (16,0)
    for (let y = 0; y < 304; y += 16) {
      for (let x = 0; x < 432; x += 16) {
        this.renderer.draw(sky, 16, 0, 16, 16, x, y, 16, 16);
      }
    }
    // net strip at y=188 (0xbc) from src (0,48) size 432x24
    this.renderer.draw(sky, 0, 48, 432, 24, 0, 188, 432, 24);

    // sand rows from y=312 downward by 16 to 248 (0x138 down to >0xe8)
    for (let y = 312; y > 232; y -= 16) {
      const sx = y === 248 ? 88 : 0; // transition row
      for (let x = 0; x < 432; x += 16) {
        this.renderer.draw(sky, sx, 0, 16, 16, x, y, 16, 16);
      }
    }
    // bottom row at y=264 (0x108): src x varies (40,56,72,...)
    for (let i = 0; i * 16 < 432; i++) {
      const sx = (i < 1 ? 0 : i < 26 ? 1 : 2) * 16 + 40; // 40,56,72
      this.renderer.draw(sky, sx, 0, 16, 16, i * 16, 264, 16, 16);
    }
    // net pole: 13 tiles at x=213, from y=(0x22-i)*8, src (32,8/0)
    for (let i = 0; i < 13; i++) {
      const sy = i === 12 ? 0 : 8;
      this.renderer.draw(sky, 32, sy, 8, 8, 213, (34 - i) * 8, 8, 8);
    }

    // FUN_00404770 clouds: src (0,16) 48x24 scaled/offset per cloud
    const cloudSrcW = 48;
    const cloudSrcH = 24;
    // deterministic-ish cloud positions from animTimer (original used rand; we keep stable motion)
    const bases = [
      [20, 20, 1], [90, 60, 1], [170, 15, 2], [260, 50, 1], [340, 30, 2],
      [60, 90, 1], [140, 110, 1], [220, 80, 2], [310, 100, 1], [390, 70, 1],
    ];
    for (let i = 0; i < bases.length; i++) {
      const speed = bases[i][2];
      const x = ((bases[i][0] + this.cloudTick * speed) % (W + cloudSrcW)) - cloudSrcW;
      const y = bases[i][1];
      this.renderer.draw(sky, 0, 16, cloudSrcW, cloudSrcH, x, y, cloudSrcW, cloudSrcH);
    }

    // wave: src (104,0) 16x32 tiled across bottom-ish (y around 0x13a-orig; use 248..)
    const waveY = 280;
    for (let x = 0; x < 432; x += 16) {
      this.renderer.draw(sky, 104, 0, 16, 32, x, waveY, 16, 32);
    }
  }

  private renderPlay(): void {
    this.renderBackground();

    // shadow
    const shadow = this.img('shadow');
    this.renderer.draw(shadow, 0, 0, 32, 8, this.ball.x - 16, 244, 32, 8);

    // players
    const sheet = this.img('player');
    for (const player of this.players) {
      const frame = Math.max(0, Math.min(4, player.frame));
      const state = Math.max(0, Math.min(6, player.state));
      const cell = state * 5 + frame;
      const sx = (cell % 5) * 64;
      const sy = Math.floor(cell / 5) * 64;
      const dx = player.x - 32;
      const dy = player.y - 32;
      const flip = player.side === 1; // sprites face right by default; P2 must face left
      if (flip) {
        this.renderer.ctx.save();
        this.renderer.ctx.translate(dx + 64, dy);
        this.renderer.ctx.scale(-1, 1);
        this.renderer.draw(sheet, sx, sy, 64, 64, 0, 0, 64, 64);
        this.renderer.ctx.restore();
      } else {
        this.renderer.draw(sheet, sx, sy, 64, 64, dx, dy, 64, 64);
      }
    }

    // ball (bmp_104: 200x80, 40x40 frames, 5 per row x 2 rows)
    const ball = this.img('ball');
    const bFrame = ((this.ball.frame % 10) + 10) % 10;
    const bx = (bFrame % 5) * 40;
    const by = Math.floor(bFrame / 5) * 40;
    if (this.ball.trailSize > 0) {
      const ctx = this.renderer.ctx as CanvasRenderingContext2D;
      ctx.save();
      ctx.globalAlpha = 0.2;
      this.renderer.draw(ball, bx, by, 40, 40, this.ball.trailX - 20, this.ball.trailY - 20, 40, 40);
      ctx.restore();
    }
    this.renderer.draw(ball, bx, by, 40, 40, this.ball.x - 20, this.ball.y - 20, 40, 40);

    this.renderScore();

    if (this.state === 'gameEnd') {
      const ctx = this.renderer.ctx as CanvasRenderingContext2D;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 120, W, 40);
      ctx.fillStyle = '#fff';
      ctx.font = '16px monospace';
      ctx.textAlign = 'center';
      const msg = this.p1Score > this.p2Score ? 'P1 WIN' : 'P2 WIN';
      ctx.fillText(msg, NET_X, 146);
      ctx.restore();
    }
  }

  private renderScore(): void {
    const digits = this.img('digits');
    // digits sheet: 10 digits, 32x32 each horizontally (bmp_123 is 320x32 but resource says 10 chars 20px in original; use actual image width)
    const dw = digits.element.width / 10;
    const dh = digits.element.height;
    const drawNumber = (n: number, x: number, y: number) => {
      const s = String(n);
      for (let i = 0; i < s.length; i++) {
        const d = s.charCodeAt(i) - 48;
        if (d < 0 || d > 9) continue;
        this.renderer.draw(digits, d * dw, 0, dw, dh, x + i * dw, y, dw, dh);
      }
    };
    drawNumber(this.p1Score, 14, 10);
    drawNumber(this.p2Score, W - 14 - String(this.p2Score).length * dw, 10);
  }
}
