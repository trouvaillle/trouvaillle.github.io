import {
  Clock,
  Keyboard,
  Lightbulb,
  Medal,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  TriangleAlert,
  Trophy,
} from 'lucide-react';
import { formatBest, formatTime } from '../game/format';
import type { GameStatus } from '../game/reducer';
import { DIFFICULTY_META, type Difficulty } from '../game/types';

interface StatusPanelProps {
  status: GameStatus;
  elapsedMs: number;
  mistakes: number;
  hintsUsed: number;
  bestMs: number | null;
  wonCount: number;
  difficulty: Difficulty;
  onPauseToggle: () => void;
  onNewGame: () => void;
}

const STATUS_LABEL: Record<GameStatus, string> = {
  loading: '준비 중',
  playing: '진행 중',
  paused: '일시정지',
  won: '완성',
  error: '오류',
};

export function StatusPanel({
  status,
  elapsedMs,
  mistakes,
  hintsUsed,
  bestMs,
  wonCount,
  difficulty,
  onPauseToggle,
  onNewGame,
}: StatusPanelProps) {
  const paused = status === 'paused';
  const canPause = status === 'playing' || status === 'paused';
  const displayElapsed = status === 'loading' || status === 'error' ? 0 : elapsedMs;
  const timeLabel = formatTime(displayElapsed);

  return (
    <aside className="status-panel" aria-label="게임 상태">
      <div className="timer-card">
        <div className="timer-card__head">
          <span className="eyebrow">
            <Clock size={13} />
            TIME
          </span>
          <span className={`status-chip status-chip--${status}`}>
            <i aria-hidden="true" />
            {STATUS_LABEL[status]}
          </span>
        </div>
        <div className="timer-card__row">
          <span className="timer" aria-label={`경과 시간 ${timeLabel}`}>
            {timeLabel}
          </span>
          <button
            type="button"
            className="pause-button"
            onClick={onPauseToggle}
            disabled={!canPause}
            aria-label={paused ? '계속하기' : '일시정지'}
            title={paused ? '계속하기 (P)' : '일시정지 (P)'}
          >
            {paused ? <Play size={20} fill="currentColor" /> : <Pause size={20} fill="currentColor" />}
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat" aria-label={`실수 ${mistakes}회`}>
          <span className="stat__icon stat__icon--danger">
            <TriangleAlert size={15} />
          </span>
          <span className="stat__label">실수</span>
          <strong className="stat__value">{mistakes}</strong>
        </div>
        <div className="stat" aria-label={`힌트 ${hintsUsed}회`}>
          <span className="stat__icon stat__icon--gold">
            <Lightbulb size={15} />
          </span>
          <span className="stat__label">힌트</span>
          <strong className="stat__value">{hintsUsed}</strong>
        </div>
        <div className="stat stat--best" aria-label={`최고 기록 ${formatBest(bestMs)}`}>
          <span className="stat__icon stat__icon--gold">
            <Trophy size={15} />
          </span>
          <span className="stat__label">최고 기록</span>
          <strong className="stat__value">{formatBest(bestMs)}</strong>
        </div>
      </div>

      <div className="record-line">
        <Medal size={14} />
        <span>
          {DIFFICULTY_META[difficulty].label} 완료 <strong>{wonCount}</strong>판
        </span>
      </div>

      <button type="button" className="new-game-button" onClick={onNewGame} disabled={status === 'loading'}>
        <RotateCcw size={18} strokeWidth={2.4} />
        새 게임
      </button>

      <button
        type="button"
        className="icon-button new-game-compact"
        onClick={onNewGame}
        disabled={status === 'loading'}
        aria-label="새 게임"
        title="새 게임"
      >
        <RefreshCw size={18} />
      </button>

      <div className="tip-card">
        <div className="tip-card__title">
          <Keyboard size={15} />
          빠른 조작
        </div>
        <ul>
          <li>
            <kbd>1–9</kbd>
            <span>숫자 입력</span>
          </li>
          <li>
            <kbd>N</kbd>
            <span>연필 모드</span>
          </li>
          <li>
            <kbd>H</kbd>
            <span>힌트</span>
          </li>
          <li>
            <kbd>Ctrl + Z</kbd>
            <span>되돌리기</span>
          </li>
        </ul>
      </div>
    </aside>
  );
}
