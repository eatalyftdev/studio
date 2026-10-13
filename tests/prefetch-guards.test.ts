import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isProtectedPath } from '../src/lib/route-policy';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Prefetch / RSC guard contract (§3).
 *
 * Two rules that must never regress together:
 *   1. Middleware answers a logged-out PREFETCH/RSC request for a protected
 *      route with a bare 401 — never a 302 to a login page. A redirected
 *      prefetch gets cached against the protected URL as login HTML (or
 *      surfaces as "Failed to fetch RSC payload").
 *   2. Public-page chrome that links into a PROTECTED route opts out with
 *      `prefetch={false}`, so a logged-out hover does not even issue the RSC
 *      request the middleware would otherwise have to reject.
 */

// Public surfaces a logged-out visitor sees. If any of these gains a literal
// href to a protected route, it must carry prefetch={false} too.
const PUBLIC_CHROME = [
  'src/components/public-nav.tsx',
  'src/components/footer.tsx',
  'src/components/marketing/brand-mark.tsx',
  'src/components/marketing/site-footer.tsx',
  'src/components/services/service-overview.tsx',
];

const HREF_RE = /\bhref=["'](\/[^"']*)["']/g;

function protectedHrefsIn(source: string): string[] {
  const out: string[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(HREF_RE.source, 'g');
  while ((m = re.exec(source)) !== null) {
    const path = m[1].split('?')[0].split('#')[0];
    if (isProtectedPath(path)) out.push(m[1]);
  }
  return out;
}

test('middleware denies logged-out prefetch/RSC with a bare 401, never a login redirect', () => {
  const src = readFileSync(join(root, 'src/middleware.ts'), 'utf8');

  assert.match(src, /Next-Router-Prefetch/, 'middleware must inspect Next-Router-Prefetch');
  assert.match(src, /\bRSC\b/, 'middleware must treat the RSC header as a prefetch');

  const prefetchIdx = src.indexOf('isPrefetch');
  const loginIdx = src.indexOf("case 'login'");
  assert.ok(prefetchIdx > -1, 'prefetch guard is missing from middleware');
  assert.ok(loginIdx > -1, "the login redirect branch is missing from middleware");
  assert.ok(
    prefetchIdx < loginIdx,
    'prefetch guard must run BEFORE the login redirect branch, otherwise the prefetch is already redirected',
  );

  // The prefetch branch returns a bare 401 with no Location header.
  const branch = src.slice(prefetchIdx, loginIdx);
  assert.match(branch, /status:\s*401/, 'prefetch must return a bare 401, not a redirect');
  assert.match(branch, /x-robots-tag/i, 'prefetch denial must be noindex');
  assert.doesNotMatch(branch, /NextResponse\.redirect/, 'prefetch denial must not be a redirect');
});

test('public chrome linking to a protected route opts out with prefetch={false}', () => {
  const offenders: string[] = [];
  for (const file of PUBLIC_CHROME) {
    const src = readFileSync(join(root, file), 'utf8');
    const hits = protectedHrefsIn(src);
    if (hits.length > 0 && !/prefetch=\{false\}/.test(src)) {
      offenders.push(`${file} → ${[...new Set(hits)].join(', ')}`);
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `public chrome links to protected routes without prefetch={false}:\n${offenders.join('\n')}`,
  );
});
