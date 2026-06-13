/**
 * @deprecated AWS S3 has been replaced by Supabase Storage.
 *
 * This file is a compatibility stub. All storage operations now go through:
 *   - src/lib/s3-client.ts          (server-side Supabase Storage utilities)
 *   - src/hooks/use-s3-upload.ts    (client-side upload hook)
 *   - /api/s3/upload-url            (signed upload URL endpoint)
 *   - /api/s3/presign               (signed view URL endpoint)
 *   - /api/s3/delete                (delete endpoint)
 *
 * Stub exports are kept to prevent import errors in any files that haven't
 * yet been migrated away from this module.
 */

export const s3Client  = null;
export const BUCKET_NAME = '';
