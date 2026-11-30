// ============================================================
// Na Quadra — API Route: Player Detail Proxy (with ESPN fallback)
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { espnFetchPlayerDetail } from '@/lib/espn-fallback';

const API_BASE = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ playerId: string }> },
) {
  const { playerId } = await params;

  try {
    const res = await fetch(`${API_BASE}/api/v1/players/${encodeURIComponent(playerId)}`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.data) return NextResponse.json(json);
    }
  } catch {
    // Fall through to direct ESPN fallback
  }

  const player = await espnFetchPlayerDetail(playerId);
  if (!player) {
    return NextResponse.json({ data: null }, { status: 404 });
  }
  return NextResponse.json({ data: player });
}
