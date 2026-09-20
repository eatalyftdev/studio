'use client';

/** /admin/system/maintenance — maintenance-mode flag (audit-logged). */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, StatusBadge, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';

export default function MaintenancePage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [enabled, setEnabled] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const j = await call<{ enabled: boolean; message: string | null }>('/api/admin/system/maintenance');
      setEnabled(j.enabled);
      setMessage(j.message ?? '');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  return (
    <div>
      <AdminPageHeader title={T('adm_maintenance_t', 'Maintenance Mode')} sub={T('adm_maintenance_s', 'Single flag read by settings consumers. Toggling is audit-logged.')} />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-muted" aria-busy="true" aria-label="Loading" />
      ) : (
        <div className="grid max-w-xl gap-3 rounded-2xl border border-border p-5">
          <p className="flex items-center gap-2 text-sm font-semibold">
            Status: <StatusBadge status={enabled ? 'maintenance on' : 'live'} />
          </p>
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">{T('adm_f_message', 'Banner message')}</span>
            <Input value={message} onChange={(e) => setMessage(e.target.value)} placeholder={T('adm_f_message', 'Banner message')} aria-label={T('adm_f_message', 'Banner message')} className="h-11 rounded-xl" maxLength={500} />
          </label>
          <div className="flex gap-2">
            <MotionButton variant={enabled ? 'outline' : 'destructive'} loading={saving} onClick={async () => {
              setSaving(true);
              try {
                const j = await call<{ enabled: boolean }>('/api/admin/system/maintenance', {
                  method: 'POST',
                  body: JSON.stringify({ enabled: !enabled, message: message || undefined }),
                });
                setEnabled(j.enabled);
                setNotice(j.enabled ? 'Maintenance ON.' : 'Site is live.');
              } catch (e) {
                setNotice(e instanceof Error ? e.message : String(e));
              } finally {
                setSaving(false);
              }
            }}>
              {enabled ? T('admin_go_live', 'Take site live') : T('admin_enable_maintenance', 'Enable maintenance')}
            </MotionButton>
          </div>
        </div>
      )}
    </div>
  );
}
