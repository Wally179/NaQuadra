// ============================================================
// Na Quadra — Personalization Service
// ============================================================
import { Injectable, Logger } from '@nestjs/common';
import type { NormalizedArticle, GameSummary } from '@naquadra/types';

interface UserPrefsForScoring {
  favoriteTeamId?: string | null;
  followedTeamIds?: string[];
  favoritePlayerIds?: string[];
}

const TEAM_KEYWORDS: Record<string, string[]> = {
  atl: ['hawks', 'atlanta'],
  bos: ['celtics', 'boston'],
  bkn: ['nets', 'brooklyn'],
  cha: ['hornets', 'charlotte'],
  chi: ['bulls', 'chicago'],
  cle: ['cavaliers', 'cavs', 'cleveland'],
  dal: ['mavericks', 'mavs', 'dallas'],
  den: ['nuggets', 'denver'],
  det: ['pistons', 'detroit'],
  gsw: ['warriors', 'golden state'],
  hou: ['rockets', 'houston'],
  ind: ['pacers', 'indiana'],
  lac: ['clippers'],
  lal: ['lakers'],
  mem: ['grizzlies', 'memphis'],
  mia: ['heat', 'miami'],
  mil: ['bucks', 'milwaukee'],
  min: ['timberwolves', 'wolves', 'minnesota'],
  nop: ['pelicans', 'new orleans'],
  nyk: ['knicks', 'new york'],
  okc: ['thunder', 'oklahoma'],
  orl: ['magic', 'orlando'],
  phi: ['76ers', 'sixers', 'philadelphia'],
  phx: ['suns', 'phoenix'],
  por: ['blazers', 'trail blazers', 'portland'],
  sac: ['kings', 'sacramento'],
  sas: ['spurs', 'san antonio'],
  tor: ['raptors', 'toronto'],
  uta: ['jazz', 'utah'],
  wsh: ['wizards', 'washington'],
};

function matchesTeamText(text: string, slug: string): boolean {
  const keywords = TEAM_KEYWORDS[slug];
  if (!keywords) return false;
  return keywords.some((kw) => new RegExp(`\\b${kw}\\b`, 'i').test(text));
}

@Injectable()
export class PersonalizationService {
  private readonly logger = new Logger(PersonalizationService.name);

  // ── Relevance Scoring ──

  public calculateArticleRelevance(article: NormalizedArticle, prefs: UserPrefsForScoring): number {
    let score = 0;

    const favoriteTeam = prefs.favoriteTeamId?.toLowerCase();
    const followedTeams = prefs.followedTeamIds?.map(id => id.toLowerCase()) || [];
    const favoritePlayers = prefs.favoritePlayerIds?.map(id => id.toLowerCase()) || [];

    // Check Teams
    if (favoriteTeam && article.relatedTeams?.includes(favoriteTeam)) {
      score += 100;
    }

    let hasFollowedTeam = false;
    for (const team of followedTeams) {
      if (article.relatedTeams?.includes(team)) {
        hasFollowedTeam = true;
        break;
      }
    }
    if (hasFollowedTeam) score += 50;

    // Check Players
    let hasFavoritePlayer = false;
    for (const player of favoritePlayers) {
      if (article.relatedPlayers?.includes(player)) {
        hasFavoritePlayer = true;
        break;
      }
    }
    if (hasFavoritePlayer) score += 75;

    // Textual heuristics using full team names/cities with word boundaries
    const textToSearch = `${article.title} ${article.summary || ''} ${article.content || ''}`;

    if (favoriteTeam && score < 100 && matchesTeamText(textToSearch, favoriteTeam)) {
      score += 60;
    }

    if (!hasFollowedTeam && followedTeams.some((team) => matchesTeamText(textToSearch, team))) {
      score += 35;
    }

    return score;
  }

  public sortNewsByRelevance(articles: NormalizedArticle[], prefs: UserPrefsForScoring): NormalizedArticle[] {
    if (!prefs.favoriteTeamId && (!prefs.followedTeamIds || prefs.followedTeamIds.length === 0) && (!prefs.favoritePlayerIds || prefs.favoritePlayerIds.length === 0)) {
      return articles; // No preferences, return as is
    }

    return [...articles].sort((a, b) => {
      const scoreA = this.calculateArticleRelevance(a, prefs);
      const scoreB = this.calculateArticleRelevance(b, prefs);
      
      if (scoreA !== scoreB) {
        return scoreB - scoreA; // Descending
      }
      
      // Fallback to date
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });
  }

  public sortGamesByRelevance(games: GameSummary[], prefs: UserPrefsForScoring): GameSummary[] {
    if (!prefs.favoriteTeamId && (!prefs.followedTeamIds || prefs.followedTeamIds.length === 0)) {
      return games;
    }

    const favoriteTeam = prefs.favoriteTeamId?.toLowerCase();
    const followedTeams = prefs.followedTeamIds?.map(id => id.toLowerCase()) || [];

    return [...games].sort((a, b) => {
      const isAFav = a.homeTeam.id.toLowerCase() === favoriteTeam || a.awayTeam.id.toLowerCase() === favoriteTeam;
      const isBFav = b.homeTeam.id.toLowerCase() === favoriteTeam || b.awayTeam.id.toLowerCase() === favoriteTeam;

      if (isAFav && !isBFav) return -1;
      if (!isAFav && isBFav) return 1;

      const isAFollowed = followedTeams.includes(a.homeTeam.id.toLowerCase()) || followedTeams.includes(a.awayTeam.id.toLowerCase());
      const isBFollowed = followedTeams.includes(b.homeTeam.id.toLowerCase()) || followedTeams.includes(b.awayTeam.id.toLowerCase());

      if (isAFollowed && !isBFollowed) return -1;
      if (!isAFollowed && isBFollowed) return 1;

      // Maintain original order (usually chronological)
      return 0;
    });
  }
}
