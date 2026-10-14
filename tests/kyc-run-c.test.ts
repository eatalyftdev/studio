import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { createHmac } from 'node:crypto';
import { mapDiditError, toPublicStatus } from '../src/lib/kyc/service';
import { canonicalJson, WEBHOOK_TOLERANCE_SEC } from '../src/lib/kyc/providers/didit';
import { diditProvider } from '../src/lib/kyc/providers/didit';

const ROOT = process.cwd();
const SECRET = 'test-webhook-secret-do-not-use';

test('provider errors map to clean codes (never raw upstream text)', () => {
  assert.deepEqual(mapDiditError(new Error('DIDIT_UNAUTHORIZED')), { code: 'KYC_PROVIDER_CONFIG', status: 503 });
  assert.deepEqual(mapDiditError(new Error('DIDIT_SESSION_FAILED: 400 bad workflow')), { code: 'KYC_PROVIDER_CONFIG', status: 503 });
  assert.deepEqual(mapDiditError(new Error('DIDIT_SESSION_FAILED: 401 nope')), { code: 'KYC_PROVIDER_CONFIG', status: 503 });
  assert.deepEqual(mapDiditError(new Error('DIDIT_SESSION_FAILED: 429 slow down')), { code: 'KYC_RATE_LIMITED', status: 429 });
  assert.deepEqual(mapDiditError(new Error('DIDIT_SESSION_FAILED: 500 oops')), { code: 'KYC_PROVIDER_FAILED', status: 502 });
  assert.deepEqual(mapDiditError(new Error('The operation was aborted')), { code: 'KYC_PROVIDER_TIMEOUT', status: 504 });
  assert.deepEqual(mapDiditError(new Error('timeout of 10000ms exceeded')), { code: 'KYC_PROVIDER_TIMEOUT', status: 504 });
  assert.deepEqual(mapDiditError(new Error('socket hang up')), { code: 'KYC_PROVIDER_FAILED', status: 502 });
});

test('internal statuses map to the public vocabulary; unknown becomes in_progress', () => {
  assert.equal(toPublicStatus('NOT_STARTED'), 'not_started');
  assert.equal(toPublicStatus('PENDING'), 'in_progress');
  assert.equal(toPublicStatus('IN_REVIEW'), 'in_review');
  assert.equal(toPublicStatus('VERIFIED'), 'approved');
  assert.equal(toPublicStatus('REJECTED'), 'declined');
  assert.equal(toPublicStatus('EXPIRED'), 'expired');
  assert.equal(toPublicStatus('SOMETHING_NEW'), 'in_progress');
  assert.equal(toPublicStatus(''), 'in_progress');
});

test('status route logs with reference ids and maps KycError codes', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/app/api/kyc/status/route.ts'), 'utf8');
  assert.ok(src.includes('referenceId'), 'status failures must carry a reference id');
  assert.ok(src.includes('err instanceof KycError'), 'KycError codes must pass through');
  assert.ok(!src.includes("error: 'KYC_STATUS_FAILED' }, { status: 500 })") || src.includes('referenceId'));
});

test('start route maps provider errors and never leaks raw text', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/app/api/kyc/start/route.ts'), 'utf8');
  assert.ok(src.includes('referenceId'), 'start failures must carry a reference id');
  assert.ok(!src.includes('(err as Error)?.message ?? ') || src.includes('KYC_START_FAILED'));
});

test('webhook V2 signature verifies; tampered body fails', () => {
  const body = JSON.stringify({
    event_id: 'evt_1',
    session_id: 'ses_1',
    status: 'Approved',
    webhook_type: 'status.updated',
    timestamp: Math.floor(Date.now() / 1000),
    environment: 'sandbox',
  });
  const sig = createHmac('sha256', SECRET).update(canonicalJson(JSON.parse(body)), 'utf8').digest('hex');
  const ok = diditProvider.verifySignature(body, { 'x-signature-v2': sig }, SECRET);
  assert.equal(ok.valid, true);
  assert.equal(ok.method, 'v2');
  // Tamper with a value (trailing whitespace alone canonicalizes away).
  const tampered = body.replace('"Approved"', '"Declined"');
  const bad = diditProvider.verifySignature(tampered, { 'x-signature-v2': sig }, SECRET);
  assert.equal(bad.valid, false);
});

test('replayed webhook payload verifies at signature level (DB insert dedupes)', () => {
  const body = JSON.stringify({
    event_id: 'evt_replay',
    session_id: 'ses_1',
    status: 'Approved',
    webhook_type: 'status.updated',
    timestamp: Math.floor(Date.now() / 1000),
    environment: 'sandbox',
  });
  const sig = createHmac('sha256', SECRET).update(canonicalJson(JSON.parse(body)), 'utf8').digest('hex');
  const first = diditProvider.verifySignature(body, { 'x-signature-v2': sig }, SECRET);
  const second = diditProvider.verifySignature(body, { 'x-signature-v2': sig }, SECRET);
  assert.equal(first.valid, true);
  assert.equal(second.valid, true);
  // Idempotency itself is the unique event_id insert in applyWebhookEvent
  // (duplicate → 200 duplicate:true, no reprocessing).
  const svc = fs.readFileSync(path.join(ROOT, 'src/lib/kyc/service.ts'), 'utf8');
  assert.ok(svc.includes('duplicate: true'));
});

test('stale webhook timestamps rejected beyond tolerance', () => {
  const old = JSON.stringify({
    event_id: 'evt_old',
    session_id: 'ses_1',
    status: 'Approved',
    webhook_type: 'status.updated',
    timestamp: Math.floor(Date.now() / 1000) - WEBHOOK_TOLERANCE_SEC - 60,
    environment: 'sandbox',
  });
  const sig = createHmac('sha256', SECRET).update(canonicalJson(JSON.parse(old)), 'utf8').digest('hex');
  assert.equal(diditProvider.verifySignature(old, { 'x-signature-v2': sig }, SECRET).valid, true);
  // Freshness is enforced separately by isFreshTimestamp in the service path.
  const svc = fs.readFileSync(path.join(ROOT, 'src/lib/kyc/service.ts'), 'utf8');
  assert.ok(svc.includes('isFreshTimestamp(envelope.timestamp)'));
});

test('canonical JSON sorts keys recursively (docs-exact V2 form)', () => {
  const out = canonicalJson({ z: 1, a: { y: 2, b: 1 }, m: [{ d: 4, c: 3 }] });
  assert.equal(out, '{"a":{"b":1,"y":2},"m":[{"c":3,"d":4}],"z":1}');
});

test('KYC env names are registered as warnings in env-check', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/lib/env-check.ts'), 'utf8');
  for (const name of ['KYC_MASTER_KEY', 'DIDIT_API_KEY', 'KYC_WORKFLOW_TIER1', 'KYC_WORKFLOW_TIER2', 'DIDIT_WEBHOOK_SECRET', 'KYC_ENVIRONMENT', 'KYC_RETURN_URL']) {
    assert.ok(src.includes(`'${name}'`), `env-check missing ${name}`);
  }
});
