'use client';

/**
 * /admin/security/login-attempts — auth-flavored view of the audit trail.
 * Writers: any auth flow logging `auth:*` / `sessions:*` actions (contract
 * documented here; entries appear as flows adopt it).
 */
import AuditLogsPage from '@/app/admin/security/audit-logs/page';
import { useAdminText } from '@/components/admin/admin-ui';

export default function LoginAttemptsPage() {
  const T = useAdminText();
  return (
    <AuditLogsPage
      title={T('adm_logins_t', 'Login Attempts')}
      sub={T('adm_logins_s', 'Auth-flavored audit view. Filter by action (e.g. sessions, auth) — entries appear as auth flows adopt the trail.')}
    />
  );
}
