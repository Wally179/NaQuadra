// ============================================================
// Na Quadra — Direct ESPN Public API Fallback (Server-Side)
// Keeps all public NBA features live with real-time data even
// when the NestJS backend on Render is sleeping or unavailable.
// ============================================================

import { getTeam } from '@/data/teams';
import type {
  GameSummary,
  GameDetail,
  GameTeamInfo,
  GameTeamStats,
  GameTeamStatsComparison,
  GamePlayerStats,
  GamePlayerStatsGroup,
  GameLeadersData,
  GameLeader,
  GamePlayByPlayEvent,
  PlayEventType,
  PeriodScore,
  GameStatus,
} from '@naquadra/types';
import type {
  Article,
  ScoreboardGame,
  StandingsTeam,
  RosterPlayer,
  PlayerDetail,
} from './api';

const ESPN_TIMEOUT_MS = 8000;

interface EspnTeamMap {
  espnId: string;
  slug: string;
  espnAbbr: string;
  name: string;
}

const TEAM_MAPPINGS: EspnTeamMap[] = [
  { espnId: '1', slug: 'atl', espnAbbr: 'ATL', name: 'Atlanta Hawks' },
  { espnId: '2', slug: 'bos', espnAbbr: 'BOS', name: 'Boston Celtics' },
  { espnId: '17', slug: 'bkn', espnAbbr: 'BKN', name: 'Brooklyn Nets' },
  { espnId: '30', slug: 'cha', espnAbbr: 'CHA', name: 'Charlotte Hornets' },
  { espnId: '4', slug: 'chi', espnAbbr: 'CHI', name: 'Chicago Bulls' },
  { espnId: '5', slug: 'cle', espnAbbr: 'CLE', name: 'Cleveland Cavaliers' },
  { espnId: '8', slug: 'det', espnAbbr: 'DET', name: 'Detroit Pistons' },
  { espnId: '11', slug: 'ind', espnAbbr: 'IND', name: 'Indiana Pacers' },
  { espnId: '14', slug: 'mia', espnAbbr: 'MIA', name: 'Miami Heat' },
  { espnId: '15', slug: 'mil', espnAbbr: 'MIL', name: 'Milwaukee Bucks' },
  { espnId: '18', slug: 'nyk', espnAbbr: 'NY', name: 'New York Knicks' },
  { espnId: '19', slug: 'orl', espnAbbr: 'ORL', name: 'Orlando Magic' },
  { espnId: '20', slug: 'phi', espnAbbr: 'PHI', name: 'Philadelphia 76ers' },
  { espnId: '28', slug: 'tor', espnAbbr: 'TOR', name: 'Toronto Raptors' },
  { espnId: '27', slug: 'wsh', espnAbbr: 'WSH', name: 'Washington Wizards' },
  { espnId: '6', slug: 'dal', espnAbbr: 'DAL', name: 'Dallas Mavericks' },
  { espnId: '7', slug: 'den', espnAbbr: 'DEN', name: 'Denver Nuggets' },
  { espnId: '9', slug: 'gsw', espnAbbr: 'GS', name: 'Golden State Warriors' },
  { espnId: '10', slug: 'hou', espnAbbr: 'HOU', name: 'Houston Rockets' },
  { espnId: '12', slug: 'lac', espnAbbr: 'LAC', name: 'LA Clippers' },
  { espnId: '13', slug: 'lal', espnAbbr: 'LAL', name: 'Los Angeles Lakers' },
  { espnId: '29', slug: 'mem', espnAbbr: 'MEM', name: 'Memphis Grizzlies' },
  { espnId: '16', slug: 'min', espnAbbr: 'MIN', name: 'Minnesota Timberwolves' },
  { espnId: '3', slug: 'nop', espnAbbr: 'NO', name: 'New Orleans Pelicans' },
  { espnId: '25', slug: 'okc', espnAbbr: 'OKC', name: 'Oklahoma City Thunder' },
  { espnId: '21', slug: 'phx', espnAbbr: 'PHX', name: 'Phoenix Suns' },
  { espnId: '22', slug: 'por', espnAbbr: 'POR', name: 'Portland Trail Blazers' },
  { espnId: '23', slug: 'sac', espnAbbr: 'SAC', name: 'Sacramento Kings' },
  { espnId: '24', slug: 'sas', espnAbbr: 'SA', name: 'San Antonio Spurs' },
  { espnId: '26', slug: 'uta', espnAbbr: 'UTAH', name: 'Utah Jazz' },
];

