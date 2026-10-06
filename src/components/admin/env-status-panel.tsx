'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CheckCircle2, XCircle, Loader2, RefreshCw, ShieldCheck, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

type EnvKeyStatus = {
    key: string;
    configured: boolean;
    boot: boolean;
    usedBy: string;
    purpose: string;
};

type EnvIssue = { key: string; usedBy: string; purpose: string };

type EnvStatus = {
    service: string;
    timestamp: string;
    ok: boolean;
    missingBoot: EnvIssue[];
    keys: EnvKeyStatus[];
};

type TargetStatus = {
    service: string;
    ok: boolean;
    host: string | null;
    hostRef: string | null;
    keyRef: string | null;
    keyRole: string | null;
    dnsResolves: boolean | null;
    reasons: string[];
    code: string;
};

const BOOT_POSITIONS: Record<string, number> = {
    SESSION_JWT_SECRET: 1,
    AUTH_TOKEN_SECRET: 2,
    ADMIN_SECRET: 3,
    CRON_SECRET: 4,
    NEXT_PUBLIC_APP_URL: 5,
    NEXT_PUBLIC_SUPABASE_URL: 6,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 7,
    SUPABASE_URL: 8,
    SUPABASE_SERVICE_ROLE_KEY: 9,
};

const BOOT_COUNT = Object.keys(BOOT_POSITIONS).length;

/**
 * Presence report for the nine boot-critical environment names.
 *
 * Reads /api/health/env, which returns names + booleans only (src/lib/env.ts
 * envStatus) and never emits values - this component therefore has no value
 * to leak even by accident, and does not attempt to render one.
 *
 * Kept separate from the service monitors on this page: those are runtime
 * HTTP probes, this is build/deploy-time configuration.
 */
