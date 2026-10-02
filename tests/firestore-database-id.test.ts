import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

/**
 * The live Firestore database on this project is the NAMED instance
 * `eatalyft` (ENTERPRISE, europe-west4). There is NO `(default)` database.
 *
 * Every SDK entry point must therefore pass the database ID explicitly. A
 * call that omits it silently targets `(default)` and fails with NOT_FOUND,
 * which looks like "empty data" rather than a config bug — so this is a
 * silent, high-cost failure mode worth guarding in CI.
 */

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

const SCAN_DIRS = ['src', 'mobile', 'apps'].filter((d) => fs.existsSync(path.join(ROOT, d)));
const FILES = SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d)));

test('the named database constant is `eatalyft`', () => {
  const mod = fs.readFileSync(path.join(ROOT, 'src/lib/firebase/database-id.ts'), 'utf8');
  assert.match(mod, /FIRESTORE_DATABASE_ID\s*=\s*'eatalyft'/);
});

test('firebase.json deploys rules/indexes to the named database', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));
  assert.ok(Array.isArray(cfg.firestore), 'firestore must be the array form to target a named database');
  const entry = cfg.firestore.find((f: any) => f.database === 'eatalyft');
  assert.ok(entry, 'no firestore entry with database "eatalyft"');
  assert.equal(entry.rules, 'firestore.rules');
  assert.equal(entry.indexes, 'firestore.indexes.json');
});

test('no Firestore client init omits the database ID', () => {
  const offenders: string[] = [];
  const re = /getFirestore\(\s*([A-Za-z0-9_.()\s]*?)\s*\)/g;
  for (const f of FILES) {
    const src = fs.readFileSync(f, 'utf8');
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
      const args = m[1].trim();
      // Zero-arg getFirestore() is the dangerous default.
      if (args === '') offenders.push(`${path.relative(ROOT, f)} :: getFirestore()`);
    }
  }
  assert.deepEqual(offenders, [], `these calls target (default):\n${offenders.join('\n')}`);
});

test('server Firestore accessors both pass the database ID', () => {
  const admin = fs.readFileSync(path.join(ROOT, 'src/lib/firebase-admin.ts'), 'utf8');
  assert.match(admin, /getFirestore\(app,\s*firestoreDatabaseId\(\)\)/);

  const ai = fs.readFileSync(path.join(ROOT, 'src/ai/firebase.ts'), 'utf8');
  assert.match(ai, /getFirestore\(app,\s*firestoreDatabaseId\(\)\)/);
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