const byEspnId = new Map(TEAM_MAPPINGS.map((t) => [t.espnId, t]));
const bySlug = new Map(TEAM_MAPPINGS.map((t) => [t.slug, t]));

function espnIdToSlug(espnId: string): string {
  return byEspnId.get(espnId)?.slug ?? espnId.toLowerCase();
}

function slugToEspnId(slug: string): string {
  return bySlug.get(slug.toLowerCase())?.espnId ?? slug;
}

function feetInchesToMetric(ft: string): string {
  if (!ft || ft === '-') return ft;
  const match = ft.match(/(\d+)'\s*(\d+)"?/);
  if (!match) return ft;
  const meters = parseInt(match[1], 10) * 0.3048 + parseInt(match[2], 10) * 0.0254;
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
    USA: 'EUA',
    'United States': 'EUA',
    Canada: 'Canadá',
    France: 'França',
    Germany: 'Alemanha',
    Spain: 'Espanha',
    Australia: 'Austrália',
    Serbia: 'Sérvia',
    Greece: 'Grécia',
    Slovenia: 'Eslovênia',
    Cameroon: 'Camarões',
    Nigeria: 'Nigéria',
    Japan: 'Japão',
    'South Sudan': 'Sudão do Sul',
    'Dominican Republic': 'República Dominicana',
    Brazil: 'Brasil',
  };
  return map[country] || country;
}

async function espnFetchJson<T>(url: string, revalidate = 60): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ESPN_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      next: { revalidate },
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function formatPeriodLabel(period?: number): string | null {
  if (!period || period <= 0) return null;
  if (period <= 4) return `Q${period}`;
  return period === 5 ? 'OT' : `OT${period - 4}`;
}

// ── Scoreboard (flat format) ──
export async function espnFetchScoreboard(date?: string): Promise<ScoreboardGame[]> {
  const params = date ? `?dates=${encodeURIComponent(date)}` : '';
  const data = await espnFetchJson<{ events?: any[] }>(
    `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard${params}`,
    30,
  );
  if (!data?.events) return [];

  return data.events.map((event) => {
    const comp = event.competitions?.[0];
    const competitors = comp?.competitors || [];
    const home = competitors.find((c: any) => c.homeAway === 'home') || competitors[0];
    const away = competitors.find((c: any) => c.homeAway === 'away') || competitors[1];

    const statusObj = event.status || comp?.status;
    let status: 'scheduled' | 'live' | 'final' = 'scheduled';
    if (statusObj?.type?.state === 'in') status = 'live';
    else if (statusObj?.type?.completed) status = 'final';

    const note = comp?.notes?.[0]?.headline || event.notes?.[0]?.headline;
    const seriesSum = comp?.series?.summary;
    const combinedSeries = note && seriesSum ? `${note} – ${seriesSum}` : seriesSum || note || null;

    return {
      externalId: String(event.id),
      date: event.date || comp?.date || new Date().toISOString(),
      startTime: event.date || comp?.date || new Date().toISOString(),
      status,
      homeTeamId: espnIdToSlug(String(home?.team?.id || '')),
      homeTeamName: home?.team?.displayName || home?.team?.name || '',
      homeTeamAbbr: home?.team?.abbreviation || '',
      homeTeamLogo: home?.team?.logo || '',
      homeScore: status !== 'scheduled' ? parseInt(home?.score || '0', 10) : null,
      homeRecord: home?.records?.[0]?.summary || '-',
      awayTeamId: espnIdToSlug(String(away?.team?.id || '')),
      awayTeamName: away?.team?.displayName || away?.team?.name || '',
      awayTeamAbbr: away?.team?.abbreviation || '',
      awayTeamLogo: away?.team?.logo || '',
      awayScore: status !== 'scheduled' ? parseInt(away?.score || '0', 10) : null,
      awayRecord: away?.records?.[0]?.summary || '-',
      quarter: status === 'live' ? formatPeriodLabel(statusObj?.period) : null,
      clock: status === 'live' ? statusObj?.displayClock || '' : null,
      venue: comp?.venue?.fullName || '',
      broadcast: comp?.broadcasts?.[0]?.names?.join(', ') || null,
      seriesInfo: combinedSeries,
    };
  });
}

