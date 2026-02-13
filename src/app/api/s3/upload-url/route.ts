import { NextRequest, NextResponse } from 'next/server';
import { s3Client, BUCKET_NAME } from '@/lib/aws';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

/**
 * @fileOverview Presigned URL Generator for Secure Direct-to-S3 Uploads.
 * Restricts paths based on user identity and vertical folder taxonomy.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

const VALID_FOLDERS = ['users', 'drivers', 'agents', 'vendors', 'handyman', 'nannies', 'hotels', 'blog', 'system', 'temp', 'partners', 'travel', 'menu'];

export async function POST(request: NextRequest) {
  try {
    const { fileName, fileType, folder, userId } = await request.json();

    if (!fileName || !fileType || !folder || !userId) {
      return NextResponse.json({ error: "Missing required parameters." }, { status: 400 });
    }

    if (!VALID_FOLDERS.includes(folder)) {
      return NextResponse.json({ error: "Invalid folder vertical." }, { status: 400 });
    }

    // 1. Enforce Folder-Level Security
    // Construct path: folder/userId/timestamp-filename
    const timestamp = Date.now();
    const safeFileName = fileName.replace(/[^a-z0-9.]/gi, '_').toLowerCase();
    const objectKey = `${folder}/${userId}/${timestamp}-${safeFileName}`;

    // 2. Generate Signed URL
    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: objectKey,
      ContentType: fileType,
    });

    // Valid for 5 minutes
    // CRITICAL: We ensure the signature is generated specifically for the content type
    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
    
    // Public URL construction for S3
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
        status: 'pending_sync'
    });

    return NextResponse.json({ 
        signedUrl, 
        publicUrl, 
        objectKey,
        assetId: assetRef.id 
    });

  } catch (error: any) {
    console.error("[S3 API] Signed URL Generation Failed:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
