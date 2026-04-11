import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';

export const GET = withAdminAuth(async (req: NextRequest) => {
  const url = req.nextUrl.searchParams.get('url');
  if (!url) {
    return NextResponse.json({ error: 'url parameter is required' }, { status: 400 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return NextResponse.json({ error: 'Invalid URL' }, { status: 400 });
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    return NextResponse.json({ error: 'Only http/https URLs allowed' }, { status: 400 });
  }

  const start = Date.now();
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
      headers: { 'User-Agent': 'EataLyft-HealthCheck/1.0' },
    });
    const responseTime = Date.now() - start;
    return NextResponse.json({
      status: res.status,
      statusText: res.statusText,
      responseTime,
      healthy: res.status >= 200 && res.status < 400,
      degraded: res.status >= 400 || responseTime > 3000,
    });
  } catch (err: any) {
    const responseTime = Date.now() - start;
    const timedOut = err.name === 'TimeoutError' || responseTime >= 9500;
    return NextResponse.json({
      status: 0,
      statusText: timedOut ? 'Timeout' : 'Connection Failed',
      responseTime,
      healthy: false,
      degraded: false,
      error: err.message,
    });
  }
}, 'settings');
