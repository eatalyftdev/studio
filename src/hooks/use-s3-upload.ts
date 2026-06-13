'use client';

/**
 * useS3Upload — EataLyft file upload hook backed by Supabase Storage.
 *
 * Upload flow:
 *   1. POST /api/s3/upload-url   → server generates a Supabase signed upload URL
 *   2. PUT  {signedUrl}           → browser streams the file directly to Supabase
 *   3. Returns { publicUrl, objectKey, assetId, isPublic }
 *
 * getPresignedViewUrl:
 *   For private files — POST /api/s3/presign → Supabase signed GET URL (1 h TTL).
 *   For public files  — objectKey is already a full HTTPS URL; returned as-is.
 *
 * Same external interface as before so every page that imports { useS3Upload }
 * or { getPresignedViewUrl } continues to work without changes.
 */

import { useState, useCallback } from 'react';
import { useToast } from './use-toast';
import { apiClient } from '@/lib/api-client';

const MAX_FILE_SIZE_MB = 10;
const ALLOWED_TYPES    = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export interface UploadResult {
  publicUrl:   string;
  objectKey:   string;
  assetId:     string;
  isPublic:    boolean;
  isFallback?: boolean;
}

export function useS3Upload() {
  const { toast }                   = useToast();
  const [isUploading, setUploading] = useState(false);

  const uploadFile = useCallback(async (
    file:     File,
    folder:   string,
    options?: { docType?: string; role?: string },
  ): Promise<UploadResult | null> => {
    // ── Validation ────────────────────────────────────────────────────────────
    if (file.size / (1024 * 1024) > MAX_FILE_SIZE_MB) {
      toast({ variant: 'destructive', title: 'File Too Large', description: `Max ${MAX_FILE_SIZE_MB} MB.` });
      return null;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast({ variant: 'destructive', title: 'Invalid Format', description: 'Allowed: JPEG, PNG, WEBP, PDF.' });
      return null;
    }

    setUploading(true);
    try {
      // ── Step 1: get signed upload URL from server ─────────────────────────
      const urlRes = await apiClient('/api/s3/upload-url', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          fileName: file.name,
          fileType: file.type,
          fileSize: file.size,
          folder,
          docType: options?.docType,
          role:    options?.role,
        }),
      });

      if (!urlRes.ok) {
        const errData = await urlRes.json().catch(() => ({}));
        throw new Error(errData.message || errData.error || 'Failed to get upload URL');
      }

      const { signedUrl, objectKey, publicUrl, assetId, isPublic } = await urlRes.json();

      // ── Step 2: PUT file directly to Supabase Storage ─────────────────────
      const uploadRes = await fetch(signedUrl, {
        method:  'PUT',
        body:    file,
        headers: { 'Content-Type': file.type, 'x-upsert': 'true' },
      });

      if (!uploadRes.ok) {
        throw new Error(`Storage upload failed (${uploadRes.status}): ${uploadRes.statusText}`);
      }

      console.log(`[Supabase Storage] Uploaded → ${objectKey}`);
      return { publicUrl, objectKey, assetId, isPublic };

    } catch (err: any) {
      console.error('[Supabase Storage] Upload failed:', err.message);
      // Fallback: blob URL keeps the UI functional but won't persist across sessions
      const fallbackUrl = URL.createObjectURL(file);
      toast({ title: 'Preview Only', description: 'Upload failed — local preview only. Check Supabase Storage config.' });
      return {
        publicUrl: fallbackUrl,
        objectKey: '',
        assetId:   `local_${Date.now()}`,
        isPublic:  false,
        isFallback: true,
      };
    } finally {
      setUploading(false);
    }
  }, [toast]);

  const deleteFile = useCallback(async (assetId: string): Promise<boolean> => {
    if (!assetId || assetId.startsWith('local_')) return true;
    try {
      const res = await apiClient('/api/s3/delete', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ assetId }),
      });
      if (!res.ok) return false;
      toast({ title: 'File Deleted' });
      return true;
    } catch {
      return false;
    }
  }, [toast]);

  return { uploadFile, deleteFile, isUploading };
}

/**
 * Returns a viewable URL for a stored object path.
 *
 * - Full https:// or blob: URLs → returned as-is (already a usable URL).
 * - Relative objectKey         → calls /api/s3/presign to get a Supabase signed URL.
 */
export async function getPresignedViewUrl(objectKey: string): Promise<string | null> {
  if (!objectKey || objectKey === '') return null;
  if (objectKey.startsWith('http') || objectKey.startsWith('blob:')) return objectKey;
  try {
    const res = await apiClient('/api/s3/presign', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ objectKey }),
    });
    if (!res.ok) return null;
    const { url } = await res.json();
    return url ?? null;
  } catch {
    return null;
  }
}
