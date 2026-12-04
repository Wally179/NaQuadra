// ============================================================
// Na Quadra — API Client
// Central API client for fetching data from the backend.
// Uses Next.js proxy routes on the client (avoiding CORS) and
// falls back to live ESPN public APIs on the server when the
// Render backend is sleeping or unavailable.
// ============================================================

import type {
  GameSummary,
  GameDetail,
  GamePlayerStatsGroup,
  GamePlayByPlayEvent,
  GameTeamStatsComparison,
  PreGamePredictionAnalysis,
} from '@naquadra/types';
import {
  espnFetchScoreboard,
  espnFetchGamesList,
  espnFetchGameDetail,
  espnFetchGamePlays,
  espnFetchStandings,
  espnFetchTeamRoster,
  espnFetchPlayerDetail,
  espnSearchPlayers,
  espnFetchNews,
  espnFetchNewsArticle,
} from './espn-fallback';

const API_BASE =
  process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const API_TIMEOUT_MS = 5000;

export interface Article {
  id: string;
  slug: string;
  title: string;
  subtitle?: string;
  summary?: string;
  content: string;
  coverImage: string | null;
  author: { id: string; name: string; avatar?: string };
  category: 'news' | 'analysis' | 'feature' | 'explainer' | 'highlight';
  tags: string[];
  relatedTeams: string[];
  relatedPlayers: string[];
  source: 'editorial' | 'espn-ingested';
  sourceUrl?: string;
  status: 'published' | 'draft' | 'archived';
  publishedAt: string;
  readTimeMinutes: number;
  link?: string;
  glossaryTerms?: string[];
}

