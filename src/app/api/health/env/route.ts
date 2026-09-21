import { NextResponse } from 'next/server';
import { envStatus } from '@/lib/env';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/health/env — push-ready env report.
 * Names + booleans only. NEVER emits values.
 * Public by design (same posture as /api/health/*): presence metadata is not secret.
 */
export async function GET() {
  const status = envStatus();
  return NextResponse.json(
    { service: 'eatalyft-env', timestamp: new Date().toISOString(), ...status },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate', 'X-Env-OK': status.ok ? '1' : '0' },
    },
  );
}

export async function HEAD() {
  const { ok } = envStatus();
  return new Response(null, { status: 200, headers: { 'X-Env-OK': ok ? '1' : '0' } });
}
