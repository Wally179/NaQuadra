'use client';

import { useState, useEffect } from 'react';
import { Home, BarChart3, Search, Gamepad2, Menu, X, Shield, Newspaper, Heart, BookOpen, User, Info } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './MobileNav.module.css';

const MORE_LINKS = [
  { href: '/teams', label: 'Times', icon: Shield },
  { href: '/news', label: 'Notícias', icon: Newspaper },
  { href: '/favorites', label: 'Favoritos', icon: Heart },
  { href: '/glossary', label: 'Glossário', icon: BookOpen },
  { href: '/profile', label: 'Perfil', icon: User },
  { href: '/about', label: 'Sobre', icon: Info },
];

export function MobileNav() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const isMoreActive = MORE_LINKS.some((item) => pathname.startsWith(item.href));

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [moreOpen]);

  return (
    <>
      {moreOpen && (
        <div
          className={styles.backdrop}
          onClick={() => setMoreOpen(false)}
          aria-hidden="true"
        />
      )}

      {moreOpen && (
        <div className={styles.moreSheet} role="dialog" aria-label="Mais páginas">
          <div className={styles.moreGrid}>
            {MORE_LINKS.map(({ href, label, icon: Icon }) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`${styles.moreItem} ${active ? styles.moreItemActive : ''}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMoreOpen(false)}
                >
                  <Icon size={20} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <nav className={styles.mobileNav} aria-label="Navegação mobile">
        <Link
          href="/"
          className={`${styles.navItem} ${pathname === '/' ? styles.navItemActive : ''}`}
          aria-current={pathname === '/' ? 'page' : undefined}
        >
          <Home size={20} />
          <span className={styles.navLabel}>Início</span>
        </Link>
        <Link
          href="/games"
          className={`${styles.navItem} ${pathname.startsWith('/games') ? styles.navItemActive : ''}`}
          aria-current={pathname.startsWith('/games') ? 'page' : undefined}
        >
          <Gamepad2 size={20} />
          <span className={styles.navLabel}>Jogos</span>
        </Link>
        <Link
          href="/standings"
          className={`${styles.navItem} ${pathname.startsWith('/standings') ? styles.navItemActive : ''}`}
          aria-current={pathname.startsWith('/standings') ? 'page' : undefined}
        >
          <BarChart3 size={20} />
          <span className={styles.navLabel}>Tabela</span>
        </Link>
        <Link
          href="/search"
          className={`${styles.navItem} ${pathname.startsWith('/search') ? styles.navItemActive : ''}`}
          aria-current={pathname.startsWith('/search') ? 'page' : undefined}
        >
          <Search size={20} />
          <span className={styles.navLabel}>Buscar</span>
        </Link>
        <button
          type="button"
          className={`${styles.navItem} ${moreOpen || isMoreActive ? styles.navItemActive : ''}`}
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          aria-label="Mais seções"
        >
          {moreOpen ? <X size={20} /> : <Menu size={20} />}
          <span className={styles.navLabel}>Mais</span>
        </button>
      </nav>
    </>
  );
}
