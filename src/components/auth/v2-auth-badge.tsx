'use client';

/**
 * @fileOverview EataLyft — V2AuthBadge
 *
 * A compact status pill shown inside role dashboards when a valid v2 JWT
 * session is active. Displays the authenticated role, a truncated UID, and
 * the v2 wallet balance. Clicking it calls v2Logout to end the v2 session
 * (Firebase auth is unaffected).
 */

import { ShieldCheck, Wallet, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { UseAuthV2Result } from '@/hooks/use-auth-v2';

const ROLE_LABELS: Record<string, string> = {
  rider:          'RIDER',
  driver:         'PILOT',
  delivery_agent: 'COURIER',
  handyman:       'ARTISAN',
  admin:          'ADMIN',
};

interface V2AuthBadgeProps {
  authV2: UseAuthV2Result;
  className?: string;
}

export function V2AuthBadge({ authV2, className }: V2AuthBadgeProps) {
  const { isV2Auth, v2User, v2Role, v2Balance, v2Logout } = authV2;

  if (!isV2Auth || !v2User) return null;

  const label   = v2Role ? ROLE_LABELS[v2Role] ?? v2Role.toUpperCase() : 'V2';
  const balance = v2Balance.toLocaleString('fr-CM');

  return (
    <div
      className={cn(
        'flex items-center gap-2 px-3 py-1.5 rounded-full',
        'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400',
        'text-[10px] font-black uppercase tracking-widest',
        className,
      )}
    >
      <ShieldCheck className="size-3 shrink-0" />
      <span>{label} · v2</span>
      <span className="opacity-60">|</span>
      <Wallet className="size-3 shrink-0" />
      <span>₣{balance}</span>
      <button
        type="button"
        title="End v2 session"
        onClick={() => v2Logout(true)}
        className="ml-1 opacity-50 hover:opacity-100 transition-opacity"
      >
        <LogOut className="size-3" />
      </button>
    </div>
  );
}
