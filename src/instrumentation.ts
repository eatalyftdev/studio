import * as Sentry from '@sentry/nextjs';

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Boot env gate — skipped during `next build` (NEXT_PHASE=phase-production-build).
    //
    // Was: assertBootEnv() in production, which THREW. A single missing/placeholder
    // key aborted every server-runtime route in the deployment (FX, auth/session,
    // /api/health/env all 500'd while prerendered pages still served), and it also
    // killed /api/health/env — the one endpoint that reports the missing key.
    //
    // Now: never fatal. Stays loud on stderr and in Sentry, and routes that
    // genuinely need a key guard it individually via requireEnv() -> 503 + code.
    if (!process.env.NEXT_PHASE) {
      const { reportBootEnv } = await import('./lib/env');
      const report = reportBootEnv();
      if (!report.ok) {
        console.error(
          `[env] BOOT ENV INCOMPLETE (${report.missing.length} key(s)) — routes needing these will answer 503:\n` +
            report.lines.map((l) => `  ${l}`).join('\n'),
        );
        try {
          const Sentry = await import('@sentry/nextjs');
          Sentry.captureMessage(`Boot env incomplete: ${report.code}`, {
            level: 'error',
            tags: { phase: 'boot-env', code: report.code ?? 'UNKNOWN' },
          });
        } catch {
          /* reporting must never itself break boot */
        }
      }

      // Supabase target guard — is the configured host the same project the
      // anon key belongs to, and does it resolve?
      //
      // Production once pointed at oiiysdiwbgmolqutghsy.supabase.co, which is
      // NXDOMAIN, so app_settings/realtime/admins all 503'd while the key
      // itself stayed valid. Non-fatal by the same rule as above: a guard that
      // aborts boot would take down /api/health/supabase, the endpoint that
      // reports it.
      try {
        const { checkSupabaseTarget, targetCode, targetLines } = await import('./lib/supabase-target');
        const target = await checkSupabaseTarget({
          url: process.env.NEXT_PUBLIC_SUPABASE_URL,
          anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        });
        if (!target.ok) {
          const code = targetCode(target);
          console.error(`[supabase] TARGET MISMATCH (${code}) — callers will fail:\n${targetLines(target).join('\n')}`);
          try {
            const Sentry = await import('@sentry/nextjs');
            Sentry.captureMessage(`Supabase target misconfigured: ${code}`, {
              level: 'error',
              tags: { phase: 'supabase-target', code },
            });
          } catch {
            /* reporting must never itself break boot */
          }
        }
      } catch {
        /* guard must never itself break boot */
      }
    }
    await import('./sentry.server.config');
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config');
  }
}

export const onRequestError = Sentry.captureRequestError;
