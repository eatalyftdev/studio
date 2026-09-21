'use client';

/** Shared audit-trail table (split out of the page file — Next.js page
 *  modules may only default-export the page). Used by audit-logs + login-attempts. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, AdminTable, useAdminText } from '@/components/admin/admin-ui';
import { Input } from '@/components/ui/input';

interface Entry {
  id: string;
  action: string | null;
  actor: string | null;
  target: string | null;
  targetType: string | null;
  details: unknown;
  createdAt: string | null;
}

export function AuditLogsView({ actionFilter = '', title, sub }: { actionFilter?: string; title?: string; sub?: string }) {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [rows, setRows] = React.useState<Entry[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [action, setAction] = React.useState(actionFilter);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = action.trim() ? `?action=${encodeURIComponent(action.trim())}` : '';
      const j = await call<{ items: Entry[] }>(`/api/admin/security/audit-logs${q}`);
      setRows(j.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call, action]);

  React.useEffect(() => {
    const t = window.setTimeout(() => load().catch(() => {}), 300);
    return () => window.clearTimeout(t);
  }, [load]);

  return (
    <div>
      <AdminPageHeader
        title={title ?? T('adm_audit_t', 'Audit Logs')}
        sub={
          sub ?? T('adm_audit_s', 'Every privileged mutation across registry, FX, content and system pages lands here.')
        }
        actions={
          <Input
            value={action}
            onChange={(e) => setAction(e.target.value)}
            placeholder={T('admin_filter_action', 'Filter by action…')}
            aria-label={T('admin_filter_action', 'Filter by action…')}
            className="h-11 w-56 rounded-xl"
          />
        }
      />
      <AdminTable<Entry>
        columns={[
          { key: 'createdAt', header: 'When', render: (r) => (
            <span className="text-muted-foreground">{r.createdAt ? new Date(r.createdAt).toLocaleString() : '—'}</span>
          ) },
          { key: 'action', header: 'Action', render: (r) => <span className="font-mono text-xs font-semibold">{r.action ?? '—'}</span> },
          { key: 'actor', header: 'Actor', render: (r) => <span className="font-mono text-xs">{r.actor?.slice(0, 8) ?? '—'}</span> },
          { key: 'target', header: 'Target', render: (r) => (
            <span className="text-xs text-muted-foreground">{r.targetType ?? ''} {r.target?.slice(0, 12) ?? ''}</span>
          ) },
          { key: 'details', header: 'Details', render: (r) => (
            <span className="block max-w-xs truncate text-xs text-muted-foreground">{JSON.stringify(r.details)}</span>
          ) },
        ]}
        rows={rows}
        loading={loading}
        error={error}
        onRetry={load}
        searchKeys={['action', 'actor', 'target']}
        emptyHint={T('adm_audit_empty', 'No entries yet. Mutations from the new admin APIs write here automatically.')}
      />
    </div>
  );
}
