/**
 * POST /api/s3/presign
 * Generates a short-lived presigned GET URL for a private S3 object.
 * Used to display sensitive documents (ID, license, etc.) without making them public.
 *
 * Body: { objectKey, expiresIn? }
 * Auth: Supabase JWT (Bearer) or Firebase ID token
 *
 * The caller must own the asset (owner_id matches uid) OR be an admin.
 */

import { NextRequest, NextResponse } from 'next/server';
import { s3Client, BUCKET_NAME } from '@/lib/aws';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getAdminClient } from '@/lib/supabase/admin';
import { verifyToken } from '@/lib/api-auth';

export const runtime  = 'nodejs';
export const dynamic  = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;
  const role   = (authResult.decoded as any).role || '';

  try {
    const { objectKey, expiresIn = 3600 } = await request.json();

    if (!objectKey) {
      return NextResponse.json({ error: 'objectKey required' }, { status: 400 });
    }

    if (!BUCKET_NAME) {
      return NextResponse.json({ error: 'S3_CONFIG_MISSING' }, { status: 503 });
    }

    // Ownership check unless admin
    const isAdmin = ['admin', 'superAdmin', 'super_admin'].includes(role);
    if (!isAdmin) {
      const admin = getAdminClient();
      if (admin) {
        const { data: asset } = await admin
          .from('system_assets')
          .select('owner_id')
          .eq('object_key', objectKey)
          .single();

        if (asset && asset.owner_id !== userId) {
          return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
        }
      }
    }

    const url = await getSignedUrl(
      s3Client,
      new GetObjectCommand({ Bucket: BUCKET_NAME, Key: objectKey }),
      { expiresIn: Math.min(expiresIn, 86400) }
    );

    return NextResponse.json({ url, expiresIn, objectKey });

  } catch (err: any) {
    console.error('[s3/presign] error:', err?.message);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'Failed to generate presigned URL.' },
      { status: 500 }
    );
  }
}
