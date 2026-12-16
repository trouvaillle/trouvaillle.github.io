import { getCandidateMasks, PEERS, POPCOUNT } from './bits';
import { DEFAULT_DIFFICULTY, type Difficulty, type Puzzle } from './types';

export type GameStatus = 'loading' | 'playing' | 'paused' | 'won' | 'error';

export type InputEventType = 'place' | 'note' | 'error' | 'erase' | 'hint' | 'undo' | 'redo' | 'new';

export interface Snapshot {
  board: number[];
  notes: number[];
  mistakes: number;
  hintsUsed: number;
}

export interface InputEvent {
  type: InputEventType;
  cell: number | null;
  seq: number;
}

export interface GameState {
  gameId: string | null;
  difficulty: Difficulty;
  puzzle: number[];
  solution: number[];
  board: number[];
  notes: number[];
  selected: number | null;
  notesMode: boolean;
  mistakes: number;
  hintsUsed: number;
  elapsedMs: number;
  status: GameStatus;
  history: Snapshot[];
  future: Snapshot[];
  lastEvent: InputEvent | null;
  error: string | null;
}

export type GameAction =
  | { type: 'START_LOADING'; difficulty: Difficulty }
  | { type: 'GAME_READY'; puzzle: Puzzle; gameId: string }
  | { type: 'GAME_ERROR'; message: string }
  | { type: 'SELECT_CELL'; index: number | null }
  | { type: 'MOVE_SELECTION'; dRow: -1 | 0 | 1; dCol: -1 | 0 | 1 }
  | { type: 'INPUT_DIGIT'; digit: number }
  | { type: 'ERASE' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'HINT' }
  | { type: 'TOGGLE_NOTES' }
  | { type: 'TOGGLE_PAUSE' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'TICK'; deltaMs: number };

export const HISTORY_LIMIT = 60;

function emptyBoard(): number[] {
  return new Array<number>(81).fill(0);
}

export function createInitialState(difficulty: Difficulty = DEFAULT_DIFFICULTY): GameState {
  return {
    gameId: null,
    difficulty,
    puzzle: emptyBoard(),
    solution: emptyBoard(),
    board: emptyBoard(),
    notes: emptyBoard(),
    selected: null,
    notesMode: false,
    mistakes: 0,
    hintsUsed: 0,
    elapsedMs: 0,
    status: 'loading',
    history: [],
    future: [],
    lastEvent: null,
    error: null,
  };
}

export function isComplete(board: number[], solution: number[]): boolean {
  if (board.length !== 81 || solution.length !== 81) return false;
  for (let index = 0; index < 81; index += 1) {
    if (board[index] !== solution[index]) return false;
  }
  return true;
}

function snapshotOf(state: GameState): Snapshot {
  return {
    board: state.board,
    notes: state.notes,
    mistakes: state.mistakes,
    hintsUsed: state.hintsUsed,
  };
}

function nextEvent(state: GameState, type: InputEventType, cell: number | null = null): InputEvent {
  return { type, cell, seq: (state.lastEvent?.seq ?? 0) + 1 };
}

