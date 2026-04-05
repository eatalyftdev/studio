
import { NextRequest, NextResponse } from 'next/server';
import { s3Client, BUCKET_NAME } from '@/lib/aws';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';

/**
 * @fileOverview Secure Asset Termination Node.
 * Enforces ownership audit before purging objects from S3.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  try {
    const { assetId } = await request.json();

    if (!assetId) {
      return NextResponse.json({ error: 'MISSING_ASSET_ID', message: 'assetId is required.' }, { status: 400 });
    }

    const db = getDb();
    const assetRef = db.collection('system_assets').doc(assetId);
    const assetSnap = await assetRef.get();

    if (!assetSnap.exists) {
      return NextResponse.json({ error: 'NOT_FOUND', message: 'Asset not found.' }, { status: 404 });
    }

    const assetData = assetSnap.data()!;

    // Security: Enforce ownership — token uid must match stored ownerId
    if (assetData.ownerId !== userId) {
      return NextResponse.json({ error: 'FORBIDDEN', message: 'You do not own this asset.' }, { status: 403 });
    }

    // 1. Purge from S3
    const deleteCommand = new DeleteObjectCommand({
      Bucket: BUCKET_NAME,
      Key: assetData.objectKey,
    });

    await s3Client.send(deleteCommand);

    // 2. Erase Metadata
    await assetRef.delete();

    return NextResponse.json({ success: true, message: "Asset node purged from cluster." });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
