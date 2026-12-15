'use client';

/** /admin/content/hero-media — hero showcase media backed by Firestore settings/hero_media. */
import * as React from 'react';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { AdminPageHeader, useAdminText } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';

interface HeroScreen {
  url: string;
  label?: string;
}

const SCREEN_SLOTS = ['Wallet', 'FX Convert', 'Bill Payments', 'Gift Cards'] as const;

export default function HeroMediaPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const T = useAdminText();
  const [heroAppImage, setHeroAppImage] = React.useState('');
  const [screens, setScreens] = React.useState<HeroScreen[]>(SCREEN_SLOTS.map(() => ({ url: '' })));
  const [loading, setLoading] = React.useState(true);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    call<{ heroAppImage?: string; screens?: HeroScreen[] }>('/api/admin/hero-media')
      .then((j) => {
        setHeroAppImage(typeof j.heroAppImage === 'string' ? j.heroAppImage : '');
        if (Array.isArray(j.screens)) {
          setScreens(
            SCREEN_SLOTS.map((_, i) => ({
              url: typeof j.screens?.[i]?.url === 'string' ? (j.screens[i].url as string) : '',
              label: typeof j.screens?.[i]?.label === 'string' ? (j.screens[i].label as string) : undefined,
            })),
          );
        }
      })
      .catch((e) => setNotice(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [call]);

  const save = async () => {
    setSaving(true);
    setNotice(null);
    try {
      await call('/api/admin/hero-media', {
        method: 'POST',
        body: JSON.stringify({ heroAppImage: heroAppImage.trim(), screens }),
      });
      setNotice('Hero media saved (audit-logged).');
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
        title={T('adm_hero_media_t', 'Hero Media')}
        sub={T('adm_hero_media_s', 'Four showcase screens for the marketing hero, stored in settings/hero_media. Leave a URL empty to keep the built-in screen mockup.')}
        actions={
          <MotionButton variant="primary" loading={saving} onClick={save}>
            {T('admin_publish_content', 'Publish content')}
          </MotionButton>
        }
      />
      {notice && <p className="mb-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}

      <label className="mb-6 grid max-w-xl gap-2">
        <span className="text-sm font-bold text-foreground">Hero app image URL</span>
        <input
          value={heroAppImage}
          onChange={(e) => setHeroAppImage(e.target.value)}
          placeholder="https://… or /images/hero/…"
          className="w-full rounded-2xl border border-border bg-background p-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        />
      </label>

      <div className="grid gap-4 lg:grid-cols-2">
        {SCREEN_SLOTS.map((label, i) => (
          <div key={label} className="grid gap-3 rounded-2xl border border-border bg-background p-4">
            <span className="text-sm font-bold text-foreground">Screen {i + 1} — {label}</span>
            <input
              value={screens[i]?.url ?? ''}
              onChange={(e) =>
                setScreens((prev) => prev.map((s, idx) => (idx === i ? { ...s, url: e.target.value } : s)))
              }
              placeholder="https://… or /images/hero/…"
              className="w-full rounded-xl border border-border bg-background p-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
            <input
              value={screens[i]?.label ?? ''}
              onChange={(e) =>
                setScreens((prev) => prev.map((s, idx) => (idx === i ? { ...s, label: e.target.value } : s)))
              }
              placeholder={`Caption (defaults to "${label}")`}
              className="w-full rounded-xl border border-border bg-background p-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
