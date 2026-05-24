/**
 * POST /api/s3/delete
 * Securely deletes an S3 asset after verifying ownership via Supabase.
 *
 * Body: { assetId }
 * Auth: Supabase JWT (Bearer) or Firebase ID token
 */

import { NextRequest, NextResponse } from 'next/server';
import { s3Client, BUCKET_NAME } from '@/lib/aws';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getAdminClient } from '@/lib/supabase/admin';
import { verifyToken } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  try {
    const { assetId } = await request.json();

    if (!assetId) {
      return NextResponse.json(
        { error: 'MISSING_ASSET_ID', message: 'assetId is required.' },
        { status: 400 }
      );
    }

    if (assetId.startsWith('local_')) {
      return NextResponse.json({ success: true, message: 'Local asset cleared.' });
    }

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'DATABASE_UNAVAILABLE' }, { status: 503 });
    }

    // Fetch asset and verify ownership
    const { data: asset, error } = await admin
      .from('system_assets')
      .select('id, owner_id, object_key')
      .eq('id', assetId)
      .single();

    if (error || !asset) {
      return NextResponse.json({ error: 'NOT_FOUND', message: 'Asset not found.' }, { status: 404 });
    }

    if (asset.owner_id !== userId) {
      return NextResponse.json(
        { error: 'FORBIDDEN', message: 'You do not own this asset.' },
        { status: 403 }
      );
    }

    // Delete from S3
    if (BUCKET_NAME && asset.object_key) {
      await s3Client.send(new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: asset.object_key }));
    }

    // Remove from Supabase
    await admin.from('system_assets').delete().eq('id', assetId);
    await admin.from('user_documents').delete().eq('asset_id', assetId);

    return NextResponse.json({ success: true, message: 'Asset deleted successfully.' });

  } catch (err: any) {
    console.error('[s3/delete] error:', err?.message);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' },
      { status: 500 }
    );
  }
}
