/**
 * App store destinations for the public site.
 *
 * Mirrors the `app_showcase` seed config in src/lib/seed-data.ts so the footer
 * and any future in-app promo resolve to the same targets. Kept out of
 * seed-data.ts on purpose: importing a client component from there would pull
 * the entire seed module into the browser bundle.
 *
 * TODO(before launch): the store listings are not published yet. These are the
 * placeholder slugs declared in the seed config, and they will 404 until they
 * are replaced with the live listing URLs:
 *   iOS     — https://apps.apple.com/app/id<APPLE_APP_ID>
 *   Android — https://play.google.com/store/apps/details?id=<ANDROID_PACKAGE>
 * `npm run check:links` skips external hosts, so a dead value here will not be
 * caught by the automated link checker — verify it by hand.
 */

export const APP_STORE_IOS = 'https://apps.apple.com/eatalyft';

export const PLAY_STORE_ANDROID = 'https://play.google.com/store/eatalyft';

/** Direct support contact for the footer contact block. */
export const SUPPORT_PHONE = '+237676998732';
export const SUPPORT_EMAIL = 'support@eatalyft.cm';
export const COMPANY_ADDRESS = 'Bamenda, Cameroon';
