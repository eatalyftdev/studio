#!/usr/bin/env tsx
/**
 * env:check — local/CI env gate. Loads .env.local (dev) and reports the same
 * snapshot /api/health/env serves at runtime. Names only, never values.
 *
 *   npm run env:check            # check .env.local
 *   npm run env:check -- --strict # exit 1 when any boot key is missing/placeholder
 */
import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), '.env.local') });

const { envStatus } = await import('../src/lib/env.ts');
const strict = process.argv.includes('--strict');

const status = envStatus();
const pad = Math.max(...status.keys.map((k) => k.key.length));

for (const k of status.keys) {
  const mark = k.configured ? 'OK  ' : (k.boot ? 'MISS' : '----');
  console.log(`${mark}  ${k.key.padEnd(pad)}  ${k.boot ? '[boot]' : '      '} ${k.purpose}`);
}

if (status.missingBoot.length > 0) {
  console.log('');
  for (const m of status.missingBoot) {
    console.log(`MISSING_ENV: ${m.key} (used by: ${m.usedBy}, purpose: ${m.purpose})`);
  }
}

const featureMissing = status.keys.filter((k) => !k.boot && !k.configured).length;
console.log(`\nboot: ${status.keys.filter((k) => k.boot && k.configured).length}/${status.keys.filter((k) => k.boot).length} configured; feature keys missing: ${featureMissing} (expected locally — obtain per ENV-REGISTRY.md)`);

if (strict && !status.ok) process.exit(1);
