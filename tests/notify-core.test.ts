/**
 * notify-core.test.ts — Phase 1 pure-logic regression tests.
 * Templates, routing matrix, prefs gates, dedupe keys, deep links.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderTemplate } from '../src/lib/notify/templates';
import { DEFAULT_MATRIX, resolveRule } from '../src/lib/notify/matrix';
import { gateSend, inQuietHours, mergePrefs, DEFAULT_PREFS } from '../src/lib/notify/prefs';
import { dedupeKeyFor, resolveDeepLink } from '../src/lib/notify/types';

// ─── templates ───

test('templates render EN and FR with interpolation', () => {
  const en = renderTemplate('order.placed', 'en', { orderId: 'A1', items: '2x Burger', zone: 'Douala', amount: '5000 XAF' });
  assert.ok(en.title.includes('A1'));
  assert.ok(en.body.includes('Douala'));
  const fr = renderTemplate('order.placed', 'fr', { orderId: 'A1', items: '2x Burger', zone: 'Douala', amount: '5000 XAF' });
  assert.ok(fr.title.includes('Nouvelle commande'));
});

test('missing vars interpolate to empty, unknown event falls back', () => {
  const t = renderTemplate('order.placed', 'en', {});
  assert.ok(!t.title.includes('{{'));
  const fb = renderTemplate('nope' as never, 'fr', {});
  assert.equal(fb.title, 'EataLyft');
});

// ─── matrix ───

test('default matrix: order.placed is urgent with dispatch roles', () => {
  const r = resolveRule('order.placed');
  assert.equal(r?.priority, 'urgent');
  assert.ok(r?.roles?.includes('dispatch'));
  assert.ok(r?.channels.includes('inapp'));
});

test('admin overrides merge over defaults; unknown events return null', () => {
  const r = resolveRule('order.delivered', { priority: 'urgent' });
  assert.equal(r?.priority, 'urgent');
  assert.equal(r?.category, 'orders'); // base preserved
  assert.equal(resolveRule('nope' as never), null);
});

test('phase 6 fields (sound, escalateAfterMin, bypass) merge through overrides', () => {
  const r = resolveRule('order.placed', { sound: 'siren.mp3', escalateAfterMin: 3, bypassQuietHours: true });
  assert.equal(r?.sound, 'siren.mp3');
  assert.equal(r?.escalateAfterMin, 3);
  assert.equal(r?.bypassQuietHours, true);
  assert.equal(r?.priority, 'urgent'); // base preserved
  const plain = resolveRule('order.placed');
  assert.equal(plain?.sound, undefined);
  assert.equal(plain?.escalateAfterMin, undefined);
});

// ─── prefs ───

test('quiet hours: overnight window works', () => {
  const q = { enabled: true, start: '22:00', end: '07:00' };
  const night = new Date(2026, 0, 1, 23, 30);
  const morning = new Date(2026, 0, 1, 6, 59);
  const noon = new Date(2026, 0, 1, 12, 0);
  assert.equal(inQuietHours(q, night), true);
  assert.equal(inQuietHours(q, morning), true);
  assert.equal(inQuietHours(q, noon), false);
  assert.equal(inQuietHours({ enabled: false, start: '22:00', end: '07:00' }, night), false);
});

test('gate: category/channel off blocks; inapp exempt from quiet; urgent bypass needs opt-in', () => {
  const night = new Date(2026, 0, 1, 23, 30);
  const prefs = mergePrefs(null);
  assert.equal(gateSend(prefs, 'orders', 'webpush', 'normal', night).reason, 'quiet_hours');
  assert.equal(gateSend(prefs, 'orders', 'inapp', 'normal', night).allowed, true);
  assert.equal(gateSend(prefs, 'orders', 'expo', 'urgent', night).allowed, false); // no opt-in
  const opted = mergePrefs({ urgentBypass: true });
  assert.equal(gateSend(opted, 'orders', 'expo', 'urgent', night).allowed, true);
  const off = mergePrefs({ categories: { orders: false } });
  assert.equal(gateSend(off, 'orders', 'inapp', 'urgent', night).reason, 'category_off');
  assert.equal(DEFAULT_PREFS.locale, 'en');
});

// ─── dedupe + deep links ───

test('dedupe keys are deterministic per user/entity/event', () => {
  const a = dedupeKeyFor({ event: 'order.placed', entityId: 'X1', userId: 'U1' });
  const b = dedupeKeyFor({ event: 'order.placed', entityId: 'X1', userId: 'U1' });
  const c = dedupeKeyFor({ event: 'order.placed', entityId: 'X1', userId: 'U2' });
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('deep links resolve per platform', () => {
  assert.equal(resolveDeepLink('order.placed', 'A1', 'pwa'), '/orders/A1');
  assert.equal(resolveDeepLink('order.placed', 'A1', 'native'), 'eatalyft://orders/A1');
  assert.equal(resolveDeepLink('listing.live', 'L9', 'pwa'), '/listings/L9');
  assert.equal(resolveDeepLink('inquiry.created', 'I2', 'native'), 'eatalyft://realtor/listings/I2');
  assert.equal(resolveDeepLink('kyc.updated', 'x', 'pwa'), '/profile/verify');
  assert.equal(resolveDeepLink('message.received', 'm', 'pwa', { chatId: 'C7' }), '/chat/C7');
});
