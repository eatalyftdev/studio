import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { manifestsEnabled } from '@/lib/manifests/flag';
import { authorizeManifestAccess } from '@/lib/manifests/policy';
import { auditDownload, type ManifestRow } from '@/lib/manifests/supabase';
import { getClientIp } from '@/lib/api-auth';
import { createHash } from 'node:crypto';
import { manifestRef } from '@/lib/manifests/server';
import { isValidId } from '@/lib/manifests/validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const noStore = { 'Cache-Control': 'private, no-store' };

/**
 * GET /api/bus/manifests/[manifestId]/pdf — authorize (C2, server-checked),
 * write the audit row, return a short-lived signed URL (120s).
 * Sub-agents may download (scoped preview is enforced at preview time; the
 * saved PDF holds the full snapshot for managers — downloads are audited).
 */
export const GET = withAuth(async (request: NextRequest, decoded: { uid: string }) => {
  if (!manifestsEnabled()) {
    return NextResponse.json({ error: 'MANIFESTS_DISABLED' }, { status: 403, headers: noStore });
  }
  const manifestId = request.nextUrl.pathname.split('/').at(-2) ?? '';
  if (!isValidId(manifestId)) return NextResponse.json({ error: 'MANIFEST_BAD_REQUEST' }, { status: 400, headers: noStore });
  try {
    const { data, error } = await supabaseAdmin
      .from('bus_manifests')
      .select('*')
      .eq('id', manifestId)
      .maybeSingle();
    if (error) throw new Error(`MANIFEST_STORE_FAILED: ${error.message}`);
    const manifest = data as ManifestRow | null;
    if (!manifest) {
      return NextResponse.json({ error: 'MANIFEST_NOT_FOUND' }, { status: 404, headers: noStore });
    }
    const auth = await authorizeManifestAccess(decoded.uid, manifest.agency_id);
    if (auth.role === 'none') {
      return NextResponse.json({ error: 'MANIFEST_FORBIDDEN' }, { status: 403, headers: noStore });
    }
    if (!manifest.pdf_path) {
      return NextResponse.json({ error: 'MANIFEST_PDF_MISSING' }, { status: 404, headers: noStore });
    }
    const ip = getClientIp(request);
    await auditDownload(
      manifest.id,
      decoded.uid,
      createHash('sha256').update(ip || 'unknown', 'utf8').digest('hex'),
    );
    const { data: signed, error: signError } = await supabaseAdmin.storage
      .from('trip-manifests')
      .createSignedUrl(manifest.pdf_path, 120);
    if (signError || !signed?.signedUrl) {
      throw new Error(`MANIFEST_SIGN_FAILED: ${signError?.message ?? 'no url'}`);
    }
    return NextResponse.json(
      { url: signed.signedUrl, expiresIn: 120, version: manifest.version },
      { headers: noStore },
    );
  } catch (err) {
    const referenceId = manifestRef();
    console.error('[manifest] pdf failed:', { referenceId, message: (err as Error)?.message });
    return NextResponse.json({ error: 'MANIFEST_FAILED', referenceId }, { status: 500, headers: noStore });
  }
}, { rateLimitConfig: { max: 30, windowMs: 60_000 } });
