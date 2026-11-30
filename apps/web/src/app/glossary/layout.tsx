import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Glossário NBA',
  description: 'Entenda termos, siglas e conceitos do basquete profissional, do iniciante ao avançado.',
};

export default function GlossaryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
