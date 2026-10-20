'use client';

import { Check, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/lib/i18n';

export interface PasswordRequirementsAlertProps {
  password: string;
  confirmPassword?: string;
  showConfirmMatch?: boolean;
  className?: string;
}

export function PasswordRequirementsAlert({
  password,
  confirmPassword,
  showConfirmMatch = false,
  className,
}: PasswordRequirementsAlertProps) {
  const { language } = useTranslation();
  const isFr = language === 'fr';

  const requirements = [
    { label: isFr ? '8 caractères minimum' : 'At least 8 characters', met: password.length >= 8 },
    { label: isFr ? 'Une lettre majuscule' : 'One uppercase letter', met: /[A-Z]/.test(password) },
    { label: isFr ? 'Une lettre minuscule' : 'One lowercase letter', met: /[a-z]/.test(password) },
    { label: isFr ? 'Un chiffre' : 'One number', met: /\d/.test(password) },
    ...(showConfirmMatch
      ? [{ label: isFr ? 'Les mots de passe correspondent' : 'Passwords match', met: Boolean(confirmPassword) && password === confirmPassword }]
      : []),
  ];
  const allMet = requirements.every((requirement) => requirement.met);

  return (
    <div className={cn('mt-2', className)} aria-live="polite">
      <p className="text-[11px] font-medium text-muted-foreground">
        {allMet
          ? (isFr ? 'Mot de passe valide' : 'Password meets the requirements')
          : (isFr ? 'Votre mot de passe doit contenir :' : 'Your password needs:')}
      </p>
      <ul className="mt-1.5 grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {requirements.map((requirement) => (
          <li
            key={requirement.label}
            className={cn(
              'flex items-center gap-1.5 text-[11px]',
              requirement.met ? 'text-success' : 'text-muted-foreground',
            )}
          >
            {requirement.met ? (
              <Check className="size-3 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="size-2.5 shrink-0" aria-hidden="true" />
            )}
            {requirement.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AlertPassWordDemo() {
  return <PasswordRequirementsAlert password="Aa123456" />;
}
