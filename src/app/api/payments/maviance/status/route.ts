import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { verifyMavianceStatus } from '@/lib/payments/maviance';

/**
 * GET /api/payments/maviance/status?transactionId=...&ptn=...
 * Verify Maviance transaction status
 */
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyToken(request);
    if ('error' in authResult) {
      return authResult.error;
    }
    const uid = authResult.decoded.uid;
    
    const { searchParams } = new URL(request.url);
    const transactionId = searchParams.get('transactionId');
    const ptn = searchParams.get('ptn');
    
    if (!transactionId && !ptn) {
      return NextResponse.json(
        { error: 'transactionId or ptn required', code: 'INVALID_REQUEST' },
        { status: 400 }
      );
    }
    
    const identifier = transactionId || ptn!;
    const result = await verifyMavianceStatus(identifier);
    
    return NextResponse.json(result);
  } catch (error) {
    console.error('[maviance/status] Error:', error);
    return NextResponse.json(
      { error: 'Failed to verify status', code: 'STATUS_CHECK_FAILED' },
      { status: 500 }
    );
  }
}