function scoreboardToSummary(score: ScoreboardGame): GameSummary {
  const makeTeamInfo = (
    id: string,
    name: string,
    abbr: string,
    logo: string,
    record: string,
  ): GameTeamInfo => {
    const staticTeam = getTeam(id);
    return {
      id,
      name,
      abbreviation: abbr,
      logo: logo || staticTeam?.logo || '',
      record,
      colors: staticTeam?.colors || { primary: '#666666', secondary: '#999999' },
    };
  };

  return {
    id: score.externalId,
    date: score.date,
    startTime: score.startTime,
    status: score.status as GameStatus,
    homeTeam: makeTeamInfo(
      score.homeTeamId,
      score.homeTeamName,
      score.homeTeamAbbr,
      score.homeTeamLogo,
      score.homeRecord,
    ),
    awayTeam: makeTeamInfo(
      score.awayTeamId,
      score.awayTeamName,
      score.awayTeamAbbr,
      score.awayTeamLogo,
      score.awayRecord,
    ),
    homeScore: score.homeScore,
    awayScore: score.awayScore,
    period: score.quarter ? parseInt(score.quarter.replace('Q', ''), 10) || null : null,
    clock: score.clock,
    venue: score.venue || null,
    broadcast: score.broadcast,
    seriesInfo: score.seriesInfo,
    periodScores: null,
  };
}

// ── Games List (GameSummary[]) ──
export async function espnFetchGamesList(date?: string): Promise<GameSummary[]> {
  const flat = await espnFetchScoreboard(date);
  return flat.map(scoreboardToSummary);
}

