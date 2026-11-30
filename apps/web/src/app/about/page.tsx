import type { Metadata } from 'next';
import { Database, Code, Server, AppWindow } from 'lucide-react';
import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Sobre o Projeto',
  description: 'Na Quadra é um projeto fullstack em monorepo com Next.js, NestJS, PostgreSQL e dados reais da ESPN.',
};

const TECH_STACK = [
  { emoji: '⚛️', name: 'Next.js 16', role: 'App Router + SSR/ISR' },
  { emoji: '🔷', name: 'TypeScript', role: 'Tipagem ponta a ponta' },
  { emoji: '🏛️', name: 'NestJS', role: 'API REST modular' },
  { emoji: '🐘', name: 'PostgreSQL (Neon)', role: 'Usuários, perfis e preferências' },
  { emoji: '🍃', name: 'MongoDB (Atlas)', role: 'Conteúdo editorial (opcional)' },
  { emoji: '🏀', name: 'ESPN API', role: 'Placar, classificação, elencos e notícias' },
  { emoji: '📰', name: 'NewsAPI + GNews', role: 'Agregação de notícias em PT-BR' },
  { emoji: '▲', name: 'Vercel', role: 'Hospedagem do frontend' },
  { emoji: '🚀', name: 'Render', role: 'Hospedagem da API (plano gratuito)' },
  { emoji: '⚙️', name: 'GitHub Actions', role: 'CI: typecheck e build' },
  { emoji: '🌀', name: 'Turborepo + pnpm', role: 'Gerenciamento do monorepo' },
  { emoji: '🎨', name: 'CSS Modules', role: 'Design system próprio' },
];

const FEATURES = [
  {
    icon: '🏀',
    title: 'Placar e Jogos ao Vivo',
    desc: 'Jogos do dia, box score, comparativo de times e lance a lance com dados reais da ESPN. A tela atualiza sozinha enquanto há jogos ao vivo.',
    tags: ['ESPN API', 'Next.js', 'Polling'],
  },
  {
    icon: '📰',
    title: 'Notícias Agregadas',
    desc: 'A API combina ESPN Brasil, NewsAPI e GNews, remove duplicatas, mantém cache em memória e ordena o feed por relevância para usuários logados.',
    tags: ['NestJS', 'Cache', 'Personalização'],
  },
  {
    icon: '🛡️',
    title: 'Resiliência com Fallback',
    desc: 'Se a API gratuita estiver "dormindo", o frontend busca os dados diretamente na ESPN, mantendo o site utilizável.',
    tags: ['Graceful degradation', 'ISR'],
  },
  {
    icon: '📚',
    title: 'Glossário Educativo',
    desc: 'Termos do basquete explicados em português, com busca (ignorando acentos) e filtros por categoria — pensado para quem está começando.',
    tags: ['Educação', 'Busca'],
  },
  {
    icon: '⭐',
    title: 'Perfil e Favoritos',
    desc: 'Cadastro, escolha do time do coração, times seguidos e jogadores favoritos, salvos no PostgreSQL.',
    tags: ['JWT', 'PostgreSQL', 'TypeORM'],
  },
  {
    icon: '🔐',
    title: 'Autenticação com Refresh Token',
    desc: 'JWT de curta duração com refresh token rotativo (hash SHA-256 + bcrypt) e proxies no Next.js para evitar CORS.',
    tags: ['JWT', 'NestJS Guards', 'Segurança'],
  },
];

export default function AboutPage() {
  return (
    <div className={styles.page}>
      {/* Hero */}
      <div className={styles.hero}>
        <span className={styles.heroEmoji}>🏗️</span>
        <h1 className={styles.heroTitle}>Sobre o Na Quadra</h1>
        <p className={styles.heroSubtitle}>
          Um projeto fullstack feito para acompanhar a NBA em português, com dados reais,
          foco em quem está começando e uma arquitetura moderna em monorepo.
        </p>
      </div>

      {/* Tech Stack */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <AppWindow className={styles.sectionIcon} />
          Stack Tecnológico
        </h2>
        <div className={styles.techGrid}>
          {TECH_STACK.map((tech) => (
            <div key={tech.name} className={styles.techCard}>
              <span className={styles.techEmoji}>{tech.emoji}</span>
              <span className={styles.techName}>{tech.name}</span>
              <span className={styles.techRole}>{tech.role}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Architecture Diagram */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <Code className={styles.sectionIcon} />
          Arquitetura
        </h2>
        <div className={styles.archDiagram}>
          <pre className={styles.archCode}>{`
  ┌──────────────────────────────────────────────┐
  │               Navegador (cliente)             │
  └──────────────────────┬───────────────────────┘
                         │ HTTPS
  ┌──────────────────────▼───────────────────────┐
  │  Next.js 16 na Vercel (SSR/ISR + rotas /api)  │
  │  proxies de auth · fallback direto na ESPN    │
  └───────────┬───────────────────────┬──────────┘
              │ REST                  │ fallback
  ┌───────────▼──────────┐   ┌────────▼──────────┐
  │  NestJS no Render    │   │     ESPN API       │
  │  Auth · Jogos · News │──▶│  placar · elencos  │
  └───────────┬──────────┘   │  classificação     │
              │              └────────────────────┘
  ┌───────────▼──────────┐
  │ PostgreSQL (Neon)    │
  │ usuários e favoritos │
  └──────────────────────┘
  `}</pre>
        </div>
      </section>

      {/* Features */}
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>
          <Database className={styles.sectionIcon} />
          Funcionalidades
        </h2>
        <div className={styles.featuresList}>
          {FEATURES.map((f) => (
            <div key={f.title} className={styles.featureItem}>
              <div className={styles.featureIcon}>{f.icon}</div>
              <div className={styles.featureContent}>
                <h3 className={styles.featureTitle}>{f.title}</h3>
                <p className={styles.featureDesc}>{f.desc}</p>
                <div className={styles.featureTags}>
                  {f.tags.map((tag) => (
                    <span key={tag} className={styles.tag}>{tag}</span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <div className={styles.cta}>
        <h2 className={styles.ctaTitle}>
          <Server className={styles.sectionIcon} />
          Código aberto
        </h2>
        <p className={styles.ctaText}>
          O código-fonte está disponível no GitHub, incluindo CI automatizado e a configuração
          de deploy. O backend roda em plano gratuito, então o primeiro acesso após um período
          sem uso pode levar alguns segundos.
        </p>
        <div className={styles.ctaLinks}>
          <a
            href="https://github.com/Wally179/NaQuadra"
            target="_blank"
            rel="noopener noreferrer"
            className={`${styles.ctaLink} ${styles.ctaPrimary}`}
          >
            Ver no GitHub →
          </a>
        </div>
      </div>
    </div>
  );
}
