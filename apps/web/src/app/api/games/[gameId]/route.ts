// ============================================================
// Na Quadra — API Route: Game Detail Proxy (with ESPN fallback)
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { espnFetchGameDetail } from '@/lib/espn-fallback';

const API_BASE = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> },
) {
  const { gameId } = await params;

  try {
    const res = await fetch(`${API_BASE}/api/v1/games/${encodeURIComponent(gameId)}`, {
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 15 },
      headers: { Accept: 'application/json' },
    });

    if (res.ok) {
      const json = await res.json();
      if (json?.data) {
        return NextResponse.json(json);
      }
    }
  } catch {
    // Fall through to direct ESPN fallback
  }

  const detail = await espnFetchGameDetail(gameId);
  return NextResponse.json({ data: detail });
}
