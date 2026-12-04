'use client';

import { useState, useEffect, useCallback, memo } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { fetchGameDetail, fetchGamePlays, fetchGameAnalysis } from '@/lib/api';
import { translateSeries } from '@/lib/formatters';
import {
  PreGameAnalysisSection,
  PreGameAnalysisSkeleton,
} from '@/components/features/games/PreGameAnalysis/PreGameAnalysis';
import type {
  GameDetail,
  GamePlayByPlayEvent,
  GameTeamStatsComparison,
  GameLeadersData,
  GamePlayerStatsGroup,
  PreGamePredictionAnalysis,
} from '@naquadra/types';
import type { CSSProperties } from 'react';
import styles from './page.module.css';

function formatPeriodShort(period?: number | null): string {
  if (!period || period <= 0) return '';
  if (period <= 4) return `Q${period}`;
  return period === 5 ? 'OT' : `OT${period - 4}`;
}

function LiveScoreHeader({ detail }: { detail: GameDetail }) {
  const { summary } = detail;
  const { homeTeam, awayTeam } = summary;

  const cardStyle = {
    '--home-color': homeTeam.colors?.primary || '#666666',
    '--away-color': awayTeam.colors?.primary || '#666666',
  } as CSSProperties;

  const formattedDate = new Date(summary.startTime).toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    timeZone: 'America/Sao_Paulo',
  });

  const formattedTime = new Date(summary.startTime).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });

  return (
    <div className={styles.scoreHeader} style={cardStyle}>
      {/* Status */}
      <div className={styles.statusRow}>
        {summary.status === 'live' && (
          <span className={styles.liveBadge}>
            <span className={styles.liveDot} />
            AO VIVO · {formatPeriodShort(summary.period)} · {summary.clock}
          </span>
        )}
        {summary.status === 'final' && (
          <span className={styles.finalBadge}>ENCERRADO</span>
        )}
        {summary.status === 'scheduled' && (
          <span className={styles.scheduledBadge}>
            {formattedDate} · {formattedTime} (BRT)
          </span>
        )}
      </div>

      {/* Score strip */}
      <div className={styles.scoreStrip}>
        <Link href={`/teams/${awayTeam.id}`} className={styles.teamBlock} style={{ textDecoration: 'none' }}>
          <img src={awayTeam.logo} alt={awayTeam.name} className={styles.teamLogo} width={56} height={56} />
          <span className={styles.teamName}>{awayTeam.abbreviation}</span>
          <span className={styles.teamRecord}>{awayTeam.record}</span>
        </Link>

        <div className={styles.scoreCenter}>
          {summary.status !== 'scheduled' ? (
            <div className={styles.bigScore}>
              <span className={`${styles.scoreNum} ${(summary.awayScore ?? 0) > (summary.homeScore ?? 0) ? styles.scoreWin : ''}`}>
                {summary.awayScore ?? 0}
              </span>
              <span className={styles.scoreSep}>—</span>
              <span className={`${styles.scoreNum} ${(summary.homeScore ?? 0) > (summary.awayScore ?? 0) ? styles.scoreWin : ''}`}>
                {summary.homeScore ?? 0}
              </span>
            </div>
          ) : (
            <span className={styles.vsLabel}>VS</span>
          )}
        </div>

        <Link href={`/teams/${homeTeam.id}`} className={styles.teamBlock} style={{ textDecoration: 'none' }}>
          <img src={homeTeam.logo} alt={homeTeam.name} className={styles.teamLogo} width={56} height={56} />
          <span className={styles.teamName}>{homeTeam.abbreviation}</span>
          <span className={styles.teamRecord}>{homeTeam.record}</span>
        </Link>
      </div>

      {/* Period scores with explicit team labels */}
      {summary.periodScores && summary.periodScores.length > 0 && (
        <div className={styles.periodScores}>
          <div className={styles.periodCol}>
            <span className={styles.periodLabel}>TIME</span>
            <span className={`${styles.periodValue} ${styles.periodTotal}`}>{awayTeam.abbreviation}</span>
            <span className={`${styles.periodValue} ${styles.periodTotal}`}>{homeTeam.abbreviation}</span>
          </div>
          {summary.periodScores.map((ps) => (
            <div key={ps.period} className={styles.periodCol}>
              <span className={styles.periodLabel}>{ps.label}</span>
              <span className={styles.periodValue}>{ps.awayScore}</span>
              <span className={styles.periodValue}>{ps.homeScore}</span>
            </div>
          ))}
          <div className={styles.periodCol}>
            <span className={styles.periodLabel}>T</span>
            <span className={`${styles.periodValue} ${styles.periodTotal}`}>{summary.awayScore}</span>
            <span className={`${styles.periodValue} ${styles.periodTotal}`}>{summary.homeScore}</span>
          </div>
        </div>
      )}

      {/* Meta */}
      {(summary.venue || summary.broadcast || summary.seriesInfo) && (
        <div className={styles.metaRow}>
          {summary.venue && <span>📍 {summary.venue}</span>}
          {summary.broadcast && <span>📺 {summary.broadcast}</span>}
          {summary.seriesInfo && <span>🏆 {translateSeries(summary.seriesInfo)}</span>}
        </div>
      )}

      {/* Gradient accents */}
      <div className={styles.headerGradientLeft} />
      <div className={styles.headerGradientRight} />
    </div>
  );
}

