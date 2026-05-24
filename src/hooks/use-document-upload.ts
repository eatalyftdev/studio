'use client';

/**
 * useDocumentUpload — role-specific document upload + management hook.
 *
 * Handles the two-step flow:
 *   1. useS3Upload.uploadFile()  → get objectKey + assetId from S3
 *   2. POST /api/upload/documents → register document in Supabase user_documents
 *   3. POST /api/s3/presign → generate viewing URL on load
 *
 * Compatible with all roles: driver, agent, hotel, agency, sub_agent, vendor, handyman, nanny, user
 */

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/api-client';
import { useS3Upload, getPresignedViewUrl } from '@/hooks/use-s3-upload';
import { useToast } from '@/hooks/use-toast';

export interface UserDocument {
  id:          string;
  user_id:     string;
  role:        string;
  doc_type:    string;
  asset_id:    string | null;
  object_key:  string;
  file_url:    string;
  status:      'pending' | 'approved' | 'rejected' | 'removed';
  rejection_reason?: string;
  expires_at?: string | null;
  uploaded_at: string;
  viewUrl?:    string;   // populated client-side via presign
}

// S3 folder per role
const ROLE_FOLDER: Record<string, string> = {
  driver:    'drivers',
  agent:     'agents',
  hotel:     'hotels',
  agency:    'agencies',
  sub_agent: 'sub_agents',
  vendor:    'vendors',
  handyman:  'handyman',
  nanny:     'nannies',
  user:      'users',
  admin:     'system',
};

// Human-readable label for doc types
export const DOC_TYPE_LABELS: Record<string, string> = {
  id_front:             'National ID (Front)',
  id_back:              'National ID (Back)',
  license_front:        'Driver License (Front)',
  license_back:         'Driver License (Back)',
  insurance:            'Vehicle Insurance',
  vehicle_registration: 'Vehicle Registration',
  vehicle_photo:        'Vehicle Photo',
  profile_photo:        'Profile Photo',
  permit:               'Work Permit',
  certificate:          'Certificate',
  business_license:     'Business License',
  business_permit:      'Business Permit',
  property_photo:       'Property Photo',
  hero_photo:           'Hero / Banner Photo',
  gallery:              'Gallery Photo',
  tax_cert:             'Tax Certificate',
  health_cert:          'Health Certificate',
  registration_cert:    'Registration Certificate',
  tax_id:               'Tax ID',
  director_id:          'Director ID',
  office_photo:         'Office Photo',
  logo:                 'Company Logo',
  appointment_letter:   'Appointment Letter',
  skill_cert:           'Skill Certificate',
  reference_letter:     'Reference Letter',
  menu_image:           'Menu Item Image',
};

export function useDocumentUpload(role: string) {
  const { uploadFile, isUploading }   = useS3Upload();
  const { toast }                     = useToast();
  const [documents, setDocuments]     = useState<UserDocument[]>([]);
  const [loading, setLoading]         = useState(false);
  const [uploading, setUploading]     = useState<string | null>(null); // docType being uploaded

  const folder = ROLE_FOLDER[role] || 'users';

  // ── Load documents ────────────────────────────────────────────────────────
  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const res  = await apiClient(`/api/upload/documents?role=${role}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      const docs: UserDocument[] = data.documents || [];

      // Generate presigned view URLs for private documents in parallel
      const withUrls = await Promise.all(
        docs.map(async (doc) => {
          if (!doc.object_key || doc.file_url.startsWith('blob:') || doc.file_url.startsWith('http')) {
            // Public URL — use directly
            return { ...doc, viewUrl: doc.file_url };
          }
          // Private S3 URI — generate presigned URL
          const viewUrl = await getPresignedViewUrl(doc.object_key);
          return { ...doc, viewUrl: viewUrl || doc.file_url };
        })
      );

      setDocuments(withUrls);
    } catch (err: any) {
      console.warn('[useDocumentUpload] fetch error:', err.message);
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // ── Upload a document ────────────────────────────────────────────────────
  const uploadDocument = useCallback(async (
    file:    File,
    docType: string,
    options?: { expiresAt?: string }
  ): Promise<UserDocument | null> => {
    setUploading(docType);
    try {
      // Step 1: upload to S3
      const result = await uploadFile(file, folder, { docType, role });
      if (!result) return null;

      const { publicUrl, objectKey, assetId, isFallback } = result;

      // Step 2: register in Supabase
      const res = await apiClient('/api/upload/documents', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({
          objectKey,
          fileUrl:   publicUrl,
          docType,
          role,
          assetId,
          expiresAt: options?.expiresAt || null,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error);

      const newDoc: UserDocument = {
        ...data.document,
        viewUrl: isFallback ? publicUrl : (result.isPublic ? publicUrl : null),
      };

      // If private, generate a presigned view URL immediately
      if (!isFallback && !result.isPublic && objectKey) {
        const viewUrl = await getPresignedViewUrl(objectKey);
        newDoc.viewUrl = viewUrl || publicUrl;
      }

      setDocuments(prev => {
        const filtered = prev.filter(d => !(d.role === role && d.doc_type === docType));
        return [newDoc, ...filtered];
      });

      toast({
        title:       'Document Uploaded',
        description: `${DOC_TYPE_LABELS[docType] || docType} uploaded successfully.`,
      });

      return newDoc;

    } catch (err: any) {
      toast({
        variant:     'destructive',
        title:       'Upload Failed',
        description: err.message,
      });
      return null;
    } finally {
      setUploading(null);
    }
  }, [folder, role, uploadFile, toast]);

  // ── Get doc by type ───────────────────────────────────────────────────────
  const getDocument = useCallback((docType: string) =>
    documents.find(d => d.doc_type === docType && d.status !== 'removed') || null,
    [documents]
  );

  // ── Remove a document ────────────────────────────────────────────────────
  const removeDocument = useCallback(async (documentId: string): Promise<boolean> => {
    try {
      const res = await apiClient('/api/upload/documents', {
        method:  'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ documentId }),
      });
      if (!res.ok) throw new Error('Failed to remove document.');
      setDocuments(prev => prev.filter(d => d.id !== documentId));
      toast({ title: 'Document Removed' });
      return true;
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err.message });
      return false;
    }
  }, [toast]);

  return {
    documents,
    loading,
    isUploading: isUploading || !!uploading,
    uploadingDocType: uploading,
    uploadDocument,
    removeDocument,
    getDocument,
    refresh: fetchDocuments,
    folder,
  };
}
