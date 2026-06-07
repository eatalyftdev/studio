import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const WS_URL    = process.env.WEBSOCKET_URL || 'http://localhost:3001';
const WS_SECRET = process.env.WEBSOCKET_SECRET ?? '';

/** Notify WebSocket server of location update (non-critical) */
async function notifyWsServer(userId: string, role: string, lat: number, lng: number) {
  try {
    await fetch(`${WS_URL}/internal/emit`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'x-ws-secret': WS_SECRET },
      body:    JSON.stringify({
        event: 'location:broadcast',
        room:  'admin',
        data:  { userId, role, lat, lng, timestamp: Date.now() },
      }),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    // Non-critical — WebSocket notify failure does not fail the request
  }
}

/**
 * Upsert the live location into Supabase for real-time fleet tracking.
 * Uses the service-role key to bypass RLS (safe: server-only route).
 * Fire-and-forget — never throws.
 */
async function syncToSupabase(params: {
  userId:       string;
  role:         string;
  lat:          number;
  lng:          number;
  heading:      number | null;
  speedKmh:     number | null;
  isOnline:     boolean;
  isAvailable:  boolean;
  displayName:  string | null;
  photoUrl:     string | null;
  vehicleType:  string | null;
  vehicleModel: string | null;
}) {
  try {
    const { error } = await (supabaseAdmin as any)
      .from('live_locations')
      .upsert(
        {
          user_id:       params.userId,
          role:          params.role,
          // PostGIS geometry — stored as WKT string; Supabase parses it
          location:      `SRID=4326;POINT(${params.lng} ${params.lat})`,
          latitude:      params.lat,
          longitude:     params.lng,
          heading:       params.heading,
          speed_kmh:     params.speedKmh,
          is_online:     params.isOnline,
          is_available:  params.isAvailable,
          display_name:  params.displayName,
          photo_url:     params.photoUrl,
          vehicle_type:  params.vehicleType,
          vehicle_model: params.vehicleModel,
          last_seen_at:  new Date().toISOString(),
          updated_at:    new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );

    if (error) {
      logger.warn(`[Location/Update] Supabase sync failed: ${error.message}`, { userId: params.userId });
    }
  } catch (err: any) {
    logger.warn(`[Location/Update] Supabase sync unexpected error: ${err?.message ?? String(err)}`);
  }
}

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });
  }

  try {
    const body = await request.json();
    const {
      latitude, longitude, lat, lng,
      heading    = null,
      speed      = null,
      isOnline   = true,
      isAvailable = true,
    } = body;

    const finalLat = latitude ?? lat;
    const finalLng = longitude ?? lng;

    // Validate coordinate ranges (basic spoofing protection)
    if (
      typeof finalLat !== 'number' || typeof finalLng !== 'number' ||
      finalLat < -90 || finalLat > 90 || finalLng < -180 || finalLng > 180 ||
      !isFinite(finalLat) || !isFinite(finalLng)
    ) {
      return NextResponse.json({ error: 'INVALID_COORDS', message: 'lat must be −90..90, lng must be −180..180' }, { status: 400 });
    }

    // ── 1. Resolve role + profile from Firestore ──────────────────────────────
    // We check multiple collections to support drivers, agents, handymen, nannies
    let role         = 'driver';
    let displayName: string | null = null;
    let photoUrl:    string | null = null;
    let vehicleType: string | null = null;
    let vehicleModel: string | null = null;

    // Try the users collection first for the role field
    const userSnap = await db.collection('users').doc(userId).get();
    if (userSnap.exists) role = userSnap.data()?.role || 'driver';

    // Determine the profile collection based on role
    const profileCol =
      role === 'driver'          ? 'drivers'  :
      role === 'agent'           ? 'agents'   :
      role === 'delivery_agent'  ? 'agents'   :
      role === 'handyman'        ? 'handymen' :
      role === 'nanny'           ? 'nannies'  : 'drivers';

    const profileSnap = await db.collection(profileCol).doc(userId).get().catch(() => null);
    if (profileSnap?.exists) {
      const p = profileSnap.data()!;
      displayName  = [p.firstName, p.lastName].filter(Boolean).join(' ') || null;
      photoUrl     = p.photoUrl || p.photo || null;
      vehicleType  = p.vehicleDetails?.type  || p.vehicleType  || null;
      vehicleModel = p.vehicleDetails?.model || p.vehicleModel || null;
    }

    // ── 2. Upsert Firestore driver_locations (existing behaviour) ─────────────
    await db.collection('driver_locations').doc(userId).set({
      userId,
      role,
      latitude:      finalLat,
      longitude:     finalLng,
      heading:       heading ?? null,
      isOnline,
      lastUpdatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    // ── 3. Update profile doc with latest location (backward compat) ──────────
    await db.collection(profileCol)
      .doc(userId)
      .set({
        location: { latitude: finalLat, longitude: finalLng },
        lastSeen: FieldValue.serverTimestamp(),
      }, { merge: true })
      .catch(() => {}); // Non-critical

    // ── 4. Sync to Supabase live_locations (Realtime dispatcher / god's eye) ──
    // Fire-and-forget — never awaited so it doesn't slow down the mobile client
    syncToSupabase({
      userId,
      role,
      lat:          finalLat,
      lng:          finalLng,
      heading:      typeof heading === 'number' ? heading : null,
      speedKmh:     typeof speed   === 'number' ? speed   : null,
      isOnline,
      isAvailable,
      displayName,
      photoUrl,
      vehicleType,
      vehicleModel,
    });

    // ── 5. Notify WebSocket engine ────────────────────────────────────────────
    await notifyWsServer(userId, role, finalLat, finalLng);

    return NextResponse.json({ ok: true, userId, latitude: finalLat, longitude: finalLng });
  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
