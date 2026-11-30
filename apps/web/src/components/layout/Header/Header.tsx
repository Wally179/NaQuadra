'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import { Logo } from '@/components/ui/Logo/Logo';
import { useAuthStore } from '@/lib/stores/auth-store';
import { UserMenu } from './UserMenu';
import styles from './Header.module.css';

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated } = useAuthStore();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      router.push(`/search?q=${encodeURIComponent(query.trim())}`);
      setSearchOpen(false);
      setQuery('');
    }
  };

  return (
    <header className={styles.header}>
      <div className={styles.headerInner}>
        {/* Logo */}
        <Link href="/" className={styles.logo}>
          <Logo size={26} />
          <span className={styles.logoText}>
            Na<span className={styles.logoAccent}>Quadra</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className={styles.nav} aria-label="Navegação principal">
          <Link
            href="/"
            className={`${styles.navLink} ${pathname === '/' ? styles.navLinkActive : ''}`}
            aria-current={pathname === '/' ? 'page' : undefined}
          >
            Início
          </Link>
          <Link
            href="/games"
            className={`${styles.navLink} ${pathname.startsWith('/games') ? styles.navLinkActive : ''}`}
            aria-current={pathname.startsWith('/games') ? 'page' : undefined}
          >
            Jogos
          </Link>
          <Link
            href="/standings"
            className={`${styles.navLink} ${pathname.startsWith('/standings') ? styles.navLinkActive : ''}`}
            aria-current={pathname.startsWith('/standings') ? 'page' : undefined}
          >
            Classificação
          </Link>
          <Link
            href="/teams"
            className={`${styles.navLink} ${pathname.startsWith('/teams') ? styles.navLinkActive : ''}`}
            aria-current={pathname.startsWith('/teams') ? 'page' : undefined}
          >
            Times
          </Link>
          <Link
            href="/news"
            className={`${styles.navLink} ${pathname.startsWith('/news') ? styles.navLinkActive : ''}`}
            aria-current={pathname.startsWith('/news') ? 'page' : undefined}
          >
            Notícias
          </Link>
          <Link
            href="/glossary"
            className={`${styles.navLink} ${pathname.startsWith('/glossary') ? styles.navLinkActive : ''}`}
            aria-current={pathname.startsWith('/glossary') ? 'page' : undefined}
          >
            Glossário
          </Link>
          <Link
            href="/about"
            className={`${styles.navLink} ${pathname.startsWith('/about') ? styles.navLinkActive : ''}`}
            aria-current={pathname.startsWith('/about') ? 'page' : undefined}
          >
            Sobre
          </Link>
        </nav>

        {/* Actions */}
        <div className={styles.actions}>
          {searchOpen ? (
            <form onSubmit={handleSearch} className={styles.searchForm} role="search">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar jogador, time ou notícia..."
                aria-label="Buscar no Na Quadra"
                className={styles.searchInput}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setQuery('');
                    setSearchOpen(false);
                  }
                }}
                onBlur={() => !query && setSearchOpen(false)}
              />
            </form>
          ) : (
            <button
              className={styles.iconButton}
              onClick={() => setSearchOpen(true)}
              type="button"
              aria-label="Abrir busca"
            >
              <Search size={20} />
            </button>
          )}

          {mounted ? (
            isAuthenticated ? (
              <UserMenu />
            ) : (
              <Link href="/login" className={styles.loginButton}>
                Entrar
              </Link>
            )
          ) : (
            <span className={styles.authPlaceholder} aria-hidden="true" />
          )}
        </div>
      </div>
    </header>
  );
}
