'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { fetchGamesList } from '@/lib/api';
import { GameListItem } from '@/components/features/games/GameListItem/GameListItem';
import { GameListItemSkeleton } from '@/components/features/games/GameListItem/GameListItemSkeleton';
import {
  GameDatePicker,
  getToday,
  formatDisplayDate,
} from '@/components/features/games/GameDatePicker/GameDatePicker';
import {
  GameStatusFilter,
  type GameStatusFilterValue,
} from '@/components/features/games/GameStatusFilter/GameStatusFilter';
import type { GameSummary } from '@naquadra/types';
import { CalendarOff } from 'lucide-react';
import styles from './page.module.css';

export default function GamesPage() {
  const [date, setDate] = useState(getToday);
  const [allGames, setAllGames] = useState<GameSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<GameStatusFilterValue>('all');
  const [loading, setLoading] = useState(true);
  const requestIdRef = useRef(0);

  const loadGames = useCallback(async (dateStr: string, silent = false) => {
    const reqId = ++requestIdRef.current;
    if (!silent) setLoading(true);
    try {
      const games = await fetchGamesList(dateStr);
      if (reqId !== requestIdRef.current) return; // Ignore stale response
      const sorted = [...games].sort((a, b) => {
        const order = { live: 0, scheduled: 1, final: 2 };
        const diff = order[a.status] - order[b.status];
        if (diff !== 0) return diff;
        return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
      });
      setAllGames(sorted);
    } catch {
      if (reqId !== requestIdRef.current) return;
      if (!silent) setAllGames([]);
    } finally {
      if (reqId === requestIdRef.current && !silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    setStatusFilter('all');
    loadGames(date, false);
  }, [date, loadGames]);

  const hasLive = useMemo(() => allGames.some((g) => g.status === 'live'), [allGames]);

  // Silent polling every 30s only while at least one game is live (no skeleton flicker)
  useEffect(() => {
    if (!hasLive) return;

    const interval = setInterval(() => {
      loadGames(date, true);
    }, 30_000);

    return () => clearInterval(interval);
  }, [hasLive, date, loadGames]);

  const filteredGames = useMemo(() => {
    if (statusFilter === 'all') return allGames;
    return allGames.filter((g) => g.status === statusFilter);
  }, [allGames, statusFilter]);

  const dateLabel = formatDisplayDate(date);

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {/* Header */}
        <div className={styles.header}>
          <h1 className={styles.pageTitle}>Jogos da NBA</h1>
          <p className={styles.subtitle}>Acompanhe todos os jogos em tempo real</p>
        </div>

        {/* Controls */}
        <div className={styles.controls}>
          <GameDatePicker currentDate={date} onDateChange={setDate} />
          {allGames.length > 0 && (
            <GameStatusFilter
              games={allGames}
              active={statusFilter}
              onChange={setStatusFilter}
            />
          )}
        </div>

        {/* Games List */}
        {loading ? (
          <div className={styles.gamesList}>
            {[1, 2, 3].map((i) => (
              <GameListItemSkeleton key={i} />
            ))}
          </div>
        ) : filteredGames.length === 0 ? (
          <div className={styles.emptyState}>
            <CalendarOff size={48} className={styles.emptyIcon} />
            <p className={styles.emptyText}>
              {allGames.length === 0
                ? `Sem jogos para ${dateLabel.toLowerCase()}. Confira outro dia!`
                : 'Nenhum jogo encontrado com este filtro.'}
            </p>
          </div>
        ) : (
          <div className={styles.gamesList}>
            {filteredGames.map((game) => (
              <GameListItem key={game.id} game={game} />
            ))}
          </div>
        )}

        {/* Live indicator */}
        {hasLive && (
          <div className={styles.liveNotice}>
            <span className={styles.liveNoticeDot} />
            Atualizando automaticamente
          </div>
        )}
      </div>
    </div>
  );
}
