import { Eraser, Hash, Lightbulb, Pencil, Redo2, Undo2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Tool } from '../game/reducer';

interface ControlPanelProps {
  selectedDigit: number | null;
  tool: Tool;
  disabled: boolean;
  remaining: number[];
  canUndo: boolean;
  canRedo: boolean;
  canHint: boolean;
  onSelectDigit: (digit: number) => void;
  onToggleNotes: () => void;
  onToggleEraser: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onHint: () => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const TOOL_COPY: Record<Tool, { title: string; text: string; icon: LucideIcon }> = {
  number: { title: '숫자 모드', text: '숫자를 고르고 칸을 눌러 입력해요', icon: Hash },
  notes: { title: '연필 모드', text: '숫자를 고르고 칸에 후보를 메모해요', icon: Pencil },
  erase: { title: '지우개 모드', text: '칸을 눌러 숫자와 메모를 지워요', icon: Eraser },
};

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
  selectedDigit,
  tool,
  disabled,
  remaining,
  canUndo,
  canRedo,
  canHint,
  onSelectDigit,
  onToggleNotes,
  onToggleEraser,
  onUndo,
  onRedo,
  onHint,
}: ControlPanelProps) {
  const copy = TOOL_COPY[tool];
  const ToolIcon = copy.icon;

  return (
    <aside className="control-panel glass" aria-label="숫자와 도구">
      <div
        className={`mode-banner${tool === 'notes' ? ' mode-banner--notes' : ''}${
          tool === 'erase' ? ' mode-banner--erase' : ''
        }`}
        aria-live="polite"
      >
        <span className="mode-banner__icon" aria-hidden="true">
          <ToolIcon size={15} />
        </span>
        <div className="mode-banner__text">
          <strong>{copy.title}</strong>
          <span>
            {selectedDigit !== null && tool !== 'erase' ? `${selectedDigit} 선택 · ` : ''}
            {copy.text}
          </span>
        </div>
      </div>

      <div className={`numpad${tool === 'notes' ? ' numpad--notes' : ''}`} role="group" aria-label="숫자 선택">
        {DIGITS.map((digit) => {
          const left = remaining[digit] ?? 0;
          const exhausted = left === 0;
          const locked = exhausted && tool !== 'notes';
          const selected = selectedDigit === digit;
          return (
            <button
              key={digit}
              type="button"
              className={`numpad__key${selected ? ' numpad__key--selected' : ''}${
                locked ? ' numpad__key--exhausted' : ''
              }`}
              onClick={() => onSelectDigit(digit)}
              disabled={disabled || locked}
              aria-pressed={selected}
              title={locked ? '9개를 모두 채운 숫자예요' : undefined}
              aria-label={`${digit} 숫자 선택${selected ? ', 선택됨' : ''}${
                exhausted ? ', 모두 사용함' : `, ${left}개 남음`
              }`}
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
          title="지우개 모드 (E)"
          icon={Eraser}
          onClick={onToggleEraser}
          disabled={disabled}
          active={tool === 'erase'}
          pressed={tool === 'erase'}
        />
        <ActionButton
          label="연필"
          title="연필 모드 (N)"
          icon={Pencil}
          onClick={onToggleNotes}
          disabled={disabled}
          active={tool === 'notes'}
          pressed={tool === 'notes'}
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