// ── Game Detail & Plays ──
export async function espnFetchGameDetail(gameId: string): Promise<GameDetail | null> {
  const summary = await espnFetchJson<any>(
    `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${encodeURIComponent(gameId)}`,
    15,
  );
  if (!summary?.header?.competitions?.[0]) return null;

  const header = summary.header;
  const comp = header.competitions[0];
  const competitors: any[] = comp.competitors || [];
  if (competitors.length < 2) return null;

  const home = competitors.find((c) => c.homeAway === 'home') || competitors[0];
  const away = competitors.find((c) => c.homeAway === 'away') || competitors[1];

  const statusObj = comp.status;
  let status: GameStatus = 'scheduled';
  if (statusObj?.type?.state === 'in') status = 'live';
  else if (statusObj?.type?.completed) status = 'final';

  const getLogo = (team: any) =>
    team?.logo ||
    team?.logos?.[0]?.href ||
    `https://a.espncdn.com/i/teamlogos/nba/500/${(team?.abbreviation || '').toLowerCase()}.png`;

  const getScore = (c: any): number | null => {
    if (status === 'scheduled') return null;
    if (c?.score != null) return parseInt(String(c.score), 10) || 0;
    if (c?.displayScore) return parseInt(c.displayScore, 10) || 0;
    return null;
  };

  const note = comp.notes?.[0]?.headline || header.league?.notes?.[0]?.headline || header.notes?.[0]?.headline;
  const seriesSum = comp.series?.summary;
  const combinedSeries = note && seriesSum ? `${note} – ${seriesSum}` : seriesSum || note || null;

  const flatScore: ScoreboardGame = {
    externalId: String(header.id || gameId),
    date: comp.date || header.gameDate || new Date().toISOString(),
    startTime: comp.date || header.gameDate || new Date().toISOString(),
    status,
    homeTeamId: espnIdToSlug(String(home.team?.id || home.id || '')),
    homeTeamName: home.team?.displayName || home.team?.name || '',
    homeTeamAbbr: home.team?.abbreviation || '',
    homeTeamLogo: getLogo(home.team),
    homeScore: getScore(home),
    homeRecord:
      (Array.isArray(home.record) ? home.record.find((r: any) => r.type === 'total')?.summary : home.record) ||
      home.records?.[0]?.summary ||
      '-',
    awayTeamId: espnIdToSlug(String(away.team?.id || away.id || '')),
    awayTeamName: away.team?.displayName || away.team?.name || '',
    awayTeamAbbr: away.team?.abbreviation || '',
    awayTeamLogo: getLogo(away.team),
    awayScore: getScore(away),
    awayRecord:
      (Array.isArray(away.record) ? away.record.find((r: any) => r.type === 'total')?.summary : away.record) ||
      away.records?.[0]?.summary ||
      '-',
    quarter: status === 'live' ? formatPeriodLabel(statusObj?.period) : null,
    clock: status === 'live' ? statusObj?.displayClock || '' : null,
    venue: comp.venue?.fullName || '',
    broadcast: comp.broadcasts?.[0]?.names?.join(', ') || null,
    seriesInfo: combinedSeries,
  };

  const gameSummary = scoreboardToSummary(flatScore);

  const homeLinescores: any[] = home.linescores || [];
  const awayLinescores: any[] = away.linescores || [];
  if (homeLinescores.length > 0) {
    gameSummary.periodScores = homeLinescores.map(
      (ls, i): PeriodScore => ({
        period: i + 1,
        label: i < 4 ? `Q${i + 1}` : `OT${i - 3}`,
        homeScore: Number(ls.displayValue ?? ls.value ?? 0) || 0,
        awayScore: Number(awayLinescores[i]?.displayValue ?? awayLinescores[i]?.value ?? 0) || 0,
      }),
    );
  }

  let teamStats: GameTeamStatsComparison | null = null;
  if (summary.boxscore?.teams?.length >= 2) {
    const teams: any[] = summary.boxscore.teams;
    const parseTeam = (team: any): GameTeamStats => {
      const getStat = (name: string): number => {
        const stat = (team.statistics as any[])?.find((s: any) => s.name === name);
        return stat ? parseFloat(stat.displayValue) || 0 : 0;
      };
      return {
        teamId: espnIdToSlug(String(team.team?.id || '')),
        fieldGoalsMade: getStat('fieldGoalsMade'),
        fieldGoalsAttempted: getStat('fieldGoalsAttempted'),
        fieldGoalPct: getStat('fieldGoalPct'),
        threePointMade: getStat('threePointFieldGoalsMade'),
        threePointAttempted: getStat('threePointFieldGoalsAttempted'),
        threePointPct: getStat('threePointFieldGoalPct'),
        freeThrowsMade: getStat('freeThrowsMade'),
        freeThrowsAttempted: getStat('freeThrowsAttempted'),
        freeThrowPct: getStat('freeThrowPct'),
        rebounds: getStat('totalRebounds'),
        offensiveRebounds: getStat('offensiveRebounds'),
        defensiveRebounds: getStat('defensiveRebounds'),
        assists: getStat('assists'),
        steals: getStat('steals'),
        blocks: getStat('blocks'),
        turnovers: getStat('turnovers'),
        personalFouls: getStat('fouls'),
        totalPoints: getStat('points') || getStat('totalPoints'),
        fastBreakPoints: getStat('fastBreakPoints') || null,
        pointsInPaint: getStat('pointsInPaint') || null,
        pointsOffTurnovers: getStat('pointsOffTurnovers') || null,
      };
    };
    teamStats = {
      home: parseTeam(teams.find((t) => t.homeAway === 'home') || teams[1]),
      away: parseTeam(teams.find((t) => t.homeAway === 'away') || teams[0]),
    };
  }

  let playerStats: GamePlayerStatsGroup | null = null;
  let leaders: GameLeadersData | null = null;
  if (summary.boxscore?.players?.length >= 2) {
    const playersData: any[] = summary.boxscore.players;
    const parseGroup = (teamData: any) => {
      const teamId = espnIdToSlug(String(teamData.team?.id || ''));
      const teamName = teamData.team?.displayName || '';
      const allPlayers: GamePlayerStats[] = [];
      for (const statGroup of teamData.statistics || []) {
        const statLabels: string[] = statGroup.labels || [];
        for (const athlete of statGroup.athletes || []) {
          const stats: string[] = athlete.stats || [];
          const getIdx = (label: string) => {
            const idx = statLabels.indexOf(label);
            return idx >= 0 ? stats[idx] : '0';
          };
          allPlayers.push({
            playerId: String(athlete.athlete?.id || ''),
            playerName: athlete.athlete?.displayName || athlete.athlete?.shortName || '',
            position: athlete.athlete?.position?.abbreviation || '',
            headshot: athlete.athlete?.headshot?.href || null,
            teamId,
            starter: athlete.starter ?? false,
            minutes: getIdx('MIN') || '0',
            points: parseInt(getIdx('PTS'), 10) || 0,
            rebounds: parseInt(getIdx('REB'), 10) || 0,
            offensiveRebounds: parseInt(getIdx('OREB'), 10) || 0,
            defensiveRebounds: parseInt(getIdx('DREB'), 10) || 0,
            assists: parseInt(getIdx('AST'), 10) || 0,
            steals: parseInt(getIdx('STL'), 10) || 0,
            blocks: parseInt(getIdx('BLK'), 10) || 0,
            turnovers: parseInt(getIdx('TO'), 10) || 0,
            personalFouls: parseInt(getIdx('PF'), 10) || 0,
            plusMinus: (() => {
              const parsed = parseInt(getIdx('+/-'), 10);
              return Number.isNaN(parsed) ? null : parsed;
            })(),
            fieldGoalsMade: parseInt((getIdx('FG') || '0-0').split('-')[0], 10) || 0,
            fieldGoalsAttempted: parseInt((getIdx('FG') || '0-0').split('-')[1], 10) || 0,
            threePointMade: parseInt((getIdx('3PT') || '0-0').split('-')[0], 10) || 0,
            threePointAttempted: parseInt((getIdx('3PT') || '0-0').split('-')[1], 10) || 0,
            freeThrowsMade: parseInt((getIdx('FT') || '0-0').split('-')[0], 10) || 0,
            freeThrowsAttempted: parseInt((getIdx('FT') || '0-0').split('-')[1], 10) || 0,
          });
        }
      }
      return {
        teamId,
        teamName,
        starters: allPlayers.filter((p) => p.starter),
        bench: allPlayers.filter((p) => !p.starter),
      };
    };

    const homeData = playersData.find((p) => p.homeAway === 'home') || playersData[1];
    const awayData = playersData.find((p) => p.homeAway === 'away') || playersData[0];
    playerStats = {
      home: parseGroup(homeData),
      away: parseGroup(awayData),
    };

    const findLeader = (
      group: { teamId: string; starters: GamePlayerStats[]; bench: GamePlayerStats[] },
      stat: 'points' | 'rebounds' | 'assists',
    ): GameLeader => {
      const top = [...group.starters, ...group.bench].sort((a, b) => b[stat] - a[stat])[0];
      const labels = { points: 'PTS', rebounds: 'REB', assists: 'AST' };
      return {
        playerId: top?.playerId || '',
        playerName: top?.playerName || '',
        headshot: top?.headshot || null,
        teamId: group.teamId,
        value: top?.[stat] || 0,
        displayValue: `${top?.[stat] || 0} ${labels[stat]}`,
      };
    };

    leaders = {
      points: { home: findLeader(playerStats.home, 'points'), away: findLeader(playerStats.away, 'points') },
      rebounds: { home: findLeader(playerStats.home, 'rebounds'), away: findLeader(playerStats.away, 'rebounds') },
      assists: { home: findLeader(playerStats.home, 'assists'), away: findLeader(playerStats.away, 'assists') },
    };
  }

  return {
    summary: gameSummary,
    teamStats,
    leaders,
    playerStats,
    preview: null,
  };
}

