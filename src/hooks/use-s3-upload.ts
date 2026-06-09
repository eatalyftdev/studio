'use client';

/**
 * useS3Upload — EataSync Firebase Storage upload hook.
 *
 * Replaces the old S3 presigned-URL flow with direct Firebase Storage uploads.
 * Same external interface as before so every page that imports { useS3Upload }
 * or { getPresignedViewUrl } continues to work without changes.
 *
 * Upload path: {folder}/{uid}/{timestamp}_{filename}
 * Firebase Storage download URLs are permanent HTTPS URLs — no expiry.
 */

import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useState, useCallback } from 'react';
import { firebaseStorage, firestore, firebaseAuth } from '@/lib/firebase/client';
import { useToast } from './use-toast';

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
    options?: { docType?: string; role?: string }
  ): Promise<UploadResult | null> => {
    // ── Validation ──────────────────────────────────────────────────────
    if (file.size / (1024 * 1024) > MAX_FILE_SIZE_MB) {
      toast({ variant: 'destructive', title: 'File Too Large', description: `Max ${MAX_FILE_SIZE_MB}MB.` });
      return null;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast({ variant: 'destructive', title: 'Invalid Format', description: 'Allowed: JPEG, PNG, WEBP, PDF.' });
      return null;
    }

    setUploading(true);
    try {
      const uid       = firebaseAuth.currentUser?.uid || 'anonymous';
      const timestamp = Date.now();
      const safe      = file.name.replace(/[^a-z0-9._-]/gi, '_').toLowerCase();
      const objectKey = `${folder}/${uid}/${timestamp}_${safe}`;

      // ── Upload to Firebase Storage ────────────────────────────────────
      const storageRef = ref(firebaseStorage, objectKey);
      const snapshot   = await uploadBytes(storageRef, file, { contentType: file.type });
      const publicUrl  = await getDownloadURL(snapshot.ref);
      const assetId    = `fs_${timestamp}`;

      // ── Persist document metadata in Firestore when docType + role set ─
      if (options?.docType && options?.role && firestore && uid !== 'anonymous') {
        const docId = `${uid}_${options.role}_${options.docType}`;
        await setDoc(
          doc(firestore, 'user_documents', docId),
          {
            user_id:    uid,
            role:       options.role,
            doc_type:   options.docType,
            object_key: objectKey,
            file_url:   publicUrl,
            asset_id:   assetId,
            status:     'pending',
            updated_at: serverTimestamp(),
          },
          { merge: true }
        ).catch(e => console.warn('[EataSync] doc register warn:', e));
      }

      console.log(`[EataSync] Uploaded → ${objectKey}`);
      return { publicUrl, objectKey, assetId, isPublic: true };

    } catch (err: any) {
      console.error('[EataSync] Firebase Storage upload failed:', err.message);
      // Fallback: blob URL keeps the UI functional but won't persist
      const fallbackUrl = URL.createObjectURL(file);
      toast({ title: 'Preview Only', description: 'Upload failed — local preview only. Check Firebase Storage rules.' });
      return { publicUrl: fallbackUrl, objectKey: '', assetId: `local_${Date.now()}`, isPublic: false, isFallback: true };
    } finally {
      setUploading(false);
    }
  }, [toast]);

  const deleteFile = useCallback(async (objectKeyOrId: string): Promise<boolean> => {
    if (!objectKeyOrId || objectKeyOrId.startsWith('local_') || objectKeyOrId.startsWith('fs_')) return true;
    if (!objectKeyOrId.includes('/')) return true; // not a storage path
    try {
      await deleteObject(ref(firebaseStorage, objectKeyOrId));
      toast({ title: 'File Deleted' });
      return true;
    } catch (err: any) {
      console.warn('[EataSync] delete warn:', err.message);
      return false;
    }
  }, [toast]);

  return { uploadFile, deleteFile, isUploading };
}

/**
 * Returns a viewable URL for a stored object.
 * With Firebase Storage, download URLs are permanent HTTPS URLs — no presign needed.
 * Falls back to fetching the Firebase download URL for raw storage paths.
 */
export async function getPresignedViewUrl(objectKey: string): Promise<string | null> {
  if (!objectKey || objectKey === '') return null;
  if (objectKey.startsWith('http') || objectKey.startsWith('blob:')) return objectKey;
  try {
    const storageRef = ref(firebaseStorage, objectKey);
    return await getDownloadURL(storageRef);
  } catch {
    return null;
  }
}
