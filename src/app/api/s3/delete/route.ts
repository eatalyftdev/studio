/**
 * POST /api/s3/delete
 *
 * Securely deletes a file from Supabase Storage after verifying ownership.
 * Also removes the corresponding rows from system_assets and user_documents.
 *
 * Body:    { assetId }
 * Auth:    Firebase ID token (Bearer)
 * Returns: { success: true }
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { verifyToken } from '@/lib/api-auth';
import { FOLDER_BUCKET } from '@/lib/s3-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  try {
    const { assetId } = await request.json();

    if (!assetId) {
      return NextResponse.json({ error: 'MISSING_ASSET_ID' }, { status: 400 });
    }

    if (assetId.startsWith('local_')) {
      return NextResponse.json({ success: true });
    }

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503 });
    }

    // ── Fetch and verify ownership ────────────────────────────────────────────
    const { data: asset, error } = await admin
      .from('system_assets')
      .select('id, owner_id, object_key, bucket')
      .eq('id', assetId)
      .single();

    if (error || !asset) {
      return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    }

    if (asset.owner_id !== userId) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    // ── Delete file from Supabase Storage ─────────────────────────────────────
    if (asset.object_key) {
      const folder = asset.object_key.split('/')[0];
      const bucket = asset.bucket ?? FOLDER_BUCKET[folder]?.bucket ?? 'documents';

      const { error: storageErr } = await admin.storage
        .from(bucket)
        .remove([asset.object_key]);

      if (storageErr) {
        console.warn('[delete] Storage remove warning:', storageErr.message);
      }
    }

    // ── Remove DB records ─────────────────────────────────────────────────────
    await Promise.all([
      admin.from('system_assets').delete().eq('id', assetId),
      admin.from('user_documents').delete().eq('asset_id', assetId),
    ]);

    return NextResponse.json({ success: true });

  } catch (err: any) {
    console.error('[s3/delete] unexpected error:', err?.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
