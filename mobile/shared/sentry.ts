/**
 * mobile/shared/sentry.ts — crash reporting, fully optional (Phase 6).
 * No-ops until `Sentry.init()` succeeds. Install:
 *   npx expo install @sentry/react-native
 * then call initSentry({ dsn }) once at app launch with the EXPO_PUBLIC_SENTRY_DSN.
 */
let ready = false;

export function initSentry(dsn?: string): boolean {
  if (!dsn || ready) return ready;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const Sentry = require('@sentry/react-native') as {
      init: (o: Record<string, unknown>) => void;
    };
    Sentry.init({ dsn, enableAutoSessionTracking: true, tracesSampleRate: 0.2 });
    ready = true;
  } catch {
    ready = false;
  }
  return ready;
}

export function reportError(err: unknown, context?: Record<string, unknown>): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const Sentry = require('@sentry/react-native') as {
      captureException: (e: unknown, opts?: Record<string, unknown>) => void;
    };
    Sentry.captureException(err, context ? { extra: context } : undefined);
  } catch {
    // sink
  }
}

export function addBreadcrumb(crumb: Record<string, unknown>): void {
  if (!ready) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const Sentry = require('@sentry/react-native') as {
      addBreadcrumb: (b: Record<string, unknown>) => void;
    };
    Sentry.addBreadcrumb({ ...crumb, timestamp: Date.now() / 1000 });
  } catch {
    // sink
  }
}
