'use client';

/**
 * User settings — every control is wired to a real backend. No mocks:
 * language (i18n store), theme (next-themes), push/SMS (notifications
 * preferences API), transaction PIN (wallet PIN API, server-hashed),
 * device sessions (auth sessions API, idempotent revoke). No WebAuthn,
 * biometric, or Prisma surface exists in this stack, so no such toggles.
 */
import { useCallback, useEffect, useState } from 'react';
import { useUser } from '@/firebase';
import { useTranslation } from '@/lib/i18n';
import { useTheme } from 'next-themes';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import BottomNav from '@/components/bottom-nav';
import { IconBell, IconLock, IconPin, IconSettings } from '@/components/icons/superapp-icons';

interface DeviceSession {
  sessionId: string;
  deviceLabel?: string;
  userAgent?: string;
  ipAddress?: string;
  createdAt?: string;
  lastSeenAt?: string;
  isCurrent?: boolean;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Row({ icon, title, sub, control }: { icon: React.ReactNode; title: string; sub: string; control: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-sm">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground" aria-hidden>
          {icon}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-foreground">{title}</p>
          <p className="truncate text-xs text-muted-foreground">{sub}</p>
        </div>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

export default function SettingsPage() {
  const { user, isUserLoading } = useUser();
  const { t, language, setLanguage } = useTranslation();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  const [push, setPush] = useState(true);
  const [sms, setSms] = useState(true);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [sessions, setSessions] = useState<DeviceSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);

  const loadPrefs = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications/preferences', { cache: 'no-store' });
      if (!res.ok) return;
      const j = await res.json();
      const channels = (j?.prefs?.channels ?? {}) as Record<string, boolean>;
      if (typeof channels.push === 'boolean') setPush(channels.push);
      if (typeof channels.sms === 'boolean') setSms(channels.sms);
      if (j?.prefs?.locale === 'fr' || j?.prefs?.locale === 'en') setLanguage(j.prefs.locale);
    } catch {
      // offline — keep defaults
    } finally {
      setPrefsLoaded(true);
    }
  }, [setLanguage]);

  const loadSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/sessions', { cache: 'no-store' });
      if (!res.ok) return;
      const j = await res.json();
      setSessions(Array.isArray(j?.sessions) ? j.sessions : []);
    } catch {
      // offline — keep empty
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadPrefs();
      loadSessions();
    }
  }, [user, loadPrefs, loadSessions]);

  const saveChannels = async (next: { push?: boolean; sms?: boolean }) => {
    const prev = { push, sms };
    if (next.push !== undefined) setPush(next.push);
    if (next.sms !== undefined) setSms(next.sms);
    try {
      const res = await fetch('/api/notifications/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channels: { push: next.push ?? push, sms: next.sms ?? sms } }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setPush(prev.push);
      setSms(prev.sms);
      toast({ title: 'Error', description: 'Could not save preference.', variant: 'destructive' });
    }
  };

  const changeLocale = async (locale: 'en' | 'fr') => {
    setLanguage(locale);
    try {
      await fetch('/api/notifications/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale }),
      });
    } catch {
      // language already applied locally; server sync is best-effort
    }
  };

  const savePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pin)) {
      toast({ title: 'Invalid PIN', description: 'Use 4 to 6 digits.', variant: 'destructive' });
      return;
    }
    setPinBusy(true);
    try {
      const res = await fetch('/api/wallet/pin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j?.error || 'Request failed');
      toast({ title: 'Transaction PIN saved' });
      setPinOpen(false);
      setPin('');
    } catch (err) {
      toast({ title: 'Error', description: err instanceof Error ? err.message : String(err), variant: 'destructive' });
    } finally {
      setPinBusy(false);
    }
  };

  const revokeSession = async (sessionId: string) => {
    try {
      const res = await fetch('/api/auth/sessions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });
      if (!res.ok) throw new Error();
      setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
      toast({ title: 'Session revoked' });
    } catch {
      toast({ title: 'Error', description: 'Could not revoke session.', variant: 'destructive' });
    }
  };

  if (isUserLoading || !user) return <LoadingSpinner />;

  return (
    <div className="min-h-screen bg-background pb-28 lg:pb-12">
      <div className="mx-auto w-full max-w-2xl space-y-6 px-4 pt-4 sm:px-6">
        <div>
          <h1 className="text-xl font-black tracking-tight text-foreground sm:text-2xl">{t('settings_title')}</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">{t('settings_sub')}</p>
        </div>

        <Section title={t('settings_security')}>
          <Row
            icon={<IconLock size={20} aria-hidden />}
            title={t('settings_pin')}
            sub={t('settings_pin_sub')}
            control={
              <Button type="button" variant="outline" size="sm" className="h-10 rounded-xl text-xs" onClick={() => setPinOpen(true)}>
                {t('settings_pin_cta')}
              </Button>
            }
          />
        </Section>

        <Section title={t('settings_prefs')}>
          <Row
            icon={<IconSettings size={20} aria-hidden />}
            title={t('settings_language')}
            sub={t('settings_language_sub')}
            control={
              <select
                value={language}
                onChange={(e) => changeLocale(e.target.value as 'en' | 'fr')}
                aria-label={t('settings_language')}
                className="h-10 rounded-xl border border-border bg-background px-3 text-xs font-bold text-foreground"
              >
                <option value="en">English</option>
                <option value="fr">Français</option>
              </select>
            }
          />
          <Row
            icon={<span className="text-base" aria-hidden>{theme === 'dark' ? '🌙' : '☀️'}</span>}
            title={t('settings_theme')}
            sub={t('settings_theme_sub')}
            control={<Switch checked={theme === 'dark'} onCheckedChange={(v) => setTheme(v ? 'dark' : 'light')} aria-label={t('settings_theme')} />}
          />
          <Row
            icon={<IconBell size={20} aria-hidden />}
            title={t('settings_push')}
            sub={t('settings_push_sub')}
            control={<Switch checked={push} disabled={!prefsLoaded} onCheckedChange={(v) => saveChannels({ push: v })} aria-label={t('settings_push')} />}
          />
          <Row
            icon={<IconPin size={20} aria-hidden />}
            title={t('settings_sms')}
            sub={t('settings_sms_sub')}
            control={<Switch checked={sms} disabled={!prefsLoaded} onCheckedChange={(v) => saveChannels({ sms: v })} aria-label={t('settings_sms')} />}
          />
        </Section>

        <Section title={t('settings_sessions')}>
          {sessionsLoading ? (
            <p className="rounded-2xl border border-border/60 bg-card p-4 text-xs text-muted-foreground">{t('settings_loading')}</p>
          ) : sessions.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border/70 px-4 py-8 text-center text-xs text-muted-foreground">{t('settings_no_sessions')}</p>
          ) : (
            <ul className="divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/60 bg-card">
              {sessions.map((s) => (
                <li key={s.sessionId} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 truncate text-xs font-bold text-foreground">
                      {s.deviceLabel || s.userAgent || t('settings_unknown_device')}
                      {s.isCurrent && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-emerald-500">
                          {t('settings_this_device')}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {[s.ipAddress, s.lastSeenAt ? new Date(s.lastSeenAt).toLocaleString() : null].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {!s.isCurrent && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-10 shrink-0 rounded-xl text-xs text-destructive hover:text-destructive"
                      onClick={() => revokeSession(s.sessionId)}
                    >
                      {t('settings_revoke')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <Dialog open={pinOpen} onOpenChange={setPinOpen}>
        <DialogContent className="max-w-sm rounded-[2rem] border-none bg-background p-0 shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain">
          <DialogHeader className="p-6 pb-2">
            <DialogTitle className="text-sm font-black uppercase tracking-widest">{t('settings_pin_title')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={savePin} className="space-y-4 px-6 pb-6">
            <div>
              <label htmlFor="settings-pin" className="mb-1.5 block text-xs font-bold text-muted-foreground">{t('settings_pin_label')}</label>
              <Input
                id="settings-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                autoComplete="new-password"
                className="h-14 text-center font-mono text-2xl tracking-[0.5em]"
              />
            </div>
            <Button type="submit" disabled={pinBusy} className="h-12 w-full rounded-2xl text-xs font-black uppercase tracking-widest">
              {pinBusy ? t('settings_saving') : t('settings_pin_save')}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <BottomNav />
    </div>
  );
}
