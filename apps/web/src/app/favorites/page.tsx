'use client';

import Link from 'next/link';
import { Heart, Settings, Shield } from 'lucide-react';
import { AuthGate } from '@/components/ui/AuthGate/AuthGate';
import { useAuthStore } from '@/lib/stores/auth-store';
import { getTeam } from '@/data/teams';
import { PersonalizedTeam, PersonalizedPlayers } from '../_sections/PersonalizedContent';
import styles from './page.module.css';

export default function FavoritesPage() {
  const { user } = useAuthStore();
  const followedTeams = (user?.followedTeamIds || [])
    .map((id) => getTeam(id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const hasAnyFavorite =
    Boolean(user?.favoriteTeamId) ||
    followedTeams.length > 0 ||
    Boolean(user?.favoritePlayerIds?.length);

  return (
    <div className={styles.page}>
      <AuthGate
        title="Seus Favoritos"
        description="Faça login para acompanhar seu time do coração, equipes seguidas e jogadores favoritos em um só lugar."
        icon={<Heart size={48} color="#ef4444" />}
      >
        <div style={{ maxWidth: 'var(--nq-max-width)', width: '100%', margin: '0 auto', padding: 'var(--nq-space-6) var(--nq-space-4)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
            <div>
              <h1 style={{ fontFamily: 'var(--nq-font-display)', fontSize: 'var(--nq-text-2xl)', fontWeight: 800, margin: 0 }}>
                Seus Favoritos
              </h1>
              <p style={{ color: 'var(--nq-text-secondary)', fontSize: 'var(--nq-text-sm)', marginTop: 4 }}>
                Acesso rápido ao seu universo NBA.
              </p>
            </div>
            <Link
              href="/profile?tab=nba"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 16px',
                borderRadius: 'var(--nq-radius-md)',
                background: 'var(--nq-bg-secondary)',
                border: '1px solid var(--nq-border-default)',
                color: 'var(--nq-text-primary)',
                textDecoration: 'none',
                fontSize: 'var(--nq-text-sm)',
                fontWeight: 600,
              }}
            >
              <Settings size={16} />
              Gerenciar favoritos
            </Link>
          </div>

          <PersonalizedTeam />

          {followedTeams.length > 0 && (
            <section style={{ marginTop: 24 }}>
              <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Shield size={18} color="var(--nq-brand-primary)" />
                Times que você acompanha ({followedTeams.length})
              </h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
                {followedTeams.map((team) => (
                  <Link
                    key={team.id}
                    href={`/teams/${team.id}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: 14,
                      borderRadius: 'var(--nq-radius-lg)',
                      background: 'var(--nq-bg-secondary)',
                      border: '1px solid var(--nq-border-subtle)',
                      textDecoration: 'none',
                      color: 'var(--nq-text-primary)',
                    }}
                  >
                    <img src={team.logo} alt={team.name} width={36} height={36} style={{ objectFit: 'contain' }} />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{team.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--nq-text-tertiary)' }}>{team.city}</div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <PersonalizedPlayers />

          {!hasAnyFavorite && (
            <div style={{ marginTop: 24, textAlign: 'center', padding: 32, borderRadius: 'var(--nq-radius-lg)', background: 'var(--nq-bg-secondary)', border: '1px dashed var(--nq-border-subtle)' }}>
              <p style={{ color: 'var(--nq-text-secondary)', marginBottom: 16 }}>
                Você ainda não selecionou times ou jogadores favoritos.
              </p>
              <Link
                href="/profile?tab=nba"
                style={{
                  display: 'inline-block',
                  padding: '10px 20px',
                  borderRadius: 'var(--nq-radius-md)',
                  background: 'var(--nq-brand-primary)',
                  color: '#0A0A0C',
                  textDecoration: 'none',
                  fontWeight: 700,
                  fontSize: 14,
                }}
              >
                Escolher meus favoritos
              </Link>
            </div>
          )}
        </div>
      </AuthGate>
    </div>
  );
}
