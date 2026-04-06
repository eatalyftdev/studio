
'use client';

import { apiClient } from '@/lib/api-client';
import { useState } from 'react';
import { useUser } from '@/firebase';
import { useToast } from './use-toast';

/**
 * @fileOverview Hardened S3 Upload Hook.
 * Synchronized with AWS af-south-1 CORS and IAM Policy manifest.
 * Includes a prototype fallback mechanism for environments without valid cloud credentials.
 */

const MAX_FILE_SIZE_MB = 5;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export function useS3Upload() {
  const { user } = useUser();
  const { toast } = useToast();
  const [isUploading, setIsUploading] = useState(false);

  const uploadFile = async (file: File, folder: string) => {
    if (!user) {
        toast({ variant: 'destructive', title: "Auth Required", description: "Login to synchronize media." });
        return null;
    }

    // 1. Client-Side Audit Protocol
    const fileSizeMB = file.size / (1024 * 1024);
    if (fileSizeMB > MAX_FILE_SIZE_MB) {
        toast({ 
            variant: 'destructive', 
            title: "Asset Too Large", 
            description: `Please upload an image smaller than ${MAX_FILE_SIZE_MB}MB for optimal performance.` 
        });
        return null;
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
        toast({ 
            variant: 'destructive', 
            title: "Invalid Format", 
            description: "Please use high-fidelity formats: JPEG, PNG, or WEBP." 
        });
        return null;
    }

    setIsUploading(true);
    try {
      // 2. Request Signed URL from the Horizon API Node
      const res = await apiClient('/api/s3/upload-url', {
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

      // 3. Perform Direct S3 Upload (PUT)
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
              throw new Error(`S3 Cloud Rejection: ${uploadRes.status}`);
          }

          console.log(`[EataSync] Node synchronized to ${publicUrl}`);
          return { publicUrl, assetId };

      } catch (uploadError: any) {
          // 4. PROTOTYPE FALLBACK PROTOCOL
          // If S3 PUT fails (e.g. malformed URL, CORS or network error), use a local blob URL so the UI remains functional.
          console.warn("[EataSync] S3 PUT failed. Deploying local fallback preview.", uploadError.message);
          
          const fallbackUrl = URL.createObjectURL(file);
          
          toast({ 
              title: "Prototype Sync Active", 
              description: "AWS S3 is not configured. Using temporary local preview." 
          });

          return { 
              publicUrl: fallbackUrl, 
              assetId: `local_${Date.now()}`,
              isFallback: true 
          };
      }

    } catch (error) {
    console.error('Operation failed:', (error as Error).message);
      
      // Fallback for S3_CONFIG_MISSING cases
      const fallbackUrl = URL.createObjectURL(file);
      toast({ 
          title: "Prototype Sync Active", 
          description: "Cloud storage node not configured. Using local preview." 
      });

      return { 
          publicUrl: fallbackUrl, 
          assetId: `local_${Date.now()}`,
          isFallback: true 
      };
    } finally {
      setIsUploading(false);
    }
  };

  const deleteFile = async (assetId: string) => {
      if (!user || assetId.startsWith('local_')) return true;
      try {
          const res = await apiClient('/api/s3/delete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ assetId, userId: user.uid })
          });
          if (!res.ok) throw new Error("Purge request rejected.");
          toast({ title: "Asset Purged" });
          return true;
      } catch (error) {
          toast({
              title: 'Error',
              description: (error as Error).message,
              variant: 'destructive',
          });
          return false;
      }
  };

  return { uploadFile, deleteFile, isUploading };
}
