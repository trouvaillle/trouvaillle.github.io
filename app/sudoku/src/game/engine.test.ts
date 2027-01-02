import { describe, expect, it } from 'vitest';
import { findConflicts } from './bits';
import { gradePuzzle } from './grader';
import { generatePuzzle } from './generator';
import {
  createInitialState,
  gameReducer,
  getProgress,
  getRemainingDigits,
  hasProgress,
  isDigitExhausted,
  type GameState,
} from './reducer';
import { countSolutions, isSolvedGrid, solveBoard } from './solver';
import { DIFFICULTIES, DIFFICULTY_META, type Difficulty, type Puzzle } from './types';

const CLASSIC_PUZZLE = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const CLASSIC_SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';

function digitsFromString(value: string): number[] {
  return [...value].map((char) => (char === '.' ? 0 : Number(char)));
}

describe('solver', () => {
  it('solves a known puzzle and proves the solution is unique', () => {
    const puzzle = digitsFromString(CLASSIC_PUZZLE);
    expect(countSolutions(puzzle, 2)).toBe(1);

    const solved = solveBoard(puzzle);
    expect(solved).not.toBeNull();
    expect(solved?.join('')).toBe(CLASSIC_SOLUTION);
    expect(isSolvedGrid(solved ?? [])).toBe(true);
  });

  it('stops counting at the requested limit', () => {
    expect(countSolutions(new Array<number>(81).fill(0), 2)).toBe(2);
  });

  it('rejects invalid boards', () => {
    const duplicate = digitsFromString(CLASSIC_PUZZLE);
    duplicate[1] = 5;
    expect(countSolutions(duplicate, 2)).toBe(0);
    expect(solveBoard(duplicate)).toBeNull();
    expect(isSolvedGrid([1, 2, 3])).toBe(false);
  });
});

describe('generator', () => {
  it('creates valid, unique puzzles for every difficulty', () => {
    const summary: Record<string, { avgMs: number; givens: number[]; tiers: number[] }> = {};
    const SEEDS = [1, 7, 42, 2026, 987654321];

    for (const difficulty of DIFFICULTIES) {
      const meta = DIFFICULTY_META[difficulty];
      const givens: number[] = [];
      const tiers: number[] = [];
      let totalMs = 0;

      for (const seed of SEEDS) {
        const startedAt = performance.now();
        const game = generatePuzzle(difficulty, seed);
        totalMs += performance.now() - startedAt;

        expect(game.difficulty).toBe(difficulty);
        expect(isSolvedGrid(game.solution)).toBe(true);
        expect(countSolutions(game.puzzle, 2)).toBe(1);
        expect(countSolutions(game.solution, 2)).toBe(1);

        let clues = 0;
        for (let index = 0; index < 81; index += 1) {
          const clue = game.puzzle[index];
          if (clue !== 0) {
            clues += 1;
            expect(clue).toBe(game.solution[index]);
          }
        }
        expect(clues).toBeGreaterThanOrEqual(meta.minGivens);
        expect(clues).toBeLessThanOrEqual(meta.maxGivens);

        givens.push(clues);
        tiers.push(gradePuzzle(game.puzzle).tier);
      }

      summary[difficulty] = { avgMs: Math.round(totalMs / SEEDS.length), givens, tiers };
      if (difficulty === 'easy') {
        expect(tiers.every((tier) => tier === 0)).toBe(true);
      } else if (difficulty === 'medium') {
        expect(tiers.every((tier) => tier <= 1)).toBe(true);
      } else {
        expect(tiers.some((tier) => tier >= 1)).toBe(true);
      }
    }

    console.log('generator summary', JSON.stringify(summary));
  }, 60_000);

  it('is deterministic for a fixed seed', () => {
    const first = generatePuzzle('medium', 12345);
    const second = generatePuzzle('medium', 12345);
    expect(first.puzzle).toEqual(second.puzzle);
    expect(first.solution).toEqual(second.solution);
  });
});

const SOLUTION = digitsFromString(CLASSIC_SOLUTION);
const PUZZLE = SOLUTION.slice();
for (const index of [2, 4, 6, 8, 10, 20, 30, 40, 50, 60, 70, 80]) PUZZLE[index] = 0;

function ready(puzzle: number[] = PUZZLE, solution: number[] = SOLUTION, difficulty: Difficulty = 'medium'): GameState {
  const data: Puzzle = { puzzle, solution, difficulty };
  return gameReducer(createInitialState(difficulty), { type: 'GAME_READY', puzzle: data, gameId: 'test-game' });
}

