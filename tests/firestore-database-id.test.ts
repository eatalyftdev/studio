import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

/**
 * The live Firestore database on project studio-5970129460-290fb is
 * `(default)` (STANDARD) — verified via `firebase firestore:databases:list`,
 * which reports exactly one database. An earlier revision of this file
 * asserted the opposite (a named `eatalyft` instance, ENTERPRISE,
 * europe-west4, with no `(default)`), because the audit had been run against
 * project `eatalyft237` — a DIFFERENT project that does have such a database.
 * That single wrong project ID inverted every conclusion below.
 *
 * Because `(default)` is also the SDK default, omitting the ID is harmless
 * here. The ID is still required to be passed explicitly so the target can
 * never drift via an environment override, and so this guard keeps a single
 * canonical source of truth if the project ever adopts a named database.
 *
 * The previous version of this guard used
 *   /getFirestore\(\s*([A-Za-z0-9_.()\s]*?)\s*\)/g
 * whose character class excludes commas. A correct call like
 *   getFirestore(app, firestoreDatabaseId())
 * therefore never matched, and `getFirestore(app)` matched but was only
 * rejected when the captured argument list was empty — so the one-arg form
 * passed. parseArgs() below does balanced-paren extraction and splits on
 * top-level commas, so both forms are caught.
 */

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['node_modules', '.git', '.next', 'dist', 'build', 'coverage'].includes(e.name)) continue;
      walk(p, out);
    } else if (/\.(ts|tsx)$/.test(e.name) && !e.name.endsWith('.d.ts')) {
      out.push(p);
    }
  }
  return out;
}

const SCAN_DIRS = ['src', 'mobile', 'apps', 'scripts', 'tests'].filter((d) =>
  fs.existsSync(path.join(ROOT, d)),
);

/** This file necessarily contains the call names it searches for, so scanning
 *  it would report its own template literals as offenders. */
const SELF = path.join('tests', 'firestore-database-id.test.ts');

/**
 * The Firestore emulator rules suite talks to a LOCAL emulator through
 * `@firebase/rules-unit-testing`, whose `.firestore()` is a test context (it
 * takes no database id and never reaches the live project), so it is out of
 * scope for this guard.
 */
const RULES_DIR = path.join('tests', 'rules') + path.sep;

const FILES = SCAN_DIRS.flatMap((d) =>
  walk(path.join(ROOT, d)).filter((f) => {
    const rel = path.relative(ROOT, f);
    return rel !== SELF && !rel.startsWith(RULES_DIR);
  }),
);

/**
 * Given `src` and the index of an opening `(`, return the argument strings
 * split on top-level commas, plus the index just past the matching `)`.
 * Returns null when the parentheses are unbalanced (e.g. the `(` sits inside
 * a string or comment, which we then treat as "not a call site").
 */
function parseArgs(src: string, openIdx: number): { args: string[]; end: number } | null {
  let depth = 0;
  let quote: string | null = null;
  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === '\\') { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') {
      depth--;
      if (depth === 0) {
        const inner = src.slice(openIdx + 1, i);
        const args: string[] = [];
        let d = 0;
        let q: string | null = null;
        let cur = '';
        for (let j = 0; j < inner.length; j++) {
          const c = inner[j];
          if (q) {
            if (c === '\\') { cur += c + (inner[j + 1] ?? ''); j++; continue; }
            if (c === q) q = null;
            cur += c;
            continue;
          }
          if (c === '"' || c === "'" || c === '`') { q = c; cur += c; continue; }
          if (c === '(' || c === '[' || c === '{') { d++; cur += c; continue; }
          if (c === ')' || c === ']' || c === '}') { d--; cur += c; continue; }
          if (c === ',' && d === 0) { args.push(cur); cur = ''; continue; }
          cur += c;
        }
        if (cur.trim() !== '' || args.length > 0) args.push(cur);
        return { args: args.map((a) => a.trim()), end: i + 1 };
      }
    }
  }
  return null;
}

interface CallSite {
  callee: string;
  args: string[];
  file: string;
  line: number;
}

/**
 * Blank out comments while preserving byte offsets and line breaks, so that
 * a call mentioned in prose (`// getFirestore() alone targets (default)`)
 * is not mistaken for a real call site and reported line numbers stay exact.
 */
function stripComments(src: string): string {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];
    if (ch === '/' && next === '/') {
      while (i < n && src[i] !== '\n') { out += ' '; i++; }
      continue;
    }
    if (ch === '/' && next === '*') {
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        out += src[i] === '\n' ? '\n' : ' ';
        i++;
      }
      out += '  ';
      i += 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/** Minimum arity before the database ID can possibly be present. */
