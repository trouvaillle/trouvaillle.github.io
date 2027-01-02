import { Grid3X3, PartyPopper, RotateCcw, Sparkles, X } from 'lucide-react';
import { formatTime } from '../game/format';
import { DIFFICULTY_META, type Difficulty } from '../game/types';
import { Modal } from './Modal';

export interface WinInfo {
  isNewBest: boolean;
  timeMs: number;
  difficulty: Difficulty;
  mistakes: number;
  hintsUsed: number;
}

interface WinModalProps {
  winInfo: WinInfo;
  onNewPuzzle: () => void;
  onViewBoard: () => void;
}

export function WinModal({ winInfo, onNewPuzzle, onViewBoard }: WinModalProps) {
  const meta = DIFFICULTY_META[winInfo.difficulty];

  return (
    <Modal labelledBy="win-title" onClose={onViewBoard} variant="win" className="modal-card--win">
      <button
        type="button"
        className="icon-button modal-close"
        onClick={onViewBoard}
        aria-label="승리 창 닫고 보드 보기"
      >
        <X size={18} />
      </button>

      <div className="win-hero">
        <div className="win-icon" aria-hidden="true">
          <span className="win-icon__ring" />
          <PartyPopper size={34} strokeWidth={2} />
        </div>
        {winInfo.isNewBest && (
          <span className="win-badge">
            <Sparkles size={13} />새 최고 기록!
          </span>
        )}
        <p className="eyebrow">PUZZLE COMPLETE</p>
        <h2 id="win-title">퍼즐 완성!</h2>
        <p className="win-sub">
          {meta.label} · {meta.koLabel} 난이도를 모두 풀었어요.
        </p>
      </div>

      <div className="win-stats">
        <div className="win-stat">
          <span className="win-stat__label">기록</span>
          <strong>{formatTime(winInfo.timeMs)}</strong>
        </div>
        <div className="win-stat">
          <span className="win-stat__label">실수</span>
          <strong>{winInfo.mistakes}</strong>
        </div>
        <div className="win-stat">
          <span className="win-stat__label">힌트</span>
          <strong>{winInfo.hintsUsed}</strong>
        </div>
      </div>

      <div className="modal-actions">
        <button type="button" className="button button--primary" onClick={onNewPuzzle} data-autofocus>
          <RotateCcw size={17} />
          새 퍼즐
        </button>
        <button type="button" className="button button--ghost" onClick={onViewBoard}>
          <Grid3X3 size={17} />
          보드 보기
        </button>
      </div>
    </Modal>
  );
}
