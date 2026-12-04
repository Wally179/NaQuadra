'use client';

import Link from 'next/link';
import type { CSSProperties } from 'react';
import {
  Sparkles,
  Activity,
  HeartPulse,
  CheckCircle2,
  Info,
  Gauge,
  TrendingUp,
} from 'lucide-react';
import type {
  GameTeamInfo,
  PlayerInjuryReport,
  PreGamePredictionAnalysis,
} from '@naquadra/types';
import styles from './PreGameAnalysis.module.css';

interface PreGameAnalysisProps {
  analysis: PreGamePredictionAnalysis;
  homeTeam: GameTeamInfo;
  awayTeam: GameTeamInfo;
}

function getStatusClass(severity: PlayerInjuryReport['severity']): string {
  switch (severity) {
    case 'out':
      return styles.statusOut;
    case 'doubtful':
      return styles.statusDoubtful;
    case 'questionable':
      return styles.statusQuestionable;
    case 'probable':
      return styles.statusProbable;
    default:
      return styles.statusDayToDay;
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function InjuryTeamColumn({
  team,
  injuries,
}: {
  team: GameTeamInfo;
  injuries: PlayerInjuryReport[];
}) {
  return (
    <div className={styles.injuryTeamCol}>
      <div className={styles.injuryTeamHeader}>
        <div className={styles.injuryTeamIdentity}>
          <img
            src={team.logo}
            alt={team.name}
            className={styles.injuryTeamLogo}
            width={22}
            height={22}
          />
          <span className={styles.injuryTeamName}>{team.abbreviation}</span>
        </div>
        <span className={styles.injuryCount}>
          {injuries.length === 0
            ? 'Elenco completo'
            : `${injuries.length} listado${injuries.length > 1 ? 's' : ''}`}
        </span>
      </div>

      {injuries.length === 0 ? (
        <div className={styles.healthyEmpty}>
          <CheckCircle2 size={14} />
          <span>Sem desfalques reportados</span>
        </div>
      ) : (
        <div className={styles.injuryList}>
          {injuries.map((item) => (
            <div key={`${team.id}-${item.playerId || item.playerName}`} className={styles.injuryItem}>
              <div className={styles.injuryPlayer}>
                {item.headshot ? (
                  <img
                    src={item.headshot}
                    alt={item.playerName}
                    className={styles.injuryAvatar}
                    width={30}
                    height={30}
                  />
                ) : (
                  <span className={styles.injuryAvatarFallback}>
                    {getInitials(item.playerName)}
                  </span>
                )}
                <div className={styles.injuryPlayerInfo}>
                  {item.playerId ? (
                    <Link
                      href={`/players/${item.playerId}`}
                      className={styles.injuryPlayerName}
                    >
                      {item.playerName}
                    </Link>
                  ) : (
                    <span className={styles.injuryPlayerName}>{item.playerName}</span>
                  )}
                  <span className={styles.injuryPlayerMeta}>
                    {item.position !== '-' ? item.position : 'NBA'}
                    {item.reason ? ` · ${item.reason}` : ''}
                  </span>
                </div>
              </div>
              <span className={`${styles.statusPill} ${getStatusClass(item.severity)}`}>
                {item.statusLabel}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PreGameAnalysisSkeleton() {
  return (
    <>
      <div className={`${styles.card} ${styles.aiCard}`}>
        <div className={styles.skeletonStack}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="skeleton" style={{ height: 22, width: 190, borderRadius: 6 }} />
            <div className="skeleton" style={{ height: 22, width: 110, borderRadius: 9999 }} />
          </div>
          <div className="skeleton" style={{ height: 84, borderRadius: 10 }} />
          <div className="skeleton" style={{ height: 18, width: '75%', borderRadius: 6 }} />
          <div className="skeleton" style={{ height: 64, borderRadius: 6 }} />
          <div className={styles.factorsGrid}>
            <div className="skeleton" style={{ height: 74, borderRadius: 10 }} />
            <div className="skeleton" style={{ height: 74, borderRadius: 10 }} />
          </div>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.skeletonStack}>
          <div className="skeleton" style={{ height: 22, width: 220, borderRadius: 6 }} />
          <div className="skeleton" style={{ height: 52, borderRadius: 8 }} />
          <div className={styles.injuryColumns}>
            <div className="skeleton" style={{ height: 110, borderRadius: 10 }} />
            <div className="skeleton" style={{ height: 110, borderRadius: 10 }} />
          </div>
        </div>
      </div>
    </>
  );
}

export function PreGameAnalysisSection({
  analysis,
  homeTeam,
  awayTeam,
}: PreGameAnalysisProps) {
  const homeColor = homeTeam.colors?.primary || '#F5A623';
  const awayColor = awayTeam.colors?.primary || '#60A5FA';

  const colorStyle = {
    '--home-color': homeColor,
    '--away-color': awayColor,
  } as CSSProperties;

  const isAi = analysis.source === 'groq-ai';
  const awayFavored = analysis.winProbability.away > analysis.winProbability.home;
  const homeFavored = analysis.winProbability.home >= analysis.winProbability.away;

  const confidenceClass =
    analysis.confidence === 'high'
      ? styles.confHigh
      : analysis.confidence === 'medium'
        ? styles.confMedium
        : styles.confLow;

  const paragraphs = analysis.tacticalSummary
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const updatedLabel = new Date(analysis.generatedAt).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });

  const totalInjuries = analysis.injuries.home.length + analysis.injuries.away.length;

  return (
    <div style={colorStyle}>
      {/* Block 1: AI Tactical Analysis + Key Factors + Confidence */}
      <section className={`${styles.card} ${styles.aiCard}`} aria-label="Análise pré-jogo por inteligência artificial">
        <div className={styles.header}>
          <div className={styles.titleGroup}>
            <span className={styles.titleIconAi}>
              {isAi ? <Sparkles size={16} /> : <Activity size={16} />}
            </span>
            <h3 className={styles.title}>Análise Pré-Jogo IA</h3>
          </div>

          <div className={styles.badges}>
            <span className={`${styles.sourceBadge} ${!isAi ? styles.sourceBadgeFallback : ''}`}>
              {isAi ? 'Groq IA' : 'Modelo Estatístico'}
            </span>
            <span className={`${styles.confidenceBadge} ${confidenceClass}`}>
              <Gauge size={12} />
              Confiança {analysis.confidenceLabel}
            </span>
          </div>
        </div>

        {/* Blended win probability bar */}
        <div className={styles.probBlock}>
          <div className={styles.probHeader}>
            <div className={styles.probTeam}>
              <span className={styles.probTeamLabel}>{awayTeam.abbreviation} · Visitante</span>
              <span className={`${styles.probValue} ${awayFavored ? styles.probValueFavored : ''}`}>
                {analysis.winProbability.away.toFixed(1)}%
              </span>
            </div>

            <span className={styles.probCenterLabel}>Probabilidade de vitória</span>

            <div className={`${styles.probTeam} ${styles.probTeamRight}`}>
              <span className={styles.probTeamLabel}>Mandante · {homeTeam.abbreviation}</span>
              <span className={`${styles.probValue} ${homeFavored ? styles.probValueFavored : ''}`}>
                {analysis.winProbability.home.toFixed(1)}%
              </span>
            </div>
          </div>

          <div className={styles.probBarTrack} role="img" aria-label={`Probabilidade de vitória: ${awayTeam.abbreviation} ${analysis.winProbability.away}% contra ${homeTeam.abbreviation} ${analysis.winProbability.home}%`}>
            <div
              className={styles.probBarAway}
              style={{ width: `${analysis.winProbability.away}%` }}
            />
            <div
              className={styles.probBarHome}
              style={{ width: `${analysis.winProbability.home}%` }}
            />
          </div>

          {(analysis.marketSignals?.spreadDisplay || analysis.projectedPaceOrTotal || analysis.marketSignals?.espnBpiHomeWinPct !== null) && (
            <div className={styles.metricsStrip}>
              {analysis.marketSignals?.spreadDisplay && (
                <span className={styles.metricChip}>
                  <TrendingUp size={12} />
                  Spread ref.: <strong>{analysis.marketSignals.spreadDisplay}</strong>
                </span>
              )}
              {analysis.projectedPaceOrTotal && (
                <span className={styles.metricChip}>
                  {analysis.projectedPaceOrTotal}
                </span>
              )}
              {analysis.marketSignals?.espnBpiAwayWinPct != null &&
                analysis.marketSignals?.espnBpiHomeWinPct != null && (
                  <span className={styles.metricChip}>
                    BPI ESPN:{' '}
                    <strong>
                      {awayTeam.abbreviation} {analysis.marketSignals.espnBpiAwayWinPct.toFixed(0)}% ·{' '}
                      {homeTeam.abbreviation} {analysis.marketSignals.espnBpiHomeWinPct.toFixed(0)}%
                    </strong>
                  </span>
                )}
            </div>
          )}
        </div>

        {/* Tactical headline & summary */}
        <h4 className={styles.headline}>{analysis.headline}</h4>
        <div className={styles.summaryText}>
          {paragraphs.map((paragraph, idx) => (
            <p key={idx} className={styles.summaryParagraph}>
              {paragraph}
            </p>
          ))}
        </div>

        {/* Key factors */}
        {analysis.keyFactors.length > 0 && (
          <div>
            <h5 className={styles.subHeading}>Fatores-Chave do Confronto</h5>
            <div className={styles.factorsGrid}>
              {analysis.keyFactors.map((factor, idx) => {
                const advLabel =
                  factor.advantage === 'home'
                    ? `Vantagem ${homeTeam.abbreviation}`
                    : factor.advantage === 'away'
                      ? `Vantagem ${awayTeam.abbreviation}`
                      : 'Equilibrado';
                const dotColor =
                  factor.advantage === 'home'
                    ? homeColor
                    : factor.advantage === 'away'
                      ? awayColor
                      : 'var(--nq-text-tertiary)';

                return (
                  <div key={idx} className={styles.factorCard}>
                    <div className={styles.factorTop}>
                      <span className={styles.factorTitle}>{factor.title}</span>
                      <span className={styles.advantageTag}>
                        <span
                          className={styles.advantageDot}
                          style={{ backgroundColor: dotColor }}
                        />
                        {advLabel}
                      </span>
                    </div>
                    <p className={styles.factorDetail}>{factor.detail}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className={styles.footerMeta}>
          <span className={styles.disclaimer}>
            <Info size={12} />
            Projeção analítica baseada em estatísticas e métricas de mercado. Conteúdo informativo.
          </span>
          <span>Atualizado às {updatedLabel} (BRT)</span>
        </div>
      </section>

      {/* Block 2: Injury Report & Impact */}
      <section className={styles.card} aria-label="Relatório de lesões e desfalques">
        <div className={styles.header}>
          <div className={styles.titleGroup}>
            <span className={styles.titleIconInjury}>
              <HeartPulse size={16} />
            </span>
            <h3 className={styles.title}>Relatório de Lesões &amp; Desfalques</h3>
          </div>
          {totalInjuries > 0 && (
            <span className={styles.injuryCount}>
              {totalInjuries} atleta{totalInjuries > 1 ? 's' : ''} no relatório
            </span>
          )}
        </div>

        <div className={styles.injurySummaryBox}>
          {analysis.injuryImpactSummary}
        </div>

        <div className={styles.injuryColumns}>
          <InjuryTeamColumn team={awayTeam} injuries={analysis.injuries.away} />
          <InjuryTeamColumn team={homeTeam} injuries={analysis.injuries.home} />
        </div>
      </section>
    </div>
  );
}
