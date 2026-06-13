/**
 * Supabase Storage utility — unified file management layer.
 *
 * Buckets managed here:
 *   avatars        — user profile photos (public)
 *   driver-docs    — driver KYC docs (authenticated-only)
 *   kyc-docs       — general user KYC (authenticated-only)
 *   agency-docs    — bus agency verification docs (authenticated-only)
 *   food-images    — restaurant/menu item images (public)
 *   product-images — general service product images (public)
 *
 * Convention: always store relative paths in Firestore/DB, never full URLs.
 * Call getFileUrl() to build the src from a stored path at render time.
 *
 * Authentication is handled by Firebase Auth — never call supabase.auth.* here.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type StorageBucket =
  | 'avatars'
  | 'driver-docs'
  | 'kyc-docs'
  | 'agency-docs'
  | 'food-images'
  | 'product-images';

// Public buckets — getFileUrl returns a plain public URL (no signing needed)
const PUBLIC_BUCKETS: StorageBucket[] = ['avatars', 'food-images', 'product-images'];

let _client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (_client) return _client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? // server-side: service role
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY; // client-side: anon key (RLS enforced)
  if (!url || !key) throw new Error('Supabase Storage not configured: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing');
  _client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return _client;
}

/**
 * Upload a file to the specified bucket.
 * @returns The relative storage path (store this in Firestore, not the full URL).
 */
export async function uploadFile(
  bucket: StorageBucket,
  path: string,
  file: File | Blob | ArrayBuffer,
  contentType?: string,
): Promise<string> {
  const client = getClient();
  const { error } = await client.storage
    .from(bucket)
    .upload(path, file, {
      upsert: true,
      contentType: contentType ?? (file instanceof File ? file.type : undefined),
    });
  if (error) throw new Error(`[storage] Upload failed (${bucket}/${path}): ${error.message}`);
  return path;
}

/**
 * Delete a file from a bucket by its relative path.
 */
export async function deleteFile(bucket: StorageBucket, path: string): Promise<void> {
  const client = getClient();
  const { error } = await client.storage.from(bucket).remove([path]);
  if (error) throw new Error(`[storage] Delete failed (${bucket}/${path}): ${error.message}`);
}

/**
 * Get the public URL for a file in a public bucket, or a signed URL for private buckets.
 * @param expiresIn — signed URL TTL in seconds (default 3600). Ignored for public buckets.
 */
export async function getFileUrl(
  bucket: StorageBucket,
  path: string,
  expiresIn = 3600,
): Promise<string> {
  const client = getClient();

  if (PUBLIC_BUCKETS.includes(bucket)) {
    const { data } = client.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  }

  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrl(path, expiresIn);
  if (error || !data?.signedUrl) {
    throw new Error(`[storage] Signed URL failed (${bucket}/${path}): ${error?.message}`);
  }
  return data.signedUrl;
}

/**
 * Synchronous helper for public buckets only.
 * Use this in render/JSX where async is inconvenient (avatars, food images, product images).
 */
export function getPublicUrl(bucket: StorageBucket, path: string): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return '';
  return `${url}/storage/v1/object/public/${bucket}/${path}`;
}
