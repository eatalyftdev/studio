'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { ACTIVE_SERVICES } from '@/lib/services-config';
import { ImageIcon, Save, Smartphone, Sparkles } from 'lucide-react';

export default function ServiceMediaSettingsPage() {
  const { toast } = useToast();
  const [media, setMedia] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/public/service-media', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => setMedia(d?.media ?? {}))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/public/service-media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ media }),
      });
      if (!res.ok) throw new Error('Could not save media settings.');
      toast({
        variant: 'success' as any,
        title: 'Service Media Updated',
        description: 'All service images and Hero app preview settings are now live.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err instanceof Error ? err.message : 'Unable to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-muted-foreground">Loading service media settings...</div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-primary">
          <Sparkles className="size-3.5" /> Visual Merchandising
        </span>
        <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
          Service Card Images & Hero App Screenshot
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure external or uploaded image links for every public service card and swap the homepage Hero mobile app screenshot anytime.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5 space-y-3">
          <div className="flex items-center gap-2 font-extrabold text-foreground">
            <Smartphone className="size-4 text-primary" /> Homepage Hero App Screenshot URL
          </div>
          <p className="text-xs text-muted-foreground">
            Paste the direct PNG/WebP URL of your real mobile app build to replace the interactive demo preview on the homepage Hero. Leave empty to keep the live demo preview.
          </p>
          <Input
            value={media.heroAppImage ?? ''}
            onChange={(e) => setMedia((prev) => ({ ...prev, heroAppImage: e.target.value }))}
            placeholder="https://.../eatalyft-app-preview.png"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {ACTIVE_SERVICES.map((svc) => (
            <div key={svc.slug} className="rounded-2xl border border-border bg-card p-4 space-y-2">
              <label className="flex items-center gap-2 text-sm font-extrabold text-foreground">
                <ImageIcon className="size-4 text-primary" />
                {svc.name} ({svc.slug})
              </label>
              <Input
                value={media[svc.slug] ?? ''}
                onChange={(e) => setMedia((prev) => ({ ...prev, [svc.slug]: e.target.value }))}
                placeholder={`Image URL for ${svc.name}`}
              />
            </div>
          ))}
        </div>

        <Button type="submit" disabled={saving} className="h-11 rounded-xl px-6 font-extrabold">
          <Save className="mr-2 size-4" />
          {saving ? 'Saving...' : 'Save Visual Settings'}
        </Button>
      </form>
    </div>
  );
}