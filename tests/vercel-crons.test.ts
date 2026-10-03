import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

interface CronEntry {
  path: string;
  schedule: string;
}

function loadCrons(): CronEntry[] {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  return (cfg.crons ?? []) as CronEntry[];
}

const CRONS = loadCrons();

function routeFileFor(routePath: string): string {
  const rel = routePath.replace(/^\/api\//, 'app/api/').replace(/^\//, '');
  return path.join(ROOT, 'src', `${rel}/route.ts`);
}

/** Count how often a 5-field cron expression can fire in a single day. */
function maxFiringsPerDay(schedule: string): number {
  const fields = schedule.trim().split(/\s+/);
  assert.equal(fields.length, 5, `cron expression must have 5 fields: "${schedule}"`);
  const [minute, hour] = fields;
  const bounded = (f: string): number => {
    if (f === '*') return 0; // expands - caller handles
    if (f.startsWith('*/')) return f === '*' ? 0 : parseInt(f.slice(2), 10) || 1;
    const n = parseInt(f, 10);
    return Number.isNaN(n) ? 1 : 1;
  };
  if (minute === '*' && hour === '*') return 1440;
  if (/^\*\//.test(minute) && hour === '*') return bounded(minute);
  if (minute === '*') return Number.isNaN(parseInt(hour, 10)) ? 24 : 24;
  return 1;
}

test('vercel.json declares crons', () => {
  assert.ok(Array.isArray(CRONS) && CRONS.length > 0, 'vercel.json must declare at least one cron');
});

test('every cron runs at most once per day (Vercel Hobby limit)', () => {
  const offenders = CRONS.filter((c) => maxFiringsPerDay(c.schedule) > 1).map(
    (c) => `${c.path} = "${c.schedule}"`,
  );
  assert.deepEqual(
    offenders,
    [],
    `sub-daily crons fail deployment on Hobby: ${offenders.join(', ')}`,
  );
});

test('every cron schedule is a concrete UTC time-of-day', () => {
  // Vercel cron timezone is always UTC. A wildcard hour/minute would re-introduce
  // sub-daily frequency, so require both to be pinned.
  for (const c of CRONS) {
    const [minute, hour] = c.schedule.split(/\s+/);
    assert.ok(/^\d+$/.test(minute), `${c.path}: minute must be pinned, got "${minute}"`);
    assert.ok(/^\d+$/.test(hour), `${c.path}: hour must be pinned, got "${hour}"`);
  }
});

test('every cron route exports GET (Vercel invokes cron paths with GET)', () => {
  const missing: string[] = [];
  for (const c of CRONS) {
    const file = routeFileFor(c.path);
    if (!fs.existsSync(file)) {
      missing.push(`${c.path} (no route file at ${path.relative(ROOT, file)})`);
      continue;
    }
    const src = fs.readFileSync(file, 'utf8');
    if (!/export\s+(async\s+)?function\s+GET\b/.test(src)) {
      missing.push(`${c.path} (no exported GET handler)`);
    }
  }
  assert.deepEqual(
    missing,
    [],
    `Vercel Cron sends GET; these would 405 and never run: ${missing.join(', ')}`,
  );
});

test('every cron route requires CRON_SECRET and fails closed when unset', () => {
  const problems: string[] = [];
  for (const c of CRONS) {
    const file = routeFileFor(c.path);
    if (!fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, 'utf8');

    if (!/CRON_SECRET/.test(src)) {
      problems.push(`${c.path} never reads CRON_SECRET`);
      continue;
    }
    if (!/Authorization/.test(src) || !/Bearer/i.test(src)) {
      problems.push(`${c.path} does not read the Authorization: Bearer header`);
      continue;
    }
    // Fail-closed: an unset CRON_SECRET must reject, not allow. Accept either an
    // explicit length/emptiness guard or a filtered-list membership test.
    const failClosed =
      /allowed\.length\s*(===|>|!==|<)\s*0/.test(src) ||
      /filter\(Boolean\)/.test(src) ||
      /serverSecrets\.includes\(/.test(src);
    if (!failClosed) {
      problems.push(`${c.path} has no fail-closed guard when CRON_SECRET is unset`);
    }
  }
  assert.deepEqual(problems, [], problems.join('; '));
});

test('every cron route rejects an unauthorised caller with a 4xx', () => {
  // Dual-auth routes (cron bearer OR admin session) legitimately answer 403
  // when the bearer is wrong but a session exists, so accept either 401 or 403.
  // What must never happen is a 2xx without a successful auth path.
  for (const c of CRONS) {
    const file = routeFileFor(c.path);
    if (!fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, 'utf8');
    assert.match(
      src,
      /status:\s*(401|403)/,
      `${c.path} must return 401 or 403 for a missing/invalid cron token`,
    );
  }
});
