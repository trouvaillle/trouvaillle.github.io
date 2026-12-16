import { useCallback, useEffect, useRef } from 'react';
import { generatePuzzle } from '../game/generator';
import type { Difficulty, GenerateRequest, GenerateResponse, Puzzle } from '../game/types';

interface PendingRequest {
  resolve: (puzzle: Puzzle) => void;
  reject: (error: Error) => void;
}

/**
 * Generates puzzles in a Web Worker so the UI stays responsive. The worker is
 * reused across requests. If workers are unavailable or fail, generation falls
 * back to the main thread.
 */
export function usePuzzleGenerator(): (difficulty: Difficulty) => Promise<Puzzle> {
  const workerRef = useRef<Worker | null>(null);
  const pendingRef = useRef(new Map<number, PendingRequest>());
  const nextIdRef = useRef(0);

  const getWorker = useCallback((): Worker | null => {
    if (typeof Worker === 'undefined') return null;
    if (workerRef.current) return workerRef.current;

    try {
      const worker = new Worker(new URL('../game/generator.worker.ts', import.meta.url), {
        type: 'module',
      });

      worker.onmessage = (event: MessageEvent<GenerateResponse>) => {
        const response = event.data;
        const pending = pendingRef.current.get(response.id);
        if (!pending) return;
        pendingRef.current.delete(response.id);
        if (response.ok) pending.resolve(response.puzzle);
        else pending.reject(new Error(response.error));
      };

      worker.onerror = (event: ErrorEvent) => {
        const error = new Error(event.message || 'Puzzle worker failed');
        for (const pending of pendingRef.current.values()) pending.reject(error);
        pendingRef.current.clear();
        worker.terminate();
        if (workerRef.current === worker) workerRef.current = null;
      };

      workerRef.current = worker;
      return worker;
    } catch {
      return null;
    }
  }, []);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      const error = new Error('Puzzle generator disposed');
      for (const pending of pendingRef.current.values()) pending.reject(error);
      pendingRef.current.clear();
    },
    [],
  );

  return useCallback(
    (difficulty: Difficulty): Promise<Puzzle> => {
      const worker = getWorker();
      if (!worker) return Promise.resolve(generatePuzzle(difficulty));

      const id = nextIdRef.current + 1;
      nextIdRef.current = id;

      return new Promise<Puzzle>((resolve, reject) => {
        pendingRef.current.set(id, { resolve, reject });
        const request: GenerateRequest = { id, difficulty };
        try {
          worker.postMessage(request);
        } catch (error) {
          pendingRef.current.delete(id);
          reject(error instanceof Error ? error : new Error('Could not send generation request'));
        }
      }).catch(() => generatePuzzle(difficulty));
    },
    [getWorker],
  );
}
