// ============================================================
// Na Quadra — API Route: Game Plays Proxy (with ESPN fallback)
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { espnFetchGamePlays } from '@/lib/espn-fallback';

const API_BASE = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> },
) {
  const { gameId } = await params;
  const limitParam = req.nextUrl.searchParams.get('limit');
  const limit = limitParam ? parseInt(limitParam, 10) || 50 : 50;

  try {
    const res = await fetch(
      `${API_BASE}/api/v1/games/${encodeURIComponent(gameId)}/plays?limit=${limit}`,
      {
        signal: AbortSignal.timeout(5000),
        next: { revalidate: 15 },
        headers: { Accept: 'application/json' },
      },
    );

    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data)) {
        return NextResponse.json(json);
      }
    }
  } catch {
    // Fall through to direct ESPN fallback
  }

  const plays = await espnFetchGamePlays(gameId, limit);
  return NextResponse.json({ data: plays, meta: { total: plays.length, source: 'espn-fallback' } });
}
