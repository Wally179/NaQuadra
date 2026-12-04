// ============================================================
// Na Quadra — Pre-Game AI Prediction Analysis Service
// Combines ESPN betting signals (spread, O/U, moneyline),
// ESPN BPI win probability, standings, recent form, H2H and
// injury reports with Groq (Llama 3) to generate structured
// Portuguese tactical analysis + hybrid MongoDB/memory cache.
// ============================================================
import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import {
  EspnService,
  type EspnPreGameSignals,
  type NormalizedScore,
  type NormalizedStandingsEntry,
} from '../espn/espn.service';
import {
  PreGameAnalysis,
  type PreGameAnalysisDocument,
} from './schemas/pre-game-analysis.schema';
import type {
  BettingMarketSignals,
  PlayerInjuryReport,
  PredictionConfidence,
  PreGameKeyFactor,
  PreGamePredictionAnalysis,
  RecentGameResult,
} from '@naquadra/types';

interface MemoryCacheEntry {
  data: PreGamePredictionAnalysis;
  expiresAtMs: number;
}

interface GroqAnalysisPayload {
  headline?: string;
  tacticalSummary?: string;
  projectedPaceOrTotal?: string | null;
  confidence?: string;
  keyFactors?: Array<{
    title?: string;
    detail?: string;
    advantage?: string;
  }>;
  injuryImpactSummary?: string;
}

const CONFIDENCE_LABELS: Record<PredictionConfidence, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
};

@Injectable()
export class PreGameAnalysisService {
  private readonly logger = new Logger(PreGameAnalysisService.name);
  private readonly memoryCache = new Map<string, MemoryCacheEntry>();
  private readonly inFlight = new Map<string, Promise<PreGamePredictionAnalysis | null>>();

  private readonly groqApiKey: string;
  private readonly groqModel: string;
  private readonly groqBaseUrl: string;
  private readonly ttlMs: number;

  constructor(
    private readonly config: ConfigService,
    private readonly espnService: EspnService,
    @Optional()
    @InjectModel(PreGameAnalysis.name)
    private readonly analysisModel?: Model<PreGameAnalysisDocument>,
  ) {
    this.groqApiKey = this.config.get<string>('ai.groqApiKey') || '';
    this.groqModel = this.config.get<string>('ai.groqModel') || 'openai/gpt-oss-120b';
    this.groqBaseUrl = this.config.get<string>('ai.groqBaseUrl') || 'https://api.groq.com/openai/v1';
    const ttlHours = this.config.get<number>('ai.analysisTtlHours') || 3;
    this.ttlMs = ttlHours * 60 * 60 * 1000;

    if (!this.groqApiKey) {
      this.logger.warn('GROQ_API_KEY não configurada — análises pré-jogo usarão o motor estatístico de fallback.');
    }
    if (this.analysisModel) {
      this.logger.log('Cache híbrido ativo para análises pré-jogo (Memória + MongoDB).');
    } else {
      this.logger.log('Cache em memória ativo para análises pré-jogo (MongoDB desabilitado).');
    }
  }

  async getAnalysis(eventId: string): Promise<PreGamePredictionAnalysis | null> {
    // 1. L1 Cache (memory)
    const memHit = this.getFromMemory(eventId);
    if (memHit) return memHit;

    // 2. Deduplicate concurrent requests for the same game
    const pending = this.inFlight.get(eventId);
    if (pending) return pending;

    const promise = this.resolveAnalysis(eventId).finally(() => {
      this.inFlight.delete(eventId);
    });
    this.inFlight.set(eventId, promise);
    return promise;
  }

