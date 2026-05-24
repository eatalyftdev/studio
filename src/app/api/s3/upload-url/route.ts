/**
 * POST /api/s3/upload-url
 * Generates a presigned S3 PUT URL for direct client-side uploads.
 * Tracks asset metadata in Supabase `system_assets` table.
 *
 * Body: { fileName, fileType, folder, docType?, role?, fileSize? }
 * Auth: Supabase JWT (Bearer) or Firebase ID token
 */

import { NextRequest, NextResponse } from 'next/server';
import { s3Client, BUCKET_NAME } from '@/lib/aws';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getAdminClient } from '@/lib/supabase/admin';
import { verifyToken } from '@/lib/api-auth';

export const runtime  = 'nodejs';
export const dynamic  = 'force-dynamic';

const VALID_FOLDERS = [
  'users', 'drivers', 'agents', 'vendors', 'handyman', 'nannies',
  'hotels', 'blog', 'system', 'temp', 'partners', 'travel',
  'menu', 'agencies', 'chat', 'sub_agents',
];

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  try {
    const body = await request.json();
    const { fileName, fileType, folder, docType, role, fileSize } = body;

    if (!fileName || !fileType || !folder) {
      return NextResponse.json(
        { error: 'MISSING_PARAMS', message: 'fileName, fileType and folder are required.' },
        { status: 400 }
      );
    }

    if (!VALID_FOLDERS.includes(folder)) {
      return NextResponse.json({ error: `Invalid folder: ${folder}` }, { status: 400 });
    }

    if (!BUCKET_NAME || BUCKET_NAME.trim() === '' || BUCKET_NAME === 'undefined') {
      return NextResponse.json(
        { error: 'S3_CONFIG_MISSING', message: 'Cloud storage is not configured.' },
        { status: 503 }
      );
    }

    // Build scoped S3 key
    const timestamp    = Date.now();
    const safeFileName = fileName.replace(/[^a-z0-9._-]/gi, '_').toLowerCase();
    const objectKey    = `${folder}/${userId}/${timestamp}-${safeFileName}`;

    // Determine if the file should be publicly readable (profile photos) or private (documents)
    const isDocument   = !!docType;
    const isPublic     = !isDocument && (fileType.startsWith('image/'));

    // Generate presigned PUT URL (5-minute window)
    const command = new PutObjectCommand({
      Bucket:      BUCKET_NAME,
      Key:         objectKey,
      ContentType: fileType,
      // NOTE: ACL is only applied if bucket allows it; public-read for profile media
      ...(isPublic ? { ACL: 'public-read' as const } : {}),
    });

    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });

    const region    = process.env.AWS_REGION || 'af-south-1';
    const publicUrl = isPublic
      ? `https://${BUCKET_NAME}.s3.${region}.amazonaws.com/${objectKey}`
      : `s3://${BUCKET_NAME}/${objectKey}`;  // private — use presign endpoint to access

    // Record metadata in Supabase system_assets
    const admin    = getAdminClient();
    let   assetId  = `local_${timestamp}`;

    if (admin) {
      const { data: asset, error } = await admin.from('system_assets').insert({
        owner_id:      userId,
        owner_role:    role || null,
        object_key:    objectKey,
        file_url:      publicUrl,
        mime_type:     fileType,
        folder,
        doc_type:      docType || null,
        is_public:     isPublic,
        status:        'pending',
        file_size:     fileSize || null,
        original_name: fileName,
      }).select('id').single();

      if (!error && asset) {
        assetId = asset.id;
      }
    }

    return NextResponse.json({ signedUrl, publicUrl, objectKey, assetId, isPublic });

  } catch (err: any) {
    console.error('[upload-url] error:', err?.message);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' },
      { status: 500 }
    );
  }
}
