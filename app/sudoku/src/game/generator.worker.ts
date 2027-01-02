import { generatePuzzle } from './generator';
import { createSeed } from './rng';
import { isDifficulty, type GenerateRequest, type GenerateResponse } from './types';

interface WorkerScope {
  onmessage: ((event: MessageEvent<GenerateRequest>) => void) | null;
  postMessage: (message: GenerateResponse) => void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
  const request = event.data;
  if (!request || typeof request.id !== 'number' || !isDifficulty(request.difficulty)) return;

  try {
    const seed = typeof request.seed === 'number' ? request.seed >>> 0 : createSeed();
    const puzzle = generatePuzzle(request.difficulty, seed);
    scope.postMessage({ id: request.id, ok: true, puzzle, seed });
  } catch (error) {
    scope.postMessage({
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown generation error',
    });
  }
};

export {};
