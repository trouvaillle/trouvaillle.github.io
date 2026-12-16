export const ALL_DIGITS = 0x1ff;

export const BIT_TO_DIGIT = new Array<number>(512).fill(0);
for (let digit = 1; digit <= 9; digit += 1) {
  BIT_TO_DIGIT[1 << (digit - 1)] = digit;
}

export const POPCOUNT = new Uint8Array(512);
for (let mask = 0; mask < 512; mask += 1) {
  let value = mask;
  let count = 0;
  while (value !== 0) {
    value &= value - 1;
    count += 1;
  }
  POPCOUNT[mask] = count;
}

export const ROW_OF = new Array<number>(81);
export const COL_OF = new Array<number>(81);
export const BOX_OF = new Array<number>(81);

for (let index = 0; index < 81; index += 1) {
  const row = Math.floor(index / 9);
  const col = index % 9;
  ROW_OF[index] = row;
  COL_OF[index] = col;
  BOX_OF[index] = Math.floor(row / 3) * 3 + Math.floor(col / 3);
}

export const ROW_UNITS: number[][] = Array.from({ length: 9 }, (_, row) =>
  Array.from({ length: 9 }, (_, col) => row * 9 + col),
);

export const COL_UNITS: number[][] = Array.from({ length: 9 }, (_, col) =>
  Array.from({ length: 9 }, (_, row) => row * 9 + col),
);

export const BOX_UNITS: number[][] = Array.from({ length: 9 }, (_, box) => {
  const startRow = Math.floor(box / 3) * 3;
  const startCol = (box % 3) * 3;
  const cells: number[] = [];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      cells.push((startRow + r) * 9 + startCol + c);
    }
  }
  return cells;
});

export const UNITS: number[][] = [...ROW_UNITS, ...COL_UNITS, ...BOX_UNITS];

export const PEERS: number[][] = Array.from({ length: 81 }, (_, index) => {
  const peers = new Set<number>();
  for (const unit of UNITS) {
    if (!unit.includes(index)) continue;
    for (const peer of unit) {
      if (peer !== index) peers.add(peer);
    }
  }
  return Array.from(peers);
});

export function getCandidateMasks(board: number[]): number[] {
  const rows = new Int32Array(9);
  const cols = new Int32Array(9);
  const boxes = new Int32Array(9);

  for (let index = 0; index < 81; index += 1) {
    const digit = board[index];
    if (digit >= 1 && digit <= 9) {
      const bit = 1 << (digit - 1);
      rows[ROW_OF[index]] |= bit;
      cols[COL_OF[index]] |= bit;
      boxes[BOX_OF[index]] |= bit;
    }
  }

  const candidates = new Array<number>(81).fill(0);
  for (let index = 0; index < 81; index += 1) {
    if (board[index] === 0) {
      candidates[index] =
        ALL_DIGITS & ~(rows[ROW_OF[index]] | cols[COL_OF[index]] | boxes[BOX_OF[index]]);
    }
  }
  return candidates;
}

/** Returns every cell that repeats a digit in its row, column or box. */
export function findConflicts(board: number[]): Set<number> {
  const conflicts = new Set<number>();
  for (const unit of UNITS) {
    for (let a = 0; a < unit.length; a += 1) {
      const valueA = board[unit[a]];
      if (valueA === 0) continue;
      for (let b = a + 1; b < unit.length; b += 1) {
        if (board[unit[b]] === valueA) {
          conflicts.add(unit[a]);
          conflicts.add(unit[b]);
        }
      }
    }
  }
  return conflicts;
}
