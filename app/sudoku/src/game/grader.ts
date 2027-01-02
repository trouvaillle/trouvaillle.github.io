import {
  BIT_TO_DIGIT,
  BOX_OF,
  BOX_UNITS,
  COL_OF,
  COL_UNITS,
  getCandidateMasks,
  POPCOUNT,
  ROW_OF,
  ROW_UNITS,
  UNITS,
} from './bits';

/**
 * 0: naked/hidden singles only
 * 1: needs locked candidates or naked/hidden pairs
 * 2: not solvable with the built-in human techniques (advanced or guessing)
 */
export type LogicTier = 0 | 1 | 2;

export interface GradeResult {
  solved: boolean;
  tier: LogicTier;
  singles: number;
  advancedSteps: number;
  filled: number;
}

function singleBitIndex(mask: number): number {
  return 31 - Math.clz32(mask);
}

function findHiddenSingle(candidates: number[]): { index: number; digit: number } | null {
  for (const unit of UNITS) {
    for (let digit = 1; digit <= 9; digit += 1) {
      const bit = 1 << (digit - 1);
      let found = -1;
      let count = 0;
      for (const index of unit) {
        if ((candidates[index] & bit) !== 0) {
          found = index;
          count += 1;
          if (count > 1) break;
        }
      }
      if (count === 1) return { index: found, digit };
    }
  }
  return null;
}

/** Pointing pairs/triples (box -> line) and claiming (line -> box). */
function applyLockedCandidates(candidates: number[]): boolean {
  for (let box = 0; box < 9; box += 1) {
    const unit = BOX_UNITS[box];
    for (let digit = 1; digit <= 9; digit += 1) {
      const bit = 1 << (digit - 1);
      let rowMask = 0;
      let colMask = 0;
      let count = 0;
      for (const index of unit) {
        if ((candidates[index] & bit) !== 0) {
          rowMask |= 1 << ROW_OF[index];
          colMask |= 1 << COL_OF[index];
          count += 1;
        }
      }
      if (count < 2) continue;

      if (POPCOUNT[rowMask] === 1) {
        const row = singleBitIndex(rowMask);
        for (const index of ROW_UNITS[row]) {
          if (BOX_OF[index] !== box && (candidates[index] & bit) !== 0) {
            candidates[index] &= ~bit;
            return true;
          }
        }
      }

      if (POPCOUNT[colMask] === 1) {
        const col = singleBitIndex(colMask);
        for (const index of COL_UNITS[col]) {
          if (BOX_OF[index] !== box && (candidates[index] & bit) !== 0) {
            candidates[index] &= ~bit;
            return true;
          }
        }
      }
    }
  }

  for (let row = 0; row < 9; row += 1) {
    const unit = ROW_UNITS[row];
    for (let digit = 1; digit <= 9; digit += 1) {
      const bit = 1 << (digit - 1);
      let boxMask = 0;
      let count = 0;
      for (const index of unit) {
        if ((candidates[index] & bit) !== 0) {
          boxMask |= 1 << BOX_OF[index];
          count += 1;
        }
      }
      if (count < 2 || POPCOUNT[boxMask] !== 1) continue;
      const box = singleBitIndex(boxMask);
      for (const index of BOX_UNITS[box]) {
        if (ROW_OF[index] !== row && (candidates[index] & bit) !== 0) {
          candidates[index] &= ~bit;
          return true;
        }
      }
    }
  }

  for (let col = 0; col < 9; col += 1) {
    const unit = COL_UNITS[col];
    for (let digit = 1; digit <= 9; digit += 1) {
      const bit = 1 << (digit - 1);
      let boxMask = 0;
      let count = 0;
      for (const index of unit) {
        if ((candidates[index] & bit) !== 0) {
          boxMask |= 1 << BOX_OF[index];
          count += 1;
        }
      }
      if (count < 2 || POPCOUNT[boxMask] !== 1) continue;
      const box = singleBitIndex(boxMask);
      for (const index of BOX_UNITS[box]) {
        if (COL_OF[index] !== col && (candidates[index] & bit) !== 0) {
          candidates[index] &= ~bit;
          return true;
        }
      }
    }
  }

  return false;
}

function applyNakedPairs(candidates: number[]): boolean {
  for (const unit of UNITS) {
    for (let a = 0; a < 9; a += 1) {
      const first = unit[a];
      const mask = candidates[first];
      if (POPCOUNT[mask] !== 2) continue;
      for (let b = a + 1; b < 9; b += 1) {
        const second = unit[b];
        if (candidates[second] !== mask) continue;
        for (const index of unit) {
          if (index === first || index === second) continue;
          if ((candidates[index] & mask) !== 0) {
            candidates[index] &= ~mask;
            return true;
          }
        }
      }
    }
  }
  return false;
}

function applyHiddenPairs(candidates: number[]): boolean {
  const positions = new Int32Array(10);
  for (const unit of UNITS) {
    positions.fill(0);
    for (let slot = 0; slot < 9; slot += 1) {
      const mask = candidates[unit[slot]];
      for (let digit = 1; digit <= 9; digit += 1) {
        if ((mask & (1 << (digit - 1))) !== 0) positions[digit] |= 1 << slot;
      }
    }

    for (let first = 1; first <= 9; first += 1) {
      if (POPCOUNT[positions[first]] !== 2) continue;
      for (let second = first + 1; second <= 9; second += 1) {
        if (positions[second] !== positions[first]) continue;
        const pairMask = (1 << (first - 1)) | (1 << (second - 1));
        const slots = positions[first];
        for (let slot = 0; slot < 9; slot += 1) {
          if ((slots & (1 << slot)) === 0) continue;
          const index = unit[slot];
          const reduced = candidates[index] & pairMask;
          if (reduced !== candidates[index]) {
            candidates[index] = reduced;
            return true;
          }
        }
      }
    }
  }
  return false;
}

/** Tries to solve a puzzle using only transparent, human-style techniques. */
export function gradePuzzle(input: number[]): GradeResult {
  const board = input.slice();
  let filled = 0;
  for (const digit of board) {
    if (digit !== 0) filled += 1;
  }

  let singles = 0;
  let advancedSteps = 0;
  let tier: LogicTier = 0;
  let candidates = getCandidateMasks(board);

  const place = (index: number, digit: number): void => {
    board[index] = digit;
    filled += 1;
    singles += 1;
    candidates = getCandidateMasks(board);
  };

  while (filled < 81) {
    let placed = false;

    for (let index = 0; index < 81; index += 1) {
      if (board[index] === 0 && POPCOUNT[candidates[index]] === 1) {
        place(index, BIT_TO_DIGIT[candidates[index]]);
        placed = true;
        break;
      }
    }
    if (placed) continue;

    const hidden = findHiddenSingle(candidates);
    if (hidden) {
      place(hidden.index, hidden.digit);
      continue;
    }

    if (applyLockedCandidates(candidates) || applyNakedPairs(candidates) || applyHiddenPairs(candidates)) {
      advancedSteps += 1;
      if (tier < 1) tier = 1;
      continue;
    }

    break;
  }

  const solved = filled === 81;
  return {
    solved,
    tier: solved ? tier : 2,
    singles,
    advancedSteps,
    filled,
  };
}
