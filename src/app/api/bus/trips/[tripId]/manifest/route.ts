import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { manifestsEnabled, manifestsAllowedForAgency } from '@/lib/manifests/flag';
import { buildManifest, occupancy } from '@/lib/manifests/grouping';
import { authorizeManifestAccess, scopeManifestForRole } from '@/lib/manifests/policy';
import { latestManifest, saveManifest, setManifestPdf, sha256Hex } from '@/lib/manifests/store';
import { buildManifestPdf, manifestFilename } from '@/lib/manifests/pdf';
import { dateISOof, formatDouala, loadAgencyLogoBytes, loadTripContext, loadTripTickets, manifestRef } from '@/lib/manifests/server';
import { isValidId } from '@/lib/manifests/validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// PDF generation (pdf-lib + QR) plus a logo fetch needs headroom on serverless.
export const maxDuration = 60;

const noStore = { 'Cache-Control': 'no-store' };

function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? 'https://eatalyft.cm').replace(/\/$/, '');
}

function slug(s: string): string {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'na';
}

/**
 * GET /api/bus/trips/[tripId]/manifest — JSON preview (grouping + totals).
 * Auth per C2 (server-checked). Sub-agents get scoped amounts.
 */
export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  if (!manifestsEnabled()) {
    return NextResponse.json({ error: 'MANIFESTS_DISABLED' }, { status: 403, headers: noStore });
  }
  const tripId = request.nextUrl.pathname.split('/').at(-2) ?? '';
  if (!isValidId(tripId)) return NextResponse.json({ error: 'MANIFEST_BAD_REQUEST' }, { status: 400, headers: noStore });
  try {
    const trip = await loadTripContext(tripId);
    if (!trip || !trip.agencyId) {
      return NextResponse.json({ error: 'MANIFEST_TRIP_NOT_FOUND' }, { status: 404, headers: noStore });
    }
    if (!manifestsAllowedForAgency(trip.agencyId)) {
      return NextResponse.json({ error: 'MANIFESTS_DISABLED' }, { status: 403, headers: noStore });
    }
    const auth = await authorizeManifestAccess(decoded.uid, trip.agencyId, {
      stationId: trip.stationId,
      stationName: trip.stationName,
    });
    if (auth.role === 'none') {
      return NextResponse.json({ error: 'MANIFEST_FORBIDDEN' }, { status: 403, headers: noStore });
    }
    const tickets = await loadTripTickets(tripId);
    const built = scopeManifestForRole(buildManifest(tickets, trip.agencyId), auth);
    const occ = occupancy(built.sold, trip.capacity);
    const saved = await latestManifest(tripId).catch(() => null);

    if (request.nextUrl.searchParams.get('format') === 'pdf') {
      const agencyLogo = await loadAgencyLogoBytes(trip.agencyLogoUrl);
      const version = saved?.version ?? 1;
      const bytes = await buildManifestPdf({
        build: built,
        agencyName: trip.agencyName,
        agencyLogo,
        agencySlug: slug(trip.agencyName),
        tripRef: tripId.slice(0, 10).toUpperCase(),
        origin: trip.origin,
        destination: trip.destination,
        departure: formatDouala(trip.departureAtMs),
        busId: trip.busId,
        plate: trip.plate,
        capacity: trip.capacity,
        manifestId: saved?.id ?? `live-${tripId}`,
        version,
        hash: built.hash,
        generatedBy: `${decoded.uid} (${auth.role})`,
        generatedAt: new Date().toISOString(),
        verifyUrl: `${appUrl()}/verify/manifest/${saved?.id ?? tripId}`,
        excludedCount: built.excludedCount,
      });
      const filename = manifestFilename({
        agencySlug: slug(trip.agencyName),
        origin: trip.origin,
        destination: trip.destination,
        dateISO: dateISOof(trip.departureAtMs),
        busId: trip.busId,
        version,
      });
      return new NextResponse(bytes as unknown as BodyInit, {
        headers: {
          ...noStore,
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': String(bytes.length),
        },
      });
    }
    return NextResponse.json({
      trip: {
        tripId, agencyId: trip.agencyId, agencyName: trip.agencyName,
        agencyLogoUrl: trip.agencyLogoUrl,
        origin: trip.origin, destination: trip.destination,
        departure: formatDouala(trip.departureAtMs),
        busId: trip.busId, plate: trip.plate, capacity: trip.capacity,
      },
      groups: built.groups,
      totals: built.totals,
      excludedCount: built.excludedCount,
      sold: built.sold,
      free: occ.free,
      occupancyPct: occ.pct,
      hash: built.hash,
      savedVersion: saved?.version ?? null,
      savedHash: (saved?.data_hash as string) ?? null,
      role: auth.role,
    }, { headers: noStore });
  } catch (err) {
    const referenceId = manifestRef();
    console.error('[manifest] preview failed:', { referenceId, message: (err as Error)?.message });
    return NextResponse.json({ error: 'MANIFEST_FAILED', referenceId }, { status: 500, headers: noStore });
  }
}, { rateLimitConfig: { max: 30, windowMs: 60_000 } });

