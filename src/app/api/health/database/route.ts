import { NextResponse } from 'next/server';
import { checkDatabase } from '@/lib/health-checker';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const result = await checkDatabase();
    const httpStatus = result.status === 'up' ? 200 : 503;

    return NextResponse.json(
      {
        status: result.status === 'up' ? 'healthy' : 'down',
        service: 'firebase_firestore',
        timestamp: new Date().toISOString(),
        latencyMs: result.latencyMs,
        ...(result.message ? { message: result.message } : {}),
      },
      {
        status: httpStatus,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'X-Health-Status': result.status,
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { status: 'down', service: 'firebase_firestore', timestamp: new Date().toISOString() },
      { status: 503 }
    );
  }
}