/** Computes a hint cell and digit using only the player's correct progress. */
export function findHint(state: GameState): { cell: number; digit: number } | null {
  const { selected, puzzle, board, solution } = state;
  let target: number | null = null;

  if (selected !== null && puzzle[selected] === 0 && board[selected] !== solution[selected]) {
    target = selected;
  } else {
    const cleanBoard = puzzle.map((value, index) => {
      if (value !== 0) return value;
      return board[index] === solution[index] ? solution[index] : 0;
    });
    const candidates = getCandidateMasks(cleanBoard);
    let bestCount = 10;
    for (let index = 0; index < 81; index += 1) {
      if (board[index] === solution[index]) continue;
      const count = POPCOUNT[candidates[index]];
      if (count < bestCount) {
        bestCount = count;
        target = index;
        if (count <= 1) break;
      }
    }
  }

  if (target === null) return null;
  return { cell: target, digit: solution[target] };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_LOADING': {
      return {
        ...state,
        gameId: null,
        difficulty: action.difficulty,
        status: 'loading',
        error: null,
        history: [],
        future: [],
        lastEvent: null,
      };
    }

    case 'GAME_READY': {
      const { puzzle } = action;
      const firstEmpty = puzzle.puzzle.findIndex((value) => value === 0);
      return {
        gameId: action.gameId,
        difficulty: puzzle.difficulty,
        puzzle: puzzle.puzzle.slice(),
        solution: puzzle.solution.slice(),
        board: puzzle.puzzle.slice(),
        notes: emptyBoard(),
        selected: firstEmpty === -1 ? null : firstEmpty,
        notesMode: false,
        mistakes: 0,
        hintsUsed: 0,
        elapsedMs: 0,
        status: 'playing',
        history: [],
        future: [],
        lastEvent: { type: 'new', cell: firstEmpty === -1 ? null : firstEmpty, seq: 1 },
        error: null,
      };
    }

    case 'GAME_ERROR': {
      return {
        ...state,
        gameId: null,
        status: 'error',
        error: action.message,
        history: [],
        future: [],
      };
    }

    case 'SELECT_CELL': {
      if (state.status !== 'playing' && state.status !== 'won') return state;
      if (action.index !== null && (action.index < 0 || action.index > 80)) return state;
      if (state.selected === action.index) return state;
      return { ...state, selected: action.index };
    }

    case 'MOVE_SELECTION': {
      if (state.status !== 'playing' && state.status !== 'won') return state;
      if (action.dRow === 0 && action.dCol === 0) return state;
      if (state.selected === null) {
        const first = state.puzzle.findIndex((value) => value === 0);
        return { ...state, selected: first === -1 ? 40 : first };
      }
      const row = Math.min(8, Math.max(0, Math.floor(state.selected / 9) + action.dRow));
      const col = Math.min(8, Math.max(0, (state.selected % 9) + action.dCol));
      return { ...state, selected: row * 9 + col };
    }

    case 'INPUT_DIGIT': {
      if (state.status !== 'playing' || state.selected === null) return state;
      const digit = action.digit;
      if (!Number.isInteger(digit) || digit < 1 || digit > 9) return state;

      const cell = state.selected;
      if (state.puzzle[cell] !== 0) return state;

      const bit = 1 << (digit - 1);
      const history = [...state.history, snapshotOf(state)].slice(-HISTORY_LIMIT);

      if (state.notesMode) {
        const board = state.board.slice();
        const notes = state.notes.slice();
        if (board[cell] !== 0) {
          board[cell] = 0;
          notes[cell] = bit;
        } else {
          notes[cell] ^= bit;
        }
        return {
          ...state,
          board,
          notes,
          history,
          future: [],
          lastEvent: nextEvent(state, 'note', cell),
        };
      }

      // Pressing the same digit again clears the cell. Given cells were already
      // rejected above, so fixed cells can never be erased here.
      if (state.board[cell] === digit) {
        const board = state.board.slice();
        const notes = state.notes.slice();
        board[cell] = 0;
        notes[cell] = 0;
        return {
          ...state,
          board,
          notes,
          history,
          future: [],
          lastEvent: nextEvent(state, 'erase', cell),
        };
      }

      const board = state.board.slice();
      const notes = state.notes.slice();
      board[cell] = digit;
      notes[cell] = 0;
      for (const peer of PEERS[cell]) {
        notes[peer] &= ~bit;
      }

      const wrong = digit !== state.solution[cell];
      const mistakes = state.mistakes + (wrong ? 1 : 0);
      const won = !wrong && isComplete(board, state.solution);

      return {
        ...state,
        board,
        notes,
        mistakes,
        history,
        future: [],
        status: won ? 'won' : state.status,
        lastEvent: nextEvent(state, wrong ? 'error' : 'place', cell),
      };
    }

    case 'ERASE': {
      if (state.status !== 'playing' || state.selected === null) return state;
      const cell = state.selected;
      if (state.puzzle[cell] !== 0) return state;
      if (state.board[cell] === 0 && state.notes[cell] === 0) return state;

      const board = state.board.slice();
      const notes = state.notes.slice();
      board[cell] = 0;
      notes[cell] = 0;
      return {
        ...state,
        board,
        notes,
        history: [...state.history, snapshotOf(state)].slice(-HISTORY_LIMIT),
        future: [],
        lastEvent: nextEvent(state, 'erase', cell),
      };
    }

    case 'UNDO': {
      if (state.status !== 'playing' || state.history.length === 0) return state;
      const previous = state.history[state.history.length - 1];
      const history = state.history.slice(0, -1);
      const future = [snapshotOf(state), ...state.future].slice(0, HISTORY_LIMIT);
      return {
        ...state,
        board: previous.board.slice(),
        notes: previous.notes.slice(),
        mistakes: previous.mistakes,
        hintsUsed: previous.hintsUsed,
        history,
        future,
        lastEvent: nextEvent(state, 'undo'),
      };
    }

    case 'REDO': {
      if (state.status !== 'playing' || state.future.length === 0) return state;
      const [next, ...future] = state.future;
      const history = [...state.history, snapshotOf(state)].slice(-HISTORY_LIMIT);
      return {
        ...state,
        board: next.board.slice(),
        notes: next.notes.slice(),
        mistakes: next.mistakes,
        hintsUsed: next.hintsUsed,
        history,
        future,
        lastEvent: nextEvent(state, 'redo'),
      };
    }

    case 'HINT': {
      if (state.status !== 'playing') return state;
      const hint = findHint(state);
      if (hint === null) return state;

      const { cell, digit } = hint;
      const bit = 1 << (digit - 1);
      const board = state.board.slice();
      const notes = state.notes.slice();
      board[cell] = digit;
      notes[cell] = 0;
      for (const peer of PEERS[cell]) {
        notes[peer] &= ~bit;
      }

      const won = isComplete(board, state.solution);
      return {
        ...state,
        board,
        notes,
        selected: cell,
        hintsUsed: state.hintsUsed + 1,
        history: [...state.history, snapshotOf(state)].slice(-HISTORY_LIMIT),
        future: [],
        status: won ? 'won' : state.status,
        lastEvent: nextEvent(state, 'hint', cell),
      };
    }

    case 'TOGGLE_NOTES': {
      if (state.status !== 'playing') return state;
      return { ...state, notesMode: !state.notesMode };
    }

    case 'TOGGLE_PAUSE': {
      if (state.status === 'playing') return { ...state, status: 'paused' };
      if (state.status === 'paused') return { ...state, status: 'playing' };
      return state;
    }

    case 'PAUSE': {
      if (state.status !== 'playing') return state;
      return { ...state, status: 'paused' };
    }

    case 'RESUME': {
      if (state.status !== 'paused') return state;
      return { ...state, status: 'playing' };
    }

    case 'TICK': {
      if (state.status !== 'playing') return state;
      const delta = Math.min(2000, Math.max(0, action.deltaMs));
      if (delta === 0) return state;
      return { ...state, elapsedMs: state.elapsedMs + delta };
    }

    default:
      return state;
  }
}

export function getRemainingDigits(state: GameState): number[] {
  const counts = new Array<number>(10).fill(0);
  for (let index = 0; index < 81; index += 1) {
    const digit = state.board[index];
    if (digit !== 0 && digit === state.solution[index]) counts[digit] += 1;
  }
  const remaining = new Array<number>(10).fill(0);
  for (let digit = 1; digit <= 9; digit += 1) {
    remaining[digit] = Math.max(0, 9 - counts[digit]);
  }
  return remaining;
}

export function getProgress(state: GameState): { filled: number; total: number; percent: number } {
  let total = 0;
  let filled = 0;
  for (let index = 0; index < 81; index += 1) {
    if (state.puzzle[index] !== 0) continue;
    total += 1;
    if (state.board[index] === state.solution[index]) filled += 1;
  }
  return { filled, total, percent: total === 0 ? 1 : filled / total };
}

export function hasProgress(state: GameState): boolean {
  if (state.status === 'won' || state.status === 'loading') return false;
  if (state.mistakes > 0 || state.hintsUsed > 0) return true;
  for (let index = 0; index < 81; index += 1) {
    if (state.board[index] !== state.puzzle[index] || state.notes[index] !== 0) return true;
  }
  return false;
}
