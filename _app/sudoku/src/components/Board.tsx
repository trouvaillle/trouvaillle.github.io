import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { LoaderCircle, Pause, Play, TriangleAlert } from 'lucide-react';
import type { GameStatus, InputEvent } from '../game/reducer';

interface BoardProps {
  gameKey: string | null;
  puzzle: number[];
  solution: number[];
  board: number[];
  notes: number[];
  selectedDigit: number | null;
  conflicts: Set<number>;
  lastEvent: InputEvent | null;
  status: GameStatus;
  progress: { filled: number; total: number; percent: number };
  errorMessage: string | null;
  onCellTap: (index: number) => void;
  onResume: () => void;
  onRetry: () => void;
}

const NOTE_DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const ENTER_ANIMATION_MS = 800;

function cellAriaLabel(
  index: number,
  value: number,
  isGiven: boolean,
  isError: boolean,
  noteMask: number,
): string {
  const row = Math.floor(index / 9) + 1;
  const col = (index % 9) + 1;
  let state = '빈 칸';
  if (isGiven) state = `고정 숫자 ${value}`;
  else if (value !== 0) state = isError ? `오답 ${value}` : `입력한 숫자 ${value}`;
  else if (noteMask !== 0) {
    const notes = NOTE_DIGITS.filter((digit) => (noteMask & (1 << (digit - 1))) !== 0);
    state = `메모 ${notes.join(', ')}`;
  }
  return `${row}행 ${col}열, ${state}`;
}