export async function espnFetchGamePlays(gameId: string, limit = 50): Promise<GamePlayByPlayEvent[]> {
  const summary = await espnFetchJson<any>(
    `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${encodeURIComponent(gameId)}`,
    15,
  );
  const plays: any[] = summary?.plays || [];
  const categorize = (play: any): PlayEventType => {
    const type = (play.type?.text || play.type?.description || '').toLowerCase();
    const text = (play.text || '').toLowerCase();
    if (type.includes('three point') || text.includes('three point') || text.includes('3pt')) return 'three-pointer';
    if (type.includes('free throw') || text.includes('free throw')) return 'free-throw';
    if (type.includes('field goal') || text.includes('makes') || text.includes('layup') || text.includes('dunk') || text.includes('shot')) return 'field-goal';
    if (type.includes('rebound') || text.includes('rebound')) return 'rebound';
    if (type.includes('assist') || text.includes('assist')) return 'assist';
    if (type.includes('steal') || text.includes('steal')) return 'steal';
    if (type.includes('block') || text.includes('block')) return 'block';
    if (type.includes('turnover') || text.includes('turnover')) return 'turnover';
    if (type.includes('foul') || text.includes('foul')) return 'foul';
    if (type.includes('timeout') || text.includes('timeout')) return 'timeout';
    if (type.includes('substitution') || text.includes('enters')) return 'substitution';
    if (type.includes('jump ball') || text.includes('jump ball')) return 'jump-ball';
    if (type.includes('violation') || text.includes('violation')) return 'violation';
    return 'other';
  };

  return plays
    .filter((p) => p.text)
    .map(
      (play): GamePlayByPlayEvent => ({
        id: String(play.id || Math.random()),
        clock: play.clock?.displayValue || play.displayClock || '',
        period: play.period?.number || play.period || 0,
        description: play.text || '',
        teamId: play.team?.id ? espnIdToSlug(String(play.team.id)) : null,
        type: categorize(play),
        scoreValue: play.scoringPlay ? play.scoreValue || null : null,
        homeScore: play.homeScore || 0,
        awayScore: play.awayScore || 0,
        isScoring: Boolean(play.scoringPlay),
      }),
    )
    .reverse()
    .slice(0, limit);
}

