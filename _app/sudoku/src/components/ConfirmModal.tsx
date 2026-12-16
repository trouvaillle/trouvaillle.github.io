import { RefreshCw, TriangleAlert } from 'lucide-react';
import { DIFFICULTY_META, type Difficulty } from '../game/types';
import { Modal } from './Modal';

interface ConfirmModalProps {
  current: Difficulty;
  target: Difficulty | 'new';
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmModal({ current, target, onCancel, onConfirm }: ConfirmModalProps) {
  const nextDifficulty = target === 'new' ? current : target;
  const label = DIFFICULTY_META[nextDifficulty].label;
  const changed = target !== 'new' && target !== current;

  return (
    <Modal labelledBy="confirm-title" onClose={onCancel} className="modal-card--confirm">
      <div className="confirm-icon" aria-hidden="true">
        <TriangleAlert size={26} />
      </div>
      <h2 id="confirm-title">새 퍼즐을 시작할까요?</h2>
      <p className="confirm-text">
        {changed ? (
          <>
            난이도를 <strong>{label}</strong>(으)로 바꾸고{' '}
          </>
        ) : (
          <>
            <strong>{label}</strong> 난이도로{' '}
          </>
        )}
        새 퍼즐을 시작해요. 지금 퍼즐의 진행 상황과 기록은 사라져요.
      </p>
      <div className="modal-actions">
        <button type="button" className="button button--ghost" onClick={onCancel} data-autofocus>
          계속하기
        </button>
        <button type="button" className="button button--primary" onClick={onConfirm}>
          <RefreshCw size={16} />
          새로 시작
        </button>
      </div>
    </Modal>
  );
}
