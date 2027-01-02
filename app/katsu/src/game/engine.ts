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
  optionsOpen: boolean;
}

const imageKeys = {
  sky: 'sky',
  ball: 'ball',
  shadow: 'shadow',
  player: 'player',
  digits: 'digits',
  title: 'title',
  ready: 'ready',
  beachTitle: 'beachTitle',
  tile: 'tile',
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
  private selection = 1;
  private winScore = 15;
  private powerOption = false;
  private p1Computer = true;
  private p2Computer = false;
  private animTimer = 0;
  private phaseTimer = 0;
  private state: GameState = 'menu';
  private timer = 0;
  private demoTimer = 0;
  private cloudTick = 0;
  private tileScroll = 0;
  private optionsOpen = false;
  private optionSelection = 0;
  private prevPower: [boolean, boolean] = [false, false];
  private prevExtra: [boolean, boolean] = [false, false];
  private lastX: [number, number] = [0, 0];
  private lastY: [number, number] = [0, 0];
  private edgePower: [boolean, boolean] = [false, false];
  private edgeExtra: [boolean, boolean] = [false, false];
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
    this.players = [createPlayer(0, this.p1Computer), createPlayer(1, this.p2Computer)];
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
      optionsOpen: this.optionsOpen,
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

  private edgeDir(axis: 'x' | 'y'): number {
    const last = axis === 'x' ? this.lastX : this.lastY;
    const now: [number, number] = [this.inputs[0][axis], this.inputs[1][axis]];
    const edge = (now[0] !== 0 && now[0] !== last[0]) ? now[0]
      : (now[1] !== 0 && now[1] !== last[1]) ? now[1] : 0;
    if (axis === 'x') this.lastX = now;
    else this.lastY = now;
    return edge;
  }

  private tick(): void {
    this.animTimer = (this.animTimer + 1) % 40;
    this.cloudTick += 1;
    this.tileScroll = (this.tileScroll + 2) % 104;
    this.edgePower = [this.pressed(0, 'power'), this.pressed(1, 'power')];
    this.edgeExtra = [this.pressed(0, 'extra'), this.pressed(1, 'extra')];

    const extraPressed = this.edgeExtra[0] || this.edgeExtra[1];
    const powerPressed = this.edgePower[0] || this.edgePower[1];

    if (this.optionsOpen) {
      // Pause the game while the option panel is open.
      const yEdge = this.edgeDir('y');
      this.edgeDir('x');
      if (extraPressed) {
        this.optionsOpen = false;
        this.sound('menu');
      } else if (yEdge !== 0) {
        this.optionSelection = (this.optionSelection + (yEdge < 0 ? -1 : 1) + 3) % 3;
        this.sound('menu');
      } else if (powerPressed) {
        if (this.optionSelection === 0) {
          this.resetToBeginning();
        } else if (this.optionSelection === 1) {
          this.powerOption = !this.powerOption;
          this.optionsOpen = false;
          this.sound('menu');
        } else {
          this.optionsOpen = false;
          this.sound('menu');
        }
      }
      this.render();
      this.onChange(this.snapshot());
      return;
    }

    if (extraPressed && this.state !== 'menu') {
      // "옵션" key opens the option panel during a match as well.
      this.optionsOpen = true;
      this.optionSelection = 0;
      this.lastX = [0, 0];
      this.lastY = [0, 0];
      this.sound('menu');
      this.render();
      this.onChange(this.snapshot());
      return;
    }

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
    const p1Power = this.edgePower[0];
    const p2Power = this.edgePower[1];
    const p1Extra = this.edgeExtra[0];
    const p2Extra = this.edgeExtra[1];

    const yEdge = this.edgeDir('y');
    const xEdge = this.edgeDir('x');

    if (this.phaseTimer >= 4) {
      if (p1Extra || p2Extra) {
        this.optionsOpen = true;
        this.optionSelection = 0;
        this.lastX = [0, 0];
        this.lastY = [0, 0];
        this.sound('menu');
      } else if (yEdge !== 0) {
        this.selection = this.selection === 0 ? 1 : 0;
        this.sound('menu');
      } else if (xEdge !== 0) {
        const scores = [5, 10, 15];
        const dir = xEdge < 0 ? -1 : 1;
        const next = (scores.indexOf(this.winScore) + dir + scores.length) % scores.length;
        this.winScore = scores[next];
        this.sound('menu');
      } else if (p1Power || p2Power) {
        if (this.powerOption) this.startMatch(false, false);
        else if (this.selection === 0) this.startMatch(false, true);
        else this.startMatch(true, false);
      } else if (this.phaseTimer > 600) {
        this.startMatch(true, true);
      }
    }
  }

  private resetToBeginning(): void {
    this.state = 'menu';
    this.phaseTimer = 0;
    this.timer = 0;
    this.animTimer = 0;
    this.cloudTick = 0;
    this.tileScroll = 0;
    this.selection = 1;
    this.winScore = 15;
    this.powerOption = false;
    this.p1Computer = true;
    this.p2Computer = false;
    this.p1Score = 0;
    this.p2Score = 0;
    this.serveSide = 0;
    this.demoTimer = 0;
    this.optionsOpen = false;
    this.optionSelection = 0;
    this.lastX = [0, 0];
    this.lastY = [0, 0];
    this.prevPower = [this.inputs[0].power === 1, this.inputs[1].power === 1];
    this.prevExtra = [this.inputs[0].extra === 1, this.inputs[1].extra === 1];
    this.players = [createPlayer(0, this.p1Computer), createPlayer(1, this.p2Computer)];
    this.ball = createBall(this.serveSide);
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
    if (this.timer > 210 || (this.timer > 70 && (this.edgePower[0] || this.edgePower[1]))) {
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
    if (this.optionsOpen) this.renderOptions();
  }

  private renderOptions(): void {
    const ctx = this.renderer.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#202080';
    ctx.fillRect(56, 56, W - 112, 184);
    ctx.strokeStyle = '#ffff00';
    ctx.lineWidth = 2;
    ctx.strokeRect(56, 56, W - 112, 184);
    ctx.fillStyle = '#ffff00';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('옵션', NET_X, 88);
    const items = [
      '처음으로',
      this.powerOption ? '2P 대전: 켜짐' : '2P 대전: 꺼짐',
      '돌아가기',
    ];
    for (let i = 0; i < items.length; i++) {
      ctx.fillStyle = this.optionSelection === i ? '#ffff00' : '#ffffff';
      ctx.fillText((this.optionSelection === i ? '▶ ' : '  ') + items[i], NET_X, 126 + i * 34);
    }
    ctx.restore();
  }

  private img(key: keyof typeof imageKeys): ImageSource {
    if (!this.images) throw new Error('images not loaded');
    return this.images.get(key) as ImageSource;
  }

  private renderMenu(): void {
    this.renderer.clear();
    const tile = this.img('tile');
    const ts = 104;

    // FUN_00405ca0: Pikachu tiles repeat like a checkerboard and scroll toward the top-left.
    const mctx = this.renderer.ctx;
    mctx.fillStyle = '#8080ff';
    mctx.fillRect(0, 0, W, H);
    for (let row = -1; row * ts - this.tileScroll < H + ts; row++) {
      for (let col = -1; col * ts - this.tileScroll < W + ts; col++) {
        this.renderer.draw(tile, 0, 0, ts, ts, col * ts - this.tileScroll, row * ts - this.tileScroll, ts, ts);
      }
    }

    // FUN_00405b70: "비치발리볼~" lettering and cyan title at fixed positions.
    const beach = this.img('beachTitle');
    this.renderer.draw(beach, 0, 0, beach.element.width, beach.element.height, 140, 80, beach.element.width, beach.element.height);

    const title = this.img('title');
    this.renderer.draw(title, 0, 0, title.element.width, title.element.height, 170, 40, title.element.width, title.element.height);

    // FUN_00405d50: "READY?" sprite pops in at (100, 70) and pulses.
    const ready = this.img('ready');
    const rw = ready.element.width;
    const rh = ready.element.height;
    const pulse = [20, 22, 25, 27, 30, 27, 25, 22, 20][this.animTimer % 9] / 30;
    const rScale = this.phaseTimer < 30 ? Math.min(this.phaseTimer / 30, 1) : pulse;
    if (rScale > 0) {
      this.renderer.draw(ready, 0, 0, rw, rh, 100 - (rw * rScale) / 2, 70 - (rh * rScale) / 2, rw * rScale, rh * rScale);
    }

    const c2 = this.img('menuChar2');
    this.renderer.draw(c2, 0, 0, c2.element.width, c2.element.height, W - c2.element.width - 12, 168, c2.element.width, c2.element.height);

    // FUN_00405ec0: "혼자서" (y=0..20) and "둘이서" (y=20..40), 120x20 each.
    // bmp_125's bottom strip (y=40..56) is a separate graphic, not part of either label.
    const cursor = this.img('cursor');
    const sw = 120;
    const sh = 20;
    for (let i = 0; i < 2; i++) {
      const selected = this.selection === i;
      const grow = selected ? Math.min(this.phaseTimer, 10) : 0;
      const expand = selected ? grow + 2 : 0;
      const dw = sw + 2 * expand;
      const dh = sh + 2 * grow;
      const x = 156 - 2 * expand;
      const y = 184 + i * 30 - 2 * grow;
      this.renderer.draw(cursor, 0, i * sh, sw, sh, x, y, dw, dh);
    }

    // FUN_00405b70: option subtext appears below menu (bmp_122/bmp_124)
    const sub = this.selection === 0 ? this.img('menuItem') : this.img('menuText1');
    this.renderer.draw(sub, 0, 0, sub.element.width, sub.element.height, 172, 248, sub.element.width, sub.element.height);

    const footer = this.img('menuFooter');
    this.renderer.draw(footer, 0, 0, footer.element.width, footer.element.height, NET_X - footer.element.width / 2, H - footer.element.height - 2, footer.element.width, footer.element.height);
  }

  private renderIntro(): void {
    this.renderBackground();
    // "READY?" sprite (bmp_113) scales in at the start of a match.
    const ready = this.img('ready');
    const w = ready.element.width;
    const h = ready.element.height;
    const t = Math.min(this.timer, 30);
    const scale = 0.3 + (t / 30) * 0.7;
    this.renderer.draw(ready, 0, 0, w, h, NET_X - (w * scale) / 2, 92 - (h * scale) / 2, w * scale, h * scale);
  }

  private renderBackground(): void {
    this.renderer.clear();
    const sky = this.img('sky');

    const ctx = this.renderer.ctx;

    // Sky (top): blue sky from original 16-color palette + drifting clouds
    ctx.fillStyle = '#8080ff';
    ctx.fillRect(0, 0, W, 188);
    for (let y = 0; y < 188; y += 16) {
      for (let x = 0; x < 432; x += 16) {
        this.renderer.draw(sky, 16, 0, 16, 16, x, y, 16, 16);
      }
    }
    ctx.fillStyle = 'rgba(128, 128, 255, 0.72)';
    ctx.fillRect(0, 0, W, 188);

    // Mountains / horizon behind the court (bmp_106 mid strip, FUN_00404530)
    this.renderer.draw(sky, 0, 48, 432, 64, 0, 176, 432, 64);

    // Sand court (bright yellow tile from bmp_106 top-left)
    for (let y = 240; y < H; y += 16) {
      for (let x = 0; x < 432; x += 16) {
        this.renderer.draw(sky, 0, 0, 16, 16, x, y, 16, 16);
      }
    }
    for (let i = 0; i * 16 < 432; i++) {
      const sx = i === 0 ? 40 : i === 26 ? 56 : 72;
      this.renderer.draw(sky, sx, 0, 16, 16, i * 16, 288, 16, 16);
    }

    // Net pole
    for (let i = 0; i < 13; i++) {
      const sy = i === 12 ? 0 : 8;
      this.renderer.draw(sky, 32, sy, 8, 8, 213, (34 - i) * 8, 8, 8);
    }

    // clouds (FUN_00404770): src (0,16) 48x24
    const cloudSrcW = 48;
    const cloudSrcH = 24;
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
    // FUN_00402ee0: the afterimage shrinks by 2 per tick in physics; draw at current size.
    if (!this.optionsOpen && this.ball.trailSize > 0) {
      const size = this.ball.trailSize;
      this.renderer.draw(ball, bx, by, 40, 40, this.ball.trailX - size, this.ball.trailY - size, size * 2, size * 2);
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
