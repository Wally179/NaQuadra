// ============================================================
// Na Quadra — API Route: Games Scoreboard Proxy (with ESPN fallback)
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { espnFetchGamesList, espnFetchScoreboard } from '@/lib/espn-fallback';

const API_BASE = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get('date') || undefined;
  const format = req.nextUrl.searchParams.get('format') || undefined;

  const qs = new URLSearchParams();
  if (date) qs.set('date', date);
  if (format) qs.set('format', format);
  const query = qs.toString() ? `?${qs.toString()}` : '';

  try {
    const res = await fetch(`${API_BASE}/api/v1/games/scoreboard${query}`, {
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });

    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data)) {
        return NextResponse.json(json);
      }
    }
  } catch {
    // Fall through to direct ESPN fallback
  }

  const data =
    format === 'flat'
      ? await espnFetchScoreboard(date)
      : await espnFetchGamesList(date);

  return NextResponse.json({ data, meta: { total: data.length, source: 'espn-fallback' } });
}