// ── Standings ──
export async function espnFetchStandings(conference?: 'east' | 'west'): Promise<StandingsTeam[]> {
  const data = await espnFetchJson<{ children?: any[] }>(
    'https://site.web.api.espn.com/apis/v2/sports/basketball/nba/standings',
    300,
  );
  if (!data?.children) return [];

  const entries: StandingsTeam[] = [];
  for (const conf of data.children) {
    const confName: 'east' | 'west' = conf.name?.toLowerCase().includes('east') ? 'east' : 'west';
    const confEntries: StandingsTeam[] = (conf.standings?.entries || []).map((entry: any, idx: number) => {
      const getStat = (name: string) => entry.stats?.find((s: any) => s.name === name)?.value ?? 0;
      const getDisplay = (name: string) => entry.stats?.find((s: any) => s.name === name)?.displayValue ?? '-';
      return {
        teamId: espnIdToSlug(String(entry.team?.id || '')),
        teamName: entry.team?.displayName || '',
        teamAbbr: entry.team?.abbreviation || '',
        teamLogo: entry.team?.logos?.[0]?.href || '',
        conference: confName,
        wins: Number(getStat('wins')) || 0,
        losses: Number(getStat('losses')) || 0,
        pct: Number(getStat('winPercent')) || 0,
        gamesBehind: String(getDisplay('gamesBehind')),
        streak: String(getDisplay('streak')),
        last10: String(getDisplay('Last Ten Games')),
        homeRecord: String(getDisplay('Home')),
        awayRecord: String(getDisplay('Road')),
        seed: idx + 1,
      };
    });

    confEntries.sort((a, b) => (b.pct !== a.pct ? b.pct - a.pct : b.wins - a.wins));
    confEntries.forEach((e, idx) => {
      e.seed = idx + 1;
    });
    entries.push(...confEntries);
  }

  return conference ? entries.filter((e) => e.conference === conference) : entries;
}

// ── Team Roster ──
export async function espnFetchTeamRoster(teamId: string): Promise<RosterPlayer[]> {
  const espnId = slugToEspnId(teamId);
  const data = await espnFetchJson<{ athletes?: any[] }>(
    `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${encodeURIComponent(espnId)}/roster`,
    3600,
  );
  if (!data?.athletes) return [];

  return data.athletes.map((a) => ({
    externalId: String(a.id),
    name: a.fullName || a.displayName || '',
    jersey: a.jersey || '-',
    position: a.position?.abbreviation || '-',
    headshot: a.headshot?.href || '',
    height: feetInchesToMetric(a.displayHeight || '-'),
    weight: lbsToKg(a.displayWeight || '-'),
    age: a.age || 0,
    country: translateCountry(a.birthPlace?.country || 'USA'),
  }));
}

