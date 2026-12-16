import { Eraser, Hash, Lightbulb, Pencil, Redo2, Undo2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface ControlPanelProps {
  notesMode: boolean;
  disabled: boolean;
  remaining: number[];
  canUndo: boolean;
  canRedo: boolean;
  canErase: boolean;
  canHint: boolean;
  onInputDigit: (digit: number) => void;
  onToggleNotes: () => void;
  onErase: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onHint: () => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

interface ActionProps {
  label: string;
  title: string;
  icon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  pressed?: boolean;
  className?: string;
}

function ActionButton({
  label,
  title,
  icon: Icon,
  onClick,
  disabled = false,
  active = false,
  pressed,
  className = '',
}: ActionProps) {
  return (
    <button
      type="button"
      className={`action${active ? ' action--active' : ''}${className ? ` ${className}` : ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      title={title}
    >
      <Icon size={19} strokeWidth={2.1} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

export function ControlPanel({
  notesMode,
  disabled,
  remaining,
  canUndo,
  canRedo,
  canErase,
  canHint,
  onInputDigit,
  onToggleNotes,
  onErase,
  onUndo,
  onRedo,
  onHint,
}: ControlPanelProps) {
  return (
    <aside className="control-panel glass" aria-label="숫자와 도구">
      <div className={`mode-banner${notesMode ? ' mode-banner--notes' : ''}`} aria-live="polite">
        <span className="mode-banner__icon" aria-hidden="true">
          {notesMode ? <Pencil size={15} /> : <Hash size={16} />}
        </span>
        <div className="mode-banner__text">
          <strong>{notesMode ? '연필 모드' : '숫자 모드'}</strong>
          <span>{notesMode ? '후보 숫자를 메모해요' : '칸에 숫자를 채워요'}</span>
        </div>
      </div>

      <div className={`numpad${notesMode ? ' numpad--notes' : ''}`} role="group" aria-label="숫자 입력">
        {DIGITS.map((digit) => {
          const left = remaining[digit] ?? 0;
          const exhausted = left === 0;
          return (
            <button
              key={digit}
              type="button"
              className="numpad__key"
              onClick={() => onInputDigit(digit)}
              disabled={disabled || exhausted}
              aria-label={`${digit} ${notesMode ? '메모' : '입력'}${exhausted ? ', 모두 사용함' : `, ${left}개 남음`}`}
            >
              <span className="numpad__digit">{digit}</span>
              <span className="numpad__left" aria-hidden="true">
                {left}
              </span>
            </button>
          );
        })}
      </div>

      <div className="actions" role="group" aria-label="도구">
        <ActionButton
          label="되돌리기"
          title="되돌리기 (Ctrl+Z)"
          icon={Undo2}
          onClick={onUndo}
          disabled={!canUndo}
        />
        <ActionButton
          label="다시하기"
          title="다시 실행 (Ctrl+Shift+Z)"
          icon={Redo2}
          onClick={onRedo}
          disabled={!canRedo}
        />
        <ActionButton
          label="지우개"
          title="지우기 (Backspace)"
          icon={Eraser}
          onClick={onErase}
          disabled={!canErase}
        />
        <ActionButton
          label="연필"
          title="연필 모드 (N)"
          icon={Pencil}
          onClick={onToggleNotes}
          disabled={disabled}
          active={notesMode}
          pressed={notesMode}
        />
        <ActionButton
          label="힌트"
          title="힌트 (H)"
          icon={Lightbulb}
          onClick={onHint}
          disabled={!canHint}
          className="action--hint"
        />
      </div>
    </aside>
  );
}
