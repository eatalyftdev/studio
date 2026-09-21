import * as Sentry from '@sentry/nextjs';

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Boot env gate — skipped during `next build` (NEXT_PHASE=phase-production-build).
    // Production FAILS FAST (throw); development only WARNS so the site stays
    // up while keys are still being collected (see /api/health/env).
    if (!process.env.NEXT_PHASE) {
      const { assertBootEnv, missingBootEnv } = await import('./lib/env');
      if (process.env.NODE_ENV === 'production') {
        assertBootEnv();
      } else {
        const missing = missingBootEnv();
        if (missing.length > 0) {
          console.warn(
            '[env] dev: boot keys missing or placeholder (non-fatal in dev):\n' +
              missing.map((m) => `  MISSING_ENV: ${m.key} (used by: ${m.usedBy})`).join('\n'),
          );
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
