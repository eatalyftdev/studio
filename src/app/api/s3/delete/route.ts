
import { NextRequest, NextResponse } from 'next/server';
import { s3Client, BUCKET_NAME } from '@/lib/aws';
import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getDb } from '@/ai/firebase';

/**
 * @fileOverview Secure Asset Termination Node.
 * Enforces ownership audit before purging objects from S3.
 */

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { assetId, userId } = await request.json();

    if (!assetId || !userId) {
      return NextResponse.json({ error: "Missing parameters." }, { status: 400 });
    }

    const db = getDb();
    const assetRef = db.collection('system_assets').doc(assetId);
    const assetSnap = await assetRef.get();

    if (!assetSnap.exists) {
        return NextResponse.json({ error: "Asset record not found." }, { status: 404 });
    }

    const assetData = assetSnap.data()!;

    // Security Audit: Check ownership
    if (assetData.ownerId !== userId) {
        return NextResponse.json({ error: "Authorization violation: Node ownership mismatch." }, { status: 403 });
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

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
