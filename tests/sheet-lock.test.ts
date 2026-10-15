import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { acquireSheetLock, __sheetLockCountForTests } from '../src/lib/sheet-lock';

const ROOT = process.cwd();

test('nested overlays reference-count (no early release)', () => {
  assert.equal(__sheetLockCountForTests(), 0);
  const releaseA = acquireSheetLock();
  const releaseB = acquireSheetLock();
  assert.equal(__sheetLockCountForTests(), 2);
  releaseA();
  assert.equal(__sheetLockCountForTests(), 1);
  releaseB();
  assert.equal(__sheetLockCountForTests(), 0);
});

test('double release is idempotent, count never negative', () => {
  const release = acquireSheetLock();
  release();
  release();
  assert.equal(__sheetLockCountForTests(), 0);
});

test('every overlay primitive holds the shared lock', () => {
  for (const file of ['src/components/ui/dialog.tsx', 'src/components/ui/sheet.tsx']) {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.ok(src.includes('useSheetLock'), `${file} must hold the shared sheet lock`);
  }
  const sheet = fs.readFileSync(path.join(ROOT, 'src/components/payments/PaymentSheet.tsx'), 'utf8');
  assert.ok(sheet.includes('useSheetLock(open)'), 'PaymentSheet must use the shared counter');
  assert.ok(!sheet.includes("toggleAttribute('data-sheet-open'"), 'PaymentSheet must not toggle the attribute directly anymore');
});