const GameLeadersSection = memo(function GameLeadersSection({ leaders }: { leaders: GameLeadersData }) {
  const categories = [
    { key: 'points' as const, label: 'Pontos' },
    { key: 'rebounds' as const, label: 'Rebotes' },
    { key: 'assists' as const, label: 'Assistências' },
  ];

  return (
    <div className={styles.section}>
      <h3 className={styles.sectionTitle}>Líderes</h3>
      <div className={styles.leadersGrid}>
        {categories.map(({ key, label }) => (
          <div key={key} className={styles.leaderRow}>
            <span className={styles.leaderLabel}>{label}</span>
            <div className={styles.leaderMatchup}>
              <div className={styles.leaderPlayer}>
                {leaders[key].away.headshot && (
                  <img src={leaders[key].away.headshot!} alt="" className={styles.leaderAvatar} width={28} height={28} />
                )}
                {leaders[key].away.playerId ? (
                  <Link href={`/players/${leaders[key].away.playerId}`} className={styles.leaderName} style={{ textDecoration: 'none' }}>
                    {leaders[key].away.playerName.split(' ').pop()}
                  </Link>
                ) : (
                  <span className={styles.leaderName}>{leaders[key].away.playerName.split(' ').pop()}</span>
                )}
                <span className={styles.leaderValue}>{leaders[key].away.value}</span>
              </div>
              <div className={styles.leaderPlayer}>
                <span className={styles.leaderValue}>{leaders[key].home.value}</span>
                {leaders[key].home.playerId ? (
                  <Link href={`/players/${leaders[key].home.playerId}`} className={styles.leaderName} style={{ textDecoration: 'none' }}>
                    {leaders[key].home.playerName.split(' ').pop()}
                  </Link>
                ) : (
                  <span className={styles.leaderName}>{leaders[key].home.playerName.split(' ').pop()}</span>
                )}
                {leaders[key].home.headshot && (
                  <img src={leaders[key].home.headshot!} alt="" className={styles.leaderAvatar} width={28} height={28} />
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});

const TeamStatsSection = memo(function TeamStatsSection({
  teamStats,
  homeColor,
  awayColor,
}: {
  teamStats: GameTeamStatsComparison;
  homeColor: string;
  awayColor: string;
}) {
  const stats: {
    label: string;
    home: number;
    away: number;
    suffix?: string;
    lowerIsBetter?: boolean;
  }[] = [
    { label: 'AC%', home: teamStats.home.fieldGoalPct, away: teamStats.away.fieldGoalPct, suffix: '%' },
    { label: '3P%', home: teamStats.home.threePointPct, away: teamStats.away.threePointPct, suffix: '%' },
    { label: 'LL%', home: teamStats.home.freeThrowPct, away: teamStats.away.freeThrowPct, suffix: '%' },
    { label: 'Rebotes', home: teamStats.home.rebounds, away: teamStats.away.rebounds },
    { label: 'Assistências', home: teamStats.home.assists, away: teamStats.away.assists },
    { label: 'Roubos', home: teamStats.home.steals, away: teamStats.away.steals },
    { label: 'Tocos', home: teamStats.home.blocks, away: teamStats.away.blocks },
    { label: 'Erros', home: teamStats.home.turnovers, away: teamStats.away.turnovers, lowerIsBetter: true },
  ];

  const formatStatVal = (val: number, suffix?: string) => {
    const numStr = typeof val === 'number' && val % 1 !== 0 ? val.toFixed(1) : String(val);
    return suffix ? `${numStr}${suffix}` : numStr;
  };

  return (
    <div className={styles.section} style={{ '--home-color': homeColor, '--away-color': awayColor } as CSSProperties}>
      <h3 className={styles.sectionTitle}>Comparativo dos Times</h3>
      <div className={styles.statsGrid}>
        {stats.map(({ label, home, away, suffix, lowerIsBetter }) => {
          const total = home + away || 1;
          const awayPct = (away / total) * 100;
          const awayWins = lowerIsBetter ? away < home : away > home;
          const homeWins = lowerIsBetter ? home < away : home > away;
          return (
            <div key={label} className={styles.statRow}>
              <span className={`${styles.statValue} ${awayWins ? styles.statWin : ''}`}>
                {formatStatVal(away, suffix)}
              </span>
              <div className={styles.statBarContainer}>
                <span className={styles.statLabel}>{label}</span>
                <div className={styles.statBar}>
                  <div className={styles.statBarAway} style={{ width: `${awayPct}%` }} />
                </div>
              </div>
              <span className={`${styles.statValue} ${homeWins ? styles.statWin : ''}`}>
                {formatStatVal(home, suffix)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
});

const BoxScoreSection = memo(function BoxScoreSection({ playerStats }: { playerStats: GamePlayerStatsGroup }) {
  const renderTable = (group: { teamName: string; starters: any[]; bench: any[] }) => (
    <div className={styles.boxScoreTeam}>
      <h4 className={styles.boxScoreTeamName}>{group.teamName}</h4>
      <div className={styles.boxScoreTableWrapper}>
        <table className={styles.boxScoreTable}>
          <thead>
            <tr>
              <th className={styles.boxTh}>Jogador</th>
              <th className={styles.boxTh}>MIN</th>
              <th className={styles.boxTh}>PTS</th>
              <th className={styles.boxTh}>REB</th>
              <th className={styles.boxTh}>AST</th>
              <th className={styles.boxTh}>ROU</th>
              <th className={styles.boxTh}>TOC</th>
              <th className={styles.boxTh}>AC</th>
              <th className={styles.boxTh}>3P</th>
              <th className={styles.boxTh}>+/-</th>
            </tr>
          </thead>
          <tbody>
            {[...group.starters, ...group.bench].map((p) => (
              <tr key={p.playerId} className={p.starter ? styles.boxRowStarter : styles.boxRowBench}>
                <td className={styles.boxPlayerCell}>
                  {p.playerId ? (
                    <Link href={`/players/${p.playerId}`} className={styles.boxPlayerName} style={{ textDecoration: 'none' }}>
                      {p.playerName}
                    </Link>
                  ) : (
                    <span className={styles.boxPlayerName}>{p.playerName}</span>
                  )}
                  <span className={styles.boxPlayerPos}>{p.position}</span>
                </td>
                <td className={styles.boxTd}>{p.minutes}</td>
                <td className={`${styles.boxTd} ${styles.boxTdBold}`}>{p.points}</td>
                <td className={styles.boxTd}>{p.rebounds}</td>
                <td className={styles.boxTd}>{p.assists}</td>
                <td className={styles.boxTd}>{p.steals}</td>
                <td className={styles.boxTd}>{p.blocks}</td>
                <td className={styles.boxTd}>{p.fieldGoalsMade}-{p.fieldGoalsAttempted}</td>
                <td className={styles.boxTd}>{p.threePointMade}-{p.threePointAttempted}</td>
                <td className={`${styles.boxTd} ${(p.plusMinus ?? 0) > 0 ? styles.boxPositive : (p.plusMinus ?? 0) < 0 ? styles.boxNegative : ''}`}>
                  {p.plusMinus != null ? (p.plusMinus > 0 ? `+${p.plusMinus}` : String(p.plusMinus)) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className={styles.section}>
      <h3 className={styles.sectionTitle}>Box Score</h3>
      {renderTable(playerStats.away)}
      {renderTable(playerStats.home)}
    </div>
  );
});

const PlayByPlaySection = memo(function PlayByPlaySection({ plays }: { plays: GamePlayByPlayEvent[] }) {
  const [visibleCount, setVisibleCount] = useState(30);

  if (plays.length === 0) {
    return (
      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Lance a Lance</h3>
        <p style={{ color: 'var(--nq-text-tertiary)', fontSize: 'var(--nq-text-sm)' }}>
          Nenhum lance registrado para esta partida ainda.
        </p>
      </div>
    );
  }

  return (
    <div className={styles.section}>
      <h3 className={styles.sectionTitle}>Lance a Lance ({plays.length})</h3>
      <div className={styles.playsList}>
        {plays.slice(0, visibleCount).map((play) => (
          <div
            key={play.id}
            className={`${styles.playItem} ${play.isScoring ? styles.playScoring : ''}`}
          >
            <div className={styles.playMeta}>
              <span className={styles.playPeriod}>{formatPeriodShort(play.period)}</span>
              <span className={styles.playClock}>{play.clock}</span>
            </div>
            <p className={styles.playText}>{play.description}</p>
            {play.isScoring && (
              <span className={styles.playScore}>
                {play.awayScore} - {play.homeScore}
              </span>
            )}
          </div>
        ))}
      </div>
      {visibleCount < plays.length && (
        <button
          type="button"
          className={styles.tab}
          style={{ marginTop: 'var(--nq-space-4)', width: '100%' }}
          onClick={() => setVisibleCount((c) => c + 35)}
        >
          Mostrar mais lances ({plays.length - visibleCount} restantes)
        </button>
      )}
    </div>
  );
});

type TabKey = 'resumo' | 'boxscore' | 'plays';

export default function GameDetailPage() {
  const params = useParams();
  const gameId = params.gameId as string;

  const [detail, setDetail] = useState<GameDetail | null>(null);
  const [plays, setPlays] = useState<GamePlayByPlayEvent[]>([]);
  const [analysis, setAnalysis] = useState<PreGamePredictionAnalysis | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('resumo');

  const loadDetail = useCallback(async () => {
    try {
      const [d, p] = await Promise.all([
        fetchGameDetail(gameId),
        fetchGamePlays(gameId, 100),
      ]);
      if (d) setDetail(d);
      if (p) setPlays(p);
    } catch (err) {
      console.error('Failed to load game detail:', err);
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const gameStatus = detail?.summary.status;

  // Polling for live games only — depends on primitive status string to avoid recreating interval
  useEffect(() => {
    if (gameStatus !== 'live') return;

    const interval = setInterval(() => {
      loadDetail();
    }, 15_000);

    return () => clearInterval(interval);
  }, [gameStatus, loadDetail]);

  // Fetch AI pre-game prediction analysis asynchronously for scheduled games
  useEffect(() => {
    if (gameStatus !== 'scheduled') return;
    let cancelled = false;
    setAnalysisLoading(true);

    fetchGameAnalysis(gameId)
      .then((res) => {
        if (!cancelled) setAnalysis(res);
      })
      .catch((err) => {
        console.error('Failed to load pre-game analysis:', err);
      })
      .finally(() => {
        if (!cancelled) setAnalysisLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [gameId, gameStatus]);

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className="skeleton" style={{ height: 14, width: 60, borderRadius: 6, marginBottom: 16 }} />
          <div style={{
            backgroundColor: 'var(--nq-bg-secondary)',
            borderRadius: 14,
            padding: 'var(--nq-space-6)',
            marginBottom: 'var(--nq-space-4)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 'var(--nq-space-4)' }}>
              <div className="skeleton" style={{ height: 20, width: 100, borderRadius: 9999 }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--nq-space-4)' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <div className="skeleton" style={{ width: 56, height: 56, borderRadius: 10 }} />
                <div className="skeleton" style={{ width: 40, height: 14, borderRadius: 4 }} />
                <div className="skeleton" style={{ width: 30, height: 10, borderRadius: 4 }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                <div className="skeleton" style={{ width: 40, height: 36, borderRadius: 6 }} />
                <div className="skeleton" style={{ width: 16, height: 20, borderRadius: 4 }} />
                <div className="skeleton" style={{ width: 40, height: 36, borderRadius: 6 }} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <div className="skeleton" style={{ width: 56, height: 56, borderRadius: 10 }} />
                <div className="skeleton" style={{ width: 40, height: 14, borderRadius: 4 }} />
                <div className="skeleton" style={{ width: 30, height: 10, borderRadius: 4 }} />
              </div>
            </div>
          </div>
          <div className="skeleton" style={{ height: 120, borderRadius: 14, marginBottom: 12 }} />
          <div className="skeleton" style={{ height: 200, borderRadius: 14 }} />
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.emptyState}>
            <span style={{ fontSize: 48 }}>😕</span>
            <p>Jogo não encontrado ou indisponível.</p>
            <Link href="/games" className={styles.backLink}>
              ← Voltar aos Jogos
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isLiveOrFinal = detail.summary.status === 'live' || detail.summary.status === 'final';

  const tabs: { key: TabKey; label: string }[] = isLiveOrFinal
    ? [
        { key: 'resumo', label: 'Resumo' },
        { key: 'boxscore', label: 'Estatísticas' },
        { key: 'plays', label: 'Lance a Lance' },
      ]
    : [];

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <Link href="/games" className={styles.backLink}>
          <ArrowLeft size={16} />
          Jogos
        </Link>

        <LiveScoreHeader detail={detail} />

        {tabs.length > 0 && (
          <div className={styles.tabs} role="tablist" aria-label="Seções da partida">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                role="tab"
                aria-selected={activeTab === tab.key}
                className={`${styles.tab} ${activeTab === tab.key ? styles.tabActive : ''}`}
                onClick={() => setActiveTab(tab.key)}
                type="button"
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {isLiveOrFinal && activeTab === 'resumo' && (
          <>
            {detail.leaders && <GameLeadersSection leaders={detail.leaders} />}
            {detail.teamStats && (
              <TeamStatsSection
                teamStats={detail.teamStats}
                homeColor={detail.summary.homeTeam.colors?.primary || '#666'}
                awayColor={detail.summary.awayTeam.colors?.primary || '#666'}
              />
            )}
            {!detail.leaders && !detail.teamStats && (
              <div className={styles.section}>
                <p style={{ color: 'var(--nq-text-tertiary)', fontSize: 'var(--nq-text-sm)' }}>
                  Resumo estatístico ainda indisponível para esta partida.
                </p>
              </div>
            )}
          </>
        )}

        {isLiveOrFinal && activeTab === 'boxscore' && (
          detail.playerStats ? (
            <BoxScoreSection playerStats={detail.playerStats} />
          ) : (
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Box Score</h3>
              <p style={{ color: 'var(--nq-text-tertiary)', fontSize: 'var(--nq-text-sm)' }}>
                Estatísticas individuais ainda indisponíveis para esta partida.
              </p>
            </div>
          )
        )}

        {isLiveOrFinal && activeTab === 'plays' && (
          <PlayByPlaySection plays={plays} />
        )}

        {/* Scheduled Game Pre-game Section */}
        {detail.summary.status === 'scheduled' && (
          <>
            {analysisLoading && <PreGameAnalysisSkeleton />}

            {!analysisLoading && analysis && (
              <PreGameAnalysisSection
                analysis={analysis}
                homeTeam={detail.summary.homeTeam}
                awayTeam={detail.summary.awayTeam}
              />
            )}

            {detail.preview && (detail.preview.homeRecentForm.length > 0 || detail.preview.awayRecentForm.length > 0) && (
              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Últimos Jogos</h3>
                <div className={styles.recentFormGrid}>
                  <div className={styles.recentFormTeam}>
                    <span className={styles.recentFormLabel}>{detail.summary.awayTeam.abbreviation}</span>
                    <div className={styles.recentFormPills}>
                      {detail.preview.awayRecentForm.map((g, i) => (
                        <span key={i} className={`${styles.resultPill} ${g.result === 'W' ? styles.pillWin : styles.pillLoss}`}>
                          {g.result === 'W' ? 'V' : 'D'}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className={styles.recentFormTeam}>
                    <span className={styles.recentFormLabel}>{detail.summary.homeTeam.abbreviation}</span>
                    <div className={styles.recentFormPills}>
                      {detail.preview.homeRecentForm.map((g, i) => (
                        <span key={i} className={`${styles.resultPill} ${g.result === 'W' ? styles.pillWin : styles.pillLoss}`}>
                          {g.result === 'W' ? 'V' : 'D'}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {detail.preview && detail.preview.headToHead.length > 0 && (
              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Últimos Confrontos</h3>
                <div className={styles.h2hList}>
                  {detail.preview.headToHead.map((h, i) => (
                    <div key={i} className={styles.h2hItem}>
                      <span className={styles.h2hDate}>
                        {new Date(h.date).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}
                      </span>
                      <span className={styles.h2hScore}>
                        {detail.summary.awayTeam.abbreviation} {h.awayScore} - {h.homeScore} {detail.summary.homeTeam.abbreviation}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!analysisLoading && !analysis && (
              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Pré-Jogo</h3>
                <p style={{ color: 'var(--nq-text-secondary)', fontSize: 'var(--nq-text-sm)', lineHeight: 1.6 }}>
                  Partida entre <strong>{detail.summary.awayTeam.name}</strong> ({detail.summary.awayTeam.record}) e{' '}
                  <strong>{detail.summary.homeTeam.name}</strong> ({detail.summary.homeTeam.record}). As estatísticas ao vivo, box score e lance a lance ficarão disponíveis assim que a bola subir.
                </p>
              </div>
            )}
          </>
        )}

        {detail.summary.status === 'live' && (
          <div className={styles.liveNotice}>
            <span className={styles.liveNoticeDot} />
            Atualizando a cada 15 segundos
          </div>
        )}
      </div>
    </div>
  );
}