  private async resolveAnalysis(eventId: string): Promise<PreGamePredictionAnalysis | null> {
    // 2a. L2 Cache (MongoDB, when enabled)
    const dbHit = await this.getFromMongo(eventId);
    if (dbHit) {
      this.setMemory(eventId, dbHit);
      return dbHit;
    }

    // 3. Fetch real-time ESPN summary + standings in parallel
    const [summary, standings] = await Promise.all([
      this.espnService.getEventSummary(eventId),
      this.espnService.getStandings(),
    ]);

    if (!summary) return null;

    const game = this.espnService.normalizeEventFromSummary(eventId, summary);
    if (!game) return null;

    const signals = this.espnService.extractPreGameSignals(summary);
    const homeStanding = standings.find((s) => s.teamId === game.homeTeamId) ?? null;
    const awayStanding = standings.find((s) => s.teamId === game.awayTeamId) ?? null;

    // 4. Compute blended win probabilities & baseline confidence
    const winProbability = this.computeBlendedWinProbability(
      game,
      signals,
      homeStanding,
      awayStanding,
    );
    const homeFavored = winProbability.home >= winProbability.away;
    const favoredTeamId = homeFavored ? game.homeTeamId : game.awayTeamId;
    const favoredTeamAbbr = homeFavored ? game.homeTeamAbbr : game.awayTeamAbbr;
    const baselineConfidence = this.computeBaselineConfidence(winProbability, signals.marketSignals);

    const now = new Date();
    const expiresAtDate = new Date(now.getTime() + this.ttlMs);

    // 5. Try Groq Llama 3 analysis, falling back cleanly to statistical engine
    let analysis: PreGamePredictionAnalysis;
    const groqResult = this.groqApiKey
      ? await this.generateWithGroq(
          game,
          signals,
          homeStanding,
          awayStanding,
          winProbability,
          favoredTeamAbbr,
          baselineConfidence,
        )
      : null;

    if (groqResult) {
      const confidence = this.normalizeConfidence(groqResult.confidence) ?? baselineConfidence;
      analysis = {
        gameId: eventId,
        generatedAt: now.toISOString(),
        expiresAt: expiresAtDate.toISOString(),
        source: 'groq-ai',
        model: this.groqModel,
        winProbability,
        favoredTeamId,
        favoredTeamAbbr,
        confidence,
        confidenceLabel: CONFIDENCE_LABELS[confidence],
        projectedPaceOrTotal:
          groqResult.projectedPaceOrTotal ||
          this.buildPaceLabel(signals.marketSignals?.overUnder ?? null),
        headline: groqResult.headline!,
        tacticalSummary: groqResult.tacticalSummary!,
        keyFactors: groqResult.keyFactors!,
        injuryImpactSummary: groqResult.injuryImpactSummary!,
        injuries: signals.injuries,
        marketSignals: signals.marketSignals,
      };
    } else {
      analysis = this.buildStatisticalFallback(
        eventId,
        now,
        expiresAtDate,
        game,
        signals,
        homeStanding,
        awayStanding,
        winProbability,
        favoredTeamId,
        favoredTeamAbbr,
        baselineConfidence,
      );
    }

    // 6. Store in L1 memory + L2 MongoDB (when available)
    this.setMemory(eventId, analysis);
    await this.saveToMongo(eventId, analysis, expiresAtDate);

    return analysis;
  }

  // ── Blended Win Probability (Market Odds + ESPN BPI + Season/Form fallback) ──
  private computeBlendedWinProbability(
    game: NormalizedScore,
    signals: EspnPreGameSignals,
    homeStanding: NormalizedStandingsEntry | null,
    awayStanding: NormalizedStandingsEntry | null,
  ): { home: number; away: number } {
    const m = signals.marketSignals;
    const marketHome = m?.homeImpliedProbability ?? null;
    const bpiHome = m?.espnBpiHomeWinPct ?? null;

    let rawHome: number;

    if (marketHome !== null && bpiHome !== null) {
      // Market odds usually price in breaking injury/lineup news fastest (60/40 blend)
      rawHome = marketHome * 0.6 + bpiHome * 0.4;
    } else if (marketHome !== null) {
      rawHome = marketHome;
    } else if (bpiHome !== null) {
      rawHome = bpiHome;
    } else {
      // Fallback heuristic: season win% + NBA home-court edge (~3.5%) + last-5 form
      const homePct = homeStanding?.pct ?? this.parseRecordPct(game.homeRecord);
      const awayPct = awayStanding?.pct ?? this.parseRecordPct(game.awayRecord);
      const homeForm = this.recentWinRate(signals.recentForm.home);
      const awayForm = this.recentWinRate(signals.recentForm.away);

      const strengthDiff = (homePct - awayPct) * 55;
      const formDiff =
        homeForm !== null && awayForm !== null ? (homeForm - awayForm) * 10 : 0;
      const homeCourtEdge = 3.5;

      rawHome = 50 + strengthDiff + formDiff + homeCourtEdge;
    }

    const clampedHome = Math.min(95, Math.max(5, Math.round(rawHome * 10) / 10));
    const clampedAway = Math.round((100 - clampedHome) * 10) / 10;

    return { home: clampedHome, away: clampedAway };
  }

