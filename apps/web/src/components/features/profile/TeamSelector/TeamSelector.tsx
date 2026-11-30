'use client';

import { useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { getAllTeams } from '@/data/teams';
import { getContrastYIQ } from '@/lib/colors';
import styles from './TeamSelector.module.css';

interface TeamSelectorProps {
  value: string | string[];
  onChange: (value: any) => void;
  multiple?: boolean;
}

export function TeamSelector({ value, onChange, multiple = false }: TeamSelectorProps) {
  const [search, setSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const teams = getAllTeams();

  const filteredTeams = teams.filter(
    (t) =>
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.abbreviation.toLowerCase().includes(search.toLowerCase()),
  );

  const isSelected = (teamId: string) => {
    if (multiple) {
      return Array.isArray(value) && value.includes(teamId);
    }
    return value === teamId;
  };

  const handleSelect = (teamId: string) => {
    if (multiple) {
      const current = Array.isArray(value) ? value : [];
      if (current.includes(teamId)) {
        onChange(current.filter((id) => id !== teamId));
      } else {
        onChange([...current, teamId]);
      }
    } else {
      onChange(teamId === value ? null : teamId);
    }
  };

  const selectedTeams = teams.filter((t) => isSelected(t.id));

  return (
    <div className={styles.container}>
      <button
        type="button"
        className={styles.drawerHeader}
        style={{ width: '100%', textAlign: 'left' }}
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
      >
        <div className={styles.selectedPreview}>
          {selectedTeams.length > 0 ? (
            <div className={styles.previewChips}>
              {selectedTeams.map((t) => (
                <div
                  key={t.id}
                  className={styles.previewChip}
                  style={{ backgroundColor: t.colors.primary, color: getContrastYIQ(t.colors.primary) }}
                >
                  <img src={t.logo} alt="" className={styles.previewLogo} />
                  <span>{t.abbreviation}</span>
                </div>
              ))}
            </div>
          ) : (
            <span className={styles.placeholder}>
              {multiple ? 'Selecione times...' : 'Selecione seu time...'}
            </span>
          )}
        </div>
        <span className={styles.toggleBtn} aria-hidden="true">
          {isOpen ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </span>
      </button>

      {isOpen && (
        <div className={styles.drawerContent}>
          <input
            type="text"
            placeholder="Buscar time..."
            aria-label="Filtrar times da NBA"
            className={styles.search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setIsOpen(false);
            }}
          />

          <div className={styles.grid}>
            {filteredTeams.map((team) => {
              const selected = isSelected(team.id);
              const contrast = selected ? getContrastYIQ(team.colors.primary) : undefined;
              return (
                <button
                  key={team.id}
                  type="button"
                  aria-pressed={selected}
                  className={`${styles.teamCard} ${selected ? styles.selected : ''}`}
                  style={{
                    backgroundColor: selected ? team.colors.primary : undefined,
                    borderColor: selected ? team.colors.primary : 'transparent',
                    boxShadow: selected ? `0 0 10px ${team.colors.primary}40` : 'none',
                    color: contrast,
                  }}
                  onClick={() => handleSelect(team.id)}
                >
                  {selected && (
                    <div className={styles.badge}>
                      <Check size={12} strokeWidth={3} />
                    </div>
                  )}
                  <div className={styles.logoWrapper}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={team.logo} alt={team.name} className={styles.logo} loading="lazy" />
                  </div>
                  <span className={styles.name} style={{ color: contrast }}>
                    {team.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