interface FetchOptions {
  revalidate?: number | false;
  tags?: string[];
  timeoutMs?: number;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit & { next?: { revalidate?: number | false; tags?: string[] } },
  timeoutMs = API_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function apiFetch<T>(path: string, opts: FetchOptions = {}): Promise<T> {
  const url = `${API_BASE}${path}`;

  const res = await fetchWithTimeout(
    url,
    {
      next: {
        revalidate: opts.revalidate ?? 60,
        tags: opts.tags,
      },
      headers: {
        Accept: 'application/json',
      },
    },
    opts.timeoutMs ?? API_TIMEOUT_MS,
  );

  if (!res.ok) {
    throw new Error(`API error ${res.status}: ${url}`);
  }

  return res.json() as Promise<T>;
}

// ── Response wrappers ──
interface ApiListResponse<T> {
  data: T[];
  meta?: { total: number };
}

// ── Games / Scoreboard ──
export interface ScoreboardGame {
  externalId: string;
  date: string;
  startTime: string;
  status: string;
  homeTeamId: string;
  homeTeamName: string;
  homeTeamAbbr: string;
  homeTeamLogo: string;
  homeScore: number | null;
  homeRecord: string;
  awayTeamId: string;
  awayTeamName: string;
  awayTeamAbbr: string;
  awayTeamLogo: string;
  awayScore: number | null;
  awayRecord: string;
  quarter: string | null;
  clock: string | null;
  venue: string;
  broadcast: string | null;
  seriesInfo: string | null;
}

export async function fetchScoreboard(date?: string): Promise<ScoreboardGame[]> {
  try {
    const query = date ? `?format=flat&date=${encodeURIComponent(date)}` : '?format=flat';
    const res = await apiFetch<ApiListResponse<ScoreboardGame>>(
      `/api/v1/games/scoreboard${query}`,
      {
        revalidate: 30,
        tags: ['scoreboard'],
      },
    );
    return res.data;
  } catch (error) {
    console.warn('[API] Scoreboard fetch failed, using ESPN fallback:', error);
    return espnFetchScoreboard(date);
  }
}

// ── Standings ──
export interface StandingsTeam {
  teamId: string;
  teamName: string;
  teamAbbr: string;
  teamLogo: string;
  conference: 'east' | 'west';
  wins: number;
  losses: number;
  pct: number;
  gamesBehind: string;
  streak: string;
  last10?: string;
  homeRecord?: string;
  awayRecord?: string;
  seed: number;
}

export async function fetchStandings(conference?: 'east' | 'west'): Promise<StandingsTeam[]> {
  const isClient = typeof window !== 'undefined';
  const query = conference ? `?conference=${conference}` : '';

  if (isClient) {
    try {
      const res = await fetch(`/api/standings${query}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const json = await res.json();
      return json.data ?? [];
    } catch {
      return [];
    }
  }

  try {
    const res = await apiFetch<ApiListResponse<StandingsTeam>>(`/api/v1/standings${query}`, {
      revalidate: 300,
      tags: ['standings'],
    });
    if (res.data && res.data.length > 0) return res.data;
  } catch (error) {
    console.warn('[API] Standings fetch failed, using ESPN fallback:', error);
  }

  return espnFetchStandings(conference);
}

// ── Players (Roster) ──
export interface RosterPlayer {
  externalId: string;
  name: string;
  jersey: string;
  position: string;
  headshot: string;
  height: string;
  weight: string;
  age: number;
  country: string;
}

export async function fetchTeamRoster(teamId: string): Promise<RosterPlayer[]> {
  try {
    const res = await apiFetch<{ data: RosterPlayer[] }>(`/api/v1/players/team/${teamId}`, {
      revalidate: 3600,
      tags: ['roster', `roster-${teamId}`],
    });
    if (res.data && res.data.length > 0) return res.data;
  } catch (error) {
    console.warn(`[API] Roster fetch failed for team ${teamId}, using ESPN fallback:`, error);
  }
  return espnFetchTeamRoster(teamId);
}

// ── Player Details ──
export interface PlayerSeasonStats {
  season: string;
  gamesPlayed: number;
  mpg: number;
  ppg: number;
  rpg: number;
  apg: number;
  spg: number;
  bpg: number;
  fgPct: number;
  threePct: number;
  ftPct: number;
}

export interface PlayerDetail {
  externalId: string;
  name: string;
  jersey: string;
  position: string;
  headshot: string;
  height: string;
  weight: string;
  age: number;
  country: string;
  dateOfBirth?: string | null;
  birthPlace?: string | null;
  college?: string | null;
  draftInfo: string | null;
  experience: number | null;
  teamId: string;
  teamName: string;
  teamAbbr: string;
  teamLogo: string;
  seasonStats?: PlayerSeasonStats | null;
}

export async function fetchPlayerDetail(playerId: string, options?: FetchOptions) {
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch(`/api/players/${encodeURIComponent(playerId)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { data: PlayerDetail | null };
      return json?.data ?? null;
    } catch {
      return null;
    }
  }

  try {
    const res = await apiFetch<{ data: PlayerDetail }>(`/api/v1/players/${playerId}`, options);
    if (res?.data) return res.data;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!message.includes('API error 404')) {
      console.warn(`[API] Player detail failed for ${playerId}, using ESPN fallback:`, err);
    }
  }
  return espnFetchPlayerDetail(playerId);
}

export async function fetchNews(options?: FetchOptions): Promise<Article[]> {
  try {
    const res = await apiFetch<{ data: Article[] }>('/api/v1/news', options);
    if (res?.data && res.data.length > 0) return res.data;
  } catch (err) {
    console.warn('[API] News fetch failed, using ESPN fallback:', err);
  }
  return espnFetchNews();
}

export async function fetchNewsArticle(
  slug: string,
  options?: FetchOptions,
): Promise<Article | null> {
  try {
    const url = `${API_BASE}/api/v1/news/${slug}`;
    const res = await fetchWithTimeout(
      url,
      {
        next: {
          revalidate: options?.revalidate ?? 60,
          tags: options?.tags ?? [`news-${slug}`, 'news'],
        },
        headers: { Accept: 'application/json' },
      },
      options?.timeoutMs ?? API_TIMEOUT_MS,
    );
    if (res.ok) {
      const json = (await res.json()) as { data: Article | null };
      if (json?.data) return json.data;
    }
  } catch (err) {
    console.warn(`[API] News article fetch failed for ${slug}, using ESPN fallback:`, err);
  }
  return espnFetchNewsArticle(slug);
}

export async function fetchSearchPlayers(
  query: string,
  options?: FetchOptions,
): Promise<PlayerDetail[]> {
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch(`/api/players/search?q=${encodeURIComponent(query)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { data: PlayerDetail[] | PlayerDetail | null };
      if (Array.isArray(json?.data)) return json.data;
      return json?.data ? [json.data] : [];
    } catch {
      return [];
    }
  }

  try {
    const res = await apiFetch<{ data: PlayerDetail[] | PlayerDetail | null }>(
      `/api/v1/players/search?q=${encodeURIComponent(query)}`,
      options,
    );
    if (Array.isArray(res?.data) && res.data.length > 0) return res.data;
    if (res?.data && !Array.isArray(res.data)) return [res.data];
  } catch (error) {
    console.warn(`[API] Player search failed for ${query}, using ESPN fallback:`, error);
  }
  return espnSearchPlayers(query);
}

export async function fetchSearchPlayer(
  query: string,
  options?: FetchOptions,
): Promise<PlayerDetail | null> {
  const results = await fetchSearchPlayers(query, options);
  return results[0] ?? null;
}

// ── Games ──
export async function fetchGamesList(date?: string): Promise<GameSummary[]> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';

  if (typeof window !== 'undefined') {
    try {
      const res = await fetch(`/api/games/scoreboard${query}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { data?: GameSummary[] };
      return json?.data ?? [];
    } catch {
      return [];
    }
  }

  try {
    const res = await apiFetch<{ data: GameSummary[] }>(`/api/v1/games/scoreboard${query}`, {
      revalidate: 0,
      tags: ['games-scoreboard'],
    });
    if (res?.data) return res.data;
  } catch (error) {
    console.warn('[API] Games list fetch failed, using ESPN fallback:', error);
  }
  return espnFetchGamesList(date);
}

export async function fetchGameDetail(gameId: string): Promise<GameDetail | null> {
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { data?: GameDetail | null };
      return json?.data ?? null;
    } catch {
      return null;
    }
  }

  try {
    const res = await apiFetch<{ data: GameDetail }>(`/api/v1/games/${gameId}`, {
      revalidate: 15,
      tags: ['game-detail', `game-${gameId}`],
    });
    if (res?.data) return res.data;
  } catch (error) {
    console.warn(`[API] Game detail fetch failed for ${gameId}, using ESPN fallback:`, error);
  }
  return espnFetchGameDetail(gameId);
}