  private computeBaselineConfidence(
    winProbability: { home: number; away: number },
    market: BettingMarketSignals | null,
  ): PredictionConfidence {
    const probGap = Math.abs(winProbability.home - winProbability.away);
    const absSpread = market?.spread !== null && market?.spread !== undefined ? Math.abs(market.spread) : 0;

    if (probGap >= 22 || absSpread >= 7) return 'high';
    if (probGap >= 9 || absSpread >= 3) return 'medium';
    return 'low';
  }

  // ── Groq LLM Call (OpenAI-compatible endpoint) ──
  private async generateWithGroq(
    game: NormalizedScore,
    signals: EspnPreGameSignals,
    homeStanding: NormalizedStandingsEntry | null,
    awayStanding: NormalizedStandingsEntry | null,
    winProbability: { home: number; away: number },
    favoredTeamAbbr: string,
    baselineConfidence: PredictionConfidence,
  ): Promise<{
    headline: string;
    tacticalSummary: string;
    projectedPaceOrTotal: string | null;
    confidence: string | undefined;
    keyFactors: PreGameKeyFactor[];
    injuryImpactSummary: string;
  } | null> {
    const contextPayload = this.buildPromptContext(
      game,
      signals,
      homeStanding,
      awayStanding,
      winProbability,
      favoredTeamAbbr,
      baselineConfidence,
    );

    const systemPrompt = [
      'Você é um analista sênior de NBA do portal brasileiro "Na Quadra".',
      'Sua tarefa é produzir uma análise pré-jogo editorial, objetiva e aprofundada em português do Brasil,',
      'combinando métricas de mercado (spread, total de pontos O/U, probabilidade implícita), modelo ESPN BPI, campanha, momento recente e relatório de lesões.',
      'Regras estritas:',
      '- NUNCA invente estatísticas, lesões, jogadores ou placares que não estejam no JSON fornecido.',
      '- NÃO dê ordens de aposta nem promessas de lucro; trate odds/spread/total como indicadores analíticos do mercado.',
      '- Escreva em português natural, fluido e direto, como um comentarista especializado em basquete.',
      '- Responda EXCLUSIVAMENTE com um objeto JSON válido seguindo exatamente o schema solicitado.',
    ].join('\n');

    const userPrompt = `Analise o confronto pré-jogo abaixo e retorne um JSON com exatamente estas chaves:
{
  "headline": "Frase curta e impactante (máx 90 caracteres) resumindo a narrativa principal do jogo",
  "tacticalSummary": "2 parágrafos curtos separados por \\n\\n (total 450-750 caracteres) com leitura tática do duelo, momento das equipes, mando de quadra e o que as linhas de mercado/projeção indicam",
  "projectedPaceOrTotal": "Resumo curto do ritmo/pontuação esperada usando a linha Over/Under se existir (ex: 'Ritmo acelerado · Linha de 226.5 pts') ou null",
  "confidence": "low" | "medium" | "high",
  "keyFactors": [
    {
      "title": "Título curto do fator (máx 40 caracteres)",
      "detail": "Explicação objetiva em 1 frase curta (máx 150 caracteres)",
      "advantage": "home" | "away" | "neutral"
    }
  ],
  "injuryImpactSummary": "1 parágrafo objetivo (máx 320 caracteres) avaliando o impacto real dos desfalques listados para ambos os times. Se não houver lesões relevantes, informe claramente que os elencos chegam saudáveis."
}

Regras adicionais:
- Retorne exatamente 3 ou 4 itens em "keyFactors".
- Em "advantage", use "home" se o fator favorece ${game.homeTeamAbbr}, "away" se favorece ${game.awayTeamAbbr}, ou "neutral" se equilibrado.

DADOS DO CONFRONTO:
${JSON.stringify(contextPayload, null, 2)}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14_000);

    try {
      const res = await fetch(`${this.groqBaseUrl}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.groqApiKey}`,
        },
        body: JSON.stringify({
          model: this.groqModel,
          temperature: 0.35,
          max_tokens: 2200,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        this.logger.warn(`Groq API error ${res.status}: ${errBody.slice(0, 200)}`);
        return null;
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = json?.choices?.[0]?.message?.content;
      if (!rawContent) return null;

      const parsed = JSON.parse(rawContent) as GroqAnalysisPayload;
      if (!parsed.headline || !parsed.tacticalSummary) return null;

      const keyFactors: PreGameKeyFactor[] = Array.isArray(parsed.keyFactors)
        ? parsed.keyFactors
            .filter((f) => f && typeof f.title === 'string' && typeof f.detail === 'string')
            .slice(0, 4)
            .map((f) => ({
              title: f.title!.trim(),
              detail: f.detail!.trim(),
              advantage:
                f.advantage === 'home' || f.advantage === 'away' || f.advantage === 'neutral'
                  ? f.advantage
                  : 'neutral',
            }))
        : [];

      if (keyFactors.length === 0) return null;

      return {
        headline: parsed.headline.trim(),
        tacticalSummary: parsed.tacticalSummary.trim(),
        projectedPaceOrTotal:
          typeof parsed.projectedPaceOrTotal === 'string' && parsed.projectedPaceOrTotal.trim()
            ? parsed.projectedPaceOrTotal.trim()
            : null,
        confidence: parsed.confidence,
        keyFactors,
        injuryImpactSummary:
          typeof parsed.injuryImpactSummary === 'string' && parsed.injuryImpactSummary.trim()
            ? parsed.injuryImpactSummary.trim()
            : this.buildFallbackInjurySummary(game, signals.injuries),
      };
    } catch (error) {
      this.logger.warn(`Groq request failed for game ${game.externalId}: ${(error as Error).message}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private buildPromptContext(
    game: NormalizedScore,
    signals: EspnPreGameSignals,
    homeStanding: NormalizedStandingsEntry | null,
    awayStanding: NormalizedStandingsEntry | null,
    winProbability: { home: number; away: number },
    favoredTeamAbbr: string,
    baselineConfidence: PredictionConfidence,
  ) {
    const formatForm = (list: RecentGameResult[]) =>
      list.map((g) => `${g.result === 'W' ? 'V' : 'D'} ${g.score} ${g.isHome ? 'vs' : '@'} ${g.opponentName}`);

    const formatInjuries = (list: PlayerInjuryReport[]) =>
      list.map((i) => ({
        player: i.playerName,
        position: i.position,
        status: i.statusLabel,
        reason: i.reason,
      }));

    return {
      matchup: `${game.awayTeamName} (${game.awayTeamAbbr}) @ ${game.homeTeamName} (${game.homeTeamAbbr})`,
      venue: game.venue,
      seriesInfo: game.seriesInfo,
      blendedWinProbability: {
        away: `${game.awayTeamAbbr} ${winProbability.away}%`,
        home: `${game.homeTeamAbbr} ${winProbability.home}%`,
        favored: favoredTeamAbbr,
        baselineConfidence,
      },
      marketAndModelMetrics: signals.marketSignals,
      awayTeam: {
        name: game.awayTeamName,
        abbr: game.awayTeamAbbr,
        record: game.awayRecord,
        conferenceSeed: awayStanding ? `${awayStanding.seed}º (${awayStanding.conference})` : null,
        awayRecord: awayStanding?.awayRecord ?? null,
        last10: awayStanding?.last10 ?? null,
        streak: awayStanding?.streak ?? null,
        lastFiveGames: formatForm(signals.recentForm.away),
        seasonLeaders: signals.teamLeaders.away,
        injuries: formatInjuries(signals.injuries.away),
      },
      homeTeam: {
        name: game.homeTeamName,
        abbr: game.homeTeamAbbr,
        record: game.homeRecord,
        conferenceSeed: homeStanding ? `${homeStanding.seed}º (${homeStanding.conference})` : null,
        homeRecord: homeStanding?.homeRecord ?? null,
        last10: homeStanding?.last10 ?? null,
        streak: homeStanding?.streak ?? null,
        lastFiveGames: formatForm(signals.recentForm.home),
        seasonLeaders: signals.teamLeaders.home,
        injuries: formatInjuries(signals.injuries.home),
      },
      seasonHeadToHead: signals.seasonSeries.map((h) => ({
        date: h.date,
        score: `${h.awayTeamId.toUpperCase()} ${h.awayScore} - ${h.homeScore} ${h.homeTeamId.toUpperCase()}`,
        winner: h.winnerId.toUpperCase(),
      })),
    };
  }