export async function espnFetchPlayerSeasonStats(playerId: string) {
  const data = await espnFetchJson<{
    statistics?: {
      names?: string[];
      splits?: Array<{ displayName?: string; stats?: string[] }>;
    };
  }>(
    `https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/${playerId}/overview`,
    1800,
  );

  const names = data?.statistics?.names;
  const split =
    data?.statistics?.splits?.find((s) => s.displayName?.toLowerCase().includes('regular')) ||
    data?.statistics?.splits?.[0];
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
  const season = `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;

  return {
    season,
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
}

// ── Player Details & Search ──
export async function espnFetchPlayerDetail(
  playerId: string,
  includeStats = true,
): Promise<PlayerDetail | null> {
  if (!/^\d+$/.test(playerId)) {
    const query = decodeURIComponent(playerId).replace(/[-_]+/g, ' ').trim();
    return espnSearchPlayer(query);
  }

  const [a, seasonStats] = await Promise.all([
    espnFetchJson<any>(
      `https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/athletes/${playerId}`,
      3600,
    ),
    includeStats ? espnFetchPlayerSeasonStats(playerId) : Promise.resolve(null),
  ]);
  if (!a) return null;

  let espnTeamId = 'free-agent';
  if (a.team?.$ref) {
    const match = String(a.team.$ref).match(/teams\/(\d+)/);
    if (match) espnTeamId = match[1];
  }

  const teamSlug = espnIdToSlug(espnTeamId);
  const teamMapping = bySlug.get(teamSlug);

  return {
    externalId: String(a.id),
    name: a.fullName || a.displayName || '',
    jersey: a.jersey || '-',
    position: a.position?.abbreviation || '-',
    headshot: a.headshot?.href || '',
    height: feetInchesToMetric(a.displayHeight || '-'),
    weight: lbsToKg(a.displayWeight || '-'),
    age: a.age || 0,
    country: translateCountry(a.birthPlace?.country || 'USA'),
    draftInfo: a.draft?.displayText || null,
    experience: a.experience?.years ?? null,
    teamId: teamSlug,
    teamName: teamMapping?.name || 'Free Agent',
    teamAbbr: teamMapping?.espnAbbr || '-',
    teamLogo: teamMapping
      ? `https://a.espncdn.com/i/teamlogos/nba/500/${teamMapping.espnAbbr.toLowerCase()}.png`
      : '',
    seasonStats,
  };
}

export async function espnSearchPlayers(query: string, limit = 6): Promise<PlayerDetail[]> {
  const search = async (q: string) => {
    const data = await espnFetchJson<{ items?: any[] }>(
      `https://site.api.espn.com/apis/common/v3/search?region=us&lang=en&query=${encodeURIComponent(q)}&limit=25&type=player`,
      300,
    );
    return (data?.items || []).filter((a) => String(a.uid || '').includes('s:40'));
  };

  let targets = await search(query);
  if (targets.length === 0 && !query.toLowerCase().includes('nba')) {
    targets = await search(`${query} nba`);
  }

  const ids: string[] = [];
  for (const t of targets) {
    const match = String(t?.uid || '').match(/~a:(\d+)/);
    if (match && !ids.includes(match[1])) {
      ids.push(match[1]);
    }
    if (ids.length >= limit) break;
  }

  if (ids.length === 0) return [];
  const players = await Promise.all(ids.map((id) => espnFetchPlayerDetail(id, false)));
  return players.filter((p): p is PlayerDetail => p !== null);
}

export async function espnSearchPlayer(query: string): Promise<PlayerDetail | null> {
  const list = await espnSearchPlayers(query, 1);
  return list[0] ?? null;
}

// ── News ──
function mapEspnArticle(article: any): Article {
  let category: Article['category'] = 'news';
  const desc = article.categories?.[0]?.description?.toLowerCase();
  if (desc === 'análise') category = 'analysis';
  else if (desc === 'feature' || desc === 'destaque') category = 'feature';
  if (article.type === 'Media') category = 'highlight';

  const body = article.story || article.description || article.headline || '';
  return {
    id: String(article.id),
    slug: String(article.id),
    title: article.headline || '',
    summary: article.description || article.headline || '',
    content: article.story || article.description || '',
    coverImage: article.images?.[0]?.url || null,
    publishedAt: article.published || new Date().toISOString(),
    author: { id: 'espn', name: article.byline || 'ESPN Brasil' },
    tags: article.categories
      ? article.categories.map((c: any) => c.description).filter(Boolean)
      : ['NBA'],
    link: article.links?.web?.href,
    sourceUrl: article.links?.web?.href,
    category,
    readTimeMinutes: Math.max(1, Math.ceil(body.length / 1000)),
    source: 'espn-ingested',
    status: 'published',
    relatedTeams: [],
    relatedPlayers: [],
  };
}

export async function espnFetchNews(): Promise<Article[]> {
  const data = await espnFetchJson<{ articles?: any[] }>(
    'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/news?limit=30&lang=pt&region=br',
    300,
  );
  if (!data?.articles) return [];
  return data.articles
    .filter((a) => a.images?.length > 0 && a.images[0]?.url)
    .slice(0, 12)
    .map(mapEspnArticle);
}

export async function espnFetchNewsArticle(slug: string): Promise<Article | null> {
  const data = await espnFetchJson<{ articles?: any[] }>(
    'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/news?limit=50&lang=pt&region=br',
    300,
  );
  const found = data?.articles?.find((a) => String(a.id) === slug);
  return found ? mapEspnArticle(found) : null;
}
