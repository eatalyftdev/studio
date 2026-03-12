import { NextResponse } from 'next/server';
import { checkFood } from '@/lib/health-checker';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const result = await checkFood();
    return NextResponse.json(
      {
        status: result.status === 'up' ? 'healthy' : 'down',
        service: 'food_orders',
        timestamp: new Date().toISOString(),
        latencyMs: result.latencyMs,
        ...(result.message ? { message: result.message } : {}),
      },
      {
        status: result.status === 'up' ? 200 : 503,
        headers: { 'Cache-Control': 'no-store', 'X-Health-Status': result.status },
      }
    );
  } catch {
    return NextResponse.json(
      { status: 'down', service: 'food_orders', timestamp: new Date().toISOString() },
      { status: 503 }
    );
  }
}
