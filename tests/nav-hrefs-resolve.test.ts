import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SERVICES } from '../src/lib/services-config';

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

  // Next.js serves /services/{slug} from the single dynamic route
  // (src/app/services/[slug]/page.tsx, generateStaticParams over the SERVICES
  // registry, dynamicParams=false). The filesystem walk above only sees the
  // literal `/services/[slug]`, so expand it to every emitted slug here —
  // exactly what the router serves. Any href outside this emitted set still
  // fails below, so the guard loses no strength.
  if (routes.has('/services/[slug]')) {
    routes.delete('/services/[slug]');
    for (const s of SERVICES) {
      if (s.marketingSlug) routes.add(`/services/${s.marketingSlug}`);
    }
  }

  // <link href="/icons/…">, manifest hrefs, favicons etc. are served from
  // public/, never rendered by next's router. Checking them against src/app
  // would be a false positive.
  const isAsset = (h: string): boolean => /\.(png|jpe?g|svg|webp|ico|json|webmanifest|txt|xml|woff2?|mp4)$/.test(h);

  // DEAD-LINK LEDGER. Empty.
  //
  // Every entry that was here — 8 unwritten policy documents, 5 role support
  // inboxes, /help, /signup/vendor and /login — has now been resolved: the
  // source hrefs point at real routes (/terms, /contact, /faq, /vendor/signup,
  // /user/login, /creator/*) and next.config.js carries 308/307 redirects so the
  // original URLs still land somewhere useful rather than 404-ing.
  //
  // With nothing outstanding the ledger stops being an allowance and becomes a
  // full guard: any dead link from now on fails this test on sight.
  //
  // This list may only SHRINK. Adding to it requires building the page.
  const KNOWN_DEAD_LINKS = new Set<string>([]);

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
