import * as Sentry from '@sentry/nextjs';
import { releaseAllScrollLocks } from '@/lib/scroll-lock';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NODE_ENV,
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  sendDefaultPii: false,
  ignoreErrors: [
    // Browser extensions inject content scripts into the page. Their frames
    // show up as `<script>:1` / `ext:core/01_core.js`, which look like app
    // code only because we ship no browser source maps (see
    // productionBrowserSourceMaps in next.config.js). They are not ours and
    // are not actionable, so they are filtered rather than triaged.
    /ext:core\//,
    /^moz-extension:\/\//,
    /^chrome-extension:\/\//,
  ],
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