const REQUIRED_ARITY: Record<string, number> = {
  'getFirestore': 2, // (app, databaseId)
  'initializeFirestore': 3, // (app, settings, databaseId)
  // Namespaced compat form: app.firestore(databaseId). firebase-admin's
  // App.firestore() also defaults to (default) when called with no args,
  // which is exactly how scripts/firebase-export.ts got it wrong.
  '.firestore': 1,
};

function findCallSites(src: string, callee: string, file: string): CallSite[] {
  const out: CallSite[] = [];
  const needle = callee === '.firestore' ? '.firestore(' : `${callee}(`;
  // Offset from `idx` to the opening paren. For BOTH forms the needle starts
  // at the same place `callee` does (`getFirestore(` / `.firestore(`), so the
  // paren always sits at idx + callee.length. Using 1 for the dot form made
  // parseArgs() start mid-identifier, so `app.firestore()` was parsed as
  // ['irestore('] — one fake arg, which silently defeated the guard below.
  const nameLen = callee.length;
  let idx = src.indexOf(needle);
  while (idx !== -1) {
    // Reject method-style false hits like `mygetFirestore(`.
    const before = idx > 0 ? src[idx - 1] : '';
    const isDotForm = callee === '.firestore';
    if (isDotForm || !/[A-Za-z0-9_$.]/.test(before)) {
      // Skip declarations: `function getFirestore(` / `async function getFirestore(`.
      const prefix = src.slice(Math.max(0, idx - 40), idx);
      const isDeclaration = /\bfunction\s+\*?\s*$/.test(prefix);
      if (!isDeclaration) {
        const open = idx + nameLen;
        const parsed = parseArgs(src, open);
        if (parsed) {
          const line = src.slice(0, idx).split('\n').length;
          out.push({ callee, args: parsed.args, file, line });
        }
      }
    }
    idx = src.indexOf(needle, idx + 1);
  }
  return out;
}

const allCallSites = FILES.flatMap((f) => {
  const src = stripComments(fs.readFileSync(f, 'utf8'));
  const rel = path.relative(ROOT, f);
  return Object.keys(REQUIRED_ARITY).flatMap((callee) => findCallSites(src, callee, rel));
});

test('parseArgs splits on top-level commas only', () => {
  const p = parseArgs('getFirestore(app, firestoreDatabaseId())', 'getFirestore'.length);
  assert.ok(p);
  assert.deepEqual(p.args, ['app', 'firestoreDatabaseId()']);
});

test('parseArgs keeps commas nested inside arguments', () => {
  const p = parseArgs('initializeFirestore(app, {a: 1, b: 2}, dbId)', 'initializeFirestore'.length);
  assert.ok(p);
  assert.deepEqual(p.args, ['app', '{a: 1, b: 2}', 'dbId']);
});

test('parseArgs ignores commas inside strings', () => {
  const p = parseArgs(`getFirestore(app, 'a,b')`, 'getFirestore'.length);
  assert.ok(p);
  assert.deepEqual(p.args, ['app', "'a,b'"]);
});

test('the scanner really does flag a one-arg getFirestore(app)', () => {
  // Guards the guard: if the detector ever stops catching this form the
  // whole file silently becomes a no-op.
  const sites = findCallSites('const db = getFirestore(app);', 'getFirestore', 'fixture.ts');
  assert.equal(sites.length, 1);
  assert.equal(sites[0].args.length, 1);
  assert.ok(sites[0].args.length < REQUIRED_ARITY.getFirestore!);
});

test('the scanner really does flag a zero-arg getFirestore()', () => {
  const sites = findCallSites('const db = getFirestore();', 'getFirestore', 'fixture.ts');
  assert.equal(sites.length, 1);
  assert.equal(sites[0].args.length, 0);
});

test('the scanner accepts the correct two-arg form', () => {
  const sites = findCallSites(
    'const db = getFirestore(app, firestoreDatabaseId());',
    'getFirestore',
    'fixture.ts',
  );
  assert.equal(sites.length, 1);
  assert.ok(sites[0].args.length >= REQUIRED_ARITY.getFirestore!);
});

test('the scanner does not double-count method-style false hits', () => {
  const sites = findCallSites('mygetFirestore(app)', 'getFirestore', 'fixture.ts');
  assert.equal(sites.length, 0);
});

test('every getFirestore call passes a database ID', () => {
  const need = REQUIRED_ARITY.getFirestore!;
  const offenders = allCallSites
    .filter((c) => c.callee === 'getFirestore' && c.args.length < need)
    .map((c) => `${c.file}:${c.line} :: getFirestore(${c.args.join(', ')}) targets (default)`);
  assert.deepEqual(
    offenders,
    [],
    `these calls target (default):\n${offenders.join('\n')}`,
  );
});

