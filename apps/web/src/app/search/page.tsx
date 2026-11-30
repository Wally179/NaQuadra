import type { Metadata } from 'next';
import { fetchSearchPlayers, fetchNews } from '@/lib/api';
import { ArticleCard } from '@/components/features/news/ArticleCard/ArticleCard';
import { EntityCard } from '@/components/ui/EntityCard/EntityCard';
import { getAllTeams, getTeamColors } from '@/data/teams';
import styles from './page.module.css';

interface PageProps {
  searchParams: Promise<{ q?: string }>;
}

export const metadata: Metadata = {
  title: 'Buscar',
  description: 'Busque por jogadores, times e notícias da NBA no Na Quadra.',
};

function formatHeight(rawHeight: string): string {
  if (!rawHeight || rawHeight === '-') return '-';
  if (rawHeight.toLowerCase().includes('m')) return rawHeight;
  const match = rawHeight.match(/(\d+)'\s*(\d+)"?/);
  if (match) {
    const feet = parseInt(match[1], 10);
    const inches = parseInt(match[2], 10);
    const cm = Math.round((feet * 12 + inches) * 2.54);
    const m = (cm / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${m} m`;
  }
  return rawHeight;
}

function formatWeight(rawWeight: string): string {
  if (!rawWeight || rawWeight === '-') return '-';
  if (rawWeight.toLowerCase().includes('kg')) return rawWeight;
  const match = rawWeight.match(/(\d+)\s*lbs?/i);
  if (match) {
    const lbs = parseInt(match[1], 10);
    const kg = Math.round(lbs * 0.453592);
    return `${kg} kg`;
  }
  return rawWeight;
}

const POSITION_PT: Record<string, string> = {
  F: 'Ala',
  G: 'Armador',
  C: 'Pivô',
  SF: 'Ala',
  PF: 'Ala-Pivô',
  PG: 'Armador',
  SG: 'Ala-Armador',
};

const DIVISION_PT: Record<string, string> = {
  Atlantic: 'do Atlântico',
  Central: 'Central',
  Southeast: 'Sudeste',
  Northwest: 'Noroeste',
  Pacific: 'do Pacífico',
  Southwest: 'Sudoeste',
};

export default async function SearchPage({ searchParams }: PageProps) {
  const { q: rawQuery = '' } = await searchParams;
  const query = rawQuery.trim();

  const searchForm = (
    <form action="/search" method="GET" className={styles.searchBar} role="search">
      <span className={styles.searchIcon} aria-hidden="true">🔍</span>
      <input
        type="search"
        name="q"
        defaultValue={query}
        placeholder="Busque por jogadores, times ou notícias..."
        aria-label="Buscar jogadores, times ou notícias"
        className={styles.searchInput}
        autoFocus={!query}
      />
    </form>
  );

  if (!query) {
    return (
      <div className={styles.main}>
        <h1 className={styles.pageTitle}>Buscar no Na Quadra</h1>
        {searchForm}
        <div className={styles.emptyState}>
          <p>Digite o nome de um jogador, time ou assunto para buscar.</p>
        </div>
      </div>
    );
  }

  const lowerQuery = query.toLowerCase();

  // Run player search and news fetch in parallel with caching (avoids 10s+ sequential waterfall)
  const [players, allNews] = await Promise.all([
    fetchSearchPlayers(query, { revalidate: 300 }),
    fetchNews({ revalidate: 300 }),
  ]);

  const allTeams = getAllTeams();
  const matchedTeams = allTeams.filter(
    (t) =>
      t.name.toLowerCase().includes(lowerQuery) ||
      t.city.toLowerCase().includes(lowerQuery) ||
      t.abbreviation.toLowerCase().includes(lowerQuery),
  );

  const relatedNews = allNews
    .filter(
      (n) =>
        n.title.toLowerCase().includes(lowerQuery) ||
        (n.summary ?? '').toLowerCase().includes(lowerQuery),
    )
    .slice(0, 4);

  return (
    <div className={styles.main}>
      <h1 className={styles.pageTitle}>Resultados da busca</h1>
      {searchForm}

      {matchedTeams.length > 0 && (
        <section className={styles.playerSection}>
          <h2 className={styles.sectionTitle}>Times ({matchedTeams.length})</h2>
          <div className={styles.playerCardContainer}>
            {matchedTeams.map((team) => (
              <EntityCard
                key={team.id}
                href={`/teams/${team.id}`}
                color={team.colors.primary}
                imageSrc={team.logo}
                imageAlt={team.name}
                type="team"
                title={team.name}
                subtitle={`${team.conference === 'east' ? 'Leste' : 'Oeste'} — Divisão ${
                  DIVISION_PT[team.division] || team.division
                }`}
              />
            ))}
          </div>
        </section>
      )}

      {players.length > 0 && (
        <section className={styles.playerSection}>
          <h2 className={styles.sectionTitle}>
            {players.length === 1 ? 'Jogador' : `Jogadores (${players.length})`}
          </h2>
          <div className={styles.playerCardContainer}>
            {players.map((player) => (
              <EntityCard
                key={player.externalId}
                href={`/players/${player.externalId}`}
                color={getTeamColors(player.teamId || player.teamAbbr || '')?.primary}
                imageSrc={player.headshot}
                imageAlt={player.name}
                type="player"
                title={player.name}
                subtitle={
                  <>
                    {player.teamName || (player.teamId ?? player.teamAbbr ?? '').toUpperCase()}
                    {player.jersey && player.jersey !== '-' ? ` • #${player.jersey}` : ''}
                    {player.position && player.position !== '-'
                      ? ` • ${POSITION_PT[player.position] ?? player.position}`
                      : ''}
                  </>
                }
                details={
                  <>
                    <span>Altura: {formatHeight(player.height)}</span>
                    <span>Peso: {formatWeight(player.weight)}</span>
                  </>
                }
              />
            ))}
          </div>
        </section>
      )}

      {relatedNews.length > 0 && (
        <section className={styles.newsSection}>
          <h2 className={styles.sectionTitle}>Notícias ({relatedNews.length})</h2>
          <div className={styles.newsGrid}>
            {relatedNews.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
        </section>
      )}

      {players.length === 0 && matchedTeams.length === 0 && relatedNews.length === 0 && (
        <div className={styles.emptyState}>
          <p>{`Nenhum resultado encontrado para "${query}".`}</p>
        </div>
      )}
    </div>
  );
}
