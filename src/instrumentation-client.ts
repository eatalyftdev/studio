import * as Sentry from '@sentry/nextjs';
import { releaseAllScrollLocks } from '@/lib/scroll-lock';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;

/**
 * Deno runtime markers. `ext:core/NN_core.js` and `eventLoopTick` are module
 * names from the Deno runtime itself, NOT browser-extension chunks (those
 * appear as `chrome-extension://<id>/...` URLs and are filtered separately).
 *
 * Deno shows up because preview/monitor/bot traffic reaches the app. We tag
 * those events rather than dropping them, so the volume stays visible instead
 * of being silently discarded - an ignored error is indistinguishable from an
 * absent one.
 */
const DENO_FRAME_PATTERNS = [/ext:core\//i, /eventLoopTick/i, /\bdeno\b/i];

function looksLikeDeno(event: Sentry.Event): boolean {
  const frames = event.exception?.values?.flatMap((v) => v.stacktrace?.frames ?? []) ?? [];
  return frames.some((f) => {
    const hay = `${f.filename ?? ''} ${f.module ?? ''} ${f.function ?? ''} ${f.abs_path ?? ''}`;
    return DENO_FRAME_PATTERNS.some((p) => p.test(hay));
  });
}

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NODE_ENV,
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  sendDefaultPii: false,
  ignoreErrors: [
    // Real browser extensions inject content scripts. Unlike Deno's
    // `ext:core/` naming these carry an explicit scheme in the frame URL.
    /^moz-extension:\/\//,
    /^chrome-extension:\/\//,
  ],
  beforeSend(event) {
    if (looksLikeDeno(event)) {
      event.tags = { ...event.tags, runtime: 'deno' };
      // Group Deno traffic separately so it can be counted without merging
      // genuinely distinct app errors together.
      event.fingerprint = [...(event.fingerprint ?? []), 'runtime-deno'];
    }
    return event;
  },
});

/**
 * Global safety net. Every uncaught throw or unhandled rejection releases any
 * outstanding body scroll lock BEFORE reporting, so a failure can never leave
 * the user staring at a page that will not scroll or accept clicks.
 *
 * Sentry installs its own listeners; these run alongside them and never call
 * preventDefault, so its reporting is unaffected.
 */
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    releaseAllScrollLocks();
    Sentry.captureException(event.reason, {
      tags: { origin: 'global-unhandledrejection' },
    });
  });

  window.addEventListener('error', () => {
    releaseAllScrollLocks();
  });
}
