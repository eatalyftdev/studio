'use client';

/**
 * Step 3 — profile stepper (Phase 4). Short by design: name, email
 * (verified later), DOB, city, secret (password or app PIN), terms,
 * optional referral. Inline validation, progress indicator.
 */
import * as React from 'react';
import { useTranslation } from '@/lib/i18n';
import { MotionButton } from '@/components/ui/motion-button';

export interface ProfilePayload {
  fullName: string;
  email: string;
  dob: string;
  country: string;
  city: string;
  secret: string;
  referralCode: string;
}

const inputCls =
  'h-12 w-full rounded-2xl border border-border bg-background px-4 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';

export function ProfileStep({ country, onDone }: { country: string; onDone: (payload: ProfilePayload) => void }) {
  const { t } = useTranslation();
  const [form, setForm] = React.useState<ProfilePayload>({
    fullName: '',
    email: '',
    dob: '',
    country,
    city: '',
    secret: '',
    referralCode: '',
  });
  const [terms, setTerms] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const set = (k: keyof ProfilePayload, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const filled = [form.fullName.trim(), form.city.trim()].filter(Boolean).length + (terms ? 1 : 0);

  const submit = () => {
    if (form.fullName.trim().length < 2) return setError(t('otp_name_required'));
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email)) return setError(t('otp_email_invalid'));
    if (!form.city.trim()) return setError(t('otp_city_required'));
    if (form.secret && form.secret.length < 6) return setError(t('otp_secret_short'));
    if (!terms) return setError(t('otp_terms_required'));
    setError(null);
    onDone({ ...form, fullName: form.fullName.trim(), city: form.city.trim(), country });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= filled ? 'bg-brand' : 'bg-muted'}`} />
        ))}
      </div>
      <label className="grid gap-1 text-sm">
        <span className="text-xs font-bold uppercase text-muted-foreground">{t('otp_fullname')}</span>
        <input value={form.fullName} onChange={(e) => set('fullName', e.target.value)} autoComplete="name" className={inputCls} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-sm">
          <span className="text-xs font-bold uppercase text-muted-foreground">{t('otp_email_opt')}</span>
          <input value={form.email} onChange={(e) => set('email', e.target.value)} inputMode="email" autoComplete="email" className={inputCls} />
        </label>
        <label className="grid gap-1 text-sm">
          <span className="text-xs font-bold uppercase text-muted-foreground">{t('otp_dob_opt')}</span>
          <input type="date" value={form.dob} onChange={(e) => set('dob', e.target.value)} className={inputCls} />
        </label>
      </div>
      <label className="grid gap-1 text-sm">
        <span className="text-xs font-bold uppercase text-muted-foreground">{t('otp_city')}</span>
        <input value={form.city} onChange={(e) => set('city', e.target.value)} autoComplete="address-level2" className={inputCls} />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-xs font-bold uppercase text-muted-foreground">{t('otp_secret_opt')}</span>
        <input type="password" value={form.secret} onChange={(e) => set('secret', e.target.value)} autoComplete="new-password" placeholder="••••••" className={inputCls} />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-xs font-bold uppercase text-muted-foreground">{t('otp_referral_opt')}</span>
        <input value={form.referralCode} onChange={(e) => set('referralCode', e.target.value)} className={inputCls} />
      </label>
      <label className="flex min-h-[44px] cursor-pointer items-start gap-2 text-sm">
        <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-1 size-4" />
        <span>{t('otp_terms')}</span>
      </label>
      {error && <p role="alert" className="text-sm font-semibold text-error">{error}</p>}
      <MotionButton variant="primary" arrow onClick={submit} className="h-12 w-full text-base">
        {t('otp_create_account')}
      </MotionButton>
    </div>
  );
}

export default ProfileStep;
