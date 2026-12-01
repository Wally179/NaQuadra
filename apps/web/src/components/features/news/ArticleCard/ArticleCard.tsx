import type { Article } from '@/lib/api';
import { formatRelativeTime } from '@/lib/formatters';
import Link from 'next/link';
import styles from './ArticleCard.module.css';

interface ArticleCardProps {
  article: Article;
  featured?: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  news: 'Notícia',
  analysis: 'Análise',
  feature: 'Destaque',
  explainer: 'Explicação',
  highlight: 'Destaque',
};

export function ArticleCard({ article, featured = false }: ArticleCardProps) {
  const categoryLabel = CATEGORY_LABELS[article.category] || article.category;
  const authorId = article.author?.id || 'espn';
  const authorName = article.author?.name || 'ESPN Brasil';
  const externalUrl = article.link || article.sourceUrl;
  const isExternal = (authorId === 'newsapi' || authorId === 'gnews') && Boolean(externalUrl);
  const href = isExternal ? externalUrl! : `/news/${article.slug}`;
  const target = isExternal ? '_blank' : undefined;
  const rel = isExternal ? 'noopener noreferrer' : undefined;

  return (
    <Link
      href={href}
      target={target}
      rel={rel}
      className={`${styles.cardLink} ${featured ? styles.featuredLink : ''}`}
    >
      <article className={`${styles.card} ${featured ? styles.featured : ''}`}>
      {/* Image */}
      <div className={styles.imageWrapper}>
        {article.coverImage ? (
          <img
            src={article.coverImage}
            alt={article.title}
            className={styles.image}
            loading={featured ? 'eager' : 'lazy'}
          />
        ) : (
          <div className={`${styles.image} ${styles.imagePlaceholder}`}>
            <span className={styles.placeholderIcon}>🏀</span>
          </div>
        )}
        <span
          className={`${styles.categoryBadge} ${
            article.category === 'explainer' ? styles.categoryExplainer : ''
          }`}
        >
          {categoryLabel}
        </span>
      </div>

      {/* Content */}
      <div className={styles.content}>
        <div className={styles.meta}>
          <time dateTime={article.publishedAt} suppressHydrationWarning>
            {formatRelativeTime(article.publishedAt)}
          </time>
          <span className={styles.dot}>·</span>
          <span>{article.readTimeMinutes || 2} min de leitura</span>
        </div>

        <h3 className={styles.title}>
          {article.title}
          {isExternal && <span style={{ marginLeft: '6px', fontSize: '0.85em', opacity: 0.7 }}>↗</span>}
        </h3>

        {article.subtitle && (
          <p className={styles.subtitle}>{article.subtitle}</p>
        )}

        <div className={styles.footer}>
          <span className={styles.authorName}>{authorName}</span>
        </div>
      </div>
    </article>
  </Link>
  );
}
