/**
 * AWS S3 Client — EataLyft File Storage
 *
 * Used for driver/agent document uploads, vendor photos, hotel images, etc.
 * Bucket: process.env.S3_BUCKET_NAME
 * Region: process.env.AWS_REGION (defaults to eu-west-1)
 */

import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const BUCKET   = process.env.S3_BUCKET_NAME   || '';
const REGION   = process.env.AWS_REGION        || 'eu-west-1';
const KEY_ID   = process.env.AWS_ACCESS_KEY_ID || '';
const SECRET   = process.env.AWS_SECRET_ACCESS_KEY || '';

export const s3 = new S3Client({
  region: REGION,
  credentials: {
    accessKeyId:     KEY_ID,
    secretAccessKey: SECRET,
  },
});

export function isS3Configured(): boolean {
  return !!(BUCKET && KEY_ID && SECRET);
}

/** Upload a file buffer to S3. Returns the public object key. */
export async function uploadToS3({
  key,
  body,
  contentType = 'application/octet-stream',
  acl = 'private',
}: {
  key: string;
  body: Buffer | Uint8Array | ReadableStream;
  contentType?: string;
  acl?: 'private' | 'public-read';
}): Promise<{ key: string; url: string }> {
  if (!isS3Configured()) throw new Error('S3 not configured — set S3_BUCKET_NAME, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY');

  await s3.send(new PutObjectCommand({
    Bucket:      BUCKET,
    Key:         key,
    Body:        body as any,
    ContentType: contentType,
    ACL:         acl,
  }));

  const url = acl === 'public-read'
    ? `https://${BUCKET}.s3.${REGION}.amazonaws.com/${key}`
    : await getPresignedUrl(key);

  return { key, url };
}

/** Generate a presigned GET URL (default 1 hour expiry). */
export async function getPresignedUrl(key: string, expiresIn = 3600): Promise<string> {
  if (!isS3Configured()) throw new Error('S3 not configured');

  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: BUCKET, Key: key }),
    { expiresIn }
  );
}

/** Delete a file from S3. */
export async function deleteFromS3(key: string): Promise<void> {
  if (!isS3Configured()) throw new Error('S3 not configured');

  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

/** Build a scoped S3 key for a given purpose and user. */
export function buildS3Key(
  purpose: 'profile' | 'document' | 'vehicle' | 'menu' | 'hotel' | 'parcel' | 'misc',
  userId: string,
  filename: string
): string {
  const ts = Date.now();
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `uploads/${purpose}/${userId}/${ts}_${safe}`;
}