test('every initializeFirestore call passes a database ID', () => {
  const need = REQUIRED_ARITY.initializeFirestore!;
  const offenders = allCallSites
    .filter((c) => c.callee === 'initializeFirestore' && c.args.length < need)
    .map(
      (c) =>
        `${c.file}:${c.line} :: initializeFirestore(${c.args.join(', ')}) targets (default)`,
    );
  assert.deepEqual(
    offenders,
    [],
    `these calls target (default):\n${offenders.join('\n')}`,
  );
});

test('every namespaced app.firestore() call passes a database ID', () => {
  const offenders = allCallSites
    .filter((c) => c.callee === '.firestore' && c.args.length < REQUIRED_ARITY['.firestore']!)
    .map((c) => `${c.file}:${c.line} :: .firestore(${c.args.join(', ')}) targets (default)`);
  assert.deepEqual(
    offenders,
    [],
    `these calls target (default):\n${offenders.join('\n')}`,
  );
});

test('the scanner ignores call sites that only appear in comments', () => {
  const src = stripComments('// getFirestore() alone targets (default)\nconst a = 1;');
  assert.equal(findCallSites(src, 'getFirestore', 'fixture.ts').length, 0);
});

test('the scanner ignores function declarations', () => {
  assert.equal(findCallSites('export function getFirestore() {', 'getFirestore', 'f.ts').length, 0);
});

test('the scanner flags a bare app.firestore() call', () => {
  const sites = findCallSites('getFirebaseAdmin().firestore();', '.firestore', 'f.ts');
  assert.equal(sites.length, 1);
  assert.ok(sites[0].args.length < REQUIRED_ARITY['.firestore']!);
});

/**
 * Table-driven coverage of the guard, added after the `(default)` migration.
 *
 * Each row is a construction that really appears in this codebase, run through
 * the exact same scanner the repo-wide assertion uses. `flagged` states whether
 * the scanner MUST report it. This pins the behaviour the earlier
 * arg-count heuristics got wrong, and proves the one-arg
 * `getFirestore(app)` form is caught rather than only the zero-arg form.
 */
const GUARD_CASES: Array<{ code: string; flagged: boolean; why: string }> = [
  { code: 'const db = getFirestore();', flagged: true, why: 'zero args - silently targets (default)' },
  { code: 'const db = getFirestore(app);', flagged: true, why: 'ONE-ARG: app but no databaseId' },
  { code: 'const db = initializeFirestore(app, settings);', flagged: true, why: 'missing databaseId' },
  { code: 'const db = getFirebaseAdmin().firestore();', flagged: true, why: 'app.firestore() with no args' },
  { code: 'const db = getFirestore(app, "(default)");', flagged: false, why: 'explicit database id' },
  { code: 'const db = getFirestore(app, firestoreDatabaseId());', flagged: false, why: 'resolved database id' },
  { code: 'const db = initializeFirestore(app, settings, "(default)");', flagged: false, why: 'explicit database id' },
  { code: 'const db = getFirebaseAdmin().firestore(firestoreDatabaseId());', flagged: false, why: 'explicit database id' },
];

test('the database-id guard flags every unsafe construction and no safe one', () => {
  const failures: string[] = [];

  for (const c of GUARD_CASES) {
    const src = stripComments(c.code);
    const caught = Object.entries(REQUIRED_ARITY).some(([callee, need]) =>
      findCallSites(src, callee, 'fixture.ts').some((s) => s.args.length < need),
    );

    if (caught !== c.flagged) {
      failures.push(
        `${c.flagged ? 'MISSED (should flag)' : 'FALSE POSITIVE (should pass)'}: ${c.code}\n    ${c.why}`,
      );
    }
  }

  assert.deepEqual(failures, [], `guard misclassified:\n${failures.join('\n')}`);
});

test('the database constant matches the real deployed database', () => {
  // studio-5970129460-290fb has exactly ONE Firestore database: `(default)`,
  // per `firebase firestore:databases:list`. The old `'eatalyft'` constant
  // pointed at a database that exists only in project eatalyft237, so every
  // read and write failed NOT_FOUND while surfacing as "empty data".
  const mod = fs.readFileSync(path.join(ROOT, 'src/lib/firebase/database-id.ts'), 'utf8');
  assert.match(mod, /FIRESTORE_DATABASE_ID\s*=\s*'\(default\)'/);
});

