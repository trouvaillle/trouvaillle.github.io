export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

export type Difficulty = (typeof DIFFICULTIES)[number];

export type Board = number[];

export const BOARD_SIZE = 81;
export const DEFAULT_DIFFICULTY: Difficulty = 'medium';

export interface DifficultyMeta {
  key: Difficulty;
  label: string;
  koLabel: string;
  blurb: string;
  targetGivens: number;
  minGivens: number;
  maxGivens: number;
  attempts: number;
}

export const DIFFICULTY_META: Record<Difficulty, DifficultyMeta> = {
  easy: {
    key: 'easy',
    label: 'Easy',
    koLabel: '쉬움',
    blurb: '천천히 감을 잡기 좋은 퍼즐',
    targetGivens: 42,
    minGivens: 38,
    maxGivens: 47,
    attempts: 12,
  },
  medium: {
    key: 'medium',
    label: 'Medium',
    koLabel: '보통',
    blurb: '머리를 적당히 굴리는 데일리 퍼즐',
    targetGivens: 33,
    minGivens: 29,
    maxGivens: 38,
    attempts: 14,
  },
  hard: {
    key: 'hard',
    label: 'Hard',
    koLabel: '어려움',
    blurb: '집중력이 필요한 도전 퍼즐',
    targetGivens: 28,
    minGivens: 24,
    maxGivens: 33,
    attempts: 16,
  },
};

export interface Puzzle {
  puzzle: number[];
  solution: number[];
  difficulty: Difficulty;
}

export interface GenerateRequest {
  id: number;
  difficulty: Difficulty;
  seed?: number;
}

export type GenerateResponse =
  | { id: number; ok: true; puzzle: Puzzle; seed: number }
  | { id: number; ok: false; error: string };

export function isDifficulty(value: unknown): value is Difficulty {
  return value === 'easy' || value === 'medium' || value === 'hard';
}
