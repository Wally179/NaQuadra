// ============================================================
// Na Quadra — Shared Types: Game Insight (AI-ready)
// ============================================================
// These types prepare the architecture for a future AI layer
// that will generate narratives, curiosities and analysis.
// ============================================================

import type {
  GameSummary,
  GameTeamStatsComparison,
  GamePlayerStatsGroup,
  GamePlayByPlayEvent,
  HeadToHeadGame,
  PlayerSeasonPreview,
  RecentGameResult,
} from './game';

/**
 * Complete context payload for an AI to generate
 * insights, curiosities and game analysis.
 */
export interface GameInsightContext {
  gameId: string;
  gameDate: string;
  phase: 'pre-game' | 'live' | 'post-game';

  gameSummary: GameSummary;

  teamsHistory: {
    home: TeamHistoryContext;
    away: TeamHistoryContext;
  };

  lastMatchups: HeadToHeadGame[];

  keyPlayers: {
    home: PlayerSeasonPreview[];
    away: PlayerSeasonPreview[];
  };

  periodStats: PeriodInsight[] | null;
  fullBoxScore: GamePlayerStatsGroup | null;
  fullTeamStats: GameTeamStatsComparison | null;
  fullPlayByPlay: GamePlayByPlayEvent[] | null;

  keyMoments: KeyMoment[] | null;
}

/** Historical context for a team */
export interface TeamHistoryContext {
  teamId: string;
  teamName: string;
  record: string;
  homeRecord: string | null;
  awayRecord: string | null;
  streak: string | null;
  last10: string | null;
  recentForm: RecentGameResult[];
  conferenceRank: number | null;
}

/** Per-period insight for AI analysis */
export interface PeriodInsight {
  period: number;
  label: string;
  homeScore: number;
  awayScore: number;
  scoringRuns: string[];
  topScorer: { name: string; points: number } | null;
  turnovers: { home: number; away: number };
}

/** Algorithmically-detected key moment */
export interface KeyMoment {
  period: number;
  clock: string;
  type: 'lead-change' | 'scoring-run' | 'momentum-shift' | 'clutch-play';
  description: string;
  homeScore: number;
  awayScore: number;
}

// ── Pre-game AI Prediction & Injury Report ──

export type PredictionConfidence = 'low' | 'medium' | 'high';

export interface PlayerInjuryReport {
  playerId: string;
  playerName: string;
  position: string;
  headshot: string | null;
  status: string;
  statusLabel: string;
  severity: 'out' | 'doubtful' | 'questionable' | 'probable' | 'day-to-day';
  reason: string | null;
  returnDate: string | null;
}

export interface BettingMarketSignals {
  provider: string | null;
  spreadDisplay: string | null;
  spread: number | null;
  overUnder: number | null;
  homeMoneyLine: number | null;
  awayMoneyLine: number | null;
  homeImpliedProbability: number | null;
  awayImpliedProbability: number | null;
  espnBpiHomeWinPct: number | null;
  espnBpiAwayWinPct: number | null;
}

export interface PreGameKeyFactor {
  title: string;
  detail: string;
  advantage: 'home' | 'away' | 'neutral';
}

export interface PreGamePredictionAnalysis {
  gameId: string;
  generatedAt: string;
  expiresAt: string;
  source: 'groq-ai' | 'statistical-fallback';
  model: string;
  winProbability: {
    home: number;
    away: number;
  };
  favoredTeamId: string;
  favoredTeamAbbr: string;
  confidence: PredictionConfidence;
  confidenceLabel: string;
  projectedPaceOrTotal: string | null;
  headline: string;
  tacticalSummary: string;
  keyFactors: PreGameKeyFactor[];
  injuryImpactSummary: string;
  injuries: {
    home: PlayerInjuryReport[];
    away: PlayerInjuryReport[];
  };
  marketSignals: BettingMarketSignals | null;
}
