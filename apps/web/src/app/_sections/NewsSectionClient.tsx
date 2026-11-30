'use client';

import { useState, useEffect } from 'react';
import { useAuthStore } from '@/lib/stores/auth-store';
import { authFetch } from '@/lib/api-auth';
import { ArticleCard } from '@/components/features/news/ArticleCard/ArticleCard';
import Link from 'next/link';
import styles from '../page.module.css';
import type { NormalizedArticle } from '@naquadra/types';

interface NewsSectionProps {
  initialArticles: NormalizedArticle[];
}

export function NewsSectionClient({ initialArticles }: NewsSectionProps) {
  const { isAuthenticated, user } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [articles, setArticles] = useState<NormalizedArticle[]>(initialArticles);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadPersonalizedNews() {
      if (!isAuthenticated) {
        setArticles(initialArticles);
        return;
      }

      // Keep displaying SSR initialArticles while fetching personalized order in background
      try {
        const res = await authFetch<{ data: NormalizedArticle[] }>('/news/personalized');
        if (!cancelled && res.data && res.data.length > 0) {
          setArticles(res.data);
        }
      } catch {
        // Silently keep initialArticles on error
      }
    }

    loadPersonalizedNews();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, initialArticles]);

  const featuredArticle = articles[0];
  const restArticles = articles.slice(1, 5);
  const showPersonalizedTitle = mounted && isAuthenticated && Boolean(user?.favoriteTeamId);

  return (
    <section className={styles.newsSection}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>
          {showPersonalizedTitle ? 'Notícias Para Você' : 'Últimas Notícias'}
        </h2>
        <Link href="/news" className={styles.sectionLink}>
          Ver todas →
        </Link>
      </div>

      <div className={styles.articlesGrid}>
        {featuredArticle && <ArticleCard article={featuredArticle} featured />}
        {restArticles.map((article) => (
          <ArticleCard key={article.id} article={article} />
        ))}
      </div>
    </section>
  );
}
