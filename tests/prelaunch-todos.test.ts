import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Pre-launch TODO guard.
 *
 * Placeholder config values are the one class of defect no other gate can see:
 * `npm run check:links` only walks `src/` and skips external hosts, so
 * `https://apps.apple.com/eatalyft` passes link checking while 404-ing for every
 * visitor who taps the footer badge.
 *
 * These tests make the placeholder audible instead of silent. The invariant that
 * matters is that each marker sits on the same line as the field it describes -
 * a release-time `grep -rn 'TODO(before launch)' src/` then prints the offending
 * value without anyone having to open the file.
 *
 * `tests/` is excluded from tsconfig.json (production scope), so this file is
 * covered by the unit test runner, not `tsc --noEmit`.
 */

const root = resolve(import.meta.dirname, '..');

/** Config files whose launch-blocking placeholders must stay greppable. */
const WATCHED = [
  'src/lib/app-links.ts',
] as const;

/**
 * A marker is `TODO(before launch):` with the colon. Prose that merely names the
 * tag (comments elsewhere in these files) uses no colon and must not be counted,
 * or the tally drifts as documentation is edited.
 */
const MARKER = /TODO\(before launch\):/;

const countMarkers = (source: string): number =>
  source.split('\n').filter((line) => MARKER.test(line)).length;

test('watched config files exist', () => {
  for (const file of WATCHED) {
    assert.ok(existsSync(resolve(root, file)), `watched file missing: ${file}`);
  }
});

test('every marker sits on the same line as the field it describes', () => {
  const orphans: string[] = [];

  for (const file of WATCHED) {
    const lines = readFileSync(resolve(root, file), 'utf8').split('\n');
    const markerLines = lines
      .map((line, i) => ({ line, i }))
      .filter(({ line }) => MARKER.test(line))
      .map(({ i }) => i + 1);

    for (const lineNo of markerLines) {
      const line = lines[lineNo - 1];
      const isAttachedToField = /^\s*export const [A-Z_]+/.test(line);
      if (!isAttachedToField) orphans.push(`${file}:${lineNo}: ${line.trim()}`);
    }
  }

  assert.deepEqual(
    orphans,
    [],
    'These TODO(before launch) markers are not attached to a field declaration, so\n' +
      'they will not surface in a release-time grep next to the value they flag:\n' +
      orphans.map((o) => `  ${o}`).join('\n'),
  );
});

test('outstanding launch TODO count is exactly the two unpublished store listings', () => {
  const counts = new Map<string, number>();

  for (const file of WATCHED) {
    const n = countMarkers(readFileSync(resolve(root, file), 'utf8'));
    if (n > 0) counts.set(file, n);
  }

  // This is the number a release audit has to drive to 0. It is asserted rather
  // than reported so that quietly deleting a marker to clear the build fails
  // here instead of passing silently.
  assert.deepEqual(
    [...counts.entries()],
    [['src/lib/app-links.ts', 2]],
    'TODO(before launch) count changed. app-links.ts should carry exactly two markers\n' +
      '(APP_STORE_IOS and PLAY_STORE_ANDROID) until both listings are published;\n' +
      'when that happens remove the markers and update this expectation to 0.\n' +
      `observed: ${JSON.stringify([...counts.entries()])}`,
  );
});
