'use client';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircleIcon, CheckCircle2Icon } from 'lucide-react';
import { cn } from '@/lib/utils';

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
  const requirements = [
    { label: 'Minimum 8 characters', met: password.length >= 8 },
    { label: 'At least one uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'At least one lowercase letter', met: /[a-z]/.test(password) },
    { label: 'At least one number', met: /\d/.test(password) },
    ...(showConfirmMatch
      ? [{ label: 'Passwords match', met: Boolean(confirmPassword) && password === confirmPassword }]
      : []),
  ];
  const allMet = requirements.every((requirement) => requirement.met);

  return (
    <Alert
      variant={allMet ? 'default' : 'destructive'}
      className={cn(
        'mt-2 border bg-background/70 p-3 [&>svg]:left-3 [&>svg]:top-3',
        allMet ? 'border-teal-500/30 text-foreground' : 'border-destructive/30',
        className,
      )}
    >
      {allMet ? <CheckCircle2Icon className="size-4 text-teal-500" /> : <AlertCircleIcon className="size-4" />}
      <AlertTitle className="mb-1 text-xs font-semibold">
        {allMet ? 'Password meets all requirements' : 'Password requirements'}
      </AlertTitle>
      <AlertDescription>
        <ul className="list-inside list-disc space-y-0.5 text-xs">
          {requirements.map((requirement) => (
            <li key={requirement.label} className={cn(requirement.met && 'text-teal-500 dark:text-teal-400')}>
              {requirement.label}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

export default function AlertPassWordDemo() {
  return <PasswordRequirementsAlert password="Aa123456" />;
}
