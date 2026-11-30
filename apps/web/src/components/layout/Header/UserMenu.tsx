'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { User, Settings, Heart, LogOut, ChevronDown } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/auth-store';
import { authFetch } from '@/lib/api-auth';
import styles from './UserMenu.module.css';

export function UserMenu() {
  const { user, clearAuth } = useAuthStore();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (!user) return null;

  const displayName = user.name?.trim() || 'Usuário';
  const firstName = displayName.split(' ')[0];
  const initial = displayName.charAt(0).toUpperCase();

  const handleLogout = async () => {
    try {
      await authFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    clearAuth();
    setIsOpen(false);
    router.push('/');
  };

  return (
    <div className={styles.container} ref={menuRef}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        <div className={styles.avatar}>
          {user.avatarBase64 ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatarBase64} alt={displayName} />
          ) : (
            <span>{initial}</span>
          )}
        </div>
        <span className={styles.name}>{firstName}</span>
        <ChevronDown size={14} className={`${styles.icon} ${isOpen ? styles.open : ''}`} />
      </button>

      {isOpen && (
        <div className={styles.menu} role="menu">
          <div className={styles.header}>
            <p className={styles.fullName}>{displayName}</p>
            <p className={styles.email}>{user.email || ''}</p>
          </div>

          <div className={styles.divider} />

          <Link href="/profile" role="menuitem" className={styles.item} onClick={() => setIsOpen(false)}>
            <User size={16} />
            <span>Meu Perfil</span>
          </Link>

          <Link href="/profile?tab=nba" role="menuitem" className={styles.item} onClick={() => setIsOpen(false)}>
            <Settings size={16} />
            <span>Preferências NBA</span>
          </Link>

          <Link href="/favorites" role="menuitem" className={styles.item} onClick={() => setIsOpen(false)}>
            <Heart size={16} />
            <span>Favoritos</span>
          </Link>

          <div className={styles.divider} />

          <button type="button" role="menuitem" className={`${styles.item} ${styles.logout}`} onClick={handleLogout}>
            <LogOut size={16} />
            <span>Sair da conta</span>
          </button>
        </div>
      )}
    </div>
  );
}
