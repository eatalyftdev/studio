import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  querySelectorSafe,
  safeAddEventListener,
  safeMediaQueryListener,
} from '../src/lib/safe-event';

// ── Behavioural ────────────────────────────────────────────────────────────

test('REGRESSION: undefined target does not throw the production TypeError', () => {
  // The exact production error was:
  //   TypeError: Cannot read properties of undefined (reading 'addEventListener')
  // raised from a bare `visualViewport.addEventListener(...)` style call.
  assert.doesNotThrow(() => safeAddEventListener(undefined, 'resize', () => {}));
  assert.doesNotThrow(() => safeAddEventListener(null, 'resize', () => {}));
});

test('the disposer returned for a missing target is callable and idempotent', () => {
  const dispose = safeAddEventListener(undefined, 'resize', () => {});
  assert.equal(typeof dispose, 'function');
  assert.doesNotThrow(() => {
    dispose();
    dispose();
  });
});

test('listeners are attached and the disposer detaches them', () => {
  const calls: string[] = [];
  const target = {
    addEventListener: (t: string) => calls.push(`add:${t}`),
    removeEventListener: (t: string) => calls.push(`remove:${t}`),
  } as unknown as EventTarget;

  const dispose = safeAddEventListener(target, 'resize', () => {});
  dispose();

  assert.deepEqual(calls, ['add:resize', 'remove:resize']);
});

test('a target without addEventListener is treated as absent', () => {
  const dispose = safeAddEventListener({} as unknown as EventTarget, 'x', () => {});
  assert.equal(typeof dispose, 'function');
  assert.doesNotThrow(() => dispose());
});

test('MediaQueryList without addEventListener falls back to addListener', () => {
  // Safari < 14 exposes only the deprecated pair.
  const calls: string[] = [];
  const legacy = {
    addListener: () => calls.push('add'),
    removeListener: () => calls.push('remove'),
  } as unknown as MediaQueryList;

  const dispose = safeMediaQueryListener(legacy, () => {});
  dispose();

  assert.deepEqual(calls, ['add', 'remove']);
});

test('MediaQueryList with addEventListener uses the modern pair', () => {
  const calls: string[] = [];
  const modern = {
    addEventListener: () => calls.push('add'),
    removeEventListener: () => calls.push('remove'),
  } as unknown as MediaQueryList;

  safeMediaQueryListener(modern, () => {})();

  assert.deepEqual(calls, ['add', 'remove']);
});

test('a null MediaQueryList is a no-op', () => {
  assert.doesNotThrow(() => safeMediaQueryListener(null, () => {})());
});

test('querySelectorSafe returns null rather than throwing on no match', () => {
  const doc = { querySelector: () => null } as unknown as Document;
  assert.equal(querySelectorSafe('#missing', doc), null);
});

// ── Static guard ───────────────────────────────────────────────────────────

/**
 * These receivers are all legitimately `undefined` at runtime:
 * `navigator.serviceWorker` is absent on insecure origins and in some
 * webviews, `visualViewport` is desktop-Chrome-absent, and the orientation /
 * connection APIs are vendor-specific. A bare `.addEventListener` on any of
 * them is a crash waiting for the right browser.
 */
const OPTIONAL_RECEIVERS =
  /(navigator\.serviceWorker|window\.visualViewport|visualViewport|screen\.orientation|navigator\.connection)\s*(\?)?\s*\.\s*addEventListener/g;

const ROOT = process.cwd();
const SELF = path.join('tests', 'dom-guards.test.ts');

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', '.git', '.next', 'dist', 'build'].includes(e.name)) continue;
      walk(p, out);
    } else if (/\.(ts|tsx)$/.test(e.name) && !e.name.endsWith('.d.ts')) {
      out.push(p);
    }
  }
  return out;
}

/** Blank comments so prose mentioning these APIs is not flagged. */
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');
}

test('no component calls addEventListener on an optional receiver without a guard', () => {
  const offenders: string[] = [];

  for (const dir of ['src', 'mobile', 'apps']) {
    const full = path.join(ROOT, dir);
    if (!fs.existsSync(full)) continue;

    for (const file of walk(full)) {
      const rel = path.relative(ROOT, file);
      if (rel === SELF) continue;

      const src = stripComments(fs.readFileSync(file, 'utf8'));
      OPTIONAL_RECEIVERS.lastIndex = 0;

      let m: RegExpExecArray | null;
      while ((m = OPTIONAL_RECEIVERS.exec(src)) !== null) {
        // group 2 === '?' means it is optional-chained, which is the guard.
        if (m[2] === '?') continue;
        const line = src.slice(0, m.index).split('\n').length;
        offenders.push(`${rel}:${line} :: ${m[1]}.addEventListener(...)`);
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `unguarded addEventListener on an optional receiver:\n${offenders.join('\n')}`,
  );
});

test('the guard regex actually detects the unguarded form', () => {
  // Guards the guard: if the scanner silently stopped matching, the test above
  // would pass while checking nothing.
  const bad = stripComments('navigator.serviceWorker.addEventListener("x", f);');
  OPTIONAL_RECEIVERS.lastIndex = 0;
  assert.notEqual(OPTIONAL_RECEIVERS.exec(bad), null);

  const good = stripComments('navigator.serviceWorker?.addEventListener("x", f);');
  OPTIONAL_RECEIVERS.lastIndex = 0;
  const m = OPTIONAL_RECEIVERS.exec(good);
  assert.notEqual(m, null);
  assert.equal(m![2], '?', 'optional-chained form must be recognised');
});