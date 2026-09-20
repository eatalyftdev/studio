'use client';

/**
 * KycGateCta — feature-gate banner (Phase 4).
 *
 * Fetches the signed-in user's tier and renders nothing when
 * tier >= requiredTier, otherwise a CTA into /profile/verify.
 * Server APIs still enforce — this is convenience, not security.
 */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '@/firebase';
import { useTranslation } from '@/lib/i18n';

export function KycGateCta({ requiredTier = 1 }: { requiredTier?: number }) {
  const auth = useAuth();
  const { t } = useTranslation();
  const [tier, setTier] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = await auth.currentUser?.getIdToken().catch(() => null);
        if (!token) {
          if (!cancelled) setTier(0);
          return;
        }
        const res = await fetch('/api/kyc/status', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
        if (!res.ok) return;
        const j = await res.json();
        if (!cancelled) setTier(Number(j.tier ?? 0));
      } catch {
        // silent — gate lives server-side
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auth]);

  if (tier === null || tier >= requiredTier) return null;

  return (
    <Link
      href="/profile/verify"
      className="flex items-center gap-2.5 rounded-2xl border border-brand/25 bg-brand-soft px-4 py-3 text-sm transition-colors hover:bg-brand-soft-strong"
    >
      <ShieldCheck size={18} className="shrink-0 text-brand" aria-hidden="true" />
      <span>
        <span className="block font-bold text-foreground">{t('kyc_gate_t')}</span>
        <span className="block text-xs text-muted-foreground">{t('kyc_gate_s', { tier: requiredTier })} </span>
        <span className="text-xs font-bold text-brand">{t('kyc_gate_cta')} →</span>
      </span>
    </Link>
  );
}

export default KycGateCta;
