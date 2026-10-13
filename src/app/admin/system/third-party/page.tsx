'use client';

/**
 * /admin/system/third-party — Third-Party Configuration (Phase 6).
 *
 * Vault-backed provider cards. Secrets are WRITE-ONLY: the UI only ever
 * shows masked hints (last 4). Saving/rotating/revoking/testing requires a
 * fresh password re-auth (10-min unlock token, memory-only). No secret
 * value is ever rendered, logged, or placed in a URL.
 */
import * as React from 'react';
import Link from 'next/link';
import { useRequireRole } from '@/hooks/use-require-role';
import { useAdminApi } from '@/components/admin/use-admin-api';
import { useAuth } from '@/firebase';
import { AdminPageHeader, StatusBadge } from '@/components/admin/admin-ui';
import { MotionButton } from '@/components/ui/motion-button';
import { Input } from '@/components/ui/input';
import { Check, Copy, FlaskConical, KeyRound, Lock, RotateCcw, Trash2 } from 'lucide-react';

interface KeyMeta {
  id: string;
  key_name: string;
  hint_last4: string | null;
  key_version: number;
  status: string;
  is_active: boolean;
  rotated_at: string | null;
  last_tested_at: string | null;
  last_test_ok: boolean | null;
}

interface Provider {
  id: string;
  label: string;
  description: string;
  fields: Array<{ key: string; label: string; secret: boolean; placeholder?: string }>;
  webhookPath: string | null;
  testable: boolean;
  instructions: string[];
  envs: Array<{ environment: 'sandbox' | 'production'; keys: KeyMeta[] }>;
}

