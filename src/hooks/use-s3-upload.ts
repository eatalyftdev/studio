
'use client';

import { useState } from 'react';
import { useUser } from '@/firebase';
import { useToast } from './use-toast';

/**
 * @fileOverview Professional S3 Upload Hook.
 * Handles the end-to-end handshake for direct-to-S3 cinematic media storage.
 */

export function useS3Upload() {
  const { user } = useUser();
  const { toast } = useToast();
  const [isUploading, setIsUploading] = useState(false);

  const uploadFile = async (file: File, folder: string) => {
    if (!user) {
        toast({ variant: 'destructive', title: "Auth Required", description: "Login to synchronize media." });
        return null;
    }

    setIsUploading(true);
    try {
      // 1. Get Signed URL
      const res = await fetch('/api/s3/upload-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          fileType: file.type,
          folder,
          userId: user.uid,
        }),
      });

      const { signedUrl, publicUrl, assetId } = await res.json();

      if (!res.ok) throw new Error("Gateway handshake rejected.");

      // 2. Perform Direct S3 Upload
      const uploadRes = await fetch(signedUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type },
      });

      if (!uploadRes.ok) throw new Error("S3 Node rejection during binary transfer.");

      toast({ title: "Asset Synchronized", description: "Media successfully deployed to the cloud hub." });
      return { publicUrl, assetId };

    } catch (error: any) {
      console.error("[Upload Hook] Error:", error);
      toast({ variant: 'destructive', title: "Sync Failure", description: error.message });
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  const deleteFile = async (assetId: string) => {
      if (!user) return;
      try {
          const res = await fetch('/api/s3/delete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ assetId, userId: user.uid })
          });
          if (!res.ok) throw new Error("Purge request rejected.");
          toast({ title: "Asset Purged" });
          return true;
      } catch (error: any) {
          toast({ variant: 'destructive', title: "Deletion Error", description: error.message });
          return false;
      }
  };

  return { uploadFile, deleteFile, isUploading };
}
