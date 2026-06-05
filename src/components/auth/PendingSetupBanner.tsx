'use client';

import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { isStaffRole, type UserRole } from '@/services/auth.service';

interface Props {
  role: UserRole;
  status: string;
}

/**
 * Shown to staff accounts (admin, accountant, dispatch, etc.) whose
 * status is still 'pending'. External/partner roles are blocked at login;
 * staff are allowed in but flagged here until a superadmin activates them.
 */
export function PendingSetupBanner({ role, status }: Props) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;
  if (status === 'active') return null;
  if (!isStaffRole(role)) return null;

  return (
    <div className="w-full bg-amber-500/10 border-b border-amber-500/20 px-4 py-3 flex items-center gap-3">
      <AlertTriangle className="size-4 text-amber-500 shrink-0" />
      <p className="text-xs font-bold text-amber-700 dark:text-amber-400 flex-1">
        Your account setup is incomplete. Some features may be restricted until a superadmin activates your account.
      </p>
      <button
        onClick={() => setDismissed(true)}
        className="text-amber-500 hover:text-amber-700 transition-colors shrink-0"
        aria-label="Dismiss"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
