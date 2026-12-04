// ============================================================
// Na Quadra — ESPN Service
// Real integration with ESPN public APIs
// ============================================================
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { espnIdToSlug, espnAbbrToSlug, getAllMappings } from './team-mapping';
import type {
  BettingMarketSignals,
  HeadToHeadGame,
  PlayerInjuryReport,
  RecentGameResult,
} from '@naquadra/types';

// ── Response types (ESPN API is untyped, we define what we need) ──
interface EspnScoreboardResponse {
  events: EspnEvent[];
  leagues: Array<{ season: { year: number; type: number } }>;
}

interface EspnEvent {
  id: string;
  date: string;
  name: string;
  status: {
    type: { name: string; state: string; completed: boolean };
    period: number;
    displayClock: string;
  };
  competitions: Array<{
    venue: { fullName: string };
    broadcasts: Array<{ names: string[] }>;
    competitors: Array<{
      id: string;
      homeAway: 'home' | 'away';
      score: string;
      records: Array<{ summary: string }>;
      team: {
        id: string;
        abbreviation: string;
        displayName: string;
        logo: string;
        color: string;
        alternateColor: string;
      };
    }>;
    series?: { summary: string };
  }>;
}

interface EspnStandingsResponse {
  children: Array<{
    name: string;
    standings: {
      entries: Array<{
        team: { id: string; abbreviation: string; displayName: string; logos: Array<{ href: string }> };
        stats: Array<{ name: string; displayValue: string; value: number }>;
      }>;
    };
  }>;
}

interface EspnRosterResponse {
  athletes: Array<{
    id: string;
    fullName: string;
    jersey: string;
    position: { abbreviation: string };
    headshot?: { href: string };
    displayHeight: string;
    displayWeight: string;
    age: number;
    birthPlace?: { country: string };
  }>;
}

// ── Normalized types (what we return) ──
export interface NormalizedScore {
  externalId: string;
  date: string;
  startTime: string;
  status: 'scheduled' | 'live' | 'final';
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
  venue: string | null;
  broadcast: string | null;
  seriesInfo: string | null;
}

export interface NormalizedPlayer {
  externalId: string;
  name: string;
  jersey: string;
  position: string;
  headshot: string | null;
  height: string;
  weight: string;
  age: number;
  country: string;
}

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

export interface EnrichedPlayerDetail extends NormalizedPlayer {
  teamId: string;
  teamName: string;
  teamAbbr: string;
  teamLogo: string;
  draftInfo: string | null;
  experience: number | null;
  seasonStats?: PlayerSeasonStats | null;
}

export interface NormalizedStandingsEntry {
  teamId: string;
  teamName: string;
  teamAbbr: string;
  teamLogo: string;
  conference: string;
  wins: number;
  losses: number;
  pct: number;
  gamesBehind: string;
  streak: string;
  last10: string;
  homeRecord: string;
  awayRecord: string;
  seed: number;
}

export interface EspnPreGameSignals {
  marketSignals: BettingMarketSignals | null;
  injuries: {
    home: PlayerInjuryReport[];
    away: PlayerInjuryReport[];
  };
  recentForm: {
    home: RecentGameResult[];
    away: RecentGameResult[];
  };
  seasonSeries: HeadToHeadGame[];
  teamLeaders: {
    home: string[];
    away: string[];
  };
}

