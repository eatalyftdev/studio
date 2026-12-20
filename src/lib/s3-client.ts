/**
 * Firebase Storage — server-side file operations.
 *
 * Replaces the former Supabase Storage client. Uses Firebase Storage with
 * zero external Supabase dependencies.
 *
 * Do NOT import from client components — use the useS3Upload() hook instead,
 * which goes through /api/s3/upload-url for the signed upload URL.
 */

import { ref, uploadBytes, deleteObject, getDownloadURL } from 'firebase/storage';
import { getFirebaseStorage, getFileUrl, getPublicUrl, type StorageBucket } from '@/lib/supabase/storage';

// ── Bucket map ────────────────────────────────────────────────────────────────
// Each folder maps to a Firebase Storage bucket.

export const FOLDER_BUCKET: Record<string, { bucket: string; isPublic: boolean }> = {
  users:      { bucket: 'avatars',      isPublic: true  },
  drivers:    { bucket: 'driver-docs',  isPublic: false },
  agents:     { bucket: 'driver-docs',  isPublic: false },
  vendors:    { bucket: 'branding',     isPublic: true  },
  handyman:   { bucket: 'driver-docs',  isPublic: false },
  nannies:    { bucket: 'driver-docs',  isPublic: false },
  hotels:     { bucket: 'branding',     isPublic: true  },
  agencies:   { bucket: 'agency-docs',  isPublic: false },
  sub_agents: { bucket: 'driver-docs',  isPublic: false },
  system:     { bucket: 'branding',     isPublic: true  },
  blog:       { bucket: 'product-images', isPublic: true },
  partners:   { bucket: 'branding',     isPublic: true  },
  travel:     { bucket: 'product-images', isPublic: true },
  menu:       { bucket: 'food-images',  isPublic: true  },
  chat:       { bucket: 'driver-docs',  isPublic: false },
  temp:       { bucket: 'branding',     isPublic: true  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

export function isStorageConfigured(): boolean {
  return !!process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
}

export function bucketForFolder(folder: string): { bucket: string; isPublic: boolean } {
  return FOLDER_BUCKET[folder] ?? { bucket: 'branding', isPublic: false };
}

export function buildStoragePath(folder: string, userId: string, filename: string): string {
  const ts   = Date.now();
  const safe = filename.replace(/[^a-z0-9._-]/gi, '_').toLowerCase();
  return `${folder}/${userId}/${ts}_${safe}`;
}

// ── Server-side upload ────────────────────────────────────────────────────────

/**
 * Upload a file buffer/blob to Firebase Storage from server-side code.
 * Returns the storage path and public URL (or path for private files).
 */
export async function uploadToStorage({
  folder,
  filename,
  body,
  contentType = 'application/octet-stream',
  userId = 'system',
}: {
  folder:       string;
  filename:     string;
  body:         Buffer | Blob | ArrayBuffer | Uint8Array;
  contentType?: string;
  userId?:      string;
}): Promise<{ path: string; publicUrl: string; isPublic: boolean }> {
  const storage = getFirebaseStorage();
  if (!storage) throw new Error('[storage] Firebase Storage not configured — set NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET');

  const { bucket, isPublic } = bucketForFolder(folder);
  const path = buildStoragePath(folder, userId, filename);

  await uploadBytes(ref(storage, path), body as Blob | Uint8Array | ArrayBuffer, { contentType });

  const publicUrl = isPublic ? getPublicUrl(bucket as StorageBucket, path) : path;
  return { path, publicUrl, isPublic };
}

// ── Download URL ──────────────────────────────────────────────────────────────

/**
 * Generate a download URL for a file (default 1-hour TTL via signed URL semantics;
 * Firebase download URLs are long-lived by default).
 */
export async function getSignedUrl(path: string, expiresIn = 3600): Promise<string> {
  const storage = getFirebaseStorage();
  if (!storage) throw new Error('[storage] Firebase Storage not configured');

  const folder = path.split('/')[0];
  const { bucket } = bucketForFolder(folder);

  return getFileUrl(bucket as StorageBucket, path, expiresIn);
}

// ── Delete ────────────────────────────────────────────────────────────────────

/**
 * Delete a file from Firebase Storage by its storage path.
 * Pass `bucket` explicitly if the folder isn't in FOLDER_BUCKET.
 */
export async function deleteFromStorage(path: string, bucket?: string): Promise<void> {
  const storage = getFirebaseStorage();
  if (!storage) throw new Error('[storage] Firebase Storage not configured');

  const folder       = path.split('/')[0];
  const targetBucket = bucket ?? bucketForFolder(folder).bucket;

  await deleteObject(ref(storage, `${targetBucket}/${path}`));
}

// ── Public URL ────────────────────────────────────────────────────────────────

export function getSupabasePublicUrl(bucket: string, path: string): string {
  return getPublicUrl(bucket as any, path);
}

// ── Legacy shims — keep old imports from breaking ─────────────────────────────

/** @deprecated Use uploadToStorage() */
export const buildS3Key = (purpose: string, userId: string, filename: string): string =>
  buildStoragePath(purpose, userId, filename);

/** @deprecated Use uploadToStorage() */
export const isS3Configured = isStorageConfigured;
