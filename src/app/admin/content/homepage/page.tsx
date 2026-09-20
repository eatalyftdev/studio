'use client';

/** /admin/content/homepage — hero, marquee, testimonials, FAQ teasers (JSON blocks). */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

const BLOCKS = ['hero', 'marquee', 'testimonials', 'faq'] as const;

export default function HomepageCmsPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [texts, setTexts] = React.useState<Record<string, string>>({ hero: '{}', marquee: '{}', testimonials: '{}', faq: '{}' });
  const [loading, setLoading] = React.useState(true);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    call<{ content: Record<string, unknown> }>('/api/admin/content/homepage')
      .then((j) => {
        const next: Record<string, string> = {};
        for (const b of BLOCKS) next[b] = JSON.stringify(j.content?.[b] ?? {}, null, 2);
        setTexts(next);
      })
      .catch((e) => setNotice(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [call]);

  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const body: Record<string, unknown> = {};
      for (const b of BLOCKS) body[b] = JSON.parse(texts[b]);
      await call('/api/admin/content/homepage', { method: 'POST', body: JSON.stringify(body) });
      setNotice('Homepage content saved (audit-logged).');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Loading">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="mt-4 h-64 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  return (
    <div>
      <AdminPageHeader
        title={T('adm_homepage_t', 'Homepage CMS')}
        sub={T('adm_homepage_s', 'Four JSON blocks consumed by the marketing sections. Invalid JSON blocks the save with an error.')}
        actions={
          <MotionButton variant="primary" loading={saving} onClick={save}>
            {T('admin_publish_content', 'Publish content')}
          </MotionButton>
        }
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {BLOCKS.map((b) => (
          <label key={b} className="grid gap-2">
            <span className="text-sm font-bold capitalize text-foreground">{b}</span>
            <textarea
              value={texts[b]}
              onChange={(e) => setTexts({ ...texts, [b]: e.target.value })}
              rows={10}
              spellCheck={false}
              className="w-full rounded-2xl border border-border bg-background p-3 font-mono text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
