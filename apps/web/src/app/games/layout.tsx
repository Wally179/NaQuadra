import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Jogos',
  description: 'Acompanhe todos os jogos da NBA em tempo real: placares, box score e lance a lance.',
};

export default function GamesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
