/**
 * GET /api/auth/otp — index. Use POST /api/auth/otp/request and
 * POST /api/auth/otp/verify (logic lives in src/lib/otp.ts).
 */
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ resources: ['/api/auth/otp/request', '/api/auth/otp/verify'] });
}