// ── Metric conversion helpers (imperial → metric for BR audience) ──
function feetInchesToMetric(ft: string): string {
  if (!ft || ft === '-') return ft;
  const match = ft.match(/(\d+)'\s*(\d+)"?/);
  if (!match) return ft;
  const meters = parseInt(match[1]) * 0.3048 + parseInt(match[2]) * 0.0254;
  return meters.toFixed(2).replace('.', ',') + ' m';
}

function lbsToKg(lbs: string): string {
  if (!lbs || lbs === '-') return lbs;
  const num = parseFloat(lbs.replace(/[^\d.]/g, ''));
  if (isNaN(num)) return lbs;
  return Math.round(num * 0.453592) + ' kg';
}

function translateCountry(country: string): string {
  const map: Record<string, string> = {
    'USA': 'EUA', 'United States': 'EUA',
    'Canada': 'Canadá', 'France': 'França',
    'Germany': 'Alemanha', 'Spain': 'Espanha',
    'Australia': 'Austrália', 'Serbia': 'Sérvia',
    'Greece': 'Grécia', 'Slovenia': 'Eslovênia',
    'Cameroon': 'Camarões', 'Nigeria': 'Nigéria',
    'Japan': 'Japão', 'South Sudan': 'Sudão do Sul',
    'Dominican Republic': 'República Dominicana',
    'Bahamas': 'Bahamas', 'Jamaica': 'Jamaica',
    'Brazil': 'Brasil',
  };
  return map[country] || country;
}

function formatPeriodLabel(period?: number): string | null {
  if (!period || period <= 0) return null;
  if (period <= 4) return `Q${period}`;
  return period === 5 ? 'OT' : `OT${period - 4}`;
}

function americanOddsToRawProb(moneyLine: number): number | null {
  if (!Number.isFinite(moneyLine) || moneyLine === 0) return null;
  if (moneyLine < 0) {
    return (-moneyLine) / (-moneyLine + 100);
  }
  return 100 / (moneyLine + 100);
}

function mapInjuryStatus(rawStatus: string): {
  label: string;
  severity: PlayerInjuryReport['severity'];
} {
  const s = (rawStatus || '').toLowerCase();
  if (s.includes('out') || s.includes('ofs')) {
    return { label: 'Fora', severity: 'out' };
  }
  if (s.includes('doubtful')) {
    return { label: 'Dúvida', severity: 'doubtful' };
  }
  if (s.includes('questionable')) {
    return { label: 'Questionável', severity: 'questionable' };
  }
  if (s.includes('probable')) {
    return { label: 'Provável', severity: 'probable' };
  }
  if (s.includes('day-to-day') || s.includes('day to day')) {
    return { label: 'Dia a dia', severity: 'day-to-day' };
  }
  return { label: rawStatus || 'Indefinido', severity: 'questionable' };
}

const INJURY_TERM_MAP: Record<string, string> = {
  knee: 'Joelho',
  ankle: 'Tornozelo',
  foot: 'Pé',
  toe: 'Dedo do pé',
  hamstring: 'Posterior da coxa',
  calf: 'Panturrilha',
  quadriceps: 'Quadríceps',
  quad: 'Quadríceps',
  groin: 'Virilha',
  hip: 'Quadril',
  back: 'Costas',
  'lower back': 'Lombar',
  shoulder: 'Ombro',
  elbow: 'Cotovelo',
  wrist: 'Punho',
  hand: 'Mão',
  finger: 'Dedo',
  thumb: 'Polegar',
  neck: 'Pescoço',
  head: 'Cabeça',
  concussion: 'Concussão',
  achilles: 'Tendão de Aquiles',
  shin: 'Canela',
  thigh: 'Coxa',
  rib: 'Costela',
  ribs: 'Costelas',
  chest: 'Tórax',
  abdomen: 'Abdômen',
  illness: 'Doença',
  rest: 'Descanso',
  personal: 'Motivos pessoais',
  soreness: 'Dores',
  sprain: 'Entorse',
  strain: 'Estiramento',
  fracture: 'Fratura',
  contusion: 'Contusão',
  inflammation: 'Inflamação',
  tendinitis: 'Tendinite',
  tendonitis: 'Tendinite',
  surgery: 'Cirurgia',
  management: 'Controle de carga',
  'load management': 'Controle de carga',
  'injury management': 'Controle de lesão',
  tear: 'Ruptura',
  torn: 'Ruptura',
  left: 'esq.',
  right: 'dir.',
};

function translateInjuryReason(details?: Record<string, unknown>, shortComment?: string): string | null {
  const translateToken = (value?: unknown): string | null => {
    if (typeof value !== 'string' || !value.trim()) return null;
    const normalized = value.trim();
    const mapped = INJURY_TERM_MAP[normalized.toLowerCase()];
    return mapped ?? normalized;
  };

  if (details) {
    const bodyPart = translateToken(details.type);
    const detail = translateToken(details.detail);
    const side = translateToken(details.side);

    if (bodyPart) {
      const partWithSide = side ? `${bodyPart} (${side})` : bodyPart;
      if (detail && detail.toLowerCase() !== bodyPart.toLowerCase()) {
        return `${partWithSide} · ${detail}`;
      }
      return partWithSide;
    }
    if (detail) return detail;
  }

  if (shortComment && shortComment.trim()) {
    return shortComment.trim().slice(0, 90);
  }
  return null;
}

const SEVERITY_ORDER: Record<PlayerInjuryReport['severity'], number> = {
  out: 0,
  doubtful: 1,
  questionable: 2,
  'day-to-day': 3,
  probable: 4,
};

@Injectable()
export class EspnService {
  private readonly logger = new Logger(EspnService.name);
  private readonly baseUrl: string;
  private static readonly FETCH_TIMEOUT = 10_000; // 10 seconds

  constructor(private readonly config: ConfigService) {
    this.baseUrl = config.get<string>('espn.baseUrl')!;
  }

  /** Fetch with timeout to prevent hanging requests */
  private async fetchWithTimeout(url: string, timeoutMs = EspnService.FETCH_TIMEOUT): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      return res;
    } finally {
      clearTimeout(timer);
    }
  }

  // ── Scoreboard (today's games) ──
  async getScoreboard(dateStr?: string): Promise<NormalizedScore[]> {
    const params = dateStr ? `?dates=${dateStr}` : '';
    const url = `${this.baseUrl}/scoreboard${params}`;

    try {
      const res = await this.fetchWithTimeout(url);
      if (!res.ok) throw new Error(`ESPN scoreboard responded ${res.status}`);
      const data = (await res.json()) as EspnScoreboardResponse;

      return data.events.map((event) => this.normalizeEvent(event));
    } catch (error) {
      this.logger.error('Failed to fetch ESPN scoreboard', (error as Error).message);
      return [];
    }
  }

  // ── Single Event from Summary (works for any game, any date) ──
  async getNormalizedEvent(eventId: string): Promise<NormalizedScore | null> {
    const summary = await this.getEventSummary(eventId);
    if (!summary) return null;
    return this.normalizeEventFromSummary(eventId, summary);
  }

  // ── Normalize an already-fetched ESPN Summary payload ──
  normalizeEventFromSummary(eventId: string, summary: Record<string, unknown>): NormalizedScore | null {

    try {
      const header = summary.header as any;
      if (!header?.competitions?.[0]) return null;

      const comp = header.competitions[0];
      const competitors = comp.competitors as any[];
      if (!competitors || competitors.length < 2) return null;

      const home = competitors.find((c: any) => c.homeAway === 'home') || competitors[0];
      const away = competitors.find((c: any) => c.homeAway === 'away') || competitors[1];

      const statusObj = comp.status;
      let status: 'scheduled' | 'live' | 'final' = 'scheduled';
      if (statusObj?.type?.state === 'in') status = 'live';
      else if (statusObj?.type?.completed) status = 'final';

      // Summary header uses team.logos[].href instead of team.logo
      const getTeamLogo = (team: any): string => {
        if (team.logo) return team.logo;
        if (team.logos?.[0]?.href) return team.logos[0].href;
        return `https://a.espncdn.com/i/teamlogos/nba/500/${(team.abbreviation || '').toLowerCase()}.png`;
      };

      // Score: summary uses displayScore or score as string
      const getScore = (competitor: any): number | null => {
        if (status === 'scheduled') return null;
        if (competitor.score != null) return parseInt(String(competitor.score), 10) || 0;
        if (competitor.displayScore) return parseInt(competitor.displayScore, 10) || 0;
        return null;
      };

        const compNotes = comp.notes?.[0]?.headline;
        const eventNotes = header.league?.notes?.[0]?.headline || header.notes?.[0]?.headline;
        const note = compNotes || eventNotes;
        const seriesSum = comp.series?.summary;
        const combinedSeries = note && seriesSum ? `${note} – ${seriesSum}` : seriesSum || note || null;

        return {
          // ... previous fields
          externalId: String(header.id || eventId),
          date: comp.date || header.gameDate || new Date().toISOString(),
          startTime: comp.date || header.gameDate || new Date().toISOString(),
          status,
          homeTeamId: espnIdToSlug(String(home.team?.id || home.id || '')),
          homeTeamName: home.team?.displayName || home.team?.name || '',
          homeTeamAbbr: home.team?.abbreviation || '',
          homeTeamLogo: getTeamLogo(home.team || {}),
          homeScore: getScore(home),
          homeRecord: (Array.isArray(home.record) ? home.record.find((r: any) => r.type === 'total')?.summary : home.record) || home.records?.[0]?.summary || '-',
          awayTeamId: espnIdToSlug(String(away.team?.id || away.id || '')),
          awayTeamName: away.team?.displayName || away.team?.name || '',
          awayTeamAbbr: away.team?.abbreviation || '',
          awayTeamLogo: getTeamLogo(away.team || {}),
          awayScore: getScore(away),
          awayRecord: (Array.isArray(away.record) ? away.record.find((r: any) => r.type === 'total')?.summary : away.record) || away.records?.[0]?.summary || '-',
          quarter: status === 'live' ? formatPeriodLabel(statusObj?.period) : null,
          clock: status === 'live' ? (statusObj?.displayClock || '') : null,
          venue: comp.venue?.fullName || null,
          broadcast: comp.broadcasts?.[0]?.names?.join(', ') || null,
          seriesInfo: combinedSeries,
      };
    } catch (error) {
      this.logger.error(`Failed to normalize event ${eventId}`, (error as Error).message);
      return null;
    }
  }

  // ── Standings ──
  async getStandings(): Promise<NormalizedStandingsEntry[]> {
    const url = `https://site.web.api.espn.com/apis/v2/sports/basketball/nba/standings`;

    try {
      const res = await this.fetchWithTimeout(url);
      if (!res.ok) throw new Error(`ESPN standings responded ${res.status}`);
      const data = (await res.json()) as EspnStandingsResponse;

      const entries: NormalizedStandingsEntry[] = [];
      for (const conf of data.children) {
        const confName = conf.name.toLowerCase().includes('east') ? 'east' : 'west';
        const confEntries: NormalizedStandingsEntry[] = [];
        
        conf.standings.entries.forEach((entry, index) => {
          const getStat = (name: string) => {
            const stat = entry.stats.find((s) => s.name === name);
            return stat ? stat.value : 0;
          };
          const getStatDisplay = (name: string) => {
            const stat = entry.stats.find((s) => s.name === name);
            return stat ? stat.displayValue : '-';
          };

          confEntries.push({
            teamId: espnIdToSlug(entry.team.id),
            teamName: entry.team.displayName,
            teamAbbr: entry.team.abbreviation,
            teamLogo: entry.team.logos?.[0]?.href ?? '',
            conference: confName,
            wins: getStat('wins'),
            losses: getStat('losses'),
            pct: getStat('winPercent'),
            gamesBehind: getStatDisplay('gamesBehind'),
            streak: getStatDisplay('streak'),
            last10: getStatDisplay('Last Ten Games'),
            homeRecord: getStatDisplay('Home'),
            awayRecord: getStatDisplay('Road'),
            seed: index + 1,
          });
        });

        // Sort properly inside the current conference
        confEntries.sort((a, b) => {
          const pctA = Number(a.pct) || 0;
          const pctB = Number(b.pct) || 0;
          if (pctB !== pctA) return pctB - pctA;
          return (Number(b.wins) || 0) - (Number(a.wins) || 0);
        });

        // Recalculate seeds after sorting
        confEntries.forEach((e, idx) => {
          e.seed = idx + 1;
        });

        entries.push(...confEntries);
      }

      return entries;
    } catch (error) {
      this.logger.error('Failed to fetch ESPN standings', (error as Error).message);
      return [];
    }
  }

  // ── Team Roster ──
  async getTeamRoster(teamExternalId: string): Promise<NormalizedPlayer[]> {
    const url = `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${teamExternalId}/roster`;

    try {
      const res = await this.fetchWithTimeout(url);
      if (!res.ok) throw new Error(`ESPN roster responded ${res.status}`);
      const data = (await res.json()) as EspnRosterResponse;

      return (data.athletes || []).map((a) => ({
        externalId: a.id,
        name: a.fullName,
        jersey: a.jersey || '-',
        position: a.position?.abbreviation || '-',
        headshot: a.headshot?.href ?? null,
        height: feetInchesToMetric(a.displayHeight || '-'),
        weight: lbsToKg(a.displayWeight || '-'),
        age: a.age || 0,
        country: translateCountry(a.birthPlace?.country || 'USA'),
      }));
    } catch (error) {
      this.logger.error(`Failed to fetch roster for team ${teamExternalId}`, (error as Error).message);
      return [];
    }
  }

  // ── Player Details ──
  async getPlayerDetails(playerId: string): Promise<EnrichedPlayerDetail | null> {
    // If playerId is not numeric, it's likely a slug. Try searching for it first.
    if (!/^\d+$/.test(playerId)) {
      const normalizedQuery = decodeURIComponent(playerId).replace(/[-_]+/g, ' ').trim();
      const searchedPlayer = await this.searchPlayer(normalizedQuery);
      if (searchedPlayer) return searchedPlayer;
      return null;
    }

    const url = `https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/athletes/${playerId}`;

    try {
      const res = await this.fetchWithTimeout(url);
      if (!res.ok) return null;
      const a = (await res.json()) as Record<string, unknown>;

      // Core API returns a team ref object, extract team external ID from the end of the ref URL
      let espnTeamId = 'free-agent';
      const teamRef = a.team as { $ref?: string } | undefined;
      if (teamRef?.$ref) {
        const match = teamRef.$ref.match(/teams\/(\d+)/);
        if (match) espnTeamId = match[1];
      }

      // Enrich with team info from our mapping
      const teamSlug = espnIdToSlug(espnTeamId);
      const teamMapping = getAllMappings().find((t) => t.slug === teamSlug);

      const pos = a.position as { abbreviation?: string } | undefined;
      const headshot = a.headshot as { href?: string } | undefined;
      const birthPlace = a.birthPlace as { country?: string } | undefined;
      const draft = a.draft as { displayText?: string } | undefined;
      const experience = a.experience as { years?: number } | undefined;

      // Fetch real season averages from ESPN overview endpoint in parallel-friendly helper
      const seasonStats = await this.getPlayerSeasonStats(String(a.id));

      return {
        externalId: String(a.id),
        name: (a.fullName || a.displayName) as string,
        jersey: (a.jersey as string) || '-',
        position: pos?.abbreviation || '-',
        headshot: headshot?.href ?? null,
        height: feetInchesToMetric((a.displayHeight as string) || '-'),
        weight: lbsToKg((a.displayWeight as string) || '-'),
        age: (a.age as number) || 0,
        country: translateCountry(birthPlace?.country || 'USA'),
        teamId: teamSlug,
        teamName: teamMapping?.name || 'Free Agent',
        teamAbbr: teamMapping?.espnAbbr || '-',
        teamLogo: teamMapping
          ? `https://a.espncdn.com/i/teamlogos/nba/500/${teamMapping.espnAbbr.toLowerCase()}.png`
          : '',
        draftInfo: draft?.displayText || null,
        experience: experience?.years ?? null,
        seasonStats,
      };
    } catch (error) {
      this.logger.error(`Failed to fetch player ${playerId}`, (error as Error).message);
      return null;
    }
  }

  // ── Player Season Stats (from ESPN athlete overview) ──
  async getPlayerSeasonStats(playerId: string): Promise<PlayerSeasonStats | null> {
    const url = `https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/${playerId}/overview`;
    try {
      const res = await this.fetchWithTimeout(url, 6000);
      if (!res.ok) return null;
      const data = (await res.json()) as {
        statistics?: {
          displayName?: string;
          names?: string[];
          splits?: Array<{ displayName?: string; stats?: string[] }>;
        };
      };
      const names = data.statistics?.names;
      const split =
        data.statistics?.splits?.find((s) => s.displayName?.toLowerCase().includes('regular')) ||
        data.statistics?.splits?.[0];
      if (!names || !split?.stats?.length) return null;

      const getVal = (key: string): number => {
        const idx = names.indexOf(key);
        if (idx < 0) return 0;
        const n = parseFloat(split.stats![idx]);
        return Number.isNaN(n) ? 0 : n;
      };

      const gamesPlayed = Math.round(getVal('gamesPlayed'));
      if (gamesPlayed <= 0) return null;

      const now = new Date();
      const startYear = now.getMonth() + 1 >= 10 ? now.getFullYear() : now.getFullYear() - 1;
      const seasonLabel = `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;

      return {
        season: seasonLabel,
        gamesPlayed,
        mpg: getVal('avgMinutes'),
        ppg: getVal('avgPoints'),
        rpg: getVal('avgRebounds'),
        apg: getVal('avgAssists'),
        spg: getVal('avgSteals'),
        bpg: getVal('avgBlocks'),
        fgPct: getVal('fieldGoalPct') / 100,
        threePct: getVal('threePointPct') / 100,
        ftPct: getVal('freeThrowPct') / 100,
      };
    } catch {
      return null;
    }
  }

  // ── News ──
  async getNews(): Promise<Record<string, unknown>[]> {
    // Fetch specifically Portuguese localized news with a higher limit to filter downstream
    const url = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/news?limit=30&lang=pt&region=br';
    try {
      const res = await this.fetchWithTimeout(url);
      if (!res.ok) throw new Error(`ESPN news responded ${res.status}`);
      const data = (await res.json()) as any;
      if (!data.articles) return [];

      let rawArticles = data.articles;
      
      // Strict rule: user explicitly wants only articles that possess an image
      rawArticles = rawArticles.filter((a: any) => a.images && a.images.length > 0 && a.images[0].url);
      
      // Sliced strictly to 10 items
      rawArticles = rawArticles.slice(0, 10);

      return rawArticles.map((article: any) => {
        let categoryAssigned = 'news';
        if (article.categories && article.categories.length > 0) {
           const desc = article.categories[0].description?.toLowerCase();
           if (desc === 'análise') categoryAssigned = 'analysis';
           if (desc === 'feature' || desc === 'destaque') categoryAssigned = 'feature';
        }
        if (article.type === 'Media') categoryAssigned = 'highlight'; // Optional styling feature

        return {
          id: article.id?.toString() || Math.random().toString(),
          title: article.headline,
          summary: article.description || article.title,
          content: article.story || article.description,
          coverImage: article.images[0].url,
          publishedAt: article.published,
          author: { id: 'espn', name: article.byline || 'ESPN Brasil' },
          slug: String(article.id),
          tags: article.categories ? article.categories.map((c: any) => c.description).filter(Boolean) : ['NBA'],
          link: article.links?.web?.href,
          category: categoryAssigned,
          readTimeMinutes: Math.max(1, Math.ceil((article.story || article.description || article.headline || '').length / 1000)),
          source: 'espn-ingested',
          status: 'published',
          relatedTeams: [],
          relatedPlayers: [],
        };
      });
    } catch (error) {
      this.logger.error('Failed to fetch ESPN news', (error as Error).message);
      return [];
    }
  }

  // ── Search Players (multiple results) ──
  async searchPlayers(query: string, limit = 6): Promise<EnrichedPlayerDetail[]> {
    const performSearch = async (q: string): Promise<any[]> => {
      try {
        const url = `https://site.api.espn.com/apis/common/v3/search?region=us&lang=en&query=${encodeURIComponent(q)}&limit=25&type=player`;
        const res = await this.fetchWithTimeout(url);
        if (!res.ok) return [];
        const data = (await res.json()) as { items?: any[] };
        return (data.items || []).filter((a: any) => a.uid?.includes('s:40'));
      } catch {
        return [];
      }
    };

    try {
      let athletes = await performSearch(query);
      if (athletes.length === 0 && !query.toLowerCase().includes('nba')) {
        athletes = await performSearch(`${query} nba`);
      }

      const ids: string[] = [];
      for (const athlete of athletes) {
        const match = athlete.uid?.match(/~a:(\d+)/);
        if (match && !ids.includes(match[1])) {
          ids.push(match[1]);
        }
        if (ids.length >= limit) break;
      }

      if (ids.length === 0) return [];

      const details = await Promise.all(ids.map((id) => this.getPlayerDetails(id)));
      return details.filter((p): p is EnrichedPlayerDetail => p !== null);
    } catch (error) {
      this.logger.error(`Search failed for ${query}`, (error as Error).message);
      return [];
    }
  }

  // ── Search Player (single match helper) ──
  async searchPlayer(query: string): Promise<EnrichedPlayerDetail | null> {
    const results = await this.searchPlayers(query, 1);
    return results[0] ?? null;
  }

  // ── Single News Article ──
  async getNewsArticleBySlug(slug: string): Promise<Record<string, unknown> | null> {
    // Fetch full article list (unfiltered) and find by ID
    const url = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/news?limit=50&lang=pt&region=br';
    try {
      const res = await this.fetchWithTimeout(url);
      if (!res.ok) throw new Error(`ESPN news responded ${res.status}`);
      const data = (await res.json()) as { articles?: Array<Record<string, unknown>> };
      if (!data.articles) return null;

      const article = data.articles.find((a) => String(a.id) === slug);
      if (!article) return null;

      const images = article.images as Array<{ url: string }> | undefined;
      const categories = article.categories as Array<{ description?: string }> | undefined;
      const links = article.links as { web?: { href?: string } } | undefined;

      let categoryAssigned = 'news';
      if (categories && categories.length > 0) {
        const desc = categories[0].description?.toLowerCase();
        if (desc === 'análise') categoryAssigned = 'analysis';
        if (desc === 'feature' || desc === 'destaque') categoryAssigned = 'feature';
      }
      if (article.type === 'Media') categoryAssigned = 'highlight';

      return {
        id: String(article.id),
        title: article.headline,
        summary: article.description || article.title,
        content: article.story || article.description,
        coverImage: images?.[0]?.url ?? null,
        publishedAt: article.published,
        author: { id: 'espn', name: (article.byline as string) || 'ESPN Brasil' },
        slug: String(article.id),
        tags: categories ? categories.map((c) => c.description).filter(Boolean) : ['NBA'],
        link: links?.web?.href,
        category: categoryAssigned,
        readTimeMinutes: Math.max(1, Math.ceil(((article.story || article.description || article.headline || '') as string).length / 1000)),
        source: 'espn-ingested',
        status: 'published',
        relatedTeams: [],
        relatedPlayers: [],
      };
    } catch (error) {
      this.logger.error(`Failed to fetch article ${slug}`, (error as Error).message);
      return null;
    }
  }

  // ── Internal: Normalize ESPN Event ──
  private normalizeEvent(event: EspnEvent): NormalizedScore {
    const comp = event.competitions[0];
    const home = comp.competitors.find((c) => c.homeAway === 'home')!;
    const away = comp.competitors.find((c) => c.homeAway === 'away')!;

    const statusObj = event.status || (comp as any).status;
    const dateStr = event.date || (comp as any).date;

    let status: 'scheduled' | 'live' | 'final' = 'scheduled';
    if (statusObj?.type?.state === 'in') status = 'live';
    else if (statusObj?.type?.completed) status = 'final';

    const compNotes = (comp as any).notes?.[0]?.headline;
    const eventNotes = (event as any).notes?.[0]?.headline;
    const note = compNotes || eventNotes;
    const seriesSum = comp.series?.summary;
    const combinedSeries = note && seriesSum ? `${note} – ${seriesSum}` : seriesSum || note || null;

    return {
      externalId: event.id,
      date: dateStr,
      startTime: dateStr,
      status,
      homeTeamId: espnIdToSlug(home.team.id),
      homeTeamName: home.team.displayName || (home.team as any).name || '',
      homeTeamAbbr: home.team.abbreviation,
      homeTeamLogo: home.team.logo,
      homeScore: status !== 'scheduled' ? parseInt(home.score || '0', 10) : null,
      homeRecord: home.records?.[0]?.summary || '-',
      awayTeamId: espnIdToSlug(away.team.id),
      awayTeamName: away.team.displayName || (away.team as any).name || '',
      awayTeamAbbr: away.team.abbreviation,
      awayTeamLogo: away.team.logo,
      awayScore: status !== 'scheduled' ? parseInt(away.score || '0', 10) : null,
      awayRecord: away.records?.[0]?.summary || '-',
      quarter: status === 'live' ? formatPeriodLabel(statusObj?.period) : null,
      clock: status === 'live' ? statusObj.displayClock : null,
      venue: comp.venue?.fullName ?? null,
      broadcast: comp.broadcasts?.[0]?.names?.join(', ') ?? null,
      seriesInfo: combinedSeries,
    };
  }

  // ── ESPN Core API: Event Summary ──
  async getEventSummary(eventId: string): Promise<Record<string, unknown> | null> {
    const url = `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${eventId}`;
    try {
      const res = await this.fetchWithTimeout(url);
      if (!res.ok) return null;
      return (await res.json()) as Record<string, unknown>;
    } catch (error) {
      this.logger.error(`Failed to fetch event summary ${eventId}`, (error as Error).message);
      return null;
    }
  }

  // ── ESPN Core API: Play-by-Play ──
  async getPlayByPlay(eventId: string): Promise<Record<string, unknown> | null> {
    const url = `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${eventId}`;
    try {
      const res = await this.fetchWithTimeout(url);
      if (!res.ok) return null;
      const data = (await res.json()) as Record<string, unknown>;
      // The summary endpoint includes plays in the response
      return data;
    } catch (error) {
      this.logger.error(`Failed to fetch plays for ${eventId}`, (error as Error).message);
      return null;
    }
  }

  // ── Find a single game by eventId from scoreboard ──
  async getGameFromScoreboard(eventId: string, dateStr?: string): Promise<NormalizedScore | null> {
    const games = await this.getScoreboard(dateStr);
    return games.find((g) => g.externalId === eventId) ?? null;
  }

  // ── Extract pre-game betting odds, BPI predictor, injuries, last 5 & leaders from ESPN Summary ──
  extractPreGameSignals(summary: Record<string, unknown>): EspnPreGameSignals {
    const header = summary.header as any;
    const comp = header?.competitions?.[0];
    const competitors = (comp?.competitors as any[]) || [];
    const homeComp = competitors.find((c: any) => c.homeAway === 'home') || competitors[0];
    const awayComp = competitors.find((c: any) => c.homeAway === 'away') || competitors[1];

    const homeEspnId = String(homeComp?.team?.id || homeComp?.id || '');
    const awayEspnId = String(awayComp?.team?.id || awayComp?.id || '');
    const homeSlug = espnIdToSlug(homeEspnId);
    const awaySlug = espnIdToSlug(awayEspnId);

    // 1. Market signals (pickcenter + predictor)
    let marketSignals: BettingMarketSignals | null = null;
    const pickcenter = Array.isArray(summary.pickcenter) ? (summary.pickcenter as any[]) : [];
    const sortedPicks = [...pickcenter].sort(
      (a, b) => (a?.provider?.priority ?? 99) - (b?.provider?.priority ?? 99),
    );
    const primaryPick = sortedPicks[0];
    const predictor = summary.predictor as any;

    const parseNum = (v: unknown): number | null => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };

    const espnBpiHomeWinPct = parseNum(predictor?.homeTeam?.gameProjection);
    const espnBpiAwayWinPct = parseNum(predictor?.awayTeam?.gameProjection);

    if (primaryPick || espnBpiHomeWinPct !== null) {
      const homeML = parseNum(primaryPick?.homeTeamOdds?.moneyLine);
      const awayML = parseNum(primaryPick?.awayTeamOdds?.moneyLine);

      let homeImpliedProbability: number | null = null;
      let awayImpliedProbability: number | null = null;

      if (homeML !== null && awayML !== null) {
        const homeRaw = americanOddsToRawProb(homeML);
        const awayRaw = americanOddsToRawProb(awayML);
        if (homeRaw !== null && awayRaw !== null && homeRaw + awayRaw > 0) {
          homeImpliedProbability = Math.round((homeRaw / (homeRaw + awayRaw)) * 1000) / 10;
          awayImpliedProbability = Math.round((100 - homeImpliedProbability) * 10) / 10;
        }
      }

      marketSignals = {
        provider: primaryPick?.provider?.name || null,
        spreadDisplay: typeof primaryPick?.details === 'string' ? primaryPick.details : null,
        spread: parseNum(primaryPick?.spread),
        overUnder: parseNum(primaryPick?.overUnder),
        homeMoneyLine: homeML,
        awayMoneyLine: awayML,
        homeImpliedProbability,
        awayImpliedProbability,
        espnBpiHomeWinPct,
        espnBpiAwayWinPct,
      };
    }

    // 2. Injuries
    const injuries: { home: PlayerInjuryReport[]; away: PlayerInjuryReport[] } = {
      home: [],
      away: [],
    };
    const rawInjuries = Array.isArray(summary.injuries) ? (summary.injuries as any[]) : [];
    for (const teamBlock of rawInjuries) {
      const blockTeamId = String(teamBlock?.team?.id || '');
      const blockSlug = espnIdToSlug(blockTeamId);
      const targetSide =
        blockTeamId === homeEspnId || blockSlug === homeSlug
          ? 'home'
          : blockTeamId === awayEspnId || blockSlug === awaySlug
            ? 'away'
            : null;
      if (!targetSide) continue;

      const list: PlayerInjuryReport[] = (Array.isArray(teamBlock?.injuries) ? teamBlock.injuries : [])
        .map((item: any): PlayerInjuryReport | null => {
          const athlete = item?.athlete;
          if (!athlete?.displayName && !athlete?.fullName) return null;

          const rawStatus =
            item?.status ||
            item?.type?.description ||
            item?.details?.fantasyStatus?.displayDescription ||
            'Questionable';
          const mapped = mapInjuryStatus(String(rawStatus));

          return {
            playerId: String(athlete.id || ''),
            playerName: String(athlete.displayName || athlete.fullName),
            position: String(athlete.position?.abbreviation || '-'),
            headshot: athlete.headshot?.href || null,
            status: String(rawStatus),
            statusLabel: mapped.label,
            severity: mapped.severity,
            reason: translateInjuryReason(item?.details, item?.shortComment),
            returnDate: typeof item?.details?.returnDate === 'string' ? item.details.returnDate : null,
          };
        })
        .filter((x: PlayerInjuryReport | null): x is PlayerInjuryReport => x !== null)
        .sort((a: PlayerInjuryReport, b: PlayerInjuryReport) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

      injuries[targetSide] = list;
    }

    // 3. Last Five Games (from ESPN summary — resilient even without BallDontLie)
    const recentForm: { home: RecentGameResult[]; away: RecentGameResult[] } = {
      home: [],
      away: [],
    };
    const rawLastFive = Array.isArray(summary.lastFiveGames) ? (summary.lastFiveGames as any[]) : [];
    for (const block of rawLastFive) {
      const blockTeamId = String(block?.team?.id || '');
      const blockSlug = espnIdToSlug(blockTeamId);
      const targetSide =
        blockTeamId === homeEspnId || blockSlug === homeSlug
          ? 'home'
          : blockTeamId === awayEspnId || blockSlug === awaySlug
            ? 'away'
            : null;
      if (!targetSide) continue;

      const events = Array.isArray(block?.events) ? block.events : [];
      recentForm[targetSide] = events.slice(0, 5).map((ev: any) => {
        const result: 'W' | 'L' = String(ev?.gameResult || '').toUpperCase() === 'W' ? 'W' : 'L';
        return {
          date: ev?.gameDate || '',
          opponentId: espnIdToSlug(String(ev?.opponent?.id || '')),
          opponentName: ev?.opponent?.displayName || ev?.opponent?.abbreviation || 'Adversário',
          result,
          score: ev?.score || '-',
          isHome: ev?.atVs === 'vs',
        };
      });
    }

    // 4. Season Series (H2H this season)
    const seasonSeries: HeadToHeadGame[] = [];
    const rawSeries = Array.isArray(summary.seasonseries) ? (summary.seasonseries as any[]) : [];
    for (const s of rawSeries) {
      const events = Array.isArray(s?.events) ? s.events : [];
      for (const ev of events) {
        if (ev?.statusType?.state !== 'post' && !ev?.statusType?.completed) continue;
        const comps = Array.isArray(ev?.competitors) ? ev.competitors : [];
        const h = comps.find((c: any) => c.homeAway === 'home');
        const a = comps.find((c: any) => c.homeAway === 'away');
        if (!h || !a) continue;
        const hs = parseInt(String(h.score || '0'), 10);
        const as = parseInt(String(a.score || '0'), 10);
        if (!hs && !as) continue;
        const hSlug = espnIdToSlug(String(h.id || h.team?.id || ''));
        const aSlug = espnIdToSlug(String(a.id || a.team?.id || ''));
        seasonSeries.push({
          date: ev?.date || '',
          homeTeamId: hSlug,
          awayTeamId: aSlug,
          homeScore: hs,
          awayScore: as,
          winnerId: hs >= as ? hSlug : aSlug,
        });
      }
    }

    // 5. Season Leaders per team (compact text summary for AI prompt)
    const teamLeaders: { home: string[]; away: string[] } = { home: [], away: [] };
    const rawLeaders = Array.isArray(summary.leaders) ? (summary.leaders as any[]) : [];
    for (const block of rawLeaders) {
      const blockTeamId = String(block?.team?.id || '');
      const blockSlug = espnIdToSlug(blockTeamId);
      const targetSide =
        blockTeamId === homeEspnId || blockSlug === homeSlug
          ? 'home'
          : blockTeamId === awayEspnId || blockSlug === awaySlug
            ? 'away'
            : null;
      if (!targetSide) continue;

      const cats = Array.isArray(block?.leaders) ? block.leaders : [];
      for (const cat of cats.slice(0, 3)) {
        const top = cat?.leaders?.[0];
        if (top?.athlete?.displayName && top?.displayValue) {
          teamLeaders[targetSide].push(
            `${cat.shortDisplayName || cat.displayName}: ${top.athlete.displayName} (${top.displayValue})`,
          );
        }
      }
    }

    return {
      marketSignals,
      injuries,
      recentForm,
      seasonSeries,
      teamLeaders,
    };
  }
}

