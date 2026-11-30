// ============================================================
// Na Quadra — API Route: Standings Proxy (with ESPN fallback)
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { espnFetchStandings } from '@/lib/espn-fallback';

const API_BASE = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function GET(req: NextRequest) {
  const confParam = req.nextUrl.searchParams.get('conference');
  const conference = confParam === 'east' || confParam === 'west' ? confParam : undefined;
  const query = conference ? `?conference=${conference}` : '';

  try {
    const res = await fetch(`${API_BASE}/api/v1/standings${query}`, {
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 300, tags: ['standings'] },
      headers: { Accept: 'application/json' },
    });

    if (res.ok) {
      const data = await res.json();
      if (data?.data?.length > 0) {
        return NextResponse.json(data);
      }
    }
  } catch {
    // Fall through to direct ESPN fallback
  }

  const fallback = await espnFetchStandings(conference);
  return NextResponse.json({ data: fallback, meta: { total: fallback.length, source: 'espn-fallback' } });
}
