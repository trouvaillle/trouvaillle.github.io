import { ALL_DIGITS, BIT_TO_DIGIT, BOX_OF, COL_OF, POPCOUNT, ROW_OF, UNITS } from './bits';

/** Counts solutions up to `limit`. Stops as soon as the limit is reached. */
export function countSolutions(input: number[], limit = 2): number {
  if (input.length !== 81) return 0;
  const max = Math.max(1, Math.floor(limit));
  const board = input.slice();
  const rows = new Int32Array(9);
  const cols = new Int32Array(9);
  const boxes = new Int32Array(9);

  for (let index = 0; index < 81; index += 1) {
    const digit = board[index];
    if (digit === 0) continue;
    if (!Number.isInteger(digit) || digit < 1 || digit > 9) return 0;
    const bit = 1 << (digit - 1);
    if ((rows[ROW_OF[index]] | cols[COL_OF[index]] | boxes[BOX_OF[index]]) & bit) return 0;
    rows[ROW_OF[index]] |= bit;
    cols[COL_OF[index]] |= bit;
    boxes[BOX_OF[index]] |= bit;
  }

  let found = 0;

  const search = (): void => {
    if (found >= max) return;

    let bestIndex = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let index = 0; index < 81; index += 1) {
      if (board[index] !== 0) continue;
      const mask = ALL_DIGITS & ~(rows[ROW_OF[index]] | cols[COL_OF[index]] | boxes[BOX_OF[index]]);
      if (mask === 0) return;
      const count = POPCOUNT[mask];
      if (count < bestCount) {
        bestCount = count;
        bestIndex = index;
        bestMask = mask;
        if (count === 1) break;
      }
    }

    if (bestIndex === -1) {
      found += 1;
      return;
    }

    const row = ROW_OF[bestIndex];
    const col = COL_OF[bestIndex];
    const box = BOX_OF[bestIndex];
    let mask = bestMask;

    while (mask !== 0) {
      const bit = mask & -mask;
      mask ^= bit;
      board[bestIndex] = BIT_TO_DIGIT[bit];
      rows[row] |= bit;
      cols[col] |= bit;
      boxes[box] |= bit;

      search();

      board[bestIndex] = 0;
      rows[row] ^= bit;
      cols[col] ^= bit;
      boxes[box] ^= bit;

      if (found >= max) return;
    }
  };

  search();
  return found;
}

/** Returns one solved grid, or null when the input has no solution. */
export function solveBoard(input: number[]): number[] | null {
  if (input.length !== 81) return null;
  const board = input.slice();
  const rows = new Int32Array(9);
  const cols = new Int32Array(9);
  const boxes = new Int32Array(9);

  for (let index = 0; index < 81; index += 1) {
    const digit = board[index];
    if (digit === 0) continue;
    if (!Number.isInteger(digit) || digit < 1 || digit > 9) return null;
    const bit = 1 << (digit - 1);
    if ((rows[ROW_OF[index]] | cols[COL_OF[index]] | boxes[BOX_OF[index]]) & bit) return null;
    rows[ROW_OF[index]] |= bit;
    cols[COL_OF[index]] |= bit;
    boxes[BOX_OF[index]] |= bit;
  }

  const search = (): boolean => {
    let bestIndex = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let index = 0; index < 81; index += 1) {
      if (board[index] !== 0) continue;
      const mask = ALL_DIGITS & ~(rows[ROW_OF[index]] | cols[COL_OF[index]] | boxes[BOX_OF[index]]);
      if (mask === 0) return false;
      const count = POPCOUNT[mask];
      if (count < bestCount) {
        bestCount = count;
        bestIndex = index;
        bestMask = mask;
        if (count === 1) break;
      }
    }

    if (bestIndex === -1) return true;

    const row = ROW_OF[bestIndex];
    const col = COL_OF[bestIndex];
    const box = BOX_OF[bestIndex];
    let mask = bestMask;

    while (mask !== 0) {
      const bit = mask & -mask;
      mask ^= bit;
      board[bestIndex] = BIT_TO_DIGIT[bit];
      rows[row] |= bit;
      cols[col] |= bit;
      boxes[box] |= bit;

      if (search()) return true;

      board[bestIndex] = 0;
      rows[row] ^= bit;
      cols[col] ^= bit;
      boxes[box] ^= bit;
    }

    return false;
  };

  return search() ? board : null;
}

/** A complete 9x9 Latin square with all rows, columns and boxes holding 1-9. */
export function isSolvedGrid(grid: number[]): boolean {
  if (!Array.isArray(grid) || grid.length !== 81) return false;
  for (const unit of UNITS) {
    let seen = 0;
    for (const index of unit) {
      const digit = grid[index];
      if (!Number.isInteger(digit) || digit < 1 || digit > 9) return false;
      const bit = 1 << (digit - 1);
      if (seen & bit) return false;
      seen |= bit;
    }
  }
  return true;
}
