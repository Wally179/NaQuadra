import { Skeleton } from '@/components/ui/Skeleton/Skeleton';
import styles from './page.module.css';

export default function SearchLoading() {
  return (
    <div className={styles.main} aria-busy="true" aria-label="Carregando resultados da busca">
      <Skeleton width={260} height={32} borderRadius="var(--nq-radius-sm)" />
      <Skeleton width="100%" height={54} borderRadius="var(--nq-radius-lg)" />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Skeleton width={160} height={24} borderRadius="var(--nq-radius-sm)" />
        <Skeleton width="100%" height={140} borderRadius="var(--nq-radius-lg)" />
        <Skeleton width="100%" height={140} borderRadius="var(--nq-radius-lg)" />
      </div>
    </div>
  );
}
