export const GROUND_WIDTH = 432;
export const GROUND_HEIGHT = 304;
export const HALF_WIDTH = 216;
export const PLAYER_LENGTH = 64;
export const PLAYER_HALF = 32;
export const PLAYER_GROUND_Y = 244;
export const BALL_RADIUS = 20;
export const BALL_GROUND_Y = 252;
export const NET_HALF_WIDTH = 25;
export const NET_TOP_Y = 176;
export const NET_BOTTOM_Y = 192;

export interface PikaInput {
  x: number;
  y: number;
  power: number;
  extra: number;
}

export const emptyInput = (): PikaInput => ({ x: 0, y: 0, power: 0, extra: 0 });

export interface Player {
  side: 0 | 1;
  computer: boolean;
  x: number;
  y: number;
  vy: number;
  lastDir: number;
  stun: number;
  hit: number;
  state: number;
  frame: number;
  animDir: number;
  animCounter: number;
  specialDir: number;
  specialFlag: number;
  tendency: number;
  aiRandom: number;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  landingX: number;
  frame: number;
  spin: number;
  trailSize: number;
  trailX: number;
  trailY: number;
  trailFlag: number;
  history: number[];
}

const abs = (n: number): number => (n < 0 ? -n : n);
const sign = (n: number): number => (n < 0 ? -1 : n > 0 ? 1 : 0);
const divTrunc = (a: number, b: number): number => (a / b) | 0;

let rngSeed = 0x12345678;
export function rand(): number {
  rngSeed = (Math.imul(rngSeed, 1664525) + 1013904223) >>> 0;
  return rngSeed >>> 0;
}
export function resetRand(seed = 0x12345678): void {
  rngSeed = seed >>> 0;
}

export function createPlayer(side: 0 | 1, computer: boolean): Player {
  return {
    side,
    computer,
    x: side === 0 ? 36 : 396,
    y: PLAYER_GROUND_Y,
    vy: 0,
    lastDir: side === 0 ? 1 : -1,
    stun: 0,
    hit: 0,
    state: 0,
    frame: 0,
    animDir: 1,
    animCounter: 1,
    specialDir: 0,
    specialFlag: 0,
    tendency: rand() % 5,
    aiRandom: 0,
  };
}

export function createBall(serve: number): Ball {
  return {
    x: serve === 0 ? 56 : 376,
    y: 0,
    vx: 0,
    vy: 1,
    landingX: 0,
    frame: 0,
    spin: 0,
    trailSize: 0,
    trailX: 0,
    trailY: 0,
    trailFlag: 0,
    history: [0, 0, 0, 0, 0],
  };
}

export function resetPlayer(p: Player, serve: number): void {
  p.x = p.side === 0 ? 36 : 396;
  p.y = PLAYER_GROUND_Y;
  p.vy = 0;
  p.stun = 0;
  p.hit = 0;
  p.state = 0;
  p.frame = 0;
  p.animCounter = 1;
  p.lastDir = p.side === 0 ? 1 : -1;
  p.specialFlag = 0;
  p.specialDir = 0;
  p.tendency = rand() % 5;
  void serve;
}

export function resetBall(ball: Ball, serve: number): void {
  ball.x = serve === 0 ? 56 : 376;
  ball.y = 0;
  ball.vx = 0;
  ball.vy = 1;
  ball.landingX = 0;
  ball.trailSize = 0;
  ball.trailFlag = 0;
  ball.spin = 0;
}

// FUN_00402870: simulate the ball after a power hit for a given direction/power.
function simulatePowerLanding(
  x: number,
  y: number,
  vy: number,
  powerDir: number,
  powerY: number,
): number {
  const s = x < HALF_WIDTH ? -1 : x > HALF_WIDTH - 1 ? 1 : 0;
  let vx = s * (powerDir + 1) * 10;
  let curVy = sign(vy) * powerY * 2;
  for (;;) {
    if ((x - BALL_RADIUS + vx < 0) || (GROUND_WIDTH - 20 < x - BALL_RADIUS + vx)) {
      vx = -vx;
    }
    if (y + curVy - BALL_RADIUS < -BALL_RADIUS) curVy = 1;
    if (abs(x - HALF_WIDTH) < NET_HALF_WIDTH && y > NET_TOP_Y && curVy > 0) {
      curVy = -curVy;
    }
    y += curVy;
    if (y > BALL_GROUND_Y) return x;
    x += vx;
    curVy += 1;
  }
}

export function expectedLandingX(ball: Ball): number {
  let x = ball.x;
  let y = ball.y;
  let vx = ball.vx;
  let vy = ball.vy;
  for (let i = 0; i < 1000; i++) {
    if ((x - BALL_RADIUS + vx < 0) || (GROUND_WIDTH - 20 < x - BALL_RADIUS + vx)) vx = -vx;
    if (y + vy - BALL_RADIUS < -BALL_RADIUS) vy = 1;
    const dx = abs(x - HALF_WIDTH);
    if (dx < NET_HALF_WIDTH && y > NET_TOP_Y) {
      if (y < NET_BOTTOM_Y) {
        if (vy > 0) vy = -vy;
      } else {
        vx = x < HALF_WIDTH ? -abs(vx) : abs(vx);
      }
    }
    y += vy;
    if (y > BALL_GROUND_Y) return x;
    x += vx;
    vy += 1;
  }
  return x;
}

