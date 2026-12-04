// ============================================================
// Na Quadra — API Route: Pre-Game AI Analysis Proxy
// ============================================================
import { NextRequest, NextResponse } from 'next/server';

const API_BASE = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ gameId: string }> },
) {
  const { gameId } = await params;

  try {
    const res = await fetch(`${API_BASE}/api/v1/games/${encodeURIComponent(gameId)}/analysis`, {
      signal: AbortSignal.timeout(18_000),
      next: { revalidate: 300 },
      headers: { Accept: 'application/json' },
    });

    if (res.ok) {
      const json = await res.json();
      return NextResponse.json(json);
    }

    return NextResponse.json({ data: null }, { status: res.status });
  } catch {
    return NextResponse.json({ data: null }, { status: 200 });
  }
}