  // ── Deterministic Statistical Fallback ──
  private buildStatisticalFallback(
    eventId: string,
    now: Date,
    expiresAtDate: Date,
    game: NormalizedScore,
    signals: EspnPreGameSignals,
    homeStanding: NormalizedStandingsEntry | null,
    awayStanding: NormalizedStandingsEntry | null,
    winProbability: { home: number; away: number },
    favoredTeamId: string,
    favoredTeamAbbr: string,
    confidence: PredictionConfidence,
  ): PreGamePredictionAnalysis {
    const homeFavored = winProbability.home >= winProbability.away;
    const favName = homeFavored ? game.homeTeamName : game.awayTeamName;
    const favProb = homeFavored ? winProbability.home : winProbability.away;
    const probGap = Math.abs(winProbability.home - winProbability.away);
    const market = signals.marketSignals;

    const locationLabel = game.venue ? `no ${game.venue}` : `na casa do ${game.homeTeamName}`;
    const headline =
      probGap < 6
        ? `Duelo aberto ${locationLabel} com leve vantagem para ${favoredTeamAbbr}`
        : `${favName} chega como favorito (${favProb.toFixed(0)}%) no confronto`;

    const paragraphs: string[] = [];
    const marketPart = market?.spreadDisplay
      ? `As linhas de referência apontam ${market.spreadDisplay}${market.overUnder ? ` e projeção total de ${market.overUnder} pontos` : ''}.`
      : `Os modelos estatísticos projetam ${favProb.toFixed(1)}% de probabilidade de vitória para o ${favName}.`;

    paragraphs.push(
      `${game.awayTeamName} (${game.awayRecord}) visita o ${game.homeTeamName} (${game.homeRecord}) em um confronto onde os indicadores combinados de mercado e desempenho colocam o ${favName} à frente. ${marketPart}`,
    );

    const homeFormWins = signals.recentForm.home.filter((g) => g.result === 'W').length;
    const awayFormWins = signals.recentForm.away.filter((g) => g.result === 'W').length;
    const formSentence =
      signals.recentForm.home.length > 0 && signals.recentForm.away.length > 0
        ? `Nos últimos 5 jogos, ${game.awayTeamAbbr} soma ${awayFormWins} vitória(s) e ${game.homeTeamAbbr} soma ${homeFormWins} vitória(s).`
        : '';

    const homeSplit = homeStanding?.homeRecord ? `Em casa, ${game.homeTeamAbbr} tem campanha de ${homeStanding.homeRecord}.` : '';
    const awaySplit = awayStanding?.awayRecord ? `Como visitante, ${game.awayTeamAbbr} registra ${awayStanding.awayRecord}.` : '';

    const secondParagraph = [formSentence, homeSplit, awaySplit].filter(Boolean).join(' ');
    if (secondParagraph) {
      paragraphs.push(secondParagraph);
    }

    const keyFactors: PreGameKeyFactor[] = [];

    // Factor 1: Market / Model consensus
    keyFactors.push({
      title: 'Projeção de mercado e BPI',
      detail: market?.spreadDisplay
        ? `Linha de referência ${market.spreadDisplay} com probabilidade composta de ${favProb.toFixed(1)}% para ${favoredTeamAbbr}.`
        : `Probabilidade estimada de ${favProb.toFixed(1)}% para ${favoredTeamAbbr} com base em campanha e mando.`,
      advantage: probGap < 5 ? 'neutral' : homeFavored ? 'home' : 'away',
    });

    // Factor 2: Recent form
    if (signals.recentForm.home.length > 0 || signals.recentForm.away.length > 0) {
      keyFactors.push({
        title: 'Momento recente (últimos 5)',
        detail: `${game.awayTeamAbbr}: ${awayFormWins}-${signals.recentForm.away.length - awayFormWins} · ${game.homeTeamAbbr}: ${homeFormWins}-${signals.recentForm.home.length - homeFormWins} nos compromissos mais recentes.`,
        advantage:
          homeFormWins === awayFormWins ? 'neutral' : homeFormWins > awayFormWins ? 'home' : 'away',
      });
    }

    // Factor 3: Home / Away splits or Pace
    if (market?.overUnder) {
      keyFactors.push({
        title: 'Ritmo e pontuação esperada',
        detail: `Linha total de ${market.overUnder} pontos sugere ${market.overUnder >= 230 ? 'ritmo acelerado e alto volume ofensivo' : market.overUnder <= 216 ? 'duelo mais físico e defensivo' : 'equilíbrio entre ataque e defesa'}.`,
        advantage: 'neutral',
      });
    } else if (homeStanding?.homeRecord || awayStanding?.awayRecord) {
      keyFactors.push({
        title: 'Fator quadra',
        detail: `${game.homeTeamAbbr} joga em casa (${homeStanding?.homeRecord || game.homeRecord}) diante de ${game.awayTeamAbbr} fora (${awayStanding?.awayRecord || game.awayRecord}).`,
        advantage: 'home',
      });
    }

    // Factor 4: Injuries balance
    const homeOut = signals.injuries.home.filter((i) => i.severity === 'out').length;
    const awayOut = signals.injuries.away.filter((i) => i.severity === 'out').length;
    keyFactors.push({
      title: 'Disponibilidade de elenco',
      detail:
        homeOut === 0 && awayOut === 0
          ? 'Nenhuma baixa confirmada até o momento para as duas equipes.'
          : `${game.awayTeamAbbr} tem ${awayOut} baixa(s) confirmada(s) e ${game.homeTeamAbbr} tem ${homeOut} baixa(s) confirmada(s).`,
      advantage: homeOut === awayOut ? 'neutral' : homeOut < awayOut ? 'home' : 'away',
    });

    return {
      gameId: eventId,
      generatedAt: now.toISOString(),
      expiresAt: expiresAtDate.toISOString(),
      source: 'statistical-fallback',
      model: 'naquadra-stats-v1',
      winProbability,
      favoredTeamId,
      favoredTeamAbbr,
      confidence,
      confidenceLabel: CONFIDENCE_LABELS[confidence],
      projectedPaceOrTotal: this.buildPaceLabel(market?.overUnder ?? null),
      headline,
      tacticalSummary: paragraphs.join('\n\n'),
      keyFactors: keyFactors.slice(0, 4),
      injuryImpactSummary: this.buildFallbackInjurySummary(game, signals.injuries),
      injuries: signals.injuries,
      marketSignals: market,
    };
  }