test('firebase.json deploys rules/indexes to the default database', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));
  // The object (non-array) form is what targets `(default)`. The array form is
  // only for multi-database projects and requires an explicit `database` key.
  assert.ok(
    !Array.isArray(cfg.firestore),
    'firestore must be the object form to target the default database',
  );
  assert.equal(cfg.firestore.rules, 'firestore.rules');
  assert.equal(cfg.firestore.indexes, 'firestore.indexes.json');
  assert.equal(
    cfg.firestore.database,
    undefined,
    'the object form must not pin a database name; `eatalyft` exists only in project eatalyft237',
  );
});

test('no source file still targets the eatalyft237 database', () => {
  // Scoped to database-ID contexts only. A bare `'eatalyft'` string is
  // legitimate elsewhere (the X-Service header value, the weak-password
  // denylist), so this must not flag those. JSON keys may be quoted, hence
  // the optional quotes around `database`.
  const STALE = [
    /DATABASE_ID[^\n]*?['"]eatalyft['"]/,
    /(?:getFirestore|initializeFirestore)\([^)]*?['"]eatalyft['"]/,
    /["']?\bdatabase["']?\s*:\s*['"]eatalyft['"]/,
    /databases\/eatalyft/,
  ];
  const offenders: string[] = [];
  for (const f of FILES) {
    const stripped = stripComments(fs.readFileSync(f, 'utf8'));
    if (STALE.some((re) => re.test(stripped))) offenders.push(f);
  }
  assert.deepEqual(
    offenders,
    [],
    `still targets the wrong project's database: ${offenders.join(', ')}`,
  );
});

test('no Firestore-initialising file mentions the eatalyft literal at all', () => {
  // Regexes cannot follow an alias (`const id = 'eatalyft'; getFirestore(app, id)`),
  // so this is the backstop: in any file that touches Firestore init, the bare
  // literal must not appear at all. Files that merely mention "eatalyft" as a
  // brand string without initialising Firestore are unaffected.
  const INIT = /(?:getFirestore|initializeFirestore|firestoreDatabaseId|FIRESTORE_DATABASE_ID|getFirebaseAdmin\(\)\.firestore)/;
  const offenders: string[] = [];
  for (const f of FILES) {
    const stripped = stripComments(fs.readFileSync(f, 'utf8'));
    if (INIT.test(stripped) && /['"]eatalyft['"]/.test(stripped)) offenders.push(f);
  }
  assert.deepEqual(
    offenders,
    [],
    `Firestore init file(s) still mention the wrong database literal: ${offenders.join(', ')}`,
  );
});

test('server Firestore accessors both pass the database ID', () => {
  const admin = fs.readFileSync(path.join(ROOT, 'src/lib/firebase-admin.ts'), 'utf8');
  assert.match(admin, /getFirestore\(app,\s*(firestoreDatabaseId\(\)|dbId)\)/);
  // RUN C: production refuses to serve a non-(default) database id loudly
  // instead of failing every read with 5 NOT_FOUND.
  assert.ok(admin.includes('FATAL: resolved database id'), 'production guard must throw on a wrong database id');

  // RUN C: src/ai/firebase.ts no longer initializes Firestore itself — its
  // getDb() delegates to the single canonical accessor above, so database
  // selection (and the production guard) lives in exactly one place.
  const ai = fs.readFileSync(path.join(ROOT, 'src/ai/firebase.ts'), 'utf8');
  assert.ok(ai.includes('getAdminFirestore()'), 'ai/firebase getDb must delegate to getAdminFirestore');
  assert.ok(!/getFirestore\(/.test(ai), 'ai/firebase must not call getFirestore directly anymore');
});

test('mobile and app packages pass the database ID', () => {
  const mobile = fs.readFileSync(path.join(ROOT, 'mobile/shared/firebase.ts'), 'utf8');
  assert.match(mobile, /getFirestore\(app,\s*FIRESTORE_DATABASE_ID\)/);

  const realtor = path.join(ROOT, 'apps/eatalyft-realtor/lib/firebase.ts');
  if (fs.existsSync(realtor)) {
    assert.match(fs.readFileSync(realtor, 'utf8'), /getFirestore\(app,\s*FIRESTORE_DATABASE_ID\)/);
  }
});

test('the database ID is declared in .env.example for all three runtimes', () => {
  const env = fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8');
  for (const k of [
    'FIREBASE_DATABASE_ID=',
    'NEXT_PUBLIC_FIREBASE_DATABASE_ID=',
    'EXPO_PUBLIC_FIREBASE_DATABASE_ID=',
  ]) {
    assert.ok(env.includes(k), `.env.example missing ${k}`);
  }
});