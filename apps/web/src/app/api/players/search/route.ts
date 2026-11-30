// ============================================================
// Na Quadra — API Route: Player Search Proxy (with ESPN fallback)
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { espnSearchPlayers } from '@/lib/espn-fallback';

const API_BASE = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() || '';
  if (!q) {
    return NextResponse.json({ data: [] });
  }

  try {
    const res = await fetch(`${API_BASE}/api/v1/players/search?q=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data) && json.data.length > 0) {
        return NextResponse.json({ data: json.data });
      }
      if (json?.data && !Array.isArray(json.data)) {
        return NextResponse.json({ data: [json.data] });
      }
    }
  } catch {
    // Fall through to direct ESPN fallback
  }

  const players = await espnSearchPlayers(q);
  return NextResponse.json({ data: players });
}
