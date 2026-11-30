import type { Metadata } from 'next';
import { fetchStandings, type StandingsTeam } from '@/lib/api';
import { MOCK_STANDINGS_EAST, MOCK_STANDINGS_WEST } from '@/data/mock-standings';
import type { StandingsEntry } from '@naquadra/types';
import { StandingsClient } from './StandingsClient';
import styles from './page.module.css';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Classificação',
  description: 'Classificação atualizada da temporada da NBA.',
};

/** Map API standings data to StandingsEntry for compatibility */
function mapToStandingsEntry(team: StandingsTeam): StandingsEntry {
  return {
    teamId: team.teamId,
    teamName: team.teamName,
    teamAbbreviation: team.teamAbbr,
    conference: team.conference,
    division: '',
    seed: team.seed,
    wins: team.wins,
    losses: team.losses,
    pct: team.pct,
    gamesBehind: team.gamesBehind,
    streak: team.streak,
    last10: team.last10 || '-',
    homeRecord: team.homeRecord || '-',
    awayRecord: team.awayRecord || '-',
    pointsFor: 0,
    pointsAgainst: 0,
    lastUpdated: new Date().toISOString(),
  };
}

export default async function StandingsPage() {
  const apiData = await fetchStandings();
  const isLive = apiData.length > 0;

  const eastStandings = isLive
    ? apiData.filter((t) => t.conference === 'east').map(mapToStandingsEntry)
    : MOCK_STANDINGS_EAST;

  const westStandings = isLive
    ? apiData.filter((t) => t.conference === 'west').map(mapToStandingsEntry)
    : MOCK_STANDINGS_WEST;

  return (
    <div className={styles.page}>
      <StandingsClient 
        eastStandings={eastStandings} 
        westStandings={westStandings} 
        isLive={isLive} 
      />
    </div>
  );
}

