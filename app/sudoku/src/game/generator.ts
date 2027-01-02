import { ALL_DIGITS, BIT_TO_DIGIT, BOX_OF, COL_OF, POPCOUNT, ROW_OF } from './bits';
import { gradePuzzle } from './grader';
import { createSeed, mulberry32, shuffle, type Rng } from './rng';
import { countSolutions } from './solver';
import { DIFFICULTY_META, type Difficulty, type Puzzle } from './types';

/** Fills an empty grid with randomized, MRV-guided backtracking. */
export function generateSolvedGrid(rng: Rng): number[] {
  const board = new Array<number>(81).fill(0);
  const rows = new Int32Array(9);
  const cols = new Int32Array(9);
  const boxes = new Int32Array(9);

  const fill = (): boolean => {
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

    const options: number[] = [];
    let remaining = bestMask;
    while (remaining !== 0) {
      const bit = remaining & -remaining;
      remaining ^= bit;
      options.push(bit);
    }
    shuffle(options, rng);

    const row = ROW_OF[bestIndex];
    const col = COL_OF[bestIndex];
    const box = BOX_OF[bestIndex];

    for (const bit of options) {
      board[bestIndex] = BIT_TO_DIGIT[bit];
      rows[row] |= bit;
      cols[col] |= bit;
      boxes[box] |= bit;

      if (fill()) return true;

      board[bestIndex] = 0;
      rows[row] ^= bit;
      cols[col] ^= bit;
      boxes[box] ^= bit;
    }

    return false;
  };

  fill();
  return board;
}

/**
 * Removes clues in symmetric pairs. A pair is only removed when the puzzle
 * still has exactly one solution.
 */
export function digPuzzle(solution: number[], rng: Rng, targetGivens: number, minGivens: number): number[] {
  const puzzle = solution.slice();
  const pairs: Array<[number, number]> = [];
  for (let index = 0; index <= 40; index += 1) {
    pairs.push([index, 80 - index]);
  }
  shuffle(pairs, rng);

  let givens = 81;
  for (const [first, second] of pairs) {
    if (givens <= targetGivens) break;
    const removeCount = first === second ? 1 : 2;
    if (givens - removeCount < minGivens) continue;

    const firstValue = puzzle[first];
    const secondValue = puzzle[second];
    puzzle[first] = 0;
    if (first !== second) puzzle[second] = 0;

    if (countSolutions(puzzle, 2) === 1) {
      givens -= removeCount;
    } else {
      puzzle[first] = firstValue;
      if (first !== second) puzzle[second] = secondValue;
    }
  }

  return puzzle;
}

function countGivens(puzzle: number[]): number {
  let count = 0;
  for (const digit of puzzle) {
    if (digit !== 0) count += 1;
  }
  return count;
}

function isIdeal(difficulty: Difficulty, givens: number, tier: number): boolean {
  const meta = DIFFICULTY_META[difficulty];
  if (givens > meta.maxGivens) return false;
  if (difficulty === 'easy') return tier === 0;
  if (difficulty === 'medium') return tier <= 1;
  return (tier === 2 && givens <= 32) || (tier === 1 && givens <= 29);
}

function scoreCandidate(difficulty: Difficulty, givens: number, tier: number): number {
  const meta = DIFFICULTY_META[difficulty];
  const distance = Math.abs(givens - meta.targetGivens) * 0.25;

  if (difficulty === 'easy') {
    return (tier === 0 ? 0 : 50) + distance;
  }
  if (difficulty === 'medium') {
    return (tier <= 1 ? 0 : 10) + distance;
  }
  return (tier === 2 ? 0 : tier === 1 ? 2 : 15) + Math.max(0, givens - 30) * 0.5 + distance;
}

/**
 * Generates a random puzzle with exactly one solution.
 * Difficulty combines the clue count target with the human-technique grade.
 */
export function generatePuzzle(difficulty: Difficulty, seed: number = createSeed()): Puzzle {
  const meta = DIFFICULTY_META[difficulty];
  const rng = mulberry32(seed >>> 0);
  let best: { puzzle: number[]; solution: number[]; score: number } | null = null;

  for (let attempt = 0; attempt < meta.attempts; attempt += 1) {
    const solution = generateSolvedGrid(rng);
    const target = difficulty === 'easy' && attempt >= meta.attempts - 3 ? meta.targetGivens + 4 : meta.targetGivens;
    const puzzle = digPuzzle(solution, rng, target, meta.minGivens);
    const givens = countGivens(puzzle);
    const grade = gradePuzzle(puzzle);

    if (isIdeal(difficulty, givens, grade.tier)) {
      return { puzzle, solution, difficulty };
    }

    const score = scoreCandidate(difficulty, givens, grade.tier);
    if (best === null || score < best.score) {
      best = { puzzle, solution, score };
    }
  }

  if (best === null) {
    throw new Error('Could not generate a Sudoku puzzle');
  }
  return { puzzle: best.puzzle, solution: best.solution, difficulty };
}