export type SoundEvent = 'special' | 'power' | 'jump' | 'hit' | 'menu' | 'spike' | 'score';

export interface EngineEvents {
  sound?: (name: SoundEvent, pan: number) => void;
}

export function updateBall(ball: Ball, events?: EngineEvents): boolean {
  const vx = ball.vx;
  const spinDelta = divTrunc(vx, 2);
  ball.spin = (ball.spin + spinDelta) | 0;
  if (ball.spin < 0) ball.spin += 50;
  else if (ball.spin >= 51) ball.spin -= 50;
  ball.frame = divTrunc(ball.spin, 10);

  if (ball.x - BALL_RADIUS + vx < 0 || GROUND_WIDTH - 20 < ball.x - BALL_RADIUS + vx) {
    ball.vx = -ball.vx;
  }

  if (ball.y + ball.vy - BALL_RADIUS < -BALL_RADIUS) ball.vy = 1;

  const dx = abs(ball.x - HALF_WIDTH);
  if (dx < NET_HALF_WIDTH && ball.y > NET_TOP_Y) {
    if (ball.y < NET_BOTTOM_Y + 1) {
      if (ball.vy > 0) ball.vy = -ball.vy;
    } else {
      ball.vx = ball.x < HALF_WIDTH ? -abs(ball.vx) : abs(ball.vx);
    }
  }

  // FUN_00402ee0: shrink afterimage by 2 each tick until it vanishes.
  if (ball.trailSize > 0) {
    ball.trailSize = Math.max(0, ball.trailSize - 2);
  }

  ball.y = (ball.y + ball.vy) | 0;
  if (ball.y > BALL_GROUND_Y) {
    ball.vy = -ball.vy;
    ball.y = BALL_GROUND_Y;
    ball.frame = 0;
    ball.trailSize = 20;
    ball.trailX = ball.x;
    ball.trailY = 272;
    events?.sound?.('score', (ball.x - HALF_WIDTH) / HALF_WIDTH);
    return true;
  }
  ball.x = (ball.x + ball.vx) | 0;
  ball.vy += 1;
  return false;
}

export function isBallTouchingPlayer(ball: Ball, px: number, py: number): boolean {
  return abs(ball.x - px) < 33 && abs(ball.y - py) < 33;
}

export function hitBall(
  ball: Ball,
  px: number,
  input: PikaInput,
  state: number,
  events?: EngineEvents,
): void {
  const dx = ball.x - px;
  let vx = 0;
  if (ball.x < px) {
    vx = -3;
  } else if (px < ball.x) {
    vx = 3;
  }
  if (vx !== 0) ball.vx = divTrunc(abs(dx), vx);
  if (ball.vx === 0) ball.vx = (rand() % 3) - 1;

  const avy = abs(ball.vy);
  ball.vy = -avy;
  if (avy !== 15 && -16 < -avy) ball.vy = -15;

  if (state === 2) {
    const s = sign(ball.x - HALF_WIDTH);
    ball.vx = (s || 1) * (abs(input.x) + 1) * 10;
    ball.trailX = ball.x;
    ball.trailY = ball.y;
    ball.vy = sign(ball.vy) * input.y * 2;
    ball.trailSize = 20;
    events?.sound?.('spike', (ball.x - HALF_WIDTH) / HALF_WIDTH);
    ball.trailFlag = 1;
  } else {
    ball.trailFlag = 0;
  }
  ball.landingX = expectedLandingX(ball);
}

// FUN_00402630: look for a power-hit direction/vertical power that lands away from the player.
function findPowerHit(player: Player, ball: Ball, input: PikaInput): boolean {
  const ownBase = player.side * 216;
  const farBase = player.side * 432 + 216;
  const reverse = (rand() & 1) === 1;
  for (let dir = 1; dir >= -1; dir--) {
    for (let step = 0; step < 3; step++) {
      const p = reverse ? 1 - step : step - 1;
      const predicted = simulatePowerLanding(ball.x, ball.y, ball.vy, dir, p);
      if ((predicted <= ownBase || farBase <= predicted) && abs(player.x - predicted) > 64) {
        input.x = dir;
        input.y = p;
        return true;
      }
    }
  }
  return false;
}

