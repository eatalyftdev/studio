'use client';

import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';

/**
 * Shared trust note for signup flows (non-blocking).
 *
 * Rendered once per signup surface — RoleAuthShell includes it automatically
 * for type="signup", and the WhatsApp flow includes it in its profile step.
 * Keeps terms/privacy links and the security note identical everywhere
 * instead of drifting per role page.
 */
export function SignupTrustNote() {
  const { t } = useTranslation();
  return (
    <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
      <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
      <span>
        {t('signup_trust')}{' '}
        <Link href="/terms" className="font-semibold text-foreground underline underline-offset-2 hover:text-brand-red-text">
          { t('terms') }
        </Link>{' '}
        { t('and') }{' '}
        <Link href="/privacy" className="font-semibold text-foreground underline underline-offset-2 hover:text-brand-red-text">
          { t('privacy') }
        </Link>
        .
      </span>
    </p>
  );
}
