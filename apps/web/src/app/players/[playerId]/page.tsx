import { notFound } from 'next/navigation';
import { getTeam } from '@/data/teams';
import { fetchPlayerDetail } from '@/lib/api';
import { getCurrentNbaSeason } from '@/lib/season';
import { PlayerHeadshot } from '@/components/features/players/PlayerHeadshot/PlayerHeadshot';
import Link from 'next/link';
import { Info } from 'lucide-react';
import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import styles from './page.module.css';

interface PageProps {
  params: Promise<{ playerId: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { playerId } = await params;
  const player = await fetchPlayerDetail(playerId);
  if (!player) return { title: 'Jogador não encontrado' };
  const teamSuffix = player.teamAbbr && player.teamAbbr !== '-' ? ` (${player.teamAbbr})` : '';
  return {
    title: `${player.name}${teamSuffix}`,
    description: `Estatísticas, perfil e informações de ${player.name}.`,
  };
}

const POSITION_LABELS: Record<string, string> = {
  PG: 'Armador',
  SG: 'Ala-Armador',
  SF: 'Ala',
  PF: 'Ala-Pivô',
  C: 'Pivô',
  G: 'Armador',
  F: 'Ala',
};

function formatDraftInfo(raw?: string | null): string {
  if (!raw || raw === '-') return 'Não draftado';
  const match = raw.match(/Year:\s*(\d+)\s*Round:\s*(\d+)\s*Pick:\s*(\d+)/i);
  if (match) {
    return `${match[1]} • ${match[2]}ª rodada, escolha #${match[3]}`;
  }
  return raw;
}

function formatExperience(exp?: number | null): string {
  if (exp == null) return '-';
  if (exp === 0) return 'Novato';
  if (exp === 1) return '1 ano';
  return `${exp} anos`;
}

export default async function PlayerDetailPage({ params }: PageProps) {
  const { playerId } = await params;
  const player = await fetchPlayerDetail(playerId);

  if (!player) {
    notFound();
  }

  const team = getTeam(player.teamId);
  const s = player.seasonStats ?? null;
  const currentSeason = s?.season || getCurrentNbaSeason();

  const pageCssVars = {
    '--team-primary': team?.colors.primary ?? '#60A5FA',
    '--team-secondary': team?.colors.secondary ?? '#FFFFFF',
  } as CSSProperties;

  return (
    <div className={styles.page} style={pageCssVars}>
      {/* === HERO === */}
      <div className={styles.hero}>
        <div className={styles.heroBg} aria-hidden="true" />
        <div className={styles.heroInner}>
          <PlayerHeadshot
            src={player.headshot}
            name={player.name}
            className={styles.heroHeadshot}
          />
          <div className={styles.heroInfo}>
            {player.jersey && player.jersey !== '-' && (
              <span className={styles.heroNumber}>#{player.jersey}</span>
            )}
            <h1 className={styles.heroName}>{player.name}</h1>
            <div className={styles.heroBadges}>
              {player.position && player.position !== '-' && (
                <span className={`${styles.badge} ${styles.badgePrimary}`}>
                  {POSITION_LABELS[player.position] ?? player.position}
                </span>
              )}
              {team && (
                <Link href={`/teams/${team.id}`} style={{ textDecoration: 'none' }}>
                  <span className={styles.badge}>{team.name}</span>
                </Link>
              )}
              <span className={styles.badge}>{player.country || 'EUA'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* === MAIN STATS === */}
      <div className={styles.statsSection}>
        <h2 className={styles.sectionTitle}>
          <span className={styles.sectionAccent} aria-hidden="true" />
          Estatísticas {currentSeason}
          {s && s.gamesPlayed > 0 && (
            <span className={styles.gamesCount}>({s.gamesPlayed} jogos)</span>
          )}
        </h2>

        {s ? (
          <>
            <div className={styles.mainStats}>
              {[
                { value: s.ppg.toFixed(1), label: 'PPG', desc: 'Pontos por Jogo: Média de pontos feitos a cada partida.' },
                { value: s.rpg.toFixed(1), label: 'RPG', desc: 'Rebotes por Jogo: Média de bolas recuperadas após um arremesso errado.' },
                { value: s.apg.toFixed(1), label: 'APG', desc: 'Assistências por Jogo: Passes que resultaram diretamente em cesta.' },
                { value: s.spg.toFixed(1), label: 'SPG', desc: 'Roubos por Jogo: Vezes que tomou a bola do adversário.' },
                { value: s.bpg.toFixed(1), label: 'BPG', desc: 'Tocos por Jogo: Arremessos adversários bloqueados.' },
              ].map((stat, idx, arr) => {
                const alignClass =
                  idx === 0
                    ? styles.tooltipAlignLeft
                    : idx === arr.length - 1
                      ? styles.tooltipAlignRight
                      : '';
                return (
                  <div key={stat.label} className={styles.mainStatCard}>
                    <div className={styles.mainStatValue}>{stat.value}</div>
                    <div className={styles.mainStatLabelWrapper}>
                      <div className={styles.mainStatLabel}>{stat.label}</div>
                      <button
                        type="button"
                        className={`${styles.tooltipContainer} ${alignClass}`}
                        aria-label={`O que significa ${stat.label}: ${stat.desc}`}
                      >
                        <Info size={14} className={styles.infoIcon} />
                        <span className={styles.tooltipText} role="tooltip">
                          {stat.desc}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Shooting percentages with bar */}
            <div className={styles.shootingStats}>
              {[
                { label: 'AC%', value: s.fgPct, desc: 'Aproveitamento geral: Porcentagem de acerto em todos os arremessos.' },
                { label: '3P%', value: s.threePct, desc: '3 Pontos: Porcentagem de acerto nos arremessos de longa distância.' },
                { label: 'LL%', value: s.ftPct, desc: 'Lance Livre: Porcentagem de acerto nos arremessos sem marcação (após falta).' },
              ].map((stat, idx, arr) => {
                const pctVal = Math.min(100, Math.max(0, stat.value * 100));
                const alignClass =
                  idx === 0
                    ? styles.tooltipAlignLeft
                    : idx === arr.length - 1
                      ? styles.tooltipAlignRight
                      : '';
                return (
                  <div key={stat.label} className={styles.shootingCard}>
                    <div className={styles.shootingLabelWrapper}>
                      <span className={styles.shootingLabel}>{stat.label}</span>
                      <button
                        type="button"
                        className={`${styles.tooltipContainer} ${alignClass}`}
                        aria-label={`O que significa ${stat.label}: ${stat.desc}`}
                      >
                        <Info size={14} className={styles.infoIcon} />
                        <span className={styles.tooltipText} role="tooltip">
                          {stat.desc}
                        </span>
                      </button>
                    </div>
                    <div className={styles.shootingBar}>
                      <div
                        className={styles.shootingFill}
                        style={{ width: `${pctVal}%` }}
                        role="progressbar"
                        aria-label={`${stat.label}: ${pctVal.toFixed(1)}%`}
                        aria-valuenow={Math.round(pctVal)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      />
                    </div>
                    <span className={styles.shootingValue}>
                      {pctVal.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className={styles.statsEmpty}>
            Estatísticas da temporada {currentSeason} ainda não estão disponíveis para este jogador.
          </div>
        )}
      </div>

      {/* === BIO + INFO === */}
      <div className={styles.bioSection}>
        <h2 className={styles.sectionTitle}>
          <span className={styles.sectionAccent} aria-hidden="true" />
          Perfil
        </h2>
        <div className={styles.bioCard}>
          <div className={styles.infoGrid}>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>Idade</span>
              <span className={styles.infoValue}>
                {player.age > 0 ? `${player.age} anos` : '-'}
              </span>
            </div>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>Altura</span>
              <span className={styles.infoValue}>{player.height || '-'}</span>
            </div>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>Peso</span>
              <span className={styles.infoValue}>{player.weight || '-'}</span>
            </div>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>Draft</span>
              <span className={styles.infoValue}>{formatDraftInfo(player.draftInfo)}</span>
            </div>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>Experiência</span>
              <span className={styles.infoValue}>{formatExperience(player.experience)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
