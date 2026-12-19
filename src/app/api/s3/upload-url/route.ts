/**
 * POST /api/s3/upload-url
 *
 * Generates a Firebase Storage object path for direct client uploads.
 * The client uploads via Firebase Storage SDK to the returned path.
 * Asset metadata is tracked in Firestore `system_assets`.
 *
 * Body:  { fileName, fileType, folder, docType?, role?, fileSize? }
 * Auth:  Firebase ID token (Bearer)
 * Returns: { objectKey, publicUrl, assetId, isPublic, bucket }
 */

import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { verifyToken } from '@/lib/api-auth';
import { FOLDER_BUCKET, buildStoragePath } from '@/lib/s3-client';
import { uploadFile, getPublicUrl } from '@/lib/supabase/storage';
import { getAdminFirestore } from '@/lib/firebase-admin';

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

    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json(
        { error: 'STORAGE_UNAVAILABLE', message: 'Firestore not configured.' },
        { status: 503 },
      );
    }

    const { bucket, isPublic } = FOLDER_BUCKET[folder];
    const path = buildStoragePath(folder, userId, fileName);

    const publicUrl = isPublic
      ? getPublicUrl(bucket as any, path)
      : path;

    const timestamp = Date.now();
    let assetId = `local_${timestamp}`;

    const assetRef = await db.collection('system_assets').add({
      owner_id:      userId,
      owner_role:    role || null,
      bucket,
      object_key:    path,
      file_url:      publicUrl,
      mime_type:     fileType,
      file_size:     fileSize || null,
      original_name: fileName,
      folder,
      doc_type:      docType || null,
      is_public:     isPublic,
      status:        'pending',
      created_at:    new Date().toISOString(),
    });
    assetId = assetRef.id;

    return NextResponse.json({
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
