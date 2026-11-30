'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './GameDatePicker.module.css';

interface GameDatePickerProps {
  currentDate: string; // YYYYMMDD
  onDateChange: (date: string) => void;
}

/**
 * Computes "today" in NBA schedule timezone (America/New_York)
 * so SSR (UTC) and client hydration (BRT/local) always agree.
 */
function getToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}${m}${d}`;
}

function parseYmd(yyyymmdd: string): Date {
  const y = parseInt(yyyymmdd.substring(0, 4), 10);
  const m = parseInt(yyyymmdd.substring(4, 6), 10) - 1;
  const d = parseInt(yyyymmdd.substring(6, 8), 10);
  return new Date(Date.UTC(y, m, d, 12, 0, 0));
}

function formatDisplayDate(yyyymmdd: string): string {
  const target = parseYmd(yyyymmdd);
  const today = parseYmd(getToday());
  const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);

  if (diffDays === 0) return 'Hoje';
  if (diffDays === -1) return 'Ontem';
  if (diffDays === 1) return 'Amanhã';

  return target.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function addDays(yyyymmdd: string, days: number): string {
  const date = parseYmd(yyyymmdd);
  date.setUTCDate(date.getUTCDate() + days);

  const ny = date.getUTCFullYear();
  const nm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(date.getUTCDate()).padStart(2, '0');
  return `${ny}${nm}${nd}`;
}

export function GameDatePicker({ currentDate, onDateChange }: GameDatePickerProps) {
  const isToday = currentDate === getToday();

  return (
    <div className={styles.datePicker}>
      <button
        className={styles.navBtn}
        onClick={() => onDateChange(addDays(currentDate, -1))}
        type="button"
        aria-label="Dia anterior"
      >
        <ChevronLeft size={18} />
      </button>

      <button
        className={`${styles.dateLabel} ${isToday ? styles.dateLabelToday : ''}`}
        onClick={() => onDateChange(getToday())}
        type="button"
      >
        {formatDisplayDate(currentDate)}
      </button>

      <button
        className={styles.navBtn}
        onClick={() => onDateChange(addDays(currentDate, 1))}
        type="button"
        aria-label="Próximo dia"
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

export { getToday, formatDisplayDate };
