/**
 * POST /api/s3/upload-url
 *
 * Generates a Supabase Storage signed upload URL for direct browser uploads.
 * The client PUTs the file to the signed URL, bypassing our server entirely
 * (no bandwidth proxy). Asset metadata is tracked in the `system_assets` table.
 *
 * Body:  { fileName, fileType, folder, docType?, role?, fileSize? }
 * Auth:  Firebase ID token (Bearer)
 * Returns: { signedUrl, objectKey, publicUrl, assetId, isPublic, bucket }
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { verifyToken } from '@/lib/api-auth';
import { FOLDER_BUCKET, buildStoragePath, getSupabasePublicUrl } from '@/lib/s3-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_FOLDERS = Object.keys(FOLDER_BUCKET);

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
        { status: 400 },
      );
    }

    if (!VALID_FOLDERS.includes(folder)) {
      return NextResponse.json(
        { error: 'INVALID_FOLDER', message: `Unknown folder: ${folder}. Valid: ${VALID_FOLDERS.join(', ')}` },
        { status: 400 },
      );
    }

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: 'STORAGE_UNAVAILABLE', message: 'Supabase not configured — set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.' },
        { status: 503 },
      );
    }

    const { bucket, isPublic } = FOLDER_BUCKET[folder];
    const path = buildStoragePath(folder, userId, fileName);

    // Generate Supabase signed upload URL (valid 60 seconds)
    const { data, error } = await admin.storage
      .from(bucket)
      .createSignedUploadUrl(path);

    if (error || !data) {
      console.error('[upload-url] Supabase signed upload URL error:', error);
      return NextResponse.json(
        { error: 'UPLOAD_URL_FAILED', message: error?.message ?? 'Failed to generate upload URL.' },
        { status: 500 },
      );
    }

    const publicUrl = isPublic
      ? getSupabasePublicUrl(bucket, path)
      : path; // private — callers use /api/s3/presign to get a time-limited view URL

    // ── Track asset metadata ─────────────────────────────────────────────────
    const timestamp = Date.now();
    let assetId     = `local_${timestamp}`;

    const { data: asset, error: assetErr } = await admin
      .from('system_assets')
      .insert({
        owner_id:      userId,
        owner_role:    role    || null,
        bucket,
        object_key:    path,
        file_url:      publicUrl,
        mime_type:     fileType,
        file_size:     fileSize || null,
        original_name: fileName,
        folder,
        doc_type:      docType  || null,
        is_public:     isPublic,
        status:        'pending',
      })
      .select('id')
      .single();

    if (!assetErr && asset?.id) assetId = asset.id;

    return NextResponse.json({
      signedUrl: data.signedUrl,
      token:     data.token,
      objectKey: path,
      publicUrl,
      assetId,
      isPublic,
      bucket,
    });

  } catch (err: any) {
    console.error('[upload-url] unexpected error:', err?.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
