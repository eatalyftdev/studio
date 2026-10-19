import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { manifestsEnabled, manifestsAllowedForAgency } from '@/lib/manifests/flag';
import { authorizeManifestAccess } from '@/lib/manifests/policy';
import { manifestRef } from '@/lib/manifests/server';
import { isValidId } from '@/lib/manifests/validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };

/**
 * GET /api/bus/manifests?tripId=… — saved versions for one trip (who/when).
 * GET /api/bus/manifests?agency=1&agencyId=… — recent versions for the whole
 * agency (Saved tab). The agency id is verified against live membership on the
 * server (`authorizeManifestAccess`), never trusted from the client.
 * Same C2 authorization as preview; sub-agents see the version list (amounts
 * stay scoped at preview/download time).
 */
export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  if (!manifestsEnabled()) {
    return NextResponse.json({ error: 'MANIFESTS_DISABLED' }, { status: 403, headers: noStore });
  }
  if (request.nextUrl.searchParams.get('agency') === '1') {
    const agencyId = request.nextUrl.searchParams.get('agencyId') || '';
    if (!isValidId(agencyId)) return NextResponse.json({ error: 'MANIFEST_BAD_REQUEST' }, { status: 400, headers: noStore });
    try {
      if (!manifestsAllowedForAgency(agencyId)) {
        return NextResponse.json({ error: 'MANIFESTS_DISABLED' }, { status: 403, headers: noStore });
      }
      const auth = await authorizeManifestAccess(decoded.uid, agencyId);
      if (auth.role === 'none') {
        return NextResponse.json({ error: 'MANIFEST_FORBIDDEN' }, { status: 403, headers: noStore });
      }
      const { data, error } = await supabaseAdmin
        .from('bus_manifests')
        .select('id, trip_id, version, status, generated_by, generated_at, totals')
        .eq('agency_id', agencyId)
        .order('generated_at', { ascending: false })
        .limit(50);
      if (error) throw new Error(`MANIFEST_STORE_FAILED: ${error.message}`);
      return NextResponse.json({ versions: data ?? [], role: auth.role }, { headers: noStore });
    } catch (err) {
      const referenceId = manifestRef();
      console.error('[manifest] agency versions failed:', { referenceId, message: (err as Error)?.message });
      return NextResponse.json({ error: 'MANIFEST_FAILED', referenceId }, { status: 500, headers: noStore });
    }
  }
  const tripId = request.nextUrl.searchParams.get('tripId') || '';
  if (!isValidId(tripId)) return NextResponse.json({ error: 'MANIFEST_BAD_REQUEST' }, { status: 400, headers: noStore });
  try {
    // Agency comes from the trip (Firestore truth) so tampered ids fail closed.
    const { loadTripContext } = await import('@/lib/manifests/server');
    const trip = await loadTripContext(tripId);
    if (!trip || !trip.agencyId) {
      return NextResponse.json({ error: 'MANIFEST_TRIP_NOT_FOUND' }, { status: 404, headers: noStore });
    }
    if (!manifestsAllowedForAgency(trip.agencyId)) {
      return NextResponse.json({ error: 'MANIFESTS_DISABLED' }, { status: 403, headers: noStore });
    }
    const auth = await authorizeManifestAccess(decoded.uid, trip.agencyId);
    if (auth.role === 'none') {
      return NextResponse.json({ error: 'MANIFEST_FORBIDDEN' }, { status: 403, headers: noStore });
    }
    const { data, error } = await supabaseAdmin
      .from('bus_manifests')
      .select('id, version, status, generated_by, generated_at, totals')
      .eq('trip_id', tripId)
      .order('version', { ascending: false });
    if (error) throw new Error(`MANIFEST_STORE_FAILED: ${error.message}`);
    return NextResponse.json({ versions: data ?? [], role: auth.role }, { headers: noStore });
  } catch (err) {
    const referenceId = manifestRef();
    console.error('[manifest] versions failed:', { referenceId, message: (err as Error)?.message });
    return NextResponse.json({ error: 'MANIFEST_FAILED', referenceId }, { status: 500, headers: noStore });
  }
}, { rateLimitConfig: { max: 30, windowMs: 60_000 } });
