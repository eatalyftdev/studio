/**
 * POST /api/s3/delete
 *
 * Securely deletes a file from Firebase Storage after verifying ownership.
 * Also removes the corresponding rows from system_assets and listing_contact_events.
 *
 * Body:    { assetId }
 * Auth:    Firebase ID token (Bearer)
 * Returns: { success: true }
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { FOLDER_BUCKET } from '@/lib/s3-client';
import { deleteFile, getPublicUrl } from '@/lib/supabase/storage';
import { getAdminFirestore } from '@/lib/firebase-admin';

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

    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503 });
    }

    const assetSnap = await db.collection('system_assets').doc(assetId).get();
    if (!assetSnap.exists) {
      return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    }
    const asset = assetSnap.data() as { id: string; owner_id: string; object_key: string; bucket: string };

    if (asset.owner_id !== userId) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    if (asset.object_key) {
      const folder = asset.object_key.split('/')[0];
      const bucket = asset.bucket ?? FOLDER_BUCKET[folder]?.bucket ?? 'documents';
      try {
        await deleteFile(bucket as any, asset.object_key);
      } catch {
        // file may already be gone
      }
    }

    await Promise.all([
      db.collection('system_assets').doc(assetId).delete(),
      db.collection('listing_contact_events').where('asset_id', '==', assetId).limit(1).get().then((snap) => {
        snap.docs.forEach((d) => db.collection('listing_contact_events').doc(d.id).delete());
      }),
    ]);

    return NextResponse.json({ success: true });

  } catch (err: any) {
    console.error('[s3/delete] unexpected error:', err?.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
