import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { verifyMavianceSubscriber, MavianceVerifyRequest } from '@/lib/payments/maviance';

/**
 * POST /api/payments/maviance/verify
 * Verify mobile money number and service availability via Smobilpay.
 * Body: { country, operator, phone, direction }
 */
export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyToken(request);
    if ('error' in authResult) {
      return authResult.error;
    }
    const uid = authResult.decoded.uid;
    
    const body: MavianceVerifyRequest = await request.json();
    
    // Validate required fields
    if (!body.country || !body.operator || !body.phone || !body.direction) {
      return NextResponse.json(
        { error: 'Missing required fields: country, operator, phone, direction', code: 'INVALID_REQUEST' },
        { status: 400 }
      );
    }
    
    if (!['deposit', 'withdrawal'].includes(body.direction)) {
      return NextResponse.json(
        { error: 'Direction must be "deposit" or "withdrawal"', code: 'INVALID_DIRECTION' },
        { status: 400 }
      );
    }
    
    // Verify subscriber
    const result = await verifyMavianceSubscriber(body);
    
    return NextResponse.json({
      ...result,
      direction: body.direction,
    });
  } catch (error) {
    console.error('[maviance/verify] Error:', error);
    return NextResponse.json(
      { error: 'Failed to verify subscriber', code: 'VERIFICATION_FAILED' },
      { status: 500 }
    );
  }
}