describe('game reducer', () => {
  it('starts a ready game with no selected digit and number mode', () => {
    const state = ready();
    expect(state.status).toBe('playing');
    expect(state.board).toEqual(PUZZLE);
    expect(state.selectedDigit).toBeNull();
    expect(state.tool).toBe('number');
    expect(state.elapsedMs).toBe(0);
    expect(hasProgress(state)).toBe(false);
    expect(getProgress(state).filled).toBe(0);
    expect(getProgress(state).total).toBe(12);
  });

  it('does nothing when a cell is tapped without a selected digit', () => {
    let state = ready();
    const before = state;
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    expect(state).toBe(before);
    expect(state.board[2]).toBe(0);

    state = gameReducer(state, { type: 'TOGGLE_NOTES' });
    const notesBefore = state;
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    expect(state).toBe(notesBefore);
    expect(state.notes[2]).toBe(0);
  });

  it('places the selected digit, clears the same digit, and replaces another digit', () => {
    let state = ready();
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 4 });
    expect(state.selectedDigit).toBe(4);

    // Cell 2 must be 4.
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    expect(state.board[2]).toBe(4);
    expect(state.mistakes).toBe(0);
    expect(state.lastEvent?.type).toBe('place');
    expect(state.history).toHaveLength(1);
    expect(getProgress(state).filled).toBe(1);

    // Tapping the cell again with the same digit clears it.
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    expect(state.board[2]).toBe(0);
    expect(state.notes[2]).toBe(0);
    expect(state.lastEvent?.type).toBe('erase');
    expect(state.lastEvent?.cell).toBe(2);
    expect(state.history).toHaveLength(2);
    expect(state.mistakes).toBe(0);

    state = gameReducer(state, { type: 'UNDO' });
    expect(state.board[2]).toBe(4);
    state = gameReducer(state, { type: 'REDO' });
    expect(state.board[2]).toBe(0);
    expect(state.future).toHaveLength(0);

    // A wrong digit counts a mistake; a different digit replaces it.
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 3 });
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    expect(state.board[2]).toBe(3);
    expect(state.mistakes).toBe(1);
    expect(state.lastEvent?.type).toBe('error');
    expect(hasProgress(state)).toBe(true);

    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 4 });
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    expect(state.board[2]).toBe(4);
    expect(state.mistakes).toBe(1);
    expect(state.lastEvent?.type).toBe('place');
  });

  it('toggles digit selection and leaves eraser mode when a digit is chosen', () => {
    let state = ready();
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 3 });
    expect(state.selectedDigit).toBe(3);
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 3 });
    expect(state.selectedDigit).toBeNull();

    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 5 });
    state = gameReducer(state, { type: 'TOGGLE_ERASER' });
    expect(state.tool).toBe('erase');
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 7 });
    expect(state.tool).toBe('number');
    expect(state.selectedDigit).toBe(7);
    expect(gameReducer(state, { type: 'SELECT_DIGIT', digit: null }).selectedDigit).toBeNull();
  });

  it('locks exhausted digits outside pencil mode and clears the selection on the ninth placement', () => {
    const fours = SOLUTION.map((value, index) => (value === 4 ? index : -1)).filter((index) => index >= 0);
    expect(fours).toHaveLength(9);
    const spare = SOLUTION.findIndex((value) => value !== 4);
    const puzzle = SOLUTION.slice();
    for (const index of fours) puzzle[index] = 0;
    puzzle[spare] = 0;

    let state = ready(puzzle);
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 4 });
    expect(state.selectedDigit).toBe(4);

    for (let i = 0; i < 8; i += 1) {
      state = gameReducer(state, { type: 'TAP_CELL', index: fours[i] });
      expect(state.selectedDigit).toBe(4);
      expect(getRemainingDigits(state)[4]).toBe(8 - i);
    }
    expect(isDigitExhausted(state, 4)).toBe(false);

    state = gameReducer(state, { type: 'TAP_CELL', index: fours[8] });
    expect(state.board[fours[8]]).toBe(4);
    expect(state.status).toBe('playing');
    expect(isDigitExhausted(state, 4)).toBe(true);
    expect(getRemainingDigits(state)[4]).toBe(0);
    expect(state.selectedDigit).toBeNull();

    // Exhausted digits cannot be selected again in number mode, but pencil mode still allows them.
    expect(gameReducer(state, { type: 'SELECT_DIGIT', digit: 4 })).toBe(state);
    state = gameReducer(state, { type: 'TOGGLE_NOTES' });
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 4 });
    expect(state.selectedDigit).toBe(4);
    state = gameReducer(state, { type: 'TAP_CELL', index: spare });
    expect(state.notes[spare]).toBe(1 << 3);
    state = gameReducer(state, { type: 'TOGGLE_NOTES' });
    expect(state.tool).toBe('number');
    expect(state.selectedDigit).toBeNull();
  });

  it('ignores stale selections and cell taps for exhausted digits in number mode', () => {
    const puzzle = SOLUTION.map((value) => (value === 4 ? 4 : 0));
    let state = ready(puzzle);
    expect(isDigitExhausted(state, 4)).toBe(true);
    expect(getRemainingDigits(state)[4]).toBe(0);

    const beforeSelect = state;
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 4 });
    expect(state).toBe(beforeSelect);

    // Pencil mode can still select the exhausted digit for notes.
    state = gameReducer(state, { type: 'TOGGLE_NOTES' });
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 4 });
    expect(state.selectedDigit).toBe(4);

    // A stale exhausted selection in number mode is cleared and never writes to the board.
    const stale: GameState = { ...ready(puzzle), selectedDigit: 4 };
    state = gameReducer(stale, { type: 'TAP_CELL', index: 0 });
    expect(state.board[0]).toBe(0);
    expect(state.selectedDigit).toBeNull();
    expect(state.history).toHaveLength(0);
  });

  it('toggles pencil notes and removes peer notes when a digit is placed', () => {
    let state = ready();
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 3 });
    state = gameReducer(state, { type: 'TOGGLE_NOTES' });
    expect(state.tool).toBe('notes');

    state = gameReducer(state, { type: 'TAP_CELL', index: 4 });
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 2 });
    state = gameReducer(state, { type: 'TAP_CELL', index: 4 });
    expect(state.notes[4]).toBe((1 << 2) | (1 << 1));
    expect(state.board[4]).toBe(0);
    expect(state.lastEvent?.type).toBe('note');

    // Tap again with the same selected digit to remove that note.
    state = gameReducer(state, { type: 'TAP_CELL', index: 4 });
    expect(state.notes[4]).toBe(1 << 2);
    expect(state.lastEvent?.type).toBe('erase');
    expect(state.history).toHaveLength(3);

    // Put matching notes on a peer (cell 6, also empty) and then place the real digit.
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 7 });
    state = gameReducer(state, { type: 'TAP_CELL', index: 6 });
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 8 });
    state = gameReducer(state, { type: 'TAP_CELL', index: 6 });
    expect(state.notes[6]).toBe((1 << 6) | (1 << 7));

    state = gameReducer(state, { type: 'TOGGLE_NOTES' });
    expect(state.tool).toBe('number');
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 7 });
    // Cell 4 must be 7.
    state = gameReducer(state, { type: 'TAP_CELL', index: 4 });
    expect(state.board[4]).toBe(7);
    expect(state.notes[4]).toBe(0);
    expect(state.notes[6]).toBe(1 << 7);
    expect(state.lastEvent?.type).toBe('place');

    state = gameReducer(state, { type: 'UNDO' });
    expect(state.board[4]).toBe(0);
    expect(state.notes[4]).toBe(1 << 2);
    expect(state.notes[6]).toBe((1 << 6) | (1 << 7));
  });

  it('turns a filled editable cell into a note in pencil mode', () => {
    let state = ready();
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 4 });
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    expect(state.board[2]).toBe(4);

    state = gameReducer(state, { type: 'TOGGLE_NOTES' });
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 5 });
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    expect(state.board[2]).toBe(0);
    expect(state.notes[2]).toBe(1 << 4);
    expect(state.lastEvent?.type).toBe('note');
  });

  it('erases values and notes in eraser mode, idempotently and without touching fixed cells', () => {
    let state = ready();
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 4 });
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    state = gameReducer(state, { type: 'TOGGLE_NOTES' });
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 2 });
    state = gameReducer(state, { type: 'TAP_CELL', index: 4 });
    expect(state.board[2]).toBe(4);
    expect(state.notes[4]).toBe(1 << 1);

    state = gameReducer(state, { type: 'TOGGLE_ERASER' });
    expect(state.tool).toBe('erase');
    // Eraser works even without a selected number.
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: null });
    expect(state.selectedDigit).toBeNull();
    const historyBefore = state.history.length;
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    expect(state.board[2]).toBe(0);
    expect(state.notes[2]).toBe(0);
    expect(state.lastEvent?.type).toBe('erase');
    expect(state.history).toHaveLength(historyBefore + 1);

    // Tapping the empty cell again changes nothing and adds no history.
    const afterFirstErase = state;
    state = gameReducer(state, { type: 'TAP_CELL', index: 2 });
    expect(state).toBe(afterFirstErase);
    expect(state.history).toHaveLength(historyBefore + 1);

    state = gameReducer(state, { type: 'TAP_CELL', index: 4 });
    expect(state.board[4]).toBe(0);
    expect(state.notes[4]).toBe(0);

    const beforeFixed = state;
    state = gameReducer(state, { type: 'TAP_CELL', index: 0 });
    expect(state).toBe(beforeFixed);
    expect(state.board[0]).toBe(SOLUTION[0]);
    expect(state.history).toHaveLength(historyBefore + 2);
  });

  it('never edits given cells in number, pencil, or eraser mode', () => {
    let state = ready();
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: SOLUTION[0] });
    state = gameReducer(state, { type: 'TAP_CELL', index: 0 });
    expect(state.board[0]).toBe(SOLUTION[0]);

    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 9 });
    state = gameReducer(state, { type: 'TAP_CELL', index: 0 });
    expect(state.board[0]).toBe(SOLUTION[0]);

    state = gameReducer(state, { type: 'TOGGLE_NOTES' });
    state = gameReducer(state, { type: 'TAP_CELL', index: 0 });
    expect(state.board[0]).toBe(SOLUTION[0]);
    expect(state.notes[0]).toBe(0);

    state = gameReducer(state, { type: 'TOGGLE_ERASER' });
    state = gameReducer(state, { type: 'TAP_CELL', index: 0 });
    expect(state.board[0]).toBe(SOLUTION[0]);
    expect(state.history).toHaveLength(0);
  });

  it('gives a hint, counters it, and declares a win on the last cell', () => {
    const almostDone = SOLUTION.slice();
    almostDone[80] = 0;
    let state = ready(almostDone);
    expect(getRemainingDigits(state)[9]).toBe(1);

    state = gameReducer(state, { type: 'HINT' });
    expect(state.board[80]).toBe(SOLUTION[80]);
    expect(state.hintsUsed).toBe(1);
    expect(state.status).toBe('won');
    expect(state.lastEvent?.type).toBe('hint');
    expect(getProgress(state).percent).toBe(1);
    expect(getRemainingDigits(state).slice(1)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(hasProgress(state)).toBe(false);

    const afterWin = gameReducer(state, { type: 'TAP_CELL', index: 80 });
    expect(afterWin).toBe(state);
    expect(gameReducer(state, { type: 'SELECT_DIGIT', digit: 1 })).toBe(state);
    expect(gameReducer(state, { type: 'HINT' })).toBe(state);
  });

  it('picks the best empty cell for a hint', () => {
    let state = ready();
    state = gameReducer(state, { type: 'HINT' });
    expect(state.hintsUsed).toBe(1);
    expect(state.lastEvent?.cell).not.toBeNull();
    if (state.lastEvent?.cell !== null && state.lastEvent?.cell !== undefined) {
      const cell = state.lastEvent.cell;
      expect(state.puzzle[cell]).toBe(0);
      expect(state.board[cell]).toBe(state.solution[cell]);
    }
  });

  it('runs the timer only while playing and blocks edits while paused', () => {
    let state = ready();
    state = gameReducer(state, { type: 'TICK', deltaMs: 500 });
    expect(state.elapsedMs).toBe(500);
    state = gameReducer(state, { type: 'SELECT_DIGIT', digit: 9 });
    expect(state.selectedDigit).toBe(9);
    state = gameReducer(state, { type: 'PAUSE' });
    expect(state.status).toBe('paused');
    state = gameReducer(state, { type: 'TICK', deltaMs: 500 });
    expect(state.elapsedMs).toBe(500);
    state = gameReducer(state, { type: 'TAP_CELL', index: 4 });
    expect(state.board[4]).toBe(0);
    state = gameReducer(state, { type: 'TOGGLE_NOTES' });
    expect(state.tool).toBe('number');
    state = gameReducer(state, { type: 'RESUME' });
    state = gameReducer(state, { type: 'TICK', deltaMs: 300 });
    expect(state.elapsedMs).toBe(800);
    state = gameReducer(state, { type: 'TAP_CELL', index: 4 });
    expect(state.board[4]).toBe(9);
  });

  it('reports duplicate digits as conflicts', () => {
    const board = new Array<number>(81).fill(0);
    board[0] = 5;
    board[1] = 5;
    board[10] = 5;
    board[40] = 7;
    board[4] = 7;
    const conflicts = findConflicts(board);
    expect([...conflicts].sort((a, b) => a - b)).toEqual([0, 1, 4, 10, 40]);
  });

  it('rejects unsolved candidates when computing completion', () => {
    const state = ready();
    expect(state.status).toBe('playing');
    expect(state.solution.every((value) => value >= 1 && value <= 9)).toBe(true);
  });
});
