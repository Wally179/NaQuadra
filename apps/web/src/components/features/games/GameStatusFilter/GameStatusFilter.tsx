'use client';

import type { GameSummary, GameStatus } from '@naquadra/types';
import styles from './GameStatusFilter.module.css';

export type GameStatusFilterValue = GameStatus | 'all';

interface GameStatusFilterProps {
  games: GameSummary[];
  active: GameStatusFilterValue;
  onChange: (value: GameStatusFilterValue) => void;
}

const STATUS_OPTIONS: { value: GameStatusFilterValue; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'live', label: '🔴 Ao Vivo' },
  { value: 'scheduled', label: 'Agendados' },
  { value: 'final', label: 'Finais' },
];

export function GameStatusFilter({ games, active, onChange }: GameStatusFilterProps) {
  const liveCount = games.filter((g) => g.status === 'live').length;

  return (
    <div className={styles.filterBar} role="group" aria-label="Filtrar jogos por status">
      {STATUS_OPTIONS.map((opt) => (
        <button
          key={opt.value}
          className={`${styles.filterBtn} ${active === opt.value ? styles.filterBtnActive : ''}`}
          onClick={() => onChange(opt.value)}
          aria-pressed={active === opt.value}
          type="button"
        >
          {opt.label}
          {opt.value === 'live' && liveCount > 0 && (
            <span className={styles.liveBadge}>{liveCount}</span>
          )}
        </button>
      ))}
    </div>
  );
}
