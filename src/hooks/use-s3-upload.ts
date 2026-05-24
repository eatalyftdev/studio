'use client';

/**
 * useS3Upload — EataSync direct-to-S3 upload hook.
 *
 * Works with Supabase auth (apiClient handles token injection automatically).
 * For profile photos: returns a permanent public URL.
 * For documents: returns an s3:// URI; use usePresignedUrl to display.
 */

import { apiClient } from '@/lib/api-client';
import { useState, useCallback } from 'react';
import { useToast } from './use-toast';

const MAX_FILE_SIZE_MB = 10;
const ALLOWED_TYPES    = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export interface UploadResult {
  publicUrl:  string;
  objectKey:  string;
  assetId:    string;
  isPublic:   boolean;
  isFallback?: boolean;
}

export function useS3Upload() {
  const { toast }                 = useToast();
  const [isUploading, setUploading] = useState(false);

  const uploadFile = useCallback(async (
    file:     File,
    folder:   string,
    options?: { docType?: string; role?: string }
  ): Promise<UploadResult | null> => {
    const fileSizeMB = file.size / (1024 * 1024);
    if (fileSizeMB > MAX_FILE_SIZE_MB) {
      toast({
        variant:     'destructive',
        title:       'File Too Large',
        description: `Max file size is ${MAX_FILE_SIZE_MB}MB.`,
      });
      return null;
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast({
        variant:     'destructive',
        title:       'Invalid Format',
        description: 'Allowed formats: JPEG, PNG, WEBP, PDF.',
      });
      return null;
    }

    setUploading(true);
    try {
      // 1. Request presigned PUT URL
      const res = await apiClient('/api/s3/upload-url', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          fileName: file.name,
          fileType: file.type,
          folder,
          fileSize: file.size,
          docType:  options?.docType,
          role:     options?.role,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        // Graceful fallback when S3 isn't configured yet
        if (data.error === 'S3_CONFIG_MISSING') {
          const fallbackUrl = URL.createObjectURL(file);
          toast({ title: 'Preview Mode', description: 'S3 not configured — using local preview.' });
          return { publicUrl: fallbackUrl, objectKey: '', assetId: `local_${Date.now()}`, isPublic: false, isFallback: true };
        }
        throw new Error(data.message || data.error || 'Upload URL request failed.');
      }

      const { signedUrl, publicUrl, objectKey, assetId, isPublic } = data;

      // 2. PUT file directly to S3
      const uploadRes = await fetch(signedUrl, {
        method:      'PUT',
        body:        file,
        mode:        'cors',
        credentials: 'omit',
        headers:     { 'Content-Type': file.type },
      });

      if (!uploadRes.ok) {
        throw new Error(`S3 rejected upload: ${uploadRes.status}`);
      }

      console.log(`[EataSync] Uploaded → ${objectKey}`);

      // Auto-register in Supabase user_documents when docType + role provided
      if (options?.docType && options?.role) {
        try {
          await apiClient('/api/upload/documents', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({
              objectKey,
              fileUrl:  publicUrl,
              docType:  options.docType,
              role:     options.role,
              assetId,
            }),
          });
        } catch (e) {
          console.warn('[EataSync] Supabase register failed (non-fatal):', e);
        }
      }

      return { publicUrl, objectKey, assetId, isPublic };

    } catch (err: any) {
      console.error('[EataSync] Upload failed:', err.message);

      // Fallback to blob URL so UI stays functional
      const fallbackUrl = URL.createObjectURL(file);
      toast({ title: 'Preview Mode', description: 'Upload failed — using local preview.' });
      return { publicUrl: fallbackUrl, objectKey: '', assetId: `local_${Date.now()}`, isPublic: false, isFallback: true };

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
      if (!res.ok) throw new Error('Delete request failed.');
      toast({ title: 'File Deleted' });
      return true;
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
      return false;
    }
  }, [toast]);

  return { uploadFile, deleteFile, isUploading };
}

/**
 * Generate a presigned GET URL for a private S3 object.
 * Call this when displaying documents (ID, license, etc.)
 */
export async function getPresignedViewUrl(objectKey: string, expiresIn = 3600): Promise<string | null> {
  if (!objectKey || objectKey.startsWith('blob:') || objectKey === '') return null;
  try {
    const res = await fetch('/api/s3/presign', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ objectKey, expiresIn }),
      credentials: 'include',
    });
    if (!res.ok) return null;
    const { url } = await res.json();
    return url as string;
  } catch {
    return null;
  }
}
