'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { sendPasswordResetEmail } from 'firebase/auth';
import { Mail, ArrowLeft, MailCheck } from 'lucide-react';
import Link from 'next/link';

import { firebaseAuth } from '@/lib/firebase/client';
import { getLoginForRole } from '@/lib/route-policy';
import { authApiError } from '@/lib/auth/auth-errors';
import { authValidation } from '@/lib/auth/signup-schemas';
import { useTranslation } from '@/lib/i18n';
import { RoleAuthShell, AuthInput, AuthButton } from '@/components/auth/RoleAuthShell';

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const { language } = useTranslation();
  const fr = language === 'fr';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');

  const role = searchParams.get('role') ?? 'customer';
  const loginPath = getLoginForRole(role);

  const copy = fr
    ? {
        email: 'Adresse e-mail du compte',
        placeholder: 'nom@exemple.com',
        submit: 'Envoyer le lien',
        sending: 'Envoi en cours…',
        back: 'Retour à la connexion',
        sentTitle: 'Vérifiez votre boîte de réception',
        sentBody: 'Si un compte existe pour cette adresse, vous recevrez un lien de réinitialisation dans quelques instants.',
        another: 'Essayer une autre adresse',
      }
    : {
        email: 'Account email',
        placeholder: 'name@example.com',
        submit: 'Send reset link',
        sending: 'Sending…',
        back: 'Back to sign in',
        sentTitle: 'Check your inbox',
        sentBody: 'If an account exists for this address, a reset link will arrive in a few moments.',
        another: 'Try another email',
      };

  const schema = useMemo(() => z.object({ email: z.string().email(authValidation(fr).email) }), [fr]);
  const { register, handleSubmit, reset, clearErrors, formState: { errors } } = useForm<{ email: string }>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  useEffect(() => {
    clearErrors();
    setError('');
  }, [fr, clearErrors]);

  const onSubmit = async ({ email }: { email: string }) => {
    setLoading(true);
    setError('');
    try {
      await sendPasswordResetEmail(firebaseAuth, email.trim().toLowerCase());
      setSentTo(email.trim());
    } catch (err) {
      setError(authApiError((err as Error).message, fr));
    } finally {
      setLoading(false);
    }
  };

  return (
    <RoleAuthShell role={role} type="forgot">
      {sentTo ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-secondary text-primary">
            <MailCheck className="size-7" aria-hidden="true" />
          </span>
          <h3 className="mt-4 text-lg font-semibold text-foreground">{copy.sentTitle}</h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {copy.sentBody} <span className="font-medium text-foreground">{sentTo}</span>
          </p>
          <AuthButton
            type="button"
            className="mt-6"
            onClick={() => {
              setSentTo('');
              reset({ email: '' });
            }}
          >
            {copy.another}
          </AuthButton>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="forgot-email" className="text-sm font-medium text-foreground">
              {copy.email}
            </label>
            <AuthInput
              id="forgot-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              icon={Mail}
              placeholder={copy.placeholder}
              error={errors.email?.message}
              disabled={loading}
              {...register('email')}
            />
          </div>

          {error && (
            <div role="alert" aria-live="polite" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}

          <AuthButton type="submit" loading={loading} className="w-full">
            {loading ? copy.sending : copy.submit}
          </AuthButton>

          <Link
            href={loginPath}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {copy.back}
          </Link>
        </form>
      )}
    </RoleAuthShell>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
