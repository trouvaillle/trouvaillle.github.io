import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Board } from './components/Board';
import { ConfirmModal } from './components/ConfirmModal';
import { ControlPanel } from './components/ControlPanel';
import { Header } from './components/Header';
import { HelpModal } from './components/HelpModal';
import { StatusPanel } from './components/StatusPanel';
import { WinModal, type WinInfo } from './components/WinModal';
import { findConflicts } from './game/bits';
import {
  createInitialState,
  gameReducer,
  getProgress,
  getRemainingDigits,
  hasProgress,
  type GameState,
} from './game/reducer';
import {
  loadGame,
  loadPrefs,
  loadStats,
  recordWin,
  saveGame,
  savePrefs,
  saveStats,
  type Prefs,
  type Stats,
} from './game/storage';
import type { Difficulty } from './game/types';
import { useNoZoom } from './hooks/useNoZoom';
import { usePuzzleGenerator } from './hooks/usePuzzleGenerator';
import { playSound, type SoundKind } from './lib/audio';

const ThreeBackground = lazy(() => import('./components/ThreeBackground'));
const CelebrationFX = lazy(() => import('./components/CelebrationFX'));

type ModalState =
  | { type: 'help' }
  | { type: 'win' }
  | { type: 'confirm'; target: Difficulty | 'new' }
  | null;

function createGameId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function vibrate(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Haptics are optional.
  }
}

