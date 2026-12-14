import { NextRequest, NextResponse } from 'next/server';
import { verifyMavianceStatus } from '@/lib/payments/maviance';

/**
 * GET /api/payments/maviance/callback
 * Maviance Smobilpay callback URL - handles redirect after payment
 * Query params: transactionId, ptn, status, amount, etc.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const transactionId = searchParams.get('transactionId') || searchParams.get('transaction_id');
    const ptn = searchParams.get('ptn');
    const status = searchParams.get('status');
    const amount = searchParams.get('amount');
    
    // Redirect to frontend with status
    const frontendUrl = `${process.env.NEXT_PUBLIC_APP_URL}/payments/maviance/result`;
    const redirectUrl = new URL(frontendUrl);
    
    if (transactionId) redirectUrl.searchParams.set('transactionId', transactionId);
    if (ptn) redirectUrl.searchParams.set('ptn', ptn);
    if (status) redirectUrl.searchParams.set('status', status);
    if (amount) redirectUrl.searchParams.set('amount', amount);
    
    // For native mobile apps, we might want to use a custom scheme
    // For web, redirect to the frontend result page
    return NextResponse.redirect(redirectUrl.toString(), 302);
  } catch (error) {
    console.error('[maviance/callback] Error:', error);
    const errorUrl = new URL(`${process.env.NEXT_PUBLIC_APP_URL}/payments/maviance/result`);
    errorUrl.searchParams.set('error', 'callback_failed');
    return NextResponse.redirect(errorUrl.toString(), 302);
  }
}

/**
 * POST /api/payments/maviance/callback
 * Alternative callback endpoint (some providers use POST)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const transactionId = body.transactionId || body.transaction_id;
    const ptn = body.ptn;
    const status = body.status;
    
    // For API consumers, return JSON with redirect info
    const frontendUrl = `${process.env.NEXT_PUBLIC_APP_URL}/payments/maviance/result`;
    const redirectUrl = new URL(frontendUrl);
    
    if (transactionId) redirectUrl.searchParams.set('transactionId', transactionId);
    if (ptn) redirectUrl.searchParams.set('ptn', ptn);
    if (status) redirectUrl.searchParams.set('status', status);
    
    return Response.json({
      redirectUrl: redirectUrl.toString(),
      transactionId,
      ptn,
      status,
    });
  } catch (error) {
    console.error('[maviance/callback] POST Error:', error);
    return NextResponse.json(
      { error: 'Callback processing failed' },
      { status: 500 }
    );
  }
}