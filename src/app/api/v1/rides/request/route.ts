/**
 * POST /api/v1/rides/request  —  Jarvis intent: BOOK_RIDE
 *
 * Phase 2: real wiring. Translates the Jarvis contract payload into the
 * internal `/api/rides/request` shape and forwards via ADMIN_SECRET +
 * X-On-Behalf-Of-Uid so the Jarvis-resolved Eatalyft user owns the ride.
 *
 * Required body fields:
 *   - origin            { latitude, longitude, address }
 *   - destination       { latitude, longitude, address }
 *   - ride_type         'standard' | 'premium' | 'xl' (default 'standard')
 *   - payment_method    'wallet' | 'momo' | 'cash' (default 'wallet')
 *   - fare              number (XAF) — Jarvis is expected to pre-quote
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

interface Coords { latitude?: number; longitude?: number; lat?: number; lng?: number; address?: string }

function normaliseCoords(c: Coords | undefined): { latitude: number; longitude: number } | null {
  if (!c) return null;
  const lat = typeof c.latitude === 'number' ? c.latitude : (typeof c.lat === 'number' ? c.lat : null);
  const lng = typeof c.longitude === 'number' ? c.longitude : (typeof c.lng === 'number' ? c.lng : null);
  if (lat === null || lng === null) return null;
  return { latitude: lat, longitude: lng };
}

export async function POST(req: NextRequest) {
  const ctx = guardJarvisRequest(req);
  if ('response' in ctx) return ctx.response;

  let body: any;
  try { body = await req.json(); } catch { return jarvisBadRequest('Invalid JSON'); }

  const userId: string | null = body?.user_id || ctx.userId;
  if (!userId) return jarvisBadRequest('user_id required (header X-User-Id or body.user_id)');

  const origin = body?.origin || {};
  const destination = body?.destination || {};
  const pickupCoords = normaliseCoords(origin);
  const dropoffCoords = normaliseCoords(destination);
  if (!pickupCoords || !dropoffCoords) {
    return jarvisBadRequest('origin and destination must include {latitude, longitude}');
  }
  const pickupAddress: string = origin.address || body?.pickup_address || '';
  const dropoffAddress: string = destination.address || body?.dropoff_address || '';
  if (!pickupAddress || !dropoffAddress) {
    return jarvisBadRequest('origin.address and destination.address required');
  }

  const fare = Number(body?.fare ?? 0);
  if (!Number.isFinite(fare) || fare <= 0) {
    return jarvisBadRequest('fare (XAF, > 0) required — Jarvis must pre-quote before booking');
  }

  const quota = await consumeJarvisQuota(userId);
  if (!quota.success) {
    return NextResponse.json(
      { success: false, error: 'rate_limited', retryAfter: quota.retryAfter },
      { status: 429 },
    );
  }

  const internalPayload = {
    pickupAddress,
    dropoffAddress,
    pickupCoords,
    dropoffCoords,
    serviceClass: body?.ride_type || 'standard',
    paymentMethod: body?.payment_method || 'wallet',
    fare,
    distanceKm: typeof body?.distance_km === 'number' ? body.distance_km : undefined,
    etaMinutes: typeof body?.eta_minutes === 'number' ? body.eta_minutes : undefined,
  };

  const result = await callInternal<{ success?: boolean; rideId?: string; error?: string; message?: string }>(
    req,
    '/api/rides/request',
    {
      method: 'POST',
      onBehalfOfUid: userId,
      onBehalfOfRole: (ctx.role === 'admin' || ctx.role === 'driver') ? ctx.role : 'user',
      body: internalPayload,
    },
  );

  if (!result.ok) {
    logger.warn('[v1/rides/request] internal call failed', {
      route: '/api/v1/rides/request',
      userId,
      extra: { status: result.status, error: result.error || result.data?.error || result.data?.message },
    });
    return NextResponse.json(
      {
        success: false,
        intent: 'BOOK_RIDE',
        error: result.data?.error || result.error || 'booking_failed',
        message: result.data?.message || 'Ride booking failed',
      },
      { status: result.status >= 400 && result.status < 600 ? result.status : 502 },
    );
  }

  return NextResponse.json({
    success: true,
    intent: 'BOOK_RIDE',
    user_id: userId,
    ride_id: result.data?.rideId,
    status: 'searching',
    fare,
    payment_method: internalPayload.paymentMethod,
  });
}
