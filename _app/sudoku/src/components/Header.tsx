import { CircleHelp, Flame, Gauge, Grid3X3, Leaf, Volume2, VolumeX } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { DIFFICULTIES, DIFFICULTY_META, type Difficulty } from '../game/types';

interface HeaderProps {
  difficulty: Difficulty;
  disabled: boolean;
  soundOn: boolean;
  onSelectDifficulty: (difficulty: Difficulty) => void;
  onToggleSound: () => void;
  onOpenHelp: () => void;
}

const DIFFICULTY_ICONS: Record<Difficulty, LucideIcon> = {
  easy: Leaf,
  medium: Gauge,
  hard: Flame,
};

export function Header({
  difficulty,
  disabled,
  soundOn,
  onSelectDifficulty,
  onToggleSound,
  onOpenHelp,
}: HeaderProps) {
  return (
    <header className="topbar">
      <div className="brand" aria-label="Neon Sudoku">
        <span className="brand__mark" aria-hidden="true">
          <Grid3X3 size={20} strokeWidth={2.5} />
        </span>
        <span className="brand__name" aria-hidden="true">
          <span className="brand__neon">NEON</span>
          <span className="brand__sudoku">SUDOKU</span>
        </span>
      </div>

      <nav className="difficulty" aria-label="난이도 선택">
        {DIFFICULTIES.map((key) => {
          const meta = DIFFICULTY_META[key];
          const Icon = DIFFICULTY_ICONS[key];
          const active = key === difficulty;
          return (
            <button
              key={key}
              type="button"
              className={`difficulty__btn${active ? ' difficulty__btn--active' : ''}`}
              aria-pressed={active}
              aria-label={`${meta.label} ${meta.koLabel} 난이도`}
              title={`${meta.label} · ${meta.blurb}`}
              disabled={disabled}
              onClick={() => onSelectDifficulty(key)}
            >
              <span className="difficulty__icon" aria-hidden="true">
                <Icon size={15} strokeWidth={2.3} />
              </span>
              <span>{meta.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="topbar__actions">
        <button
          type="button"
          className={`icon-button${soundOn ? ' icon-button--on' : ''}`}
          onClick={onToggleSound}
          aria-label={soundOn ? '사운드 끄기' : '사운드 켜기'}
          aria-pressed={soundOn}
          title={soundOn ? '사운드 끄기' : '사운드 켜기'}
        >
          {soundOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={onOpenHelp}
          aria-label="도움말"
          title="도움말"
        >
          <CircleHelp size={19} />
        </button>
      </div>
    </header>
  );
}
