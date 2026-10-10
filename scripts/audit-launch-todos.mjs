#!/usr/bin/env node
/**
 * @fileOverview Pre-launch TODO audit.
 *
 * A portable `grep -rn 'TODO(before launch)' src/`. Written in Node because grep
 * is NOT on PATH on every platform this repo is developed on - on Windows it is
 * absent by default even when Git is installed, because Git's usr/bin is not
 * added to PATH - so an npm script that shells out to grep fails on the first
 * run. Node is guaranteed to exist for a Node project.
 *
 * Exit 0 always. This is a report, not a gate: the hard invariant (exactly two
 * markers, both attached to their field declaration) is enforced by
 * tests/prelaunch-todos.test.ts, which `npm test` runs before this.
 *
 * Usage: node scripts/audit-launch-todos.mjs [dir]
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const dir = process.argv[2] ? join(root, process.argv[2]) : join(root, 'src');

/*
 * A marker is `TODO(before launch):` with the colon. Prose that merely names the
 * tag uses no colon and must not be counted, or the report drifts as
 * documentation is edited. Must stay in sync with tests/prelaunch-todos.test.ts.
 */
const MARKER = /TODO\(before launch\):/;
const SOURCE_EXT = /\.(tsx?|jsx?|mjs)$/;

function walk(target, out = []) {
  let entries;
  try {
    entries = readdirSync(target);
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    const full = join(target, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (SOURCE_EXT.test(entry)) out.push(full);
  }
  return out;
}

const matches = [];
for (const file of walk(dir)) {
  const rel = relative(root, file).split('\\').join('/');
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      if (!MARKER.test(line)) return;
      matches.push({ where: `${rel}:${i + 1}`, line: line.trim() });
    });
}

console.log(`\nPre-launch TODO audit  —  ${matches.length} outstanding TODO(before launch) marker(s) in ${dir === root ? 'src/' : relative(root, dir)}\n`);

if (matches.length === 0) {
  console.log('  none - every placeholder in this tree has been resolved.');
} else {
  const width = Math.max(...matches.map((m) => m.where.length));
  for (const { where, line } of matches) {
    console.log(`  ${where.padEnd(width)}  ${line}`);
  }
  console.log(
    '\n  These are unreleased placeholders. Nothing above should still be present on launch day:\n' +
      '  each one is a URL or credential that 404s or fails in production while every\n' +
      '  automated gate stays green, because check:links skips external hosts and the\n' +
      '  unit tests assert the count rather than the value.',
  );
}

console.log(
  `\n  Note: this step reports. The gate is tests/prelaunch-todos.test.ts, which pins\n` +
    `  the count and requires each marker to sit on its field declaration.\n`,
);

process.exit(0);
