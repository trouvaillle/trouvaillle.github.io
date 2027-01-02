import {
  HISTORY_LIMIT,
  type GameState,
  type InputEvent,
  type InputEventType,
  type Snapshot,
  type Tool,
} from './reducer';
import { countSolutions, isSolvedGrid } from './solver';
import { DIFFICULTIES, isDifficulty, type Difficulty } from './types';

const SAVE_VERSION = 1;
const GAME_KEY = 'neon-sudoku:v1:game';
const STATS_KEY = 'neon-sudoku:v1:stats';
const PREFS_KEY = 'neon-sudoku:v1:prefs';

const INPUT_EVENT_TYPES: InputEventType[] = ['place', 'note', 'error', 'erase', 'hint', 'undo', 'redo', 'new'];

export interface DifficultyStats {
  won: number;
  bestMs: number | null;
  bestMistakes: number | null;
}

export type Stats = Record<Difficulty, DifficultyStats>;

export interface Prefs {
  sound: boolean;
}

interface SavedGame {
  version: number;
  savedAt: number;
  gameId: string;
  difficulty: Difficulty;
  puzzle: number[];
  solution: number[];
  board: number[];
  notes: number[];
  selectedDigit: number | null;
  tool: Tool;
  mistakes: number;
  hintsUsed: number;
  elapsedMs: number;
  status: 'playing' | 'paused';
  history: Snapshot[];
  future: Snapshot[];
  lastEvent: InputEvent | null;
}

function getStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readItem(key: string): string | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeItem(key: string, value: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // Storage can be full or blocked. The game still works without persistence.
  }
}

function removeItem(key: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore blocked storage.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function isBoardArray(value: unknown, max: number): value is number[] {
  return Array.isArray(value) && value.length === 81 && value.every((item) => isInt(item) && item >= 0 && item <= max);
}

function parseSnapshot(value: unknown): Snapshot | null {
  if (!isRecord(value)) return null;
  if (!isBoardArray(value.board, 9) || !isBoardArray(value.notes, 511)) return null;
  const mistakes = isInt(value.mistakes) && value.mistakes >= 0 ? value.mistakes : 0;
  const hintsUsed = isInt(value.hintsUsed) && value.hintsUsed >= 0 ? value.hintsUsed : 0;
  return {
    board: value.board.slice(),
    notes: value.notes.slice(),
    mistakes,
    hintsUsed,
  };
}

function parseHistory(value: unknown): Snapshot[] {
  if (!Array.isArray(value)) return [];
  const snapshots: Snapshot[] = [];
  for (const item of value) {
    const parsed = parseSnapshot(item);
    if (parsed) snapshots.push(parsed);
  }
  return snapshots.slice(-HISTORY_LIMIT);
}

function parseLastEvent(value: unknown): InputEvent | null {
  if (!isRecord(value)) return null;
  if (typeof value.type !== 'string' || !INPUT_EVENT_TYPES.includes(value.type as InputEventType)) return null;
  const cell = value.cell === null ? null : isInt(value.cell) && value.cell >= 0 && value.cell <= 80 ? value.cell : undefined;
  if (cell === undefined) return null;
  if (!isInt(value.seq) || value.seq < 0) return null;
  return { type: value.type as InputEventType, cell, seq: value.seq };
}

export function defaultStats(): Stats {
  return {
    easy: { won: 0, bestMs: null, bestMistakes: null },
    medium: { won: 0, bestMs: null, bestMistakes: null },
    hard: { won: 0, bestMs: null, bestMistakes: null },
  };
}

export function loadStats(): Stats {
  const stats = defaultStats();
  const raw = readItem(STATS_KEY);
  if (!raw) return stats;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return stats;
    for (const difficulty of DIFFICULTIES) {
      const entry = parsed[difficulty];
      if (!isRecord(entry)) continue;
      const won = isInt(entry.won) && entry.won >= 0 ? entry.won : 0;
      const bestMs = typeof entry.bestMs === 'number' && Number.isFinite(entry.bestMs) && entry.bestMs > 0 ? Math.round(entry.bestMs) : null;
      const bestMistakes = isInt(entry.bestMistakes) && entry.bestMistakes >= 0 ? entry.bestMistakes : null;
      stats[difficulty] = { won, bestMs, bestMistakes };
    }
  } catch {
    return stats;
  }
  return stats;
}

export function saveStats(stats: Stats): void {
  writeItem(STATS_KEY, JSON.stringify(stats));
}

