/**
 * mobile-to-monorepo.mjs — one-shot move into apps/* + packages/shared.
 *
 * RUN LOCALLY (shell is dead in automation):  node scripts/mobile-to-monorepo.mjs
 *
 * What it does (dry-run first with --dry):
 *   1. git mv mobile/customer → apps/eatalyft-user
 *            mobile/driver   → apps/eatalyft-driver
 *            mobile/vendor   → apps/eatalyft-vendor
 *            mobile/agent    → apps/eatalyft-agent
 *            mobile/shared   → packages/shared
 *   2. Adds workspace deps (@eatalyft/*) to each app package.json.
 *   3. Rewrites relative `../shared/X` imports to `@eatalyft/shared/X`.
 *   4. Adds `@eatalyft/shared` package.json + tsconfig (moved code untouched).
 *
 * Phase-2+ work splits packages/shared gradually (auth/api-client/ui/...).
 * Nothing is deleted; run `git status` before/after and review the diff.
 */
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { globSync } from 'node:fs';

const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');
const run = (cmd) => {
  console.log((DRY ? '[dry] ' : '') + cmd);
  if (!DRY) execSync(cmd, { stdio: 'inherit', cwd: ROOT });
};

const MOVES = [
  ['mobile/customer', 'apps/eatalyft-user'],
  ['mobile/driver', 'apps/eatalyft-driver'],
  ['mobile/vendor', 'apps/eatalyft-vendor'],
  ['mobile/agent', 'apps/eatalyft-agent'],
  ['mobile/shared', 'packages/shared'],
];

for (const [from, to] of MOVES) {
  if (!existsSync(join(ROOT, from))) {
    console.log(`skip (missing): ${from}`);
    continue;
  }
  if (existsSync(join(ROOT, to))) {
    console.log(`skip (exists): ${to}`);
    continue;
  }
  run(`git mv ${from} ${to}`);
}

// 2. Workspace deps per moved app.
for (const app of ['eatalyft-user', 'eatalyft-driver', 'eatalyft-vendor', 'eatalyft-agent']) {
  const pkgPath = join(ROOT, 'apps', app, 'package.json');
  if (!existsSync(pkgPath)) continue;
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  pkg.dependencies = {
    ...(pkg.dependencies ?? {}),
    '@eatalyft/types': 'workspace:*',
    '@eatalyft/utils': 'workspace:*',
    '@eatalyft/i18n': 'workspace:*',
    '@eatalyft/api-client': 'workspace:*',
    '@eatalyft/auth': 'workspace:*',
    '@eatalyft/ui': 'workspace:*',
    '@eatalyft/shared': 'workspace:*',
  };
  console.log(`${DRY ? '[dry] ' : ''}wire workspace deps: apps/${app}/package.json`);
  if (!DRY) writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
}

// 3. Import rewrite: N×'../shared/X' → '@eatalyft/shared/X'.
const DIRS = ['apps/eatalyft-user', 'apps/eatalyft-driver', 'apps/eatalyft-vendor', 'apps/eatalyft-agent'];
const RE = /from\s(['"])(\.\.\/)+shared\/([A-Za-z0-9/_-]+)\1/g;
let touched = 0;
for (const dir of DIRS) {
  const full = join(ROOT, dir);
  if (!existsSync(full)) continue;
  const files = globSync(['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}', '*.{ts,tsx}'], { cwd: full });
  for (const rel of files) {
    const p = join(full, rel);
    const src = readFileSync(p, 'utf8');
    if (!RE.test(src)) continue;
    RE.lastIndex = 0;
    const out = src.replace(RE, (_, q, __, mod) => `from ${q}@eatalyft/shared/${mod}${q}`);
    console.log(`${DRY ? '[dry] ' : ''}rewrite: ${dir}/${rel}`);
    if (!DRY) {
      writeFileSync(p, out);
      touched++;
    }
  }
}

// 4. packages/shared metadata (code moved untouched).
if (!DRY) {
  const dir = join(ROOT, 'packages/shared');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({
    name: '@eatalyft/shared', version: '1.0.0', private: true,
    main: './firebase.ts',
    scripts: { typecheck: 'tsc --noEmit -p tsconfig.json' },
  }, null, 2) + '\n');
  writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({
    extends: '../../config/tsconfig.base.json',
    compilerOptions: { noEmit: true, jsx: 'react-native', allowJs: true },
    include: ['*.ts', 'components'],
  }, null, 2) + '\n');
  const readme = join(ROOT, 'apps/README.md');
  if (!existsSync(readme)) {
    writeFileSync(readme, '# apps/\n\nExpo apps (moved by scripts/mobile-to-monorepo.mjs). See mobile/EAS-STRATEGY.md.\n');
  }
}
console.log(`done. files rewritten: ${touched}${DRY ? ' (dry run — nothing changed)' : ''}`);