export async function fetchGameBoxScore(gameId: string): Promise<GamePlayerStatsGroup | null> {
  try {
    const res = await apiFetch<{ data: GamePlayerStatsGroup }>(
      `/api/v1/games/${gameId}/boxscore`,
      {
        revalidate: 15,
        tags: ['game-boxscore', `game-${gameId}`],
      },
    );
    return res?.data ?? null;
  } catch (error) {
    console.warn(`[API] Box score fetch failed for ${gameId}:`, error);
    return null;
  }
}

export async function fetchGamePlays(
  gameId: string,
  limit = 50,
): Promise<GamePlayByPlayEvent[]> {
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}/plays?limit=${limit}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { data?: GamePlayByPlayEvent[] };
      return json?.data ?? [];
    } catch {
      return [];
    }
  }

  try {
    const res = await apiFetch<{ data: GamePlayByPlayEvent[] }>(
      `/api/v1/games/${gameId}/plays?limit=${limit}`,
      { revalidate: 15, tags: ['game-plays', `game-${gameId}`] },
    );
    if (res?.data) return res.data;
  } catch (error) {
    console.warn(`[API] Plays fetch failed for ${gameId}, using ESPN fallback:`, error);
  }
  return espnFetchGamePlays(gameId, limit);
}

export async function fetchGameTeamStats(
  gameId: string,
): Promise<GameTeamStatsComparison | null> {
  try {
    const res = await apiFetch<{ data: GameTeamStatsComparison }>(
      `/api/v1/games/${gameId}/team-stats`,
      {
        revalidate: 15,
        tags: ['game-teamstats', `game-${gameId}`],
      },
    );
    return res?.data ?? null;
  } catch (error) {
    console.warn(`[API] Team stats fetch failed for ${gameId}:`, error);
    return null;
  }
}

export async function fetchGameAnalysis(
  gameId: string,
): Promise<PreGamePredictionAnalysis | null> {
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(gameId)}/analysis`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { data?: PreGamePredictionAnalysis | null };
      return json?.data ?? null;
    } catch {
      return null;
    }
  }

  try {
    const res = await apiFetch<{ data: PreGamePredictionAnalysis | null }>(
      `/api/v1/games/${gameId}/analysis`,
      {
        revalidate: 300,
        timeoutMs: 18_000,
        tags: ['game-analysis', `game-${gameId}`],
      },
    );
    return res?.data ?? null;
  } catch (error) {
    console.warn(`[API] Pre-game analysis fetch failed for ${gameId}:`, error);
    return null;
  }
}

// ── Health Check ──
export async function checkApiHealth(): Promise<boolean> {
  try {
    await apiFetch('/api/v1/health', { revalidate: false });
    return true;
  } catch {
    return false;
  }
}
