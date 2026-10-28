'use client';

/**
 * Identity Verification — hosted flow (Didit under the hood, never named).
 * Shows live status from GET /api/kyc/status; Start/Retry opens the secure
 * hosted check (POST /api/kyc/start|retry → redirect). No camera or document
 * capture lives here — the provider hosts it all.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, useUser } from '@/firebase';
import { useTranslation } from '@/lib/i18n';
import LoadingSpinner from '@/components/loading-spinner';
import { MotionButton } from '@/components/ui/motion-button';
import { useToast } from '@/hooks/use-toast';
import { BadgeCheck, ChevronLeft, Clock, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

interface KycState {
  status: 'NOT_STARTED' | 'PENDING' | 'IN_REVIEW' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
  tier: number;
  verifiedAt: string | null;
  rejectedReasonCode: string | null;
}

export default function KycVerifyPage() {
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const { t } = useTranslation();
  const { toast } = useToast();
  const [state, setState] = useState<KycState | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/kyc/status', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      if (res.ok) setState(await res.json());
    } catch {
      // offline — keep last state
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    if (!isUserLoading && user) load().catch(() => setLoading(false));
    if (!isUserLoading && !user) router.replace('/login');
  }, [isUserLoading, user, load, router]);

  // Keep a ref so DiditSdk callbacks can reach current state without stale closures.
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; }, [load]);

  const launch = async (retry: boolean) => {
    if (!auth.currentUser) return;
    setWorking(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(retry ? '/api/kyc/retry' : '/api/kyc/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ tier: 1 }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message || j.error || 'Request failed');
      if (j.alreadyVerified) {
        await load();
        return;
      }
      if (!j.url) throw new Error('No verification URL returned');
      // Open Didit hosted check via SDK (browser-only — dynamic import avoids SSR issues).
      const { DiditSdk } = await import('@didit-protocol/sdk-web');
      DiditSdk.shared.startVerification({ url: j.url as string });
    } catch (e) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  if (isUserLoading || loading || !user) return <LoadingSpinner />;

  const status = state?.status ?? 'NOT_STARTED';

  const tiers = [
    {
      level: 1,
      name: 'Basic',
      detail: 'Phone OTP verified',
      cap: '100,000 XAF daily cap',
      state: 'active' as const,
    },
    {
      level: 2,
      name: 'Standard',
      detail: 'National ID (CNI) & facial match',
      cap: '1,000,000 XAF daily cap',
      state: (status === 'VERIFIED' ? 'active' : status === 'PENDING' || status === 'IN_REVIEW' ? 'pending' : 'required') as 'active' | 'pending' | 'required',
    },
    {
      level: 3,
      name: 'Merchant',
      detail: 'Utility bill (Eneo/CDE) + Tax ID (NIU)',
      cap: 'Unlimited daily cap',
      state: 'available' as const,
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-border/30 bg-background/95 px-4 py-3 backdrop-blur">
        <button onClick={() => router.back()} aria-label="Back" className="rounded-lg p-1.5 hover:bg-secondary">
          <ChevronLeft size={20} />
        </button>
        <h1 className="text-lg font-black">{t('kyc_title')}</h1>
      </header>

      <main className="mx-auto max-w-lg space-y-5 px-5 py-6">
        <section aria-label="Verification tiers" className="grid grid-cols-3 gap-2">
          {tiers.map((tier) => (
            <div
              key={tier.level}
              className={cn(
                'rounded-2xl border p-3 text-center transition-colors',
                tier.state === 'active' && 'border-emerald-500/40 bg-emerald-500/5',
                tier.state === 'pending' && 'border-blue-500/40 bg-blue-500/5',
                tier.state === 'required' && 'border-border bg-card',
                tier.state === 'available' && 'border-brand/40 bg-brand/5',
              )}
            >
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Tier {tier.level}</p>
              <p className="mt-1 truncate text-xs font-bold text-foreground">{tier.name}</p>
              <p className="mt-0.5 line-clamp-2 min-h-7 text-[10px] leading-tight text-muted-foreground">{tier.detail}</p>
              <p className="mt-1 text-[10px] font-bold tabular-nums text-muted-foreground">{tier.cap}</p>
              <p
                className={cn(
                  'mt-2 inline-block rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-widest',
                  tier.state === 'active' && 'bg-emerald-500/15 text-emerald-500',
                  tier.state === 'pending' && 'bg-blue-500/15 text-blue-500',
                  tier.state === 'required' && 'bg-secondary text-muted-foreground',
                  tier.state === 'available' && 'bg-brand/15 text-brand',
                )}
              >
                {tier.state === 'active' ? 'Active' : tier.state === 'pending' ? 'Pending' : tier.state === 'required' ? 'Required' : 'Available'}
              </p>
            </div>
          ))}
        </section>

        {status === 'VERIFIED' ? (
          <div className="rounded-3xl border border-emerald-500/20 bg-emerald-500/5 p-6 text-center">
            <BadgeCheck size={44} className="mx-auto text-emerald-500" aria-hidden="true" />
            <h2 className="mt-3 text-xl font-black">{t('kyc_verified_t')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('kyc_verified_s')}</p>
            <p className="mt-3 text-xs font-bold text-muted-foreground">
              {t('kyc_tier')}: {state?.tier} {state?.verifiedAt && `· ${t('kyc_verified_on')} ${new Date(state.verifiedAt).toLocaleDateString()}`}
            </p>
            <MotionButton variant="outline" className="mt-5 w-full" onClick={() => router.push('/profile')}>
              {t('kyc_back_profile')}
            </MotionButton>
          </div>
        ) : status === 'PENDING' ? (
          <div className="rounded-3xl border border-blue-500/20 bg-blue-500/5 p-6 text-center">
            <Clock size={44} className="mx-auto animate-pulse text-blue-500" aria-hidden="true" />
            <h2 className="mt-3 text-xl font-black">{t('kyc_pending_t')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('kyc_pending_s')}</p>
            <div className="mt-5 grid gap-2">
              <MotionButton variant="primary" loading={working} onClick={() => launch(false)} className="w-full">
                {t('kyc_continue')}
              </MotionButton>
              <MotionButton variant="ghost" onClick={load} className="w-full">
                <RefreshCw size={16} aria-hidden="true" /> {t('kyc_refresh')}
              </MotionButton>
            </div>
          </div>
        ) : status === 'IN_REVIEW' ? (
          <div className="rounded-3xl border border-amber-500/20 bg-amber-500/5 p-6 text-center">
            <Clock size={44} className="mx-auto animate-pulse text-amber-500" aria-hidden="true" />
            <h2 className="mt-3 text-xl font-black">{t('kyc_review_t')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('kyc_review_s')}</p>
            <MotionButton variant="outline" className="mt-5 w-full" onClick={() => router.push('/profile')}>
              {t('kyc_back_profile')}
            </MotionButton>
          </div>
        ) : (
          <div className={cn('rounded-3xl border p-6 text-center', status === 'REJECTED' ? 'border-red-500/20 bg-red-500/5' : 'border-border bg-card')}>
            {status === 'REJECTED' ? (
              <XCircle size={44} className="mx-auto text-red-500" aria-hidden="true" />
            ) : status === 'EXPIRED' ? (
              <Clock size={44} className="mx-auto text-muted-foreground" aria-hidden="true" />
            ) : (
              <ShieldCheck size={44} className="mx-auto text-brand" aria-hidden="true" />
            )}
            <h2 className="mt-3 text-xl font-black">
              {status === 'REJECTED' ? t('kyc_rejected_t') : status === 'EXPIRED' ? t('kyc_expired_t') : t('kyc_title')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {status === 'REJECTED' ? t('kyc_rejected_s') : status === 'EXPIRED' ? t('kyc_expired_s') : t('kyc_sub')}
            </p>
            <MotionButton variant="primary" loading={working} onClick={() => launch(status === 'REJECTED' || status === 'EXPIRED')} className="mt-5 w-full" arrow>
              {status === 'NOT_STARTED' ? t('kyc_start') : t('kyc_retry')}
            </MotionButton>
          </div>
        )}
      </main>
    </div>
  );
}
