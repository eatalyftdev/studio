/**
 * Storage utility — unified file management layer.
 *
 * Originally backed by Supabase Storage; now delegates to Firebase Storage
 * (already used everywhere else in the app via useS3Upload / use-s3-upload.ts).
 *
 * The public API is unchanged so every existing import continues to work:
 *   uploadFile, deleteFile, getFileUrl, getPublicUrl
 *
 * Bucket names are mapped to Firebase Storage folder prefixes.
 */

import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import { firebaseStorage } from '@/lib/firebase/client';

export type StorageBucket =
  | 'avatars'
  | 'driver-docs'
  | 'kyc-docs'
  | 'agency-docs'
  | 'food-images'
  | 'product-images';

/**
 * Upload a file to the specified bucket.
 * @returns The relative storage path (store this, not the URL).
 */
export async function uploadFile(
  bucket: StorageBucket,
  path: string,
  file: File | Blob | ArrayBuffer,
  contentType?: string,
): Promise<string> {
  const storagePath = `${bucket}/${path}`;
  const storageRef = ref(firebaseStorage, storagePath);
  const metadata = contentType ? { contentType } : undefined;
  await uploadBytes(storageRef, file as Blob | ArrayBuffer, metadata);
  return storagePath;
}

/**
 * Delete a file from a bucket by its relative path.
 */
export async function deleteFile(bucket: StorageBucket, path: string): Promise<void> {
  const storagePath = `${bucket}/${path}`;
  await deleteObject(ref(firebaseStorage, storagePath));
}

/**
 * Get the download URL for any stored file.
 * Firebase Storage URLs are permanent HTTPS URLs — no signing needed.
 * The `expiresIn` param is accepted for API compatibility but ignored.
 */
export async function getFileUrl(
  bucket: StorageBucket,
  path: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _expiresIn = 3600,
): Promise<string> {
  const storagePath = path.startsWith(`${bucket}/`) ? path : `${bucket}/${path}`;
  const storageRef = ref(firebaseStorage, storagePath);
  return getDownloadURL(storageRef);
}

/**
 * Synchronous helper — returns a Firebase Storage gs:// style path string.
 * For render/JSX use getFileUrl() instead to get the real download URL.
 */
export function getPublicUrl(bucket: StorageBucket, path: string): string {
  return `${bucket}/${path}`;
}
