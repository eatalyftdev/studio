
import { NextRequest, NextResponse } from 'next/server';
import { s3Client, BUCKET_NAME } from '@/lib/aws';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';

/**
 * @fileOverview Presigned URL Generator for Secure Direct-to-S3 Uploads.
 * Synchronized with af-south-1 regional host taxonomy.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const VALID_FOLDERS = ['users', 'drivers', 'agents', 'vendors', 'handyman', 'nannies', 'hotels', 'blog', 'system', 'temp', 'partners', 'travel', 'menu', 'agencies', 'chat'];

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  try {
    const { fileName, fileType, folder } = await request.json();

    if (!fileName || !fileType || !folder) {
      return NextResponse.json({ error: 'MISSING_PARAMS', message: 'fileName, fileType and folder are required.' }, { status: 400 });
    }

    if (!VALID_FOLDERS.includes(folder)) {
      return NextResponse.json({ error: `Invalid folder vertical: ${folder}` }, { status: 400 });
    }

    // CRITICAL: Prevent malformed URL generation if BUCKET_NAME is missing
    if (!BUCKET_NAME || BUCKET_NAME.trim() === '' || BUCKET_NAME === 'undefined') {
        return NextResponse.json({ error: 'S3_CONFIG_MISSING', message: 'Cloud storage is not configured.' }, { status: 503 });
    }

    // 1. Enforce Folder-Level Security
    const timestamp = Date.now();
    const safeFileName = fileName.replace(/[^a-z0-9.]/gi, '_').toLowerCase();
    const objectKey = `${folder}/${userId}/${timestamp}-${safeFileName}`;

    // 2. Generate Signed URL
    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: objectKey,
      ContentType: fileType,
    });

    // Signed URL expires in 5 minutes
    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
    
    // Virtual-hosted style URL for af-south-1 (mandatory for modern S3 regions)
    const publicUrl = `https://${BUCKET_NAME}.s3.${process.env.AWS_REGION || 'af-south-1'}.amazonaws.com/${objectKey}`;

    // 3. Record Metadata in Firestore via Admin SDK
    const db = getDb();
    const assetRef = db.collection('system_assets').doc();
    await assetRef.set({
        id: assetRef.id,
        ownerId: userId,
        objectKey,
        fileUrl: publicUrl,
        mimeType: fileType,
        folder,
        uploadedAt: Timestamp.now(),
        status: 'pending' 
    });

    return NextResponse.json({ 
        signedUrl, 
        publicUrl, 
        objectKey,
        assetId: assetRef.id 
    });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
