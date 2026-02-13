'use client';

import { useState } from 'react';
import { useUser } from '@/firebase';
import { useToast } from './use-toast';

/**
 * @fileOverview Hardened S3 Upload Hook.
 * Synchronized with AWS af-south-1 CORS and IAM Policy manifest.
 * Ensures strict header alignment to prevent 'Failed to fetch' rejections.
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
      // 1. Request Signed URL from the Horizon API Node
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

      // 2. Execute Binary Transfer (PUT)
      // CRITICAL: We must pass ONLY the exact content type used to generate the signature.
      // mode: 'cors' and credentials: 'omit' are required to satisfy strict S3 CORS policies.
      try {
        const uploadRes = await fetch(signedUrl, {
          method: 'PUT',
          body: file,
          mode: 'cors',
          credentials: 'omit',
          headers: { 
              'Content-Type': file.type 
          },
        });

        if (!uploadRes.ok) {
            const errorText = await uploadRes.text();
            console.error("[EataSync] S3 Rejection:", errorText);
            throw new Error(`S3 Rejection: ${uploadRes.status}. Check bucket CORS settings.`);
        }
      } catch (fetchError: any) {
          console.error("[EataSync] Browser Fetch Node Failure:", fetchError);
          // If fetch fails without a response, it's almost always a CORS Origin mismatch.
          throw new Error("CORS rejection or Network error. Verify S3 AllowedOrigins includes your domain.");
      }

      console.log(`[EataSync] Node synchronized to ${publicUrl}`);
      return { publicUrl, assetId };

    } catch (error: any) {
      console.error("[EataSync] Fatal Error:", error.message);
      toast({ 
          variant: 'destructive', 
          title: "Sync Failure", 
          description: error.message || "Could not connect to the cloud hub." 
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
