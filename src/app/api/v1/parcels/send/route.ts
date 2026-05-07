/**
 * POST /api/v1/parcels/send  —  Jarvis intent: SEND_PARCEL
 *
 * Phase 2: real wiring → forwards to /api/services/parcel/create.
 *
 * Body:
 *   - sender_address           string
 *   - sender_coords            { lat, lng } | { latitude, longitude }
 *   - receiver_address         string
 *   - receiver_coords          { lat, lng } | { latitude, longitude }
 *   - receiver_phone           string
 *   - description              string
 *   - weight_kg                number
 *   - price                    number (XAF) — Jarvis pre-quote
 *   - payment_method           'wallet' | 'momo' | 'cash' (default 'wallet')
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

interface Coords { lat?: number; lng?: number; latitude?: number; longitude?: number }

function normaliseLatLng(c: Coords | undefined): { lat: number; lng: number } | null {
  if (!c) return null;
  const lat = typeof c.lat === 'number' ? c.lat : (typeof c.latitude === 'number' ? c.latitude : null);
  const lng = typeof c.lng === 'number' ? c.lng : (typeof c.longitude === 'number' ? c.longitude : null);
  if (lat === null || lng === null) return null;
  return { lat, lng };
}

export async function POST(req: NextRequest) {
  const ctx = guardJarvisRequest(req);
  if ('response' in ctx) return ctx.response;

  let body: any;
  try { body = await req.json(); } catch { return jarvisBadRequest('Invalid JSON'); }

  const userId: string | null = body?.user_id || ctx.userId;
  if (!userId) return jarvisBadRequest('user_id required (header X-User-Id or body.user_id)');

  const senderAddress = body?.sender_address || '';
  const receiverAddress = body?.receiver_address || '';
  const senderCoords = normaliseLatLng(body?.sender_coords);
  const receiverCoords = normaliseLatLng(body?.receiver_coords);

  if (!senderAddress || !receiverAddress) {
    return jarvisBadRequest('sender_address and receiver_address required');
  }
  if (!senderCoords || !receiverCoords) {
    return jarvisBadRequest('sender_coords and receiver_coords must include {lat, lng}');
  }

  const price = Number(body?.price ?? 0);
  if (!Number.isFinite(price) || price <= 0) {
    return jarvisBadRequest('price (XAF, > 0) required — Jarvis must pre-quote');
  }

  const quota = await consumeJarvisQuota(userId);
  if (!quota.success) {
    return NextResponse.json(
      { success: false, error: 'rate_limited', retryAfter: quota.retryAfter },
      { status: 429 },
    );
  }

  const internalPayload = {
    pickupLocation: senderAddress,
    dropoffLocation: receiverAddress,
    pickupCoords: senderCoords,
    dropoffCoords: receiverCoords,
    itemName: body?.description || 'Standard Package',
    packageWeight: Number(body?.weight_kg ?? 1),
    packageSize: body?.package_size || 'medium',
    deliverySpeed: body?.delivery_speed || 'eco',
    price,
    paymentMethod: body?.payment_method || 'wallet',
    receiverName: body?.receiver_name,
    receiverPhone: body?.receiver_phone,
    senderName: body?.sender_name,
    senderPhone: body?.sender_phone,
  };

  const result = await callInternal<{ success?: boolean; id?: string; trackingId?: string; status?: string; error?: string; message?: string }>(
    req,
    '/api/services/parcel/create',
    {
      method: 'POST',
      onBehalfOfUid: userId,
      onBehalfOfRole: (ctx.role === 'admin' || ctx.role === 'driver') ? ctx.role : 'user',
      body: internalPayload,
    },
  );

  if (!result.ok) {
    logger.warn('[v1/parcels/send] internal call failed', {
      route: '/api/v1/parcels/send',
      userId,
      extra: { status: result.status, error: result.error || result.data?.error || result.data?.message },
    });
    return NextResponse.json(
      {
        success: false,
        intent: 'SEND_PARCEL',
        error: result.data?.error || result.error || 'parcel_failed',
        message: result.data?.message || 'Parcel creation failed',
      },
      { status: result.status >= 400 && result.status < 600 ? result.status : 502 },
    );
  }

  return NextResponse.json({
    success: true,
    intent: 'SEND_PARCEL',
    user_id: userId,
    parcel_id: result.data?.id,
    tracking_id: result.data?.trackingId,
    status: result.data?.status || 'requested',
    price,
    payment_method: internalPayload.paymentMethod,
  });
}