export function Board({
  gameKey,
  puzzle,
  solution,
  board,
  notes,
  selectedDigit,
  conflicts,
  lastEvent,
  status,
  progress,
  errorMessage,
  onCellTap,
  onResume,
  onRetry,
}: BoardProps) {
  const selectedValue = selectedDigit ?? 0;

  // The staggered cell entrance animation only runs for a new board. It is
  // disabled afterwards so input animations can be removed without replaying it.
  const [enteredKey, setEnteredKey] = useState<string | null>(null);
  const entering = gameKey !== null && enteredKey !== gameKey;
  useEffect(() => {
    if (gameKey === null || gameKey === enteredKey) return;
    const id = window.setTimeout(() => setEnteredKey(gameKey), ENTER_ANIMATION_MS);
    return () => window.clearTimeout(id);
  }, [gameKey, enteredKey]);

  // Keep the latest event sequence per cell so only the touched cell replays
  // its pop/shake animation, while the board itself remounts for a new game.
  const gameKeyRef = useRef<string | null | undefined>(undefined);
  const eventSeqRef = useRef<number[]>(new Array<number>(81).fill(0));
  if (gameKeyRef.current !== gameKey) {
    gameKeyRef.current = gameKey;
    eventSeqRef.current = new Array<number>(81).fill(0);
  }
  if (lastEvent && lastEvent.cell !== null && lastEvent.cell >= 0 && lastEvent.cell < 81) {
    eventSeqRef.current[lastEvent.cell] = lastEvent.seq;
  }

  const cells = [];
  for (let index = 0; index < 81; index += 1) {
    const value = board[index] ?? 0;
    const isGiven = (puzzle[index] ?? 0) !== 0;
    const noteMask = notes[index] ?? 0;
    const isSame = value !== 0 && selectedValue !== 0 && value === selectedValue;
    const isError = !isGiven && value !== 0 && (value !== solution[index] || conflicts.has(index));
    const hasNotes = !isGiven && value === 0 && noteMask !== 0;

    const event = lastEvent && lastEvent.cell === index ? lastEvent : null;
    let animationClass = '';
    if (event) {
      if (event.type === 'error') animationClass = ' cell--shake';
      else if (event.type === 'hint') animationClass = ' cell--flash';
      else if (event.type === 'place' || event.type === 'note' || event.type === 'erase') {
        animationClass = ' cell--pop';
      }
    }

    const className = [
      'cell',
      isGiven ? 'cell--given' : value !== 0 ? 'cell--user' : '',
      isSame ? 'cell--same' : '',
      isError ? 'cell--error' : '',
      hasNotes ? 'cell--notes' : '',
      eventSeqRef.current[index] !== 0 ? 'cell--settled' : '',
      animationClass,
    ]
      .filter(Boolean)
      .join(' ');

    const row = Math.floor(index / 9);
    const col = index % 9;
    const delay = eventSeqRef.current[index] === 0 ? (row + col) * 14 : 0;

    cells.push(
      <div
        key={`${index}-${eventSeqRef.current[index]}`}
        id={`cell-${index}`}
        role="gridcell"
        className={className}
        aria-invalid={isError || undefined}
        aria-readonly={isGiven || undefined}
        aria-label={cellAriaLabel(index, value, isGiven, isError, noteMask)}
        style={{ '--cell-delay': `${delay}ms` } as CSSProperties}
        onClick={() => onCellTap(index)}
      >
        {value !== 0 ? (
          <span className="cell__value">{value}</span>
        ) : hasNotes ? (
          <span className="notes" aria-hidden="true">
            {NOTE_DIGITS.map((digit) => {
              const on = (noteMask & (1 << (digit - 1))) !== 0;
              const match = on && selectedValue === digit;
              return (
                <span
                  key={digit}
                  className={`note${on ? ' note--on' : ''}${match ? ' note--match' : ''}`}
                >
                  {digit}
                </span>
              );
            })}
          </span>
        ) : null}
      </div>,
    );
  }

  const percent = Math.round(Math.min(1, Math.max(0, progress.percent)) * 100);

  return (
    <section className="board-area" aria-label="스도쿠 보드 영역">
      <div className="board-stack">
        <div className="board-shell">
          <div
            key={gameKey ?? 'empty'}
            className={`board-frame${status === 'won' ? ' board-frame--won' : ''}${
              status === 'loading' ? ' board-frame--loading' : ''
            }`}
          >
            <div
              className={`board${status === 'loading' ? ' board--loading' : ''}${
                status === 'paused' ? ' board--paused' : ''
              }${entering ? ' board--enter' : ''}`}
              role="grid"
              aria-label="스도쿠 보드"
              aria-rowcount={9}
              aria-colcount={9}
              tabIndex={0}
            >
              {cells}
              <div className="board__lines" aria-hidden="true">
                <span className="board__line board__line--v board__line--v1" />
                <span className="board__line board__line--v board__line--v2" />
                <span className="board__line board__line--h board__line--h1" />
                <span className="board__line board__line--h board__line--h2" />
              </div>
            </div>

            {status === 'loading' && (
              <div className="board-overlay board-overlay--loading" role="status" aria-live="polite">
                <div className="board-overlay__icon">
                  <LoaderCircle className="spin" size={30} />
                </div>
                <strong className="board-overlay__title">퍼즐을 만들고 있어요</strong>
                <span className="board-overlay__text">새 스도쿠를 준비하는 중…</span>
              </div>
            )}

            {status === 'error' && (
              <div className="board-overlay board-overlay--error" role="alert">
                <div className="board-overlay__icon board-overlay__icon--danger">
                  <TriangleAlert size={28} />
                </div>
                <strong className="board-overlay__title">퍼즐을 만들지 못했어요</strong>
                <span className="board-overlay__text">{errorMessage ?? '잠시 후 다시 시도해 주세요.'}</span>
                <button type="button" className="overlay-button" onClick={onRetry}>
                  다시 시도
                </button>
              </div>
            )}

            {status === 'paused' && (
              <div className="board-overlay board-overlay--paused">
                <div className="board-overlay__icon">
                  <Pause size={28} fill="currentColor" />
                </div>
                <strong className="board-overlay__title">잠시 멈췄어요</strong>
                <span className="board-overlay__text">숫자를 가렸어요. 준비되면 계속하세요.</span>
                <button type="button" className="overlay-button" onClick={onResume}>
                  <Play size={15} fill="currentColor" />
                  계속하기
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="progress" role="group" aria-label="진행률">
          <div className="progress__track" aria-hidden="true">
            <div className="progress__fill" style={{ width: `${percent}%` }} />
          </div>
          <span
            className="progress__text"
            aria-label={`${progress.total}칸 중 ${progress.filled}칸 완료, ${percent}%`}
          >
            {progress.filled}/{progress.total} · {percent}%
          </span>
        </div>
      </div>
    </section>
  );
}
