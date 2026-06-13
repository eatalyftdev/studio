'use client';

import Link from 'next/link';
import { AlertTriangle, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { VerifiedBadge } from '@/components/shared/VerifiedBadge';

interface Props {
  kycStatus?: 'unverified' | 'pending' | 'approved' | 'rejected' | string;
  rejectionReason?: string | null;
}

export function KycStatusBanner({ kycStatus, rejectionReason }: Props) {
  if (!kycStatus || kycStatus === 'approved') {
    if (kycStatus === 'approved') {
      return (
        <div className="flex items-center gap-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 size={16} className="shrink-0" />
          <span className="font-semibold">Account verified</span>
          <VerifiedBadge size="xs" />
        </div>
      );
    }
    return null;
  }

  if (kycStatus === 'pending') {
    return (
      <div className="flex items-center gap-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 px-4 py-3 text-sm text-blue-700 dark:text-blue-400">
        <Clock size={16} className="shrink-0 animate-pulse" />
        <span className="font-medium">Verification under review — we&apos;ll notify you.</span>
      </div>
    );
  }

  if (kycStatus === 'rejected') {
    return (
      <div className="flex flex-col gap-1.5 rounded-xl bg-red-500/10 border border-red-500/20 px-4 py-3 text-sm">
        <div className="flex items-center gap-2.5 text-red-700 dark:text-red-400">
          <XCircle size={16} className="shrink-0" />
          <span className="font-semibold">Verification rejected{rejectionReason ? `: ${rejectionReason}` : ''}</span>
        </div>
        <Link href="/profile/verify" className="ml-6 text-xs font-bold text-red-600 underline underline-offset-2 hover:text-red-500">
          Re-submit documents →
        </Link>
      </div>
    );
  }

  return (
    <Link
      href="/profile/verify"
      className="flex items-center gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 px-4 py-3 text-sm text-amber-700 dark:text-amber-400 hover:bg-amber-500/15 transition-colors"
    >
      <AlertTriangle size={16} className="shrink-0" />
      <span className="font-semibold">Verify your account to unlock all features →</span>
    </Link>
  );
}