export default function ThirdPartyPage() {
  useRequireRole(['admin', 'super_admin', 'superAdmin', 'superadmin']);
  const { call } = useAdminApi();
  const auth = useAuth();
  const [providers, setProviders] = React.useState<Provider[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [env, setEnv] = React.useState<'sandbox' | 'production'>('sandbox');
  const [unlockToken, setUnlockToken] = React.useState<string | null>(null);
  const [password, setPassword] = React.useState('');
  const [unlocking, setUnlocking] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [copied, setCopied] = React.useState<string | null>(null);

  const authHeaders = React.useCallback(
    (extra?: Record<string, string>) => ({ ...(extra ?? {}), ...(unlockToken ? { 'X-Vault-Unlock': unlockToken } : {}) }),
    [unlockToken],
  );

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const j = await call<{ providers: Provider[] }>('/api/admin/integrations');
      setProviders(j.providers);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [call]);

  React.useEffect(() => {
    load().catch(() => {});
  }, [load]);

  const unlock = async () => {
    setUnlocking(true);
    setNotice(null);
    try {
      const j = await call<{ unlockToken: string }>('/api/admin/integrations/unlock', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      setUnlockToken(j.unlockToken);
      setPassword('');
      setNotice('Vault unlocked for 10 minutes. Values you save stay masked.');
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setUnlocking(false);
    }
  };

  const authed = async <T,>(path: string, init?: RequestInit): Promise<T> => {
    // call() can't forward X-Vault-Unlock → raw fetch with a fresh ID token.
    const idToken = await auth.currentUser?.getIdToken().catch(() => null);
    if (!idToken) throw new Error('Signed out — sign in again.');
    const res = await fetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}`, ...authHeaders() },
      cache: 'no-store',
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((j as { error?: string; message?: string }).error || (j as { message?: string }).message || `Failed (${res.status})`);
    return j as T;
  };

  const saveKey = async (provider: string, key: string) => {
    const draftKey = `${provider}:${env}:${key}`;
    const value = (drafts[draftKey] ?? '').trim();
    if (!value) {
      setNotice('Enter a value first — secrets are write-only and stay masked.');
      return;
    }
    setNotice(null);
    try {
      await authed('/api/admin/integrations/credentials', {
        method: 'POST',
        body: JSON.stringify({ provider, environment: env, key_name: key, value }),
      });
      setDrafts((d) => ({ ...d, [draftKey]: '' }));
      setNotice(`Saved ${provider} / ${env} / ${key} (masked).`);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  const revokeKey = async (id: string) => {
    if (!window.confirm('Revoke this credential? The row is kept for audit.')) return;
    try {
      await authed(`/api/admin/integrations/credentials/${id}`, { method: 'DELETE' });
      setNotice('Credential revoked.');
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  const testProvider = async (provider: string) => {
    setNotice('Testing connection…');
    try {
      const j = await authed<{ success: boolean; message: string }>('/api/admin/integrations/test', {
        method: 'POST',
        body: JSON.stringify({ provider, environment: env }),
      });
      setNotice(j.message);
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    }
  };

  const copyWebhook = async (path: string) => {
    try {
      const url = `${window.location.origin}${path}`;
      await navigator.clipboard.writeText(url);
      setCopied(path);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  if (loading) {
    return (
      <div aria-busy="true" aria-label="Loading">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="h-64 animate-pulse rounded-2xl bg-muted" />
          <div className="h-64 animate-pulse rounded-2xl bg-muted" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AdminPageHeader
        title="Third-Party Configuration"
        sub="One vault for every external provider. Secrets are write-only — the UI only shows masked hints."
        actions={
          <div className="flex rounded-xl border border-border p-1" role="tablist" aria-label="Environment">
            {(['sandbox', 'production'] as const).map((e) => (
              <button
                key={e}
                role="tab"
                aria-selected={env === e}
                onClick={() => setEnv(e)}
                className={`h-9 rounded-lg px-4 text-sm font-bold capitalize transition-colors ${env === e ? 'bg-brand text-brand-fg' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {e}
              </button>
            ))}
          </div>
        }
      />
      {error && <p className="rounded-xl border border-error/30 bg-error-soft px-4 py-3 text-sm font-semibold text-error">{error} <button onClick={load} className="font-bold hover:opacity-80">Retry</button></p>}
      {notice && <p className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm">{notice}</p>}
      <p className="text-xs text-muted-foreground">
        Migrating from plaintext configs? Compare with the{' '}
        <Link href="/admin/settings/integrations" className="font-semibold text-brand hover:underline">legacy integrations page</Link>{' '}
        (read-only reference — new secrets belong here).
      </p>

      {/* Unlock bar */}
      <div className={`flex flex-wrap items-center gap-2 rounded-2xl border p-4 ${unlockToken ? 'border-success/30 bg-success-soft/40' : 'border-border'}`}>
        {unlockToken ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-success">
            <Lock size={16} aria-hidden="true" /> Vault unlocked — writes and tests allowed for this session (~10 min).
          </p>
        ) : (
          <>
            <KeyRound size={16} className="text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">Re-enter your password to unlock secret writes:</p>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') unlock().catch(() => {}); }}
              placeholder="Password"
              aria-label="Password for vault unlock"
              autoComplete="current-password"
              className="h-11 w-56 rounded-xl"
            />
            <MotionButton variant="primary" size="sm" loading={unlocking} onClick={unlock}>
              Unlock vault
            </MotionButton>
          </>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {providers.map((p) => {
          const envRow = p.envs.find((e) => e.environment === env);
          const byKey = new Map((envRow?.keys ?? []).map((k) => [k.key_name, k]));
          return (
            <div key={`${p.id}:${env}`} className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">{p.label}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{p.description}</p>
                </div>
                {p.testable && (
                  <MotionButton variant="outline" size="sm" onClick={() => testProvider(p.id)}>
                    <FlaskConical size={14} aria-hidden="true" /> Test
                  </MotionButton>
                )}
              </div>

              {p.webhookPath && (
                <button
                  type="button"
                  onClick={() => copyWebhook(p.webhookPath as string)}
                  className="mt-3 flex w-full items-center justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2 font-mono text-xs hover:bg-muted"
                  title="Copy webhook URL"
                >
                  <span className="truncate">POST {p.webhookPath}</span>
                  {copied === p.webhookPath ? <Check size={14} className="text-success" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                </button>
              )}

              <div className="mt-3 space-y-2">
                {p.fields.map((f) => {
                  const meta = byKey.get(f.key);
                  const draftKey = `${p.id}:${env}:${f.key}`;
                  return (
                    <div key={f.key} className="rounded-xl border border-border/60 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{f.label}</span>
                        {meta ? (
                          <span className="flex items-center gap-2">
                            <span className="font-mono text-xs text-muted-foreground" title={`v${meta.key_version}${meta.is_active ? '' : ' (revoked)'}`}>
                              {meta.hint_last4 ?? '••••'}{!meta.is_active && ' · revoked'}
                            </span>
                            <button
                              type="button"
                              onClick={() => revokeKey(meta.id)}
                              aria-label={`Revoke ${f.label}`}
                              className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-error-soft hover:text-error"
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">not set{env === 'sandbox' ? ' — env fallback may apply' : ''}</span>
                        )}
                      </div>
                      {meta?.last_tested_at && (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Last test: {new Date(meta.last_tested_at).toLocaleString()} — {meta.last_test_ok ? 'ok' : 'failed'}
                        </p>
                      )}
                      <div className="mt-2 flex gap-2">
                        <Input
                          type={f.secret ? 'password' : 'text'}
                          value={drafts[draftKey] ?? ''}
                          onChange={(e) => setDrafts((d) => ({ ...d, [draftKey]: e.target.value }))}
                          placeholder={meta ? `Rotate (v${meta.key_version} active)` : (f.placeholder ?? `Enter ${f.label}`)}
                          aria-label={`${meta ? 'Rotate' : 'Set'} ${f.label} (${env})`}
                          autoComplete="off"
                          className="h-10 rounded-xl font-mono text-sm"
                        />
                        <MotionButton variant="secondary" size="sm" onClick={() => saveKey(p.id, f.key)}>
                          <RotateCcw size={14} aria-hidden="true" /> {meta ? 'Rotate' : 'Save'}
                        </MotionButton>
                      </div>
                    </div>
                  );
                })}
              </div>

              <details className="mt-3 text-xs text-muted-foreground">
                <summary className="cursor-pointer font-semibold hover:text-foreground">Setup instructions</summary>
                <ol className="mt-1 list-decimal space-y-1 pl-5">
                  {p.instructions.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </details>
            </div>
          );
        })}
      </div>
    </div>
  );
}
