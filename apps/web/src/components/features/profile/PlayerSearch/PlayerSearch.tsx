'use client';

import { useState, useEffect, useRef } from 'react';
import { Search, X, Loader2 } from 'lucide-react';
import { fetchSearchPlayers, fetchPlayerDetail, PlayerDetail } from '@/lib/api';
import { PlayerHeadshot } from '@/components/features/players/PlayerHeadshot/PlayerHeadshot';
import styles from './PlayerSearch.module.css';

interface PlayerSearchProps {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

export function PlayerSearch({ selectedIds, onChange }: PlayerSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlayerDetail[]>([]);
  const [selectedPlayers, setSelectedPlayers] = useState<PlayerDetail[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const cacheRef = useRef<Map<string, PlayerDetail>>(new Map());

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Load details only for uncached selected IDs
  useEffect(() => {
    let cancelled = false;
    async function loadSelected() {
      const missingIds = selectedIds.filter((id) => !cacheRef.current.has(id));
      if (missingIds.length > 0) {
        const fetched = await Promise.all(missingIds.map((id) => fetchPlayerDetail(id)));
        fetched.forEach((p) => {
          if (p) cacheRef.current.set(p.externalId, p);
        });
      }
      if (!cancelled) {
        const ordered = selectedIds
          .map((id) => cacheRef.current.get(id))
          .filter((p): p is PlayerDetail => Boolean(p));
        setSelectedPlayers(ordered);
      }
    }
    loadSelected();
    return () => {
      cancelled = true;
    };
  }, [selectedIds]);

  // Multi-player API search with debounce and stale-response cancellation
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(async () => {
      const found = await fetchSearchPlayers(trimmed);
      if (cancelled) return;
      found.forEach((p) => cacheRef.current.set(p.externalId, p));
      setResults(found.filter((p) => !selectedIds.includes(p.externalId)));
      setIsSearching(false);
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, selectedIds]);

  const handleSelect = (player: PlayerDetail) => {
    cacheRef.current.set(player.externalId, player);
    if (!selectedIds.includes(player.externalId)) {
      onChange([...selectedIds, player.externalId]);
    }
    setQuery('');
    setIsOpen(false);
  };

  const handleRemove = (id: string) => {
    onChange(selectedIds.filter((pid) => pid !== id));
  };

  return (
    <div className={styles.container} ref={wrapperRef}>
      <div className={styles.chips}>
        {selectedPlayers.map((player) => (
          <div key={player.externalId} className={styles.chip}>
            <div className={styles.chipAvatar}>
              <PlayerHeadshot src={player.headshot} name={player.name} width={28} height={28} />
            </div>
            <span className={styles.chipName}>{player.name}</span>
            <button
              type="button"
              className={styles.chipRemove}
              onClick={() => handleRemove(player.externalId)}
              aria-label={`Remover ${player.name}`}
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>

      <div className={styles.searchWrapper}>
        <Search size={18} className={styles.searchIcon} aria-hidden="true" />
        <input
          type="text"
          className={styles.input}
          placeholder="Buscar jogador..."
          aria-label="Buscar jogador favorito"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setIsOpen(false);
          }}
        />
        {isSearching && <Loader2 size={18} className={styles.spinner} />}
      </div>

      {isOpen && query.trim() && (
        <div className={styles.dropdown} role="listbox" aria-label="Jogadores encontrados">
          {results.length > 0 ? (
            results.map((player) => (
              <button
                key={player.externalId}
                type="button"
                role="option"
                aria-selected={false}
                className={styles.resultItem}
                style={{ width: '100%', background: 'none', border: 'none', textAlign: 'left' }}
                onClick={() => handleSelect(player)}
              >
                <div className={styles.resultAvatar}>
                  <PlayerHeadshot src={player.headshot} name={player.name} width={36} height={36} />
                </div>
                <div className={styles.resultInfo}>
                  <span className={styles.resultName}>{player.name}</span>
                  <span className={styles.resultTeam}>
                    {player.teamAbbr}
                    {player.jersey && player.jersey !== '-' ? ` • #${player.jersey}` : ''}
                  </span>
                </div>
              </button>
            ))
          ) : (
            <div className={styles.empty}>
              {isSearching ? 'Buscando...' : 'Nenhum jogador encontrado.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
