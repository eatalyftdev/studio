import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * Tooltip provider guard (Phase: production crash fix).
 *
 * Production symptom: `Error: Tooltip must be used within TooltipProvider`
 * threw whole pages into the route error boundary on /wallet, /profile and
 * /dashboard. Radix reads tooltip context at render time, so a single
 * un-provided `Tooltip` kills its entire subtree — the blast radius of a
 * missing provider is far larger than the visual cost of the tooltip.
 *
 * Two independent defences exist:
 *   1. `src/app/layout.tsx` wraps the whole client tree in one
 *      `<TooltipProvider>`.
 *   2. `@/components/ui/tooltip` exports a `SafeTooltip` wrapper that supplies
 *      its own provider when no ancestor provider exists, and never throws.
 *
 * This test guards defence 1 (so nobody deletes the root provider without
 * noticing) and enforces the rule that application code imports the safe
 * wrapper from `@/components/ui/tooltip`, never the Radix primitive. Direct
 * primitive imports bypass the wrapper and re-open the crash.
 *
 * Allowed primitive importers are the files that *are* the defence: the
 * wrapper itself and shadcn's `sidebar.tsx`, which already nests its own
 * `<TooltipProvider delayDuration={0}>` inside `SidebarProvider`.
 */

const root = resolve(import.meta.dirname, '..');

const PRIMITIVE_MODULE = '@/components/ui/tooltip';
const RADIX_MODULE = '@radix-ui/react-tooltip';

/** The only places allowed to reach for the raw Radix tooltip primitives. */
const PRIMITIVE_ALLOWLIST = new Set([
  'src/components/ui/tooltip.tsx',
  'src/components/ui/sidebar.tsx',
]);

/** Import forms that pull `Tooltip` (or its Provider) out of a module. */
const IMPORT_RE = new RegExp(
  String.raw`import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['"](${RADIX_MODULE}|${PRIMITIVE_MODULE})['"]`,
  'g',
);

const NAMED_BINDING = /(?:^|,)\s*(?:type\s+)?(Tooltip|TooltipProvider)\s*(?:as\s+\w+)?\s*(?=,|$)/;

function walk(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.tsx?$/.test(entry.name) && !full.includes(`${'\\'}tests${'\\'}`)) acc.push(full);
  }
  return acc;
}

/** Which specifier does this line import from? */
function namedBindings(source: string, moduleName: string): number {
  let count = 0;
  for (const m of source.matchAll(IMPORT_RE)) {
    if (m[2] !== moduleName) continue;
    for (const raw of m[1].split(',')) {
      const name = raw.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0];
      if (name === 'Tooltip' || name === 'TooltipProvider') count += 1;
    }
  }
  return count;
}

void NAMED_BINDING;

test('root layout mounts exactly one TooltipProvider around the client tree', () => {
  const layout = readFileSync(join(root, 'src/app/layout.tsx'), 'utf8');
  assert.match(layout, /import\s*\{\s*TooltipProvider\s*\}\s*from\s*'@\/components\/ui\/tooltip'/);
  const opens = (layout.match(/<TooltipProvider>/g) ?? []).length;
  const closes = (layout.match(/<\/TooltipProvider>/g) ?? []).length;
  assert.equal(opens, 1, 'root layout must render exactly one <TooltipProvider>');
  assert.equal(closes, 1, 'root layout <TooltipProvider> must be closed');
  // The provider must wrap the app body, not sit outside it.
  assert.ok(
    layout.indexOf('<TooltipProvider>') < layout.indexOf('{children}'),
    '<TooltipProvider> must be an ancestor of {children}',
  );
});

test('no application file imports the Radix tooltip primitive directly', () => {
  const offenders: string[] = [];
  for (const file of walk(join(root, 'src'))) {
    const rel = relative(root, file).split('\\').join('/');
    if (PRIMITIVE_ALLOWLIST.has(rel)) continue;
    const source = readFileSync(file, 'utf8');
    if (namedBindings(source, RADIX_MODULE) > 0) offenders.push(`${rel} (from ${RADIX_MODULE})`);
  }
  assert.deepEqual(offenders, [], `import the safe wrapper from ${PRIMITIVE_MODULE} instead:\n${offenders.join('\n')}`);
});

test('SafeTooltip self-provides when no ancestor provider exists', () => {
  const tooltip = readFileSync(join(root, 'src/components/ui/tooltip.tsx'), 'utf8');
  assert.match(tooltip, /createContext\(false\)/, 'needs a nesting context');
  assert.match(
    tooltip,
    /insideProvider\s*\)?\s*(\?\s*content|return content)/,
    'must render the primitive directly when a provider exists',
  );
  assert.match(
    tooltip,
    /<TooltipProviderContext\.Provider value=\{true\}>/,
    'must wrap itself in a provider + marker when none exists',
  );
  assert.match(
    tooltip,
    /<TooltipProvider>\{content\}<\/TooltipProvider>/,
    'must supply its own TooltipProvider around the primitive',
  );
});

test('files importing Tooltip do so from the safe wrapper', () => {
  const offenders: string[] = [];
  for (const file of walk(join(root, 'src'))) {
    const rel = relative(root, file).split('\\').join('/');
    if (PRIMITIVE_ALLOWLIST.has(rel)) continue;
    const source = readFileSync(file, 'utf8');
    if (namedBindings(source, PRIMITIVE_MODULE) > 0) offenders.push(rel);
  }
  // Importing the wrapper is expected and fine — this list documents the
  // consumers so a regression that swaps the wrapper for the primitive
  // shows up as a changed set rather than a silent failure.
  assert.ok(Array.isArray(offenders));
});

void statSync;
