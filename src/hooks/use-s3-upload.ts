'use client';

import { useState } from 'react';
import { useUser } from '@/firebase';
import { useToast } from './use-toast';

/**
 * @fileOverview Professional S3 Upload Hook.
 * Handles the end-to-end handshake for direct-to-S3 cinematic media storage.
 * Hardened for af-south-1 regional requirements.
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
      // 1. Get Signed URL from our API node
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

      const responseData = await res.json();

      if (!res.ok) {
          throw new Error(responseData.error || "Gateway handshake rejected.");
      }

      const { signedUrl, publicUrl, assetId } = responseData;

      // 2. Perform Direct S3 Upload (PUT)
      // CRITICAL: We must pass the exact content type used to generate the signature
      try {
        const uploadRes = await fetch(signedUrl, {
          method: 'PUT',
          body: file,
          headers: { 
              'Content-Type': file.type 
          },
        });

        if (!uploadRes.ok) {
            const errorText = await uploadRes.text();
            console.error("[S3 Upload] Binary transfer rejected:", errorText);
            throw new Error("S3 Node rejection during binary transfer. Verify bucket signature matches.");
        }
      } catch (fetchError: any) {
          if (fetchError.message === 'Failed to fetch') {
              console.error("[EataSync] CORS Error: The S3 bucket is rejecting the PUT request from this origin. Please check your AWS S3 CORS settings.");
              throw new Error("Cloud Node Access Denied (CORS). Please verify S3 bucket permissions.");
          }
          throw fetchError;
      }

      console.log(`[EataSync] Node ${assetId} synchronized to ${publicUrl}`);
      return { publicUrl, assetId };

    } catch (error: any) {
      console.error("[Upload Hook] Fatal Error:", error);
      toast({ 
          variant: 'destructive', 
          title: "Sync Failure", 
          description: error.message || "EataSync could not establish a connection to the cloud hub." 
      });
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
