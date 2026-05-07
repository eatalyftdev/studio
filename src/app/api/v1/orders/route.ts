/**
 * POST /api/v1/orders  —  Jarvis intent: ORDER_FOOD
 *
 * Phase 2: real wiring → forwards to /api/services/food/create.
 *
 * Body:
 *   - restaurant_id (required)
 *   - items: [{ name, qty, price }]
 *   - delivery_address (required)
 *   - delivery_fee (number, optional — default 0)
 *   - payment_method: 'wallet' | 'momo' | 'cash' (default 'wallet')
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';
import { jarvisBadRequest } from '@/lib/jarvis-stub';
import { consumeJarvisQuota } from '@/lib/jarvis-rate-limit';
import { callInternal } from '@/lib/internal-fetch';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const ctx = guardJarvisRequest(req);
  if ('response' in ctx) return ctx.response;

  let body: any;
  try { body = await req.json(); } catch { return jarvisBadRequest('Invalid JSON'); }

  const userId: string | null = body?.user_id || ctx.userId;
  if (!userId) return jarvisBadRequest('user_id required (header X-User-Id or body.user_id)');

  const vendorId = body?.restaurant_id || body?.vendor_id;
  if (!vendorId) return jarvisBadRequest('restaurant_id required');

  const items = Array.isArray(body?.items) ? body.items : [];
  if (items.length === 0) return jarvisBadRequest('items required (non-empty array)');

  const totalAmount = items.reduce((sum: number, it: any) => sum + (Number(it.price || 0) * Number(it.qty ?? it.quantity ?? 1)), 0);
  if (totalAmount <= 0) return jarvisBadRequest('items must have positive prices');

  const deliveryAddress = body?.delivery_address || '';
  if (!deliveryAddress) return jarvisBadRequest('delivery_address required');

  const quota = await consumeJarvisQuota(userId);
  if (!quota.success) {
    return NextResponse.json(
      { success: false, error: 'rate_limited', retryAfter: quota.retryAfter },
      { status: 429 },
    );
  }

  const internalPayload = {
    vendorId,
    items,
    totalAmount,
    deliveryFee: Number(body?.delivery_fee ?? 0),
    deliveryAddress,
    paymentMethod: body?.payment_method || 'wallet',
  };

  const result = await callInternal<{ success?: boolean; orderId?: string; id?: string; error?: string; message?: string }>(
    req,
    '/api/services/food/create',
    {
      method: 'POST',
      onBehalfOfUid: userId,
      onBehalfOfRole: (ctx.role === 'admin' || ctx.role === 'driver') ? ctx.role : 'user',
      body: internalPayload,
    },
  );

  if (!result.ok) {
    logger.warn('[v1/orders] internal call failed', {
      route: '/api/v1/orders',
      userId,
      extra: { status: result.status, error: result.error || result.data?.error || result.data?.message },
    });
    return NextResponse.json(
      {
        success: false,
        intent: 'ORDER_FOOD',
        error: result.data?.error || result.error || 'order_failed',
        message: result.data?.message || 'Order creation failed',
      },
      { status: result.status >= 400 && result.status < 600 ? result.status : 502 },
    );
  }

  return NextResponse.json({
    success: true,
    intent: 'ORDER_FOOD',
    user_id: userId,
    order_id: result.data?.orderId || result.data?.id,
    total_amount: totalAmount,
    delivery_fee: internalPayload.deliveryFee,
    payment_method: internalPayload.paymentMethod,
    status: 'pending',
  });
}