/**
 * POST /api/bus/trips/[tripId]/manifest — generate + save a snapshot.
 * Idempotent: same data hash returns the existing version (double clicks
 * collapse). Stores items + PDF, returns the manifest id.
 */
export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  if (!manifestsEnabled()) {
    return NextResponse.json({ error: 'MANIFESTS_DISABLED' }, { status: 403, headers: noStore });
  }
  const tripId = request.nextUrl.pathname.split('/').at(-2) ?? '';
  if (!isValidId(tripId)) return NextResponse.json({ error: 'MANIFEST_BAD_REQUEST' }, { status: 400, headers: noStore });
  try {
    const trip = await loadTripContext(tripId);
    if (!trip || !trip.agencyId) {
      return NextResponse.json({ error: 'MANIFEST_TRIP_NOT_FOUND' }, { status: 404, headers: noStore });
    }
    if (!manifestsAllowedForAgency(trip.agencyId)) {
      return NextResponse.json({ error: 'MANIFESTS_DISABLED' }, { status: 403, headers: noStore });
    }
    const authPost = await authorizeManifestAccess(decoded.uid, trip.agencyId, {
      stationId: trip.stationId,
      stationName: trip.stationName,
    });
    // Only managers and admins mint snapshots; sub-agents preview/download.
    if (authPost.role !== 'manager' && authPost.role !== 'admin') {
      return NextResponse.json({ error: 'MANIFEST_FORBIDDEN' }, { status: 403, headers: noStore });
    }
    const tickets = await loadTripTickets(tripId);
    // Snapshots always store the FULL manifest (scoping is a read concern).
    const built = buildManifest(tickets, trip.agencyId);
    const occ = occupancy(built.sold, trip.capacity);

    const { manifest, reused: manifestReused } = await saveManifest({
      agencyId: trip.agencyId,
      tripId,
      status: 'final',
      generatedBy: decoded.uid,
      dataHash: built.hash,
      tripSnapshot: {
        origin: trip.origin, destination: trip.destination,
        departure: formatDouala(trip.departureAtMs),
        busId: trip.busId, plate: trip.plate, capacity: trip.capacity,
        agencyName: trip.agencyName, excludedCount: built.excludedCount,
      },
      totals: { ...built.totals, sold: built.sold, free: occ.free, occupancyPct: occ.pct },
      items: built.groups.flatMap((g) => g.tickets.map((r) => ({
        ticketId: r.ticketId, seat: r.seat, name: r.name, phone: r.phone,
        reference: r.reference, method: r.method, amountXaf: r.amountXaf,
        soldByUserId: r.soldByUserId, soldByName: r.soldByName, source: r.source,
      }))),
    });

    // PDF (reused when this exact version already has one).
    if (!manifest.pdf_path) {
      const agencyLogo = await loadAgencyLogoBytes(trip.agencyLogoUrl);
      const bytes = await buildManifestPdf({
        build: built,
        agencyName: trip.agencyName,
        agencyLogo,
        agencySlug: slug(trip.agencyName),
        tripRef: tripId.slice(0, 10).toUpperCase(),
        origin: trip.origin,
        destination: trip.destination,
        departure: formatDouala(trip.departureAtMs),
        busId: trip.busId,
        plate: trip.plate,
        capacity: trip.capacity,
        manifestId: manifest.id,
        version: manifest.version,
        hash: built.hash,
        generatedBy: `${decoded.uid} (manager)`,
        generatedAt: new Date().toISOString(),
        verifyUrl: `${appUrl()}/verify/manifest/${manifest.id}`,
        excludedCount: built.excludedCount,
      });
      await setManifestPdf(manifest.id, bytes, sha256Hex(bytes));
    }

    const filename = manifestFilename({
      agencySlug: slug(trip.agencyName),
      origin: trip.origin, destination: trip.destination,
      dateISO: dateISOof(trip.departureAtMs), busId: trip.busId, version: manifest.version,
    });
    return NextResponse.json({
      manifestId: manifest.id,
      version: manifest.version,
      reused: manifestReused,
      filename,
      hash: built.hash,
      sold: built.sold,
      grand: built.totals.grand,
    }, { status: 201, headers: noStore });
  } catch (err) {
    const referenceId = manifestRef();
    console.error('[manifest] generate failed:', { referenceId, message: (err as Error)?.message });
    const msg = String((err as Error)?.message ?? '');
    if (msg.startsWith('MANIFEST_DB_OFFLINE')) {
      return NextResponse.json({ error: 'MANIFEST_DB_OFFLINE', referenceId }, { status: 503, headers: noStore });
    }
    return NextResponse.json({ error: 'MANIFEST_FAILED', referenceId }, { status: 500, headers: noStore });
  }
}, { rateLimitConfig: { max: 10, windowMs: 60_000 } });


