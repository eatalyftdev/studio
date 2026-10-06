import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Dead-link guard.
 *
 * The admin sidebar shipped two hrefs with no page behind them
 * (/admin/otp/logs, /admin/notify/logs) and a hardcoded Link to a third
 * (/admin/system/integrations, from kyc/settings). All three 404'd from the
 * live console and nothing caught it, because no test ever asked whether a
 * nav target exists.
 *
 * These tests invert that: a nav entry pointing at a missing page is a build
 * failure, not something a user discovers by clicking.
 *
 * `tests/` is excluded from tsconfig.json (production scope), so this file is
 * covered by `npm run test:unit`, not `tsc --noEmit`.
 */

const root = resolve(import.meta.dirname, '..');
const appDir = join(root, 'src', 'app');

/** Absolute path segments -> route path. Strips route groups: (marketing) -> ''. */
function segmentsToRoute(segments: string[]): string {
  const clean = segments.filter((s) => !/^\(.*\)$/.test(s));
  return clean.length ? `/${clean.join('/')}` : '/';
}

/**
 * Every route that has a real page. Dynamic segments are retained literally
 * (e.g. `/admin/users/[id]`) and matched as such, so a nav entry may not point
 * at an unparameterised version of a dynamic route.
 */
function collectRoutes(dir: string, segments: string[] = [], out = new Set<string>()): Set<string> {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }

  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectRoutes(full, [...segments, entry], out);
      continue;
    }
    if (/^page\.(tsx|ts|jsx|js)$/.test(entry)) {
      out.add(segmentsToRoute(segments));
    }
  }
  return out;
}

/**
 * Nav entries are bare hrefs. Anything with a scheme, a fragment, a query
 * string or a template placeholder is out of scope for this guard.
 */
function isCheckableNavHref(href: unknown): href is string {
  if (typeof href !== 'string') return false;
  if (!href.startsWith('/')) return false; // external, mailto:, tel:, #
  if (href.includes('#')) return false;
  if (href.includes('?')) return false;
  if (href.includes('${')) return false; // template interpolation
  if (href.includes('[')) return false; // dynamic segment - unresolved by design
  return true;
}

/** Extract `href: '/...'` pairs from the nav config without importing it. */
function extractNavHrefs(source: string): string[] {
  const out: string[] = [];
  const re = /\bhref:\s*'([^']*)'/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) out.push(m[1]);
  return [...new Set(out)];
}

test('every nav href in panel-config.ts resolves to a real page', () => {
  const configPath = join(root, 'src', 'components', 'shell', 'panel-config.ts');
  assert.ok(existsSync(configPath), `nav config not found at ${configPath}`);

  const routes = collectRoutes(appDir);
  assert.ok(routes.size > 0, 'no routes discovered under src/app - test would pass vacuously');

  const hrefs = extractNavHrefs(readFileSync(configPath, 'utf8'));
  assert.ok(hrefs.length > 50, `only ${hrefs.length} hrefs parsed - the extractor is likely broken`);

  const checkable = hrefs.filter(isCheckableNavHref);
  const dead = checkable.filter((h) => !routes.has(h));

  assert.deepEqual(
    dead,
    [],
    `nav entries with no page behind them (add the page or repoint the href):\n` +
      dead.map((h) => `  404  ${h}`).join('\n'),
  );
});

test('hardcoded internal links resolve to a real page or asset', () => {
  // panel-config is the nav, but this is how /admin/system/integrations was
  // reached: a literal href on a page, which the nav test above cannot see.
  const routes = collectRoutes(appDir);

  // <link href="/icons/…">, manifest hrefs, favicons etc. are served from
  // public/, never rendered by next's router. Checking them against src/app
  // would be a false positive.
  const isAsset = (h: string): boolean => /\.(png|jpe?g|svg|webp|ico|json|webmanifest|txt|xml|woff2?|mp4)$/.test(h);

  // DEAD-LINK LEDGER. Pre-existing pages that were already 404 before this
  // test existed, each with no equivalent page to repoint to (legal/support
  // documents that were never built, plus a few ambiguous root-level targets).
  //
  // This list may only SHRINK. Adding to it requires building the page.
  // `repoint` below fixes the four that had a real equivalent
  // (/creators/* -> /creator/*); the rest are product decisions, not code
  // defects, so they are recorded here rather than silently dropped.
  const KNOWN_DEAD_LINKS = new Set([
    '/agency-agreement',
    '/fleet-support',
    '/policy', // src/app/agent - no root-level policy page
    '/support', // src/app/agent - only /profile/support exists (auth-gated)
    '/protocol', // src/app/dispatch
    '/command-support', // src/app/dispatch
    '/pro-agreement', // src/app/handyman
    '/help', // src/app/handyman - no help page exists anywhere
    '/hotel-policy',
    '/hospitality-support',
    '/fiscal-policy',
    '/ledger-support',
    '/care-terms', // src/app/nanny - /terms is a different document
    '/safety', // src/app/nanny - no safety page exists
    '/wallet', // src/app/payment/return - /profile/wallet is auth-gated
    '/signup/vendor', // wrong segment order; /vendor/signup exists
    '/login', // root /login does not exist; 21 role-specific logins do
  ]);

  const found: string[] = [];
  const detail: string[] = [];

  const hrefRe = /\bhref=["'](\/[^"']*)["']/g;

  for (const file of walkSource(join(root, 'src'))) {
    const source = readFileSync(file, 'utf8');
    let m: RegExpExecArray | null;
    while ((m = hrefRe.exec(source)) !== null) {
      const href = m[1];
      if (!isCheckableNavHref(href)) continue;
      const relFile = file.slice(root.length + 1);

      if (isAsset(href)) {
        if (!existsSync(join(root, 'public', href))) {
          found.push(href);
          detail.push(`${relFile} -> ${href}  (missing from public/)`);
        }
        continue;
      }

      if (routes.has(href)) continue;
      found.push(href);
      detail.push(`${relFile} -> ${href}`);
    }
  }

  const NEWLY_BROKEN = [...new Set(found)].filter((h) => !KNOWN_DEAD_LINKS.has(h));

  assert.deepEqual(
    NEWLY_BROKEN,
    [],
    `NEW dead links introduced (build the page or repoint the href):\n` +
      detail.filter((d) => NEWLY_BROKEN.some((h) => d.endsWith(h))).map((d) => `  404  ${d}`).join('\n'),
  );

  // Stale ledger entries mean someone fixed a link - remove them so the list
  // stays an accurate statement of what is still broken.
  const FIXED = [...KNOWN_DEAD_LINKS].filter((h) => !found.includes(h));
  assert.deepEqual(
    FIXED,
    [],
    `These links are in the KNOWN_DEAD_LINKS ledger but now resolve - delete them from the list:\n` +
      FIXED.map((h) => `  fixed  ${h}`).join('\n'),
  );
});

function walkSource(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walkSource(full, out);
    else if (/\.(tsx|ts)$/.test(entry)) out.push(full);
  }
  return out;
}
