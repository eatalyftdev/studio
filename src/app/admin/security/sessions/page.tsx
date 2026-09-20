'use client';

/** /admin/security/sessions — Sessions & Devices (list + revoke-all-tokens). */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, ConfirmDialog, StatusBadge, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

interface SessionUser {
  id: string;
  email: string | null;
  displayName: string | null;
  disabled: boolean;
  lastSignIn: string | null;
  created: string | null;
  providers: string[];
}

export default function AdminSessionsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<SessionUser[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [target, setTarget] = React.useState<SessionUser | null>(null);
  const [working, setWorking] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ users: SessionUser[] }>('/api/admin/security/sessions?limit=100');
      setRows(j.users);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div>
      <AdminPageHeader
        title={T('adm_sessions_t', 'Sessions & Devices')}
        sub={T('adm_sessions_s', 'Latest Firebase users with sign-in metadata. Revoking signs the user out everywhere.')}
      />
      <AdminTable<SessionUser>
        columns={[
          { key: 'email', header: 'User', render: (r) => (
            <span><span className="block font-semibold">{r.displayName || r.email || r.id.slice(0, 8)}</span>
            <span className="block text-xs text-muted-foreground">{r.email} · {r.id.slice(0, 8)}…</span></span>
          ) },
          { key: 'lastSignIn', header: 'Last sign-in', render: (r) => (
            <span className="text-muted-foreground">{r.lastSignIn ? new Date(r.lastSignIn).toLocaleString() : '—'}</span>
          ) },
          { key: 'providers', header: 'Providers', render: (r) => (
            <span className="text-muted-foreground">{r.providers.join(', ') || '—'}</span>
          ) },
          { key: 'disabled', header: 'Status', render: (r) => (
            <StatusBadge status={r.disabled ? 'disabled' : 'active'} />
          ) },
          { key: '__actions', header: '', render: (r) => (
            <MotionButton variant="outline" size="sm" onClick={() => setTarget(r)}>
              {T('admin_revoke', 'Revoke sessions')}
            </MotionButton>
          ) },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['email', 'displayName', 'id']}
        emptyHint={T('adm_sessions_empty', 'No users returned. Check Firebase Admin configuration.')}
      />
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(v) => { if (!v) setTarget(null); }}
        title={T('admin_revoke_title', 'Revoke all sessions?')}
        body={T('admin_revoke_body', 'This signs out {{email}} on every device immediately.', { email: target?.email ?? target?.id ?? '' })}
        confirmLabel={T('admin_revoke_all', 'Revoke everywhere')}
        loading={working}
        onConfirm={async () => {
          if (!target) return;
          setWorking(true);
          try {
            await call('/api/admin/security/sessions', { method: 'POST', body: JSON.stringify({ uid: target.id }) });
            setTarget(null);
            await load();
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          } finally {
            setWorking(false);
          }
        }}
      />
    </div>
  );
}
