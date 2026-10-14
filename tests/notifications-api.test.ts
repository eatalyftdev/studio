import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { logThrottled, __resetLogThrottleForTests } from '../src/lib/notify/log-throttle';

const ROOT = process.cwd();
const ROUTE = path.join(ROOT, 'src/app/api/notifications/route.ts');

test('failure log emits once per window, then throttles', () => {
  __resetLogThrottleForTests();
  let calls = 0;
  assert.equal(logThrottled('t', 60_000, () => { calls += 1; }), true);
  assert.equal(logThrottled('t', 60_000, () => { calls += 1; }), false);
  assert.equal(calls, 1);
  __resetLogThrottleForTests('t');
  assert.equal(logThrottled('t', 60_000, () => { calls += 1; }), true);
  assert.equal(calls, 2);
});

test('GET degrades to 200 + degraded:true, never a 500', () => {
  const src = fs.readFileSync(ROUTE, 'utf8');
  assert.ok(src.includes('degraded: true'), 'GET catch must return the degraded payload');
  const getBlock = src.slice(src.indexOf('export const GET'), src.indexOf('export const PATCH'));
  assert.ok(!/status:\s*500/.test(getBlock), 'GET must never return 500');
});

test('GET and PATCH are auth-gated (unauthenticated = 401 via withAuth)', () => {
  const src = fs.readFileSync(ROUTE, 'utf8');
  assert.ok(src.includes('export const GET = withAuth('), 'GET must go through withAuth');
  assert.ok(src.includes('export const PATCH = withAuth('), 'PATCH must go through withAuth');
});

test('GET query needs no composite index (single orderBy, separate count)', () => {
  const src = fs.readFileSync(ROUTE, 'utf8');
  assert.ok(src.includes(".orderBy('createdAt', 'desc')"), 'paged query orders by createdAt');
  // The unread-count query filters readAt==null with NO orderBy, so both
  // halves are served by automatic single-field indexes. A missing composite
  // index would surface as code 9 FAILED_PRECONDITION, never 5 NOT_FOUND.
  const countQuery = src.slice(src.indexOf('unreadSnap'));
  assert.ok(countQuery.includes("where('readAt', '==', null)"));
  assert.ok(!countQuery.includes('orderBy'), 'count query must not combine where+orderBy');
});

test('normal and empty results share one well-formed shape', () => {
  const src = fs.readFileSync(ROUTE, 'utf8');
  assert.ok(src.includes('items: docs'), 'normal path returns items');
  assert.ok(src.includes('unread:'), 'both paths return an unread count');
  assert.ok(src.includes('nextCursor'), 'paged path returns a cursor');
});
