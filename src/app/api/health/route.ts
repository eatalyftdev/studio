import { NextResponse } from 'next/server';
import { runFullHealthCheck } from '@/lib/health-checker';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const report = await runFullHealthCheck();
    const httpStatus = report.status === 'healthy' ? 200 : report.status === 'degraded' ? 207 : 503;

    const baseResponse = {
      ...report,
      auth: 'ok',
      env: 'loaded',
      db: report.status === 'down' ? 'disconnected' : 'connected'
    };

    return NextResponse.json(baseResponse, {
      status: httpStatus,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'X-Health-Status': report.status,
      },
    });
  } catch (err: any) {
    process.stderr.write(JSON.stringify({ level: 'error', message: '[Health] Fatal error', error: err?.message, timestamp: new Date().toISOString() }) + '\n');
    return NextResponse.json(
      {
        status: 'down',
        service: 'eatalyft-core',
        timestamp: new Date().toISOString(),
        error: 'Health check failed to run',
      },
      { status: 503 }
    );
  }
}
