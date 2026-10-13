'use client';

/**
 * DocumentUploader — universal document upload card.
 *
 * Drop-in component for any role's profile/document page.
 * Shows current upload status, a clickable upload zone, and a status badge.
 *
 * Usage:
 *   <DocumentUploader role="driver" docType="license_front" />
 *   <DocumentUploader role="hotel"  docType="business_license" />
 */

import React, { useRef } from 'react';
import Image from 'next/image';
import { useDocumentUpload, DOC_TYPE_LABELS, type UserDocument } from '@/hooks/use-document-upload';
import { Badge } from '@/components/ui/badge';

const STATUS_BADGE: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  pending:  { label: 'Under Review',  variant: 'secondary' },
  approved: { label: 'Verified',      variant: 'default'   },
  rejected: { label: 'Rejected',      variant: 'destructive' },
  removed:  { label: 'Removed',       variant: 'outline'   },
};

interface DocumentUploaderProps {
  role:        string;
  docType:     string;
  expiresAt?:  string;
  className?:  string;
  compact?:    boolean;
}

export function DocumentUploader({ role, docType, expiresAt, className = '', compact = false }: DocumentUploaderProps) {
  const { uploadDocument, getDocument, isUploading, uploadingDocType } = useDocumentUpload(role);
  const inputRef  = useRef<HTMLInputElement>(null);
  const doc       = getDocument(docType);
  const label     = DOC_TYPE_LABELS[docType] || docType;
  const isLoading = isUploading && uploadingDocType === docType;

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadDocument(file, docType, { expiresAt });
    e.target.value = '';
  };

  const statusInfo = doc ? (STATUS_BADGE[doc.status] || STATUS_BADGE.pending) : null;

  return (
    <div className={`rounded-xl border border-border bg-card p-4 flex flex-col gap-3 ${className}`}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-foreground">{label}</span>
        {statusInfo && (
          <Badge variant={statusInfo.variant} className="text-xs">{statusInfo.label}</Badge>
        )}
      </div>

      {/* Preview */}
      {doc?.viewUrl && !compact && (
        <div className="relative w-full aspect-video rounded-lg overflow-hidden bg-muted">
          {doc.viewUrl.includes('.pdf') || doc.file_url.includes('.pdf') ? (
            <a href={doc.viewUrl} target="_blank" rel="noopener noreferrer"
               className="flex items-center justify-center w-full h-full text-sm text-primary hover:opacity-80">
              View PDF Document
            </a>
          ) : (
            <Image
              src={doc.viewUrl}
              alt={label}
              fill
              className="object-cover"
              unoptimized={doc.viewUrl.startsWith('blob:')}
            />
          )}
        </div>
      )}

      {/* Upload zone */}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={isLoading}
        className="w-full flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border hover:border-primary/60 bg-muted/30 hover:bg-primary/5 transition-colors py-3 text-sm text-muted-foreground disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isLoading ? (
          <span className="animate-pulse">Uploading…</span>
        ) : (
          <>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            {doc ? 'Replace File' : 'Upload File'}
          </>
        )}
      </button>

      {/* Rejection reason */}
      {doc?.status === 'rejected' && doc.rejection_reason && (
        <p className="text-xs text-destructive">{doc.rejection_reason}</p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={handleChange}
      />
    </div>
  );
}

/**
 * DocumentGrid — renders a grid of DocumentUploader cards for a role.
 */
interface DocumentGridProps {
  role:       string;
  docTypes:   string[];
  className?: string;
}

export function DocumentGrid({ role, docTypes, className = '' }: DocumentGridProps) {
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 ${className}`}>
      {docTypes.map(dt => (
        <DocumentUploader key={dt} role={role} docType={dt} />
      ))}
    </div>
  );
}

/**
 * AvatarUploader — compact profile photo uploader.
 * Returns the uploaded URL via onUpload callback.
 */
interface AvatarUploaderProps {
  role:       string;
  currentUrl?: string | null;
  onUpload:   (url: string) => void;
  className?: string;
}

export function AvatarUploader({ role, currentUrl, onUpload, className = '' }: AvatarUploaderProps) {
  const { uploadDocument, isUploading, uploadingDocType } = useDocumentUpload(role);
  const inputRef  = useRef<HTMLInputElement>(null);
  const isLoading = isUploading && uploadingDocType === 'profile_photo';

  const handleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const doc = await uploadDocument(file, 'profile_photo');
    if (doc?.viewUrl) onUpload(doc.viewUrl);
    e.target.value = '';
  };

  return (
    <div className={`relative group ${className}`}>
      <div className="relative w-24 h-24 rounded-full overflow-hidden bg-muted border-2 border-border">
        {currentUrl ? (
          <Image
            src={currentUrl}
            alt="Profile photo"
            fill
            className="object-cover"
            unoptimized={currentUrl.startsWith('blob:')}
          />
        ) : (
          <div className="flex items-center justify-center w-full h-full text-muted-foreground text-3xl">👤</div>
        )}
        <div
          onClick={() => !isLoading && inputRef.current?.click()}
          className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer rounded-full"
        >
          {isLoading
            ? <span className="text-white text-xs animate-pulse">…</span>
            : <span className="text-white text-xs font-medium">Change</span>
          }
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleChange}
      />
    </div>
  );
}