function predictDirection(player: Player, ball: Ball, input: PikaInput): void {
  input.x = 0;
  input.y = 0;
  input.power = 0;
  input.extra = 0;

  const ownBase = player.side * 216;
  const farBase = player.side * 432 + 216;
  let target = ball.landingX;
  if (abs(player.x - ball.x) > 100 && abs(ball.vx) < player.tendency + 5) {
    if ((ball.landingX <= ownBase || farBase <= ball.landingX) && player.aiRandom === 0) {
      target = ownBase + 108;
    }
  }
  if (abs(player.x - target) > player.tendency + 8) {
    input.x = player.x < target ? 1 : -1;
  } else if (rand() % 20 === 0) {
    player.aiRandom = rand() & 1;
  }

  if (player.state === 0) {
    if (
      abs(ball.vx) < player.tendency + 3 &&
      abs(player.x - ball.x) < 32 &&
      ball.y > -36 &&
      ball.y < player.tendency * 10 + 84 &&
      ball.vy > 0
    ) {
      input.y = -1;
    }
    const powerFar = (player.side * 3 + 3) * 72;
    if (
      ownBase < ball.landingX &&
      ball.landingX < powerFar &&
      abs(player.x - ball.x) > player.tendency * 5 + 64 &&
      ownBase < ball.x &&
      ball.x < powerFar &&
      ball.y > 174
    ) {
      input.power = 1;
      input.x = sign(ball.x - player.x);
    }
  } else if (player.state === 1 || player.state === 2) {
    if (abs(player.x - ball.x) > 8) input.x = sign(ball.x - player.x);
    if (
      abs(player.x - ball.x) < 48 &&
      abs(player.y - ball.y) < 48 &&
      findPowerHit(player, ball, input) &&
      abs(player.x - ball.x) < 80
    ) {
      // FUN_00402360: jump + power spike with the simulated direction.
      input.y = -1;
      input.power = 1;
    }
  }
}

export function updatePlayer(
  player: Player,
  ball: Ball,
  input: PikaInput,
  events?: EngineEvents,
): void {
  if (player.computer) {
    predictDirection(player, ball, input);
  }

  if (player.state === 4) {
    player.stun -= 1;
    if (player.stun < 0) player.state = 0;
    return;
  }

  let move = 0;
  if (player.state < 5) {
    if (player.state < 3) move = input.x * 6;
    else move = player.lastDir << 3;
  }
  player.x = (player.x + move) | 0;
  const own = player.side === 1 ? 216 : 0;
  if (player.x - PLAYER_HALF < own) player.x = own + PLAYER_HALF;
  else if (own + GROUND_WIDTH / 2 < player.x + PLAYER_HALF) {
    player.x = own + GROUND_WIDTH / 2 - PLAYER_HALF;
  }

  if (player.state < 3 && input.y === -1 && player.y === PLAYER_GROUND_Y) {
    player.vy = -16;
    player.state = 1;
    player.frame = 0;
    events?.sound?.('jump', (player.x * 4 - 864) / 432);
  }

  player.y = (player.y + player.vy) | 0;
  if (player.y < PLAYER_GROUND_Y) {
    player.vy += 1;
  } else if (PLAYER_GROUND_Y < player.y) {
    player.y = PLAYER_GROUND_Y;
    player.vy = 0;
    player.frame = 0;
    if (player.state === 3) {
      player.state = 4;
      player.frame = 0;
      player.stun = 3;
    } else {
      player.state = 0;
    }
  }

  if (input.power === 1) {
    if (player.state === 1) {
      player.animCounter = 5;
      player.frame = 0;
      player.state = 2;
      events?.sound?.('power', (player.x * 4 - 864) / 432);
    } else if (player.state === 0 && (input.x !== 0 || player.side === 1)) {
      player.state = 3;
      player.frame = 0;
      player.lastDir = input.x !== 0 ? input.x : -1;
      player.vy = -5;
      events?.sound?.('hit', (player.x * 4 - 864) / 432);
    }
  }

  if (player.state === 1) {
    player.frame = (player.frame + 1) % 3;
  } else if (player.state === 2) {
    if (player.animCounter < 1) {
      player.frame += 1;
      if (player.frame > 4) {
        player.frame = 0;
        player.state = 1;
      }
    } else {
      player.animCounter -= 1;
    }
  } else if (player.state === 0) {
    player.animCounter += 1;
    if (player.animCounter > 2) {
      player.animCounter = 0;
      const candidate = player.frame + player.animDir;
      if (candidate < 0 || candidate > 4) player.animDir = -player.animDir;
      player.frame += player.animDir;
    }
  }

  if (player.specialFlag === 1) {
    if (player.state === 0) {
      if (player.specialDir === 1) player.state = 5;
      else player.state = 6;
      player.animCounter = 0;
      player.frame = 0;
    }
    if (player.frame < 4) {
      player.animCounter += 1;
      if (player.animCounter > 3) {
        player.animCounter = 0;
        player.frame += 1;
      }
    }
  }
}

export function setSpecial(player: Player, dir: number): void {
  player.specialFlag = 1;
  player.specialDir = dir;
}

export function runPhysicsStep(
  players: [Player, Player],
  ball: Ball,
  inputs: [PikaInput, PikaInput],
  events?: EngineEvents,
): boolean {
  const landed = updateBall(ball, events);
  ball.landingX = expectedLandingX(ball);
  for (let i = 0; i < 2; i++) updatePlayer(players[i], ball, inputs[i], events);
  for (let i = 0; i < 2; i++) {
    const p = players[i];
    if (isBallTouchingPlayer(ball, p.x, p.y)) {
      if (p.hit === 0) {
        hitBall(ball, p.x, inputs[i], p.state, events);
        p.hit = 1;
      }
    } else {
      p.hit = 0;
    }
  }
  ball.landingX = expectedLandingX(ball);
  return landed;
}