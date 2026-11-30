// ============================================================
// Na Quadra — Dynamic NBA Season Helper
// Computes the current NBA season string automatically
// (e.g., Oct 2026 -> "2026-27", Apr 2027 -> "2026-27").
// ============================================================

export function getCurrentNbaSeason(date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1; // 1..12
  // NBA regular season starts in October (month >= 10)
  const startYear = month >= 10 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}
