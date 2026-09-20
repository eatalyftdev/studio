'use client';

/**
 * /kyc/return — hosted-check landing (web).
 *
 * Didit appends `verificationSessionId` + `status`; we ignore both for
 * decisions and poll GET /api/kyc/status (server truth) until terminal.
 * Mobile apps pass their own `callback` (e.g. eatalyft://kyc/return) at
 * start time and poll the same endpoint after the deep link fires.
 */
import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth, useUser } from '@/firebase';
import { useTranslation } from '@/lib/i18n';
import LoadingSpinner from '@/components/loading-spinner';
import { MotionButton } from '@/components/ui/motion-button';
import { BadgeCheck, Clock, XCircle } from 'lucide-react';

type Terminal = 'VERIFIED' | 'REJECTED' | 'EXPIRED' | null;

function ReturnInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const { t } = useTranslation();
  const [terminal, setTerminal] = useState<Terminal>(null);
  const [tier, setTier] = useState(0);

  useEffect(() => {
    if (isUserLoading || !user) return;
    let tries = 0;
    let cancelled = false;
    const poll = async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const res = await fetch('/api/kyc/status', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        if (!res.ok) return;
        const j = await res.json();
        if (cancelled) return;
        if (['VERIFIED', 'REJECTED', 'EXPIRED'].includes(j.status)) {
          setTerminal(j.status);
          setTier(Number(j.tier ?? 0));
          return;
        }
      } catch {
        // keep polling
      }
      tries++;
      if (!cancelled && tries < 24) window.setTimeout(poll, 5000);
    };
    void params;
    poll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isUserLoading, user]);

  if (isUserLoading || !terminal) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-5 text-center">
        <LoadingSpinner />
        <h1 className="text-lg font-black">{t('kyc_return_wait')}</h1>
        <p className="max-w-sm text-sm text-muted-foreground">{t('kyc_return_poll')}</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-6 text-center">
        {terminal === 'VERIFIED' ? (
          <BadgeCheck size={48} className="mx-auto text-emerald-500" aria-hidden="true" />
        ) : terminal === 'REJECTED' ? (
          <XCircle size={48} className="mx-auto text-red-500" aria-hidden="true" />
        ) : (
          <Clock size={48} className="mx-auto text-muted-foreground" aria-hidden="true" />
        )}
        <h1 className="mt-3 text-xl font-black">
          {terminal === 'VERIFIED' ? t('kyc_verified_t') : terminal === 'REJECTED' ? t('kyc_rejected_t') : t('kyc_expired_t')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {terminal === 'VERIFIED'
            ? `${t('kyc_verified_s')} ${t('kyc_tier')}: ${tier}`
            : terminal === 'REJECTED' ? t('kyc_rejected_s') : t('kyc_expired_s')}
        </p>
        <div className="mt-5 grid gap-2">
          {terminal !== 'VERIFIED' && (
            <MotionButton variant="primary" className="w-full" onClick={() => router.push('/profile/verify')}>
              {t('kyc_retry')}
            </MotionButton>
          )}
          <MotionButton variant="outline" className="w-full" onClick={() => router.push('/user/dashboard')}>
            {t('kyc_dashboard')}
          </MotionButton>
        </div>
      </div>
    </div>
  );
}

export default function KycReturnPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <ReturnInner />
    </Suspense>
  );
}
