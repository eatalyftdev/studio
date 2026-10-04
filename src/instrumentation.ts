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
    }
    await import('./sentry.server.config');
  }

  if (process.env.NEXT_RUNTIME === 'edge') {
    await import('./sentry.edge.config');
  }
}

export const onRequestError = Sentry.captureRequestError;