export function recordWin(
  stats: Stats,
  difficulty: Difficulty,
  elapsedMs: number,
  mistakes: number,
): { stats: Stats; isNewBest: boolean } {
  const previous = stats[difficulty];
  const isNewBest = previous.bestMs === null || elapsedMs < previous.bestMs;
  return {
    stats: {
      ...stats,
      [difficulty]: {
        won: previous.won + 1,
        bestMs: isNewBest ? elapsedMs : previous.bestMs,
        bestMistakes: isNewBest ? mistakes : previous.bestMistakes,
      },
    },
    isNewBest,
  };
}

export function loadPrefs(): Prefs {
  const raw = readItem(PREFS_KEY);
  if (!raw) return { sound: true };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed) && typeof parsed.sound === 'boolean') {
      return { sound: parsed.sound };
    }
  } catch {
    // Fall through to defaults.
  }
  return { sound: true };
}

export function savePrefs(prefs: Prefs): void {
  writeItem(PREFS_KEY, JSON.stringify(prefs));
}

export function saveGame(state: GameState): void {
  if (state.status !== 'playing' && state.status !== 'paused') {
    removeItem(GAME_KEY);
    return;
  }
  if (!state.gameId) return;

  const payload: SavedGame = {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    gameId: state.gameId,
    difficulty: state.difficulty,
    puzzle: state.puzzle,
    solution: state.solution,
    board: state.board,
    notes: state.notes,
    selectedDigit: state.selectedDigit,
    tool: state.tool,
    mistakes: state.mistakes,
    hintsUsed: state.hintsUsed,
    elapsedMs: Math.round(state.elapsedMs),
    status: state.status,
    history: state.history,
    future: state.future,
    lastEvent: state.lastEvent,
  };
  writeItem(GAME_KEY, JSON.stringify(payload));
}

export function clearSavedGame(): void {
  removeItem(GAME_KEY);
}

export function loadGame(): GameState | null {
  const raw = readItem(GAME_KEY);
  if (!raw) return null;

  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || data.version !== SAVE_VERSION) return null;

    const { difficulty, puzzle, solution, board, notes, status, gameId } = data;
    if (!isDifficulty(difficulty) || typeof gameId !== 'string' || gameId.length === 0) return null;
    if (status !== 'playing' && status !== 'paused') return null;
    if (!isBoardArray(puzzle, 9) || !isBoardArray(solution, 9) || !isSolvedGrid(solution)) return null;
    if (!isBoardArray(board, 9) || !isBoardArray(notes, 511)) return null;

    for (let index = 0; index < 81; index += 1) {
      if (puzzle[index] !== 0 && puzzle[index] !== solution[index]) return null;
      if (puzzle[index] !== 0 && board[index] !== puzzle[index]) return null;
    }
    if (countSolutions(puzzle, 2) !== 1) return null;

    const cleanNotes = notes.slice();
    for (let index = 0; index < 81; index += 1) {
      if (puzzle[index] !== 0) cleanNotes[index] = 0;
    }

    let completed = true;
    for (let index = 0; index < 81; index += 1) {
      if (board[index] !== solution[index]) {
        completed = false;
        break;
      }
    }
    if (completed) return null;

    const selectedDigit =
      isInt(data.selectedDigit) && data.selectedDigit >= 1 && data.selectedDigit <= 9
        ? data.selectedDigit
        : null;
    const tool: Tool =
      data.tool === 'notes' || data.tool === 'erase' || data.tool === 'number'
        ? data.tool
        : data.notesMode === true
          ? 'notes'
          : 'number';

    const elapsedMs =
      typeof data.elapsedMs === 'number' && Number.isFinite(data.elapsedMs) && data.elapsedMs >= 0
        ? Math.round(data.elapsedMs)
        : 0;

    return {
      gameId,
      difficulty,
      puzzle: puzzle.slice(),
      solution: solution.slice(),
      board: board.slice(),
      notes: cleanNotes,
      selectedDigit,
      tool,
      mistakes: isInt(data.mistakes) && data.mistakes >= 0 ? data.mistakes : 0,
      hintsUsed: isInt(data.hintsUsed) && data.hintsUsed >= 0 ? data.hintsUsed : 0,
      elapsedMs,
      status,
      history: parseHistory(data.history),
      future: parseHistory(data.future),
      lastEvent: parseLastEvent(data.lastEvent),
      error: null,
    };
  } catch {
    return null;
  }
}
