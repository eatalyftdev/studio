import { NextRequest, NextResponse } from 'next/server';
import { verifyMavianceWebhookSignature, processMavianceWebhook, MavianceWebhookPayload } from '@/lib/payments/maviance';

/**
 * POST /api/webhooks/maviance
 * Smobilpay webhook endpoint for transaction status updates
 * Verifies HMAC-SHA256 signature and processes webhook
 */
export async function POST(request: NextRequest) {
  try {
    // Get raw body for signature verification
    const rawBody = await request.text();
    const signature = request.headers.get('x-maviance-signature') || 
                     request.headers.get('x-smobilpay-signature') ||
                     request.headers.get('x-webhook-signature');
    
    if (!signature) {
      console.warn('[maviance/webhook] Missing signature header');
      return NextResponse.json(
        { error: 'Missing signature', code: 'MISSING_SIGNATURE' },
        { status: 401 }
      );
    }
    
    // Verify signature
    if (!verifyMavianceWebhookSignature(rawBody, signature)) {
      console.warn('[maviance/webhook] Invalid signature');
      return NextResponse.json(
        { error: 'Invalid signature', code: 'INVALID_SIGNATURE' },
        { status: 401 }
      );
    }
    
    // Parse payload
    let payload: MavianceWebhookPayload;
    try {
      payload = JSON.parse(rawBody);
    } catch (error) {
      console.error('[maviance/webhook] Invalid JSON:', error);
      return NextResponse.json(
        { error: 'Invalid JSON payload', code: 'INVALID_JSON' },
        { status: 400 }
      );
    }
    
    // Validate required fields
    if (!payload.transactionId || !payload.ptn || !payload.status) {
      return NextResponse.json(
        { error: 'Missing required fields in payload', code: 'INVALID_PAYLOAD' },
        { status: 400 }
      );
    }
    
    // Process webhook
    const result = await processMavianceWebhook(payload);
    
    if (!result.success) {
      console.error('[maviance/webhook] Processing failed:', payload.ptn);
      return NextResponse.json(
        { error: 'Webhook processing failed', code: 'PROCESSING_FAILED' },
        { status: 500 }
      );
    }
    
    return NextResponse.json({ success: true, processed: result.ledgerUpdated });
  } catch (error) {
    console.error('[maviance/webhook] Error:', error);
    return NextResponse.json(
      { error: 'Webhook processing error', code: 'WEBHOOK_ERROR' },
      { status: 500 }
    );
  }
}