/**
 * App store destinations for the public site.
 *
 * Mirrors the `app_showcase` seed config in src/lib/seed-data.ts so the footer
 * and any future in-app promo resolve to the same targets. Kept out of
 * seed-data.ts on purpose: importing a client component from there would pull
 * the entire seed module into the browser bundle.
 *
 * `npm run check:links` only walks `src/` and skips external hosts, so a dead
 * URL here is invisible to it. tests/prelaunch-todos.test.ts keeps the two
 * `TODO(before launch)` markers below on the field declarations, so a
 * release-time `grep -rn 'TODO(before launch)' src/` prints the placeholder
 * value itself.
 */

/**
 * iOS listing. `npm run check:links` cannot see this 404: the scheme is https,
 * which it skips.
 */
export const APP_STORE_IOS: string = 'https://apps.apple.com/eatalyft'; // TODO(before launch): placeholder slug — replace with https://apps.apple.com/app/id<APPLE_APP_ID>

/**
 * Android listing. Same blind spot as above.
 */
export const PLAY_STORE_ANDROID: string = 'https://play.google.com/store/eatalyft'; // TODO(before launch): placeholder slug — replace with https://play.google.com/store/apps/details?id=<ANDROID_PACKAGE>

/** Direct support contact for the footer contact block. Sourced from /contact. */
export const SUPPORT_PHONE: string = '+237676998732';

export const SUPPORT_EMAIL: string = 'support@eatalyft.cm';

export const COMPANY_ADDRESS: string = 'Bamenda, Cameroon';
