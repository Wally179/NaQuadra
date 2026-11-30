// ============================================================
// Na Quadra — Scoreboard Section (Async Server Component)
// Fetches upcoming games in a single date-range request using
// NBA schedule timezone (America/New_York) to avoid UTC skips.
// ============================================================

import { ScoreboardBar } from '@/components/features/scoreboard/ScoreboardBar/ScoreboardBar';
import { fetchScoreboard, type ScoreboardGame } from '@/lib/api';
import type { NormalizedGame } from '@naquadra/types';
import type { ChampionInfo } from '@/components/features/scoreboard/ChampionCard/ChampionCard';

const CURRENT_CHAMPION: ChampionInfo = {
  teamId: 'nyk',
  season: '2025-26',
  seriesResult: '4-1 vs Spurs',
  mvp: 'Jalen Brunson',
};

function getNbaTodayYmd(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}${m}${d}`;
}

function addDaysYmd(ymd: string, delta: number): string {
  const y = parseInt(ymd.slice(0, 4), 10);
  const m = parseInt(ymd.slice(4, 6), 10) - 1;
  const d = parseInt(ymd.slice(6, 8), 10);
  const dt = new Date(Date.UTC(y, m, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + delta);
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}${nm}${nd}`;
}

function mapToNormalizedGame(game: ScoreboardGame): NormalizedGame {
  return {
    externalId: game.externalId,
    date: game.date,
    startTime: game.startTime,
    status: game.status as NormalizedGame['status'],
    homeTeamId: game.homeTeamId,
    awayTeamId: game.awayTeamId,
    homeScore: game.homeScore,
    awayScore: game.awayScore,
    homeRecord: game.homeRecord,
    awayRecord: game.awayRecord,
    quarter: game.quarter,
    clock: game.clock,
    conference: '',
    phase: game.seriesInfo ? 'playoffs' : 'regular',
    seriesInfo: game.seriesInfo,
    venue: game.venue,
    broadcast: game.broadcast,
    lastUpdated: new Date().toISOString(),
  };
}

export async function ScoreboardSection() {
  let games: NormalizedGame[] = [];
  let isOffseason = false;

  try {
    const todayYmd = getNbaTodayYmd();
    const fetchDay = (ymd: string) =>
      fetchScoreboard(ymd).catch(() => [] as ScoreboardGame[]);

    // One parallel batch for the next 7 days (replaces up to 45 requests)
    const upcomingDays = await Promise.all(
      Array.from({ length: 7 }, (_, i) => fetchDay(addDaysYmd(todayYmd, i))),
    );
    const upcoming = upcomingDays.flat();

    if (upcoming.length > 0) {
      games = upcoming.map(mapToNormalizedGame).slice(0, 6);
    } else {
      // Offseason fallback: one parallel batch looking back 21 days
      isOffseason = true;
      const pastDays = await Promise.all(
        Array.from({ length: 21 }, (_, i) => fetchDay(addDaysYmd(todayYmd, -(i + 1)))),
      );
      const past = pastDays.flat();
      if (past.length > 0) {
        const mapped = past.map(mapToNormalizedGame);
        mapped.sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
        games = [mapped[0]];
      }
    }
  } catch {
    // Games remain empty on unexpected error
  }

  return (
    <section>
      <ScoreboardBar
        games={games}
        isOffseason={isOffseason}
        champion={isOffseason ? CURRENT_CHAMPION : undefined}
      />
    </section>
  );
}
