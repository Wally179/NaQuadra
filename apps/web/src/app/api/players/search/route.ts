// ============================================================
// Na Quadra — API Route: Player Search Proxy (with ESPN fallback)
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { espnSearchPlayer } from '@/lib/espn-fallback';

const API_BASE = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  if (!q) {
    return NextResponse.json({ data: null });
  }

  try {
    const res = await fetch(`${API_BASE}/api/v1/players/search?q=${encodeURIComponent(q)}`, {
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

  const player = await espnSearchPlayer(q);
  return NextResponse.json({ data: player });
}
