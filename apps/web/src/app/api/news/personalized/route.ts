// ============================================================
// Na Quadra — API Route: Personalized News Proxy (with fallback)
// ============================================================
import { NextRequest, NextResponse } from 'next/server';
import { espnFetchNews } from '@/lib/espn-fallback';

const API_BASE = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('Authorization');

  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (authHeader) headers.Authorization = authHeader;

    const res = await fetch(`${API_BASE}/api/v1/news/personalized`, {
      signal: AbortSignal.timeout(6000),
      headers,
      cache: 'no-store',
    });

    // Preserve 401 so authFetch can trigger refresh token flow cleanly
    if (res.status === 401) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json?.data) && json.data.length > 0) {
        return NextResponse.json(json);
      }
    }
  } catch {
    // Fall through to ESPN news fallback when backend is unreachable
  }

  const fallback = await espnFetchNews();
  return NextResponse.json({ data: fallback });
}