export default function App() {
  useNoZoom();

  const [state, dispatch] = useReducer(gameReducer, undefined, (): GameState => loadGame() ?? createInitialState());
  const requestPuzzle = usePuzzleGenerator();

  const [stats, setStats] = useState<Stats>(() => loadStats());
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs());
  const [winInfo, setWinInfo] = useState<WinInfo | null>(null);
  const [modal, setModal] = useState<ModalState>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const modalRef = useRef<ModalState>(modal);
  modalRef.current = modal;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const statsRef = useRef(stats);
  statsRef.current = stats;

  const requestSeqRef = useRef(0);
  const recordedWinRef = useRef<string | null>(null);
  const initialStatusRef = useRef(state.status);
  const initialDifficultyRef = useRef(state.difficulty);

  const play = useCallback((kind: SoundKind) => {
    if (prefsRef.current.sound) playSound(kind);
  }, []);

  const startNewGame = useCallback(
    (difficulty: Difficulty) => {
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;
      setModal(null);
      setWinInfo(null);
      dispatch({ type: 'START_LOADING', difficulty });

      requestPuzzle(difficulty)
        .then((puzzle) => {
          if (requestSeqRef.current !== seq) return;
          dispatch({ type: 'GAME_READY', puzzle, gameId: createGameId() });
        })
        .catch((error: unknown) => {
          if (requestSeqRef.current !== seq) return;
          dispatch({
            type: 'GAME_ERROR',
            message: error instanceof Error ? error.message : '퍼즐을 만들지 못했어요.',
          });
        });
    },
    [requestPuzzle],
  );

  // First load: either restore the saved game or generate the default Medium puzzle.
  useEffect(() => {
    if (initialStatusRef.current === 'loading') {
      startNewGame(initialDifficultyRef.current);
    }
  }, [startNewGame]);

  // Persist board, notes, history and settings. Timer ticks are saved separately.
  useEffect(() => {
    const id = window.setTimeout(() => saveGame(stateRef.current), 120);
    return () => window.clearTimeout(id);
  }, [
    state.gameId,
    state.difficulty,
    state.puzzle,
    state.solution,
    state.board,
    state.notes,
    state.selected,
    state.notesMode,
    state.mistakes,
    state.hintsUsed,
    state.status,
    state.history,
    state.future,
    state.lastEvent,
    state.error,
  ]);

  useEffect(() => {
    if (state.status !== 'playing') return;
    const id = window.setInterval(() => saveGame(stateRef.current), 1000);
    return () => window.clearInterval(id);
  }, [state.status, state.gameId]);

  // Game timer. It only runs while playing and stops automatically when the tab is hidden.
  useEffect(() => {
    if (state.status !== 'playing') return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const delta = now - last;
      last = now;
      if (delta > 0) dispatch({ type: 'TICK', deltaMs: delta });
    }, 250);
    return () => window.clearInterval(id);
  }, [state.status, state.gameId]);

  useEffect(() => {
    const onVisibilityChange = (): void => {
      if (document.hidden && stateRef.current.status === 'playing') {
        dispatch({ type: 'PAUSE' });
      }
    };
    const onPageHide = (): void => {
      saveGame(stateRef.current);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  // Win handling: update best time/win count once per game and celebrate.
  useEffect(() => {
    if (state.status !== 'won' || !state.gameId) return;
    if (recordedWinRef.current === state.gameId) return;
    recordedWinRef.current = state.gameId;

    const { stats: nextStats, isNewBest } = recordWin(
      statsRef.current,
      state.difficulty,
      state.elapsedMs,
      state.mistakes,
    );
    statsRef.current = nextStats;
    setStats(nextStats);
    saveStats(nextStats);

    setWinInfo({
      isNewBest,
      timeMs: state.elapsedMs,
      difficulty: state.difficulty,
      mistakes: state.mistakes,
      hintsUsed: state.hintsUsed,
    });
    setModal({ type: 'win' });
    if (prefsRef.current.sound) playSound('win');
    vibrate([40, 50, 90]);
  }, [state.status, state.gameId, state.difficulty, state.elapsedMs, state.mistakes, state.hintsUsed]);

  const handleInputDigit = useCallback(
    (digit: number) => {
      const current = stateRef.current;
      if (current.status !== 'playing' || current.selected === null) return;
      if (current.puzzle[current.selected] !== 0) return;

      if (current.notesMode) {
        play('note');
      } else if (current.board[current.selected] === digit) {
        play('erase');
      } else {
        const wrong = digit !== current.solution[current.selected];
        play(wrong ? 'error' : 'place');
        if (wrong) vibrate(25);
      }
      dispatch({ type: 'INPUT_DIGIT', digit });
    },
    [play],
  );

  const handleErase = useCallback(() => {
    const current = stateRef.current;
    if (current.status !== 'playing' || current.selected === null) return;
    const cell = current.selected;
    if (current.puzzle[cell] !== 0) return;
    if (current.board[cell] === 0 && current.notes[cell] === 0) return;
    play('erase');
    dispatch({ type: 'ERASE' });
  }, [play]);

  const handleUndo = useCallback(() => {
    const current = stateRef.current;
    if (current.status !== 'playing' || current.history.length === 0) return;
    play('undo');
    dispatch({ type: 'UNDO' });
  }, [play]);

  const handleRedo = useCallback(() => {
    const current = stateRef.current;
    if (current.status !== 'playing' || current.future.length === 0) return;
    play('redo');
    dispatch({ type: 'REDO' });
  }, [play]);

  const handleToggleNotes = useCallback(() => {
    if (stateRef.current.status !== 'playing') return;
    play('tap');
    dispatch({ type: 'TOGGLE_NOTES' });
  }, [play]);

  const handleHint = useCallback(() => {
    if (stateRef.current.status !== 'playing') return;
    play('hint');
    dispatch({ type: 'HINT' });
  }, [play]);

  const handlePauseToggle = useCallback(() => {
    const current = stateRef.current;
    if (current.status !== 'playing' && current.status !== 'paused') return;
    play('tap');
    dispatch({ type: 'TOGGLE_PAUSE' });
  }, [play]);

  const handleResume = useCallback(() => {
    dispatch({ type: 'RESUME' });
  }, []);

  const handleSelectCell = useCallback((index: number) => {
    dispatch({ type: 'SELECT_CELL', index });
  }, []);

  const handleNewGame = useCallback(() => {
    const current = stateRef.current;
    if (current.status === 'loading') return;
    if (current.status === 'error') {
      play('new');
      startNewGame(current.difficulty);
      return;
    }
    if (hasProgress(current)) {
      setModal({ type: 'confirm', target: 'new' });
      return;
    }
    play('new');
    startNewGame(current.difficulty);
  }, [play, startNewGame]);

  const handleSelectDifficulty = useCallback(
    (difficulty: Difficulty) => {
      const current = stateRef.current;
      if (difficulty === current.difficulty || current.status === 'loading') return;
      if (current.status === 'error') {
        play('new');
        startNewGame(difficulty);
        return;
      }
      if (hasProgress(current)) {
        setModal({ type: 'confirm', target: difficulty });
        return;
      }
      play('new');
      startNewGame(difficulty);
    },
    [play, startNewGame],
  );

  const handleRetry = useCallback(() => {
    play('new');
    startNewGame(stateRef.current.difficulty);
  }, [play, startNewGame]);

  const handleToggleSound = useCallback(() => {
    const next = { sound: !prefsRef.current.sound };
    prefsRef.current = next;
    setPrefs(next);
    savePrefs(next);
    if (next.sound) playSound('tap');
  }, []);

  const handleConfirmNewGame = useCallback(() => {
    const current = modalRef.current;
    if (!current || current.type !== 'confirm') return;
    const target = current.target === 'new' ? stateRef.current.difficulty : current.target;
    play('new');
    startNewGame(target);
  }, [play, startNewGame]);

  const handleNewPuzzleFromWin = useCallback(() => {
    play('new');
    startNewGame(stateRef.current.difficulty);
  }, [play, startNewGame]);

  const openHelp = useCallback(() => setModal({ type: 'help' }), []);
  const closeModal = useCallback(() => setModal(null), []);

  // Global keyboard controls. Modal dialogs handle their own keys and block these.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (modalRef.current !== null) return;
      const key = event.key;
      if (event.repeat && !key.startsWith('Arrow')) return;

      const modifier = event.ctrlKey || event.metaKey;
      const lower = key.toLowerCase();

      if (modifier && lower === 'z') {
        event.preventDefault();
        if (event.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (modifier && lower === 'y') {
        event.preventDefault();
        handleRedo();
        return;
      }
      if (modifier || event.altKey) return;

      if (/^[1-9]$/.test(key)) {
        event.preventDefault();
        handleInputDigit(Number(key));
        return;
      }
      if (key === 'Backspace' || key === 'Delete' || key === '0') {
        event.preventDefault();
        handleErase();
        return;
      }
      if (key === 'ArrowUp') {
        event.preventDefault();
        dispatch({ type: 'MOVE_SELECTION', dRow: -1, dCol: 0 });
        return;
      }
      if (key === 'ArrowDown') {
        event.preventDefault();
        dispatch({ type: 'MOVE_SELECTION', dRow: 1, dCol: 0 });
        return;
      }
      if (key === 'ArrowLeft') {
        event.preventDefault();
        dispatch({ type: 'MOVE_SELECTION', dRow: 0, dCol: -1 });
        return;
      }
      if (key === 'ArrowRight') {
        event.preventDefault();
        dispatch({ type: 'MOVE_SELECTION', dRow: 0, dCol: 1 });
        return;
      }

      const target = event.target instanceof HTMLElement ? event.target : null;
      if (key === ' ' || key === 'Spacebar') {
        if (target?.closest('button, a, input, textarea, select')) return;
        const current = stateRef.current;
        if (current.status === 'playing' || current.status === 'paused') {
          event.preventDefault();
          handlePauseToggle();
        }
        return;
      }

      if (lower === 'n') {
        event.preventDefault();
        handleToggleNotes();
      } else if (lower === 'h') {
        event.preventDefault();
        handleHint();
      } else if (lower === 'p') {
        event.preventDefault();
        handlePauseToggle();
      } else if (key === 'Escape') {
        dispatch({ type: 'SELECT_CELL', index: null });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleErase, handleHint, handleInputDigit, handlePauseToggle, handleRedo, handleToggleNotes, handleUndo]);

  const conflicts = useMemo(() => findConflicts(state.board), [state.board]);
  const progress = useMemo(() => getProgress(state), [state.puzzle, state.board, state.solution]);
  const remaining = useMemo(() => getRemainingDigits(state), [state.board, state.solution]);

  const playing = state.status === 'playing';
  const canUndo = playing && state.history.length > 0;
  const canRedo = playing && state.future.length > 0;
  const canErase =
    playing &&
    state.selected !== null &&
    state.puzzle[state.selected] === 0 &&
    ((state.board[state.selected] ?? 0) !== 0 || (state.notes[state.selected] ?? 0) !== 0);
  const canHint = playing;

  const difficultyStats = stats[state.difficulty];
  const showWin = state.status === 'won' && modal?.type === 'win' && winInfo !== null;

  return (
    <>
      <div
        className="app"
        data-difficulty={state.difficulty}
        aria-hidden={modal !== null ? true : undefined}
      >
        <Suspense fallback={null}>
          <ThreeBackground />
        </Suspense>
        <div className="ambient" aria-hidden="true">
          <span className="ambient__orb ambient__orb--one" />
          <span className="ambient__orb ambient__orb--two" />
          <span className="ambient__orb ambient__orb--three" />
          <span className="ambient__grid" />
        </div>

        <div className="app__content">
          <Header
            difficulty={state.difficulty}
            disabled={state.status === 'loading'}
            soundOn={prefs.sound}
            onSelectDifficulty={handleSelectDifficulty}
            onToggleSound={handleToggleSound}
            onOpenHelp={openHelp}
          />

          <main className="stage">
            <StatusPanel
              status={state.status}
              elapsedMs={state.elapsedMs}
              mistakes={state.mistakes}
              hintsUsed={state.hintsUsed}
              bestMs={difficultyStats.bestMs}
              wonCount={difficultyStats.won}
              difficulty={state.difficulty}
              onPauseToggle={handlePauseToggle}
              onNewGame={handleNewGame}
            />

            <Board
              gameKey={state.gameId}
              puzzle={state.puzzle}
              solution={state.solution}
              board={state.board}
              notes={state.notes}
              selected={state.selected}
              conflicts={conflicts}
              lastEvent={state.lastEvent}
              status={state.status}
              progress={progress}
              errorMessage={state.error}
              onSelect={handleSelectCell}
              onResume={handleResume}
              onRetry={handleRetry}
            />

            <ControlPanel
              notesMode={state.notesMode}
              disabled={!playing}
              remaining={remaining}
              canUndo={canUndo}
              canRedo={canRedo}
              canErase={canErase}
              canHint={canHint}
              onInputDigit={handleInputDigit}
              onToggleNotes={handleToggleNotes}
              onErase={handleErase}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onHint={handleHint}
            />
          </main>
        </div>
      </div>

      {showWin && (
        <Suspense fallback={null}>
          <CelebrationFX seed={(state.lastEvent?.seq ?? 1) + (state.elapsedMs % 1000)} />
        </Suspense>
      )}

      {modal?.type === 'help' && <HelpModal onClose={closeModal} />}

      {modal?.type === 'confirm' && (
        <ConfirmModal
          current={state.difficulty}
          target={modal.target}
          onCancel={closeModal}
          onConfirm={handleConfirmNewGame}
        />
      )}

      {showWin && winInfo && (
        <WinModal winInfo={winInfo} onNewPuzzle={handleNewPuzzleFromWin} onViewBoard={closeModal} />
      )}
    </>
  );
}