export default function EnvStatusPanel({ className }: { className?: string }) {
    const [status, setStatus] = useState<EnvStatus | null>(null);
    const [target, setTarget] = useState<TargetStatus | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [envRes, targetRes] = await Promise.all([
                fetch('/api/health/env', { cache: 'no-store' }),
                fetch('/api/health/supabase', { cache: 'no-store' }),
            ]);
            if (!envRes.ok) throw new Error(`env HTTP ${envRes.status}`);
            const json = (await envRes.json()) as EnvStatus;
            // Guard the contract: if a future change ever adds values to this
            // endpoint, fail closed rather than render them.
            if (Array.isArray(json.keys) && json.keys.some((k) => 'value' in k)) {
                throw new Error('response carries values - refusing to render');
            }
            setStatus(json);

            if (targetRes.ok) {
                const t = (await targetRes.json()) as TargetStatus;
                setTarget(t);
            } else {
                setTarget(null);
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : 'unknown error');
            setStatus(null);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const bootKeys = (status?.keys ?? []).filter((k) => k.boot);
    const present = bootKeys.filter((k) => k.configured).length;
    const missingFeature = (status?.keys ?? []).filter((k) => !k.boot && !k.configured);
    const allPresent = status != null && status.ok && present === BOOT_COUNT;

    return (
        <Card className={cn('border-none shadow-lg bg-card rounded-[2.5rem] overflow-hidden', className)}>
            <CardHeader className="bg-primary/5 border-b border-border/10 p-8 flex flex-row items-center justify-between gap-4">
                <div>
                    <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-3">
                        <ShieldCheck className="size-5 text-primary" /> Boot-Critical Environment
                    </CardTitle>
                    <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60 mt-2">
                        Names and presence only — values are never returned by this endpoint
                    </p>
                </div>
                <Button
                    onClick={() => void load()}
                    disabled={loading}
                    variant="outline"
                    className="h-10 px-4 rounded-2xl font-black uppercase tracking-widest text-[10px] gap-2 shrink-0"
                >
                    {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                    Refresh
                </Button>
            </CardHeader>

            <CardContent className="p-8 space-y-6">
                {loading && !status && (
                    <div className="flex items-center gap-3 text-muted-foreground text-[11px] font-bold uppercase tracking-widest">
                        <Loader2 className="size-4 animate-spin" /> Reading environment…
                    </div>
                )}

                {error && (
                    <div className="flex items-start gap-3 rounded-3xl border border-destructive/30 bg-destructive/10 p-5">
                        <AlertTriangle className="size-4 text-destructive mt-0.5 shrink-0" />
                        <div className="text-[11px] font-bold text-destructive break-all">
                            Could not read /api/health/env — {error}
                        </div>
                    </div>
                )}

                {target && !target.ok && (
                    <div
                        role="alert"
                        className="rounded-3xl border border-destructive/40 bg-destructive/10 p-6 space-y-3"
                    >
                        <div className="flex items-center gap-3">
                            <AlertTriangle className="size-5 text-destructive shrink-0" />
                            <span className="text-sm font-black uppercase tracking-widest text-destructive">
                                Supabase target misconfigured
                            </span>
                            <span className="ml-auto rounded-full bg-destructive/20 px-3 py-1 font-mono text-[10px] font-bold text-destructive">
                                {target.code}
                            </span>
                        </div>
                        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
                            <div className="rounded-2xl bg-background/60 p-3">
                                <dt className="text-[9px] font-black uppercase tracking-widest opacity-50">Configured host</dt>
                                <dd className="font-mono font-bold break-all">{target.host ?? 'unset'}</dd>
                            </div>
                            <div className="rounded-2xl bg-background/60 p-3">
                                <dt className="text-[9px] font-black uppercase tracking-widest opacity-50">Host ref</dt>
                                <dd className="font-mono font-bold">{target.hostRef ?? 'n/a'}</dd>
                            </div>
                            <div className="rounded-2xl bg-background/60 p-3">
                                <dt className="text-[9px] font-black uppercase tracking-widest opacity-50">Anon key ref</dt>
                                <dd className="font-mono font-bold">{target.keyRef ?? 'n/a'}</dd>
                            </div>
                        </dl>
                        <ul className="flex flex-wrap gap-2">
                            {target.reasons
                                .filter((r) => r !== 'ok')
                                .map((r) => (
                                    <li
                                        key={r}
                                        className="rounded-full border border-destructive/40 bg-destructive/20 px-3 py-1 font-mono text-[10px] font-bold text-destructive"
                                    >
                                        {r}
                                    </li>
                                ))}
                        </ul>
                        {target.dnsResolves === false && (
                            <p className="text-[11px] font-bold text-destructive/90">
                                The configured host does not resolve — every request to it fails before reaching Supabase. Point
                                NEXT_PUBLIC_SUPABASE_URL at a project whose ref matches the anon key.
                            </p>
                        )}
                        {target.reasons.includes('ref-mismatch') && (
                            <p className="text-[11px] font-bold text-destructive/90">
                                The URL and the anon key belong to different Supabase projects. The key is valid, so this shows up as
                                403/503 rather than an auth error.
                            </p>
                        )}
                    </div>
                )}

                {target?.ok && (
                    <div className="flex items-center gap-3 rounded-3xl border border-emerald-500/25 bg-emerald-500/10 p-5">
                        <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                            Supabase target verified — host <span className="font-mono">{target.host}</span> resolves and matches the
                            anon key ref <span className="font-mono">{target.keyRef}</span>
                        </span>
                    </div>
                )}

                {status && (
                    <>
                        <div
                            className={cn(
                                'rounded-[2rem] p-6 text-center border border-transparent',
                                allPresent ? 'bg-emerald-500/10' : 'bg-destructive/10',
                            )}
                        >
                            <div className={cn('text-4xl font-black tracking-tighter', allPresent ? 'text-emerald-500' : 'text-destructive')}>
                                {present}/{BOOT_COUNT}
                            </div>
                            <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60 mt-1">
                                Boot-critical keys present
                            </div>
                        </div>

                        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {bootKeys
                                .slice()
                                .sort((a, b) => BOOT_POSITIONS[a.key] - BOOT_POSITIONS[b.key])
                                .map((k) => (
                                    <li
                                        key={k.key}
                                        className={cn(
                                            'flex items-center gap-3 rounded-3xl border p-4',
                                            k.configured ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-destructive/30 bg-destructive/10',
                                        )}
                                        title={k.purpose}
                                    >
                                        {k.configured ? (
                                            <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                                        ) : (
                                            <XCircle className="size-4 text-destructive shrink-0" />
                                        )}
                                        <span className="min-w-0">
                                            <span
                                                className={cn(
                                                    'block font-mono text-[11px] font-bold truncate',
                                                    k.configured ? 'text-foreground' : 'text-destructive',
                                                )}
                                            >
                                                {k.key}
                                            </span>
                                            <span className="block text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60">
                                                {k.configured ? 'present' : 'missing'}
                                            </span>
                                        </span>
                                    </li>
                                ))}
                        </ul>

                        {missingFeature.length > 0 && (
                            <div className="space-y-2">
                                <div className="text-[9px] font-black uppercase tracking-widest text-muted-foreground opacity-60">
                                    Non-boot keys also missing ({missingFeature.length}) — these degrade features, not startup
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {missingFeature.map((k) => (
                                        <span
                                            key={k.key}
                                            className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400"
                                        >
                                            {k.key}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    );
}