  private buildFallbackInjurySummary(
    game: NormalizedScore,
    injuries: { home: PlayerInjuryReport[]; away: PlayerInjuryReport[] },
  ): string {
    const awayOut = injuries.away.filter((i) => i.severity === 'out');
    const homeOut = injuries.home.filter((i) => i.severity === 'out');
    const awayQuest = injuries.away.filter((i) => i.severity !== 'out');
    const homeQuest = injuries.home.filter((i) => i.severity !== 'out');

    if (injuries.away.length === 0 && injuries.home.length === 0) {
      return 'Nenhum jogador listado no relatório oficial de lesões até o momento. Ambas as equipes devem contar com suas rotações completas.';
    }

    const parts: string[] = [];
    if (awayOut.length > 0) {
      const names = awayOut.slice(0, 3).map((i) => i.playerName).join(', ');
      parts.push(`${game.awayTeamAbbr} tem ${awayOut.length} desfalque(s) confirmado(s) (${names}${awayOut.length > 3 ? ' e outros' : ''}).`);
    } else if (awayQuest.length > 0) {
      parts.push(`${game.awayTeamAbbr} monitora ${awayQuest.length} jogador(es) listado(s) como dúvida/questionável.`);
    }

    if (homeOut.length > 0) {
      const names = homeOut.slice(0, 3).map((i) => i.playerName).join(', ');
      parts.push(`${game.homeTeamAbbr} entra em quadra sem ${homeOut.length} jogador(es) (${names}${homeOut.length > 3 ? ' e outros' : ''}).`);
    } else if (homeQuest.length > 0) {
      parts.push(`${game.homeTeamAbbr} tem ${homeQuest.length} atleta(s) sob avaliação antes da partida.`);
    }

    return parts.join(' ');
  }

