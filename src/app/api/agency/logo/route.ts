import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { resolveAgencyScope, canAccessAgency, isAgencyManager } from '@/lib/bus/agency-scope';
import { manifestsAllowedForAgency } from '@/lib/manifests/flag';
import { validateLogoUpload, LOGO_MAX_BYTES, LOGO_MAX_DIMENSION } from '@/lib/manifests/logo';
import { manifestRef } from '@/lib/manifests/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const noStore = { 'Cache-Control': 'no-store' };
const BUCKET = 'agency-logos';

async function reencodePng(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const sharp = (await import('sharp')).default;
    const out = await sharp(Buffer.from(bytes))
      .rotate()
      .resize(LOGO_MAX_DIMENSION, LOGO_MAX_DIMENSION, { fit: 'inside', withoutEnlargement: true })
      .png({ compressionLevel: 9 })
      .toBuffer();
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

/**
 * POST /api/agency/logo — manager-only agency logo upload (ITEM 2).
 * multipart/form-data with `agencyId` + `file`. The file is validated by
 * magic bytes (PNG/JPEG only, ≤1 MB, SVG rejected), re-encoded to a bounded
 * PNG, stored in the public `agency-logos` bucket, and the Firestore agency
 * doc's `logoUrl` is updated (single source of truth for the manifest header).
 */
export const POST = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  try {
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: 'MANIFEST_BAD_REQUEST' }, { status: 400, headers: noStore });
    const agencyId = String(form.get('agencyId') ?? '');
    const file = form.get('file');
    if (!agencyId || !(file instanceof Blob)) {
      return NextResponse.json({ error: 'MANIFEST_BAD_REQUEST' }, { status: 400, headers: noStore });
    }

    const scope = await resolveAgencyScope(decoded.uid);
    const isAdmin = scope.agencyIds === 'all';
    if (!isAdmin) {
      if (!canAccessAgency(scope, agencyId)) {
        return NextResponse.json({ error: 'MANIFEST_FORBIDDEN' }, { status: 403, headers: noStore });
      }
      if (!(await isAgencyManager(decoded.uid, agencyId))) {
        return NextResponse.json({ error: 'MANIFEST_FORBIDDEN' }, { status: 403, headers: noStore });
      }
    }
    if (!manifestsAllowedForAgency(agencyId)) {
      return NextResponse.json({ error: 'MANIFESTS_DISABLED' }, { status: 403, headers: noStore });
    }

    const raw = new Uint8Array(await file.arrayBuffer());
    const check = validateLogoUpload(raw, LOGO_MAX_BYTES);
    if (!check.ok) {
      return NextResponse.json({ error: 'LOGO_INVALID', reason: check.reason }, { status: 400, headers: noStore });
    }
    const png = await reencodePng(raw);
    if (!png) {
      return NextResponse.json({ error: 'LOGO_PROCESSING_UNAVAILABLE' }, { status: 503, headers: noStore });
    }

    const path = `${agencyId}/logo.png`;
    const { error: upErr } = await supabaseAdmin.storage
      .from(BUCKET)
      .upload(path, png, { contentType: 'image/png', upsert: true, cacheControl: '300' });
    if (upErr) {
      return NextResponse.json({ error: 'LOGO_UPLOAD_FAILED', referenceId: manifestRef() }, { status: 502, headers: noStore });
    }
    const { data: pub } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(path);
    const url = `${pub.publicUrl}?v=${Date.now()}`;

    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'MANIFEST_DB_OFFLINE' }, { status: 503, headers: noStore });
    await db.collection('agencies').doc(agencyId).set(
      { logoUrl: url, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );

    // Best-effort mirror to the SQL agencies table when it exists (logs only).
    try {
      await supabaseAdmin.from('agencies').update({ logo_url: url }).eq('id', agencyId);
    } catch { /* table may not exist yet (Firestore-only agencies) */ }

    return NextResponse.json({ url, agencyId }, { status: 201, headers: noStore });
  } catch (err) {
    const referenceId = manifestRef();
    console.error('[agency:logo] failed:', { referenceId, message: (err as Error)?.message });
    return NextResponse.json({ error: 'LOGO_FAILED', referenceId }, { status: 500, headers: noStore });
  }
}, { rateLimitConfig: { max: 10, windowMs: 60_000 } });
