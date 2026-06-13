/**
 * POST /api/s3/presign
 *
 * Returns a time-limited signed URL for viewing a private Supabase Storage file.
 * For public files the permanent public URL is returned immediately (no expiry).
 *
 * Body:    { objectKey, expiresIn? }   (expiresIn in seconds, max 86 400)
 * Auth:    Firebase ID token (Bearer)
 * Returns: { url, expiresIn, objectKey }
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { verifyToken } from '@/lib/api-auth';
import { FOLDER_BUCKET, getSupabasePublicUrl } from '@/lib/s3-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId      = authResult.decoded.uid;
  const role        = (authResult.decoded as any).role ?? '';
  const isAdminRole = ['admin', 'superAdmin', 'super_admin'].includes(role);

  try {
    const { objectKey, expiresIn = 3600 } = await request.json();

    if (!objectKey) {
      return NextResponse.json({ error: 'objectKey required' }, { status: 400 });
    }

    // Already a full URL — return as-is
    if (objectKey.startsWith('http')) {
      return NextResponse.json({ url: objectKey, expiresIn: 0, objectKey });
    }

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503 });
    }

    // ── Look up asset for ownership + bucket info ─────────────────────────────
    const { data: asset } = await admin
      .from('system_assets')
      .select('owner_id, bucket, is_public')
      .eq('object_key', objectKey)
      .maybeSingle();

    if (asset) {
      if (asset.is_public) {
        const url = getSupabasePublicUrl(asset.bucket, objectKey);
        return NextResponse.json({ url, expiresIn: 0, objectKey });
      }
      if (!isAdminRole && asset.owner_id !== userId) {
        return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
      }
    }

    // ── Resolve bucket from path prefix when not in DB ────────────────────────
    const folder            = objectKey.split('/')[0];
    const { bucket, isPublic } = FOLDER_BUCKET[folder] ?? { bucket: 'documents', isPublic: false };

    if (isPublic) {
      const url = getSupabasePublicUrl(asset?.bucket ?? bucket, objectKey);
      return NextResponse.json({ url, expiresIn: 0, objectKey });
    }

    // ── Generate Supabase signed GET URL ──────────────────────────────────────
    const ttl = Math.min(Number(expiresIn) || 3600, 86400);
    const { data, error } = await admin.storage
      .from(asset?.bucket ?? bucket)
      .createSignedUrl(objectKey, ttl);

    if (error || !data?.signedUrl) {
      console.error('[presign] Supabase error:', error);
      return NextResponse.json(
        { error: 'PRESIGN_FAILED', message: error?.message ?? 'Failed to generate signed URL.' },
        { status: 500 },
      );
    }

    return NextResponse.json({ url: data.signedUrl, expiresIn: ttl, objectKey });

  } catch (err: any) {
    console.error('[presign] unexpected error:', err?.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