  private buildPaceLabel(overUnder: number | null): string | null {
    if (overUnder === null) return null;
    if (overUnder >= 232) return `Ritmo acelerado · Total est. ${overUnder} pts`;
    if (overUnder <= 215) return `Perfil defensivo · Total est. ${overUnder} pts`;
    return `Ritmo equilibrado · Total est. ${overUnder} pts`;
  }

  private normalizeConfidence(raw?: string): PredictionConfidence | null {
    if (!raw) return null;
    const s = raw.toLowerCase().trim();
    if (s === 'high' || s === 'alta') return 'high';
    if (s === 'medium' || s === 'média' || s === 'media') return 'medium';
    if (s === 'low' || s === 'baixa') return 'low';
    return null;
  }

  private parseRecordPct(record: string): number {
    const match = record?.match(/(\d+)-(\d+)/);
    if (!match) return 0.5;
    const wins = parseInt(match[1], 10);
    const losses = parseInt(match[2], 10);
    const total = wins + losses;
    return total > 0 ? wins / total : 0.5;
  }

  private recentWinRate(list: RecentGameResult[]): number | null {
    if (!list.length) return null;
    const wins = list.filter((g) => g.result === 'W').length;
    return wins / list.length;
  }

  // ── Hybrid Cache Helpers ──
  private getFromMemory(eventId: string): PreGamePredictionAnalysis | null {
    const entry = this.memoryCache.get(eventId);
    if (!entry) return null;
    if (Date.now() > entry.expiresAtMs) {
      this.memoryCache.delete(eventId);
      return null;
    }
    return entry.data;
  }

  private setMemory(eventId: string, data: PreGamePredictionAnalysis): void {
    const expiresAtMs = new Date(data.expiresAt).getTime();
    this.memoryCache.set(eventId, { data, expiresAtMs });
  }

  private async getFromMongo(eventId: string): Promise<PreGamePredictionAnalysis | null> {
    if (!this.analysisModel) return null;
    try {
      const doc = await this.analysisModel
        .findOne({ gameId: eventId, expiresAt: { $gt: new Date() } })
        .lean()
        .exec();
      return doc?.payload ?? null;
    } catch (error) {
      this.logger.warn(`Mongo read failed for analysis ${eventId}: ${(error as Error).message}`);
      return null;
    }
  }

  private async saveToMongo(
    eventId: string,
    payload: PreGamePredictionAnalysis,
    expiresAt: Date,
  ): Promise<void> {
    if (!this.analysisModel) return;
    try {
      await this.analysisModel
        .findOneAndUpdate(
          { gameId: eventId },
          { gameId: eventId, payload, expiresAt },
          { upsert: true, new: true },
        )
        .exec();
    } catch (error) {
      this.logger.warn(`Mongo write failed for analysis ${eventId}: ${(error as Error).message}`);
    }
  }
}
