import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

/**
 * Emulator-backed Firestore rules tests. Requires the Firestore emulator
 * (Java) — run with `npm run test:rules`. Membership lives in `agencies`
 * (managerId) and `sub_agents` (managedAgencyId); manifest data lives in
 * Supabase only, so any `bus_manifests`/`manifests` path must be denied.
 */
let env: RulesTestEnvironment;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-eatalyft',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

after(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

test('manifest data cannot be read or written through Firestore', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'bus_manifests', 'm1'), { tripId: 't1', totals: { grand: 5000 } });
  });
  const anon = env.unauthenticatedContext().firestore();
  const user = env.authenticatedContext('u1', { role: 'agency_manager' }).firestore();
  await assertFails(getDoc(doc(anon, 'bus_manifests', 'm1')));
  await assertFails(getDoc(doc(user, 'bus_manifests', 'm1')));
  await assertFails(setDoc(doc(user, 'bus_manifests', 'm2'), { tripId: 't1' }));
  await assertFails(setDoc(doc(anon, 'manifests', 'm1'), { tripId: 't1' }));
});

test('bus tickets are never world-readable (PII)', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'bus', 'bk1'), {
      agencyId: 'agencyA',
      userId: 'cust1',
      customerName: 'Rider One',
      customerPhone: '+237600000000',
    });
  });
  const anon = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(anon, 'bus', 'bk1')));
});

test('a user cannot grant themselves a role', async () => {
  const user = env.authenticatedContext('u2').firestore();
  await assertFails(setDoc(doc(user, 'users', 'u2'), { name: 'x', role: 'admin' }));
  await assertSucceeds(setDoc(doc(user, 'users', 'u2'), { name: 'x' }));
  await assertFails(updateDoc(doc(user, 'users', 'u2'), { role: 'super_admin' }));
});

test('agency A cannot read agency B membership', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'sub_agents', 'subA'), { managedAgencyId: 'agencyA', name: 'A' });
    await setDoc(doc(db, 'sub_agents', 'subB'), { managedAgencyId: 'agencyB', name: 'B' });
  });
  // Manager uid == own agency id, so they own 'agencyA' but not 'agencyB'.
  const managerA = env.authenticatedContext('agencyA').firestore();
  await assertSucceeds(getDoc(doc(managerA, 'sub_agents', 'subA')));
  await assertFails(getDoc(doc(managerA, 'sub_agents', 'subB')));
});

test('a sub-agent cannot switch their own agency (no membership escalation)', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'sub_agents', 'subX'), { managedAgencyId: 'agencyA', status: 'active' });
  });
  const subX = env.authenticatedContext('subX', { role: 'sub_agent' }).firestore();
  await assertFails(updateDoc(doc(subX, 'sub_agents', 'subX'), { managedAgencyId: 'agencyB' }));
  await assertSucceeds(updateDoc(doc(subX, 'sub_agents', 'subX'), { status: 'suspended' }));
});

// ── ITEM 6: legitimate paths still work ─────────────────────────────────────

test('a sub-agent can edit their own profile but not role/membership/uid', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'sub_agents', 'subP'), {
      managedAgencyId: 'agencyA', name: 'Old', phone: '000', status: 'active',
    });
  });
  const subP = env.authenticatedContext('subP', { role: 'sub_agent' }).firestore();
  await assertSucceeds(updateDoc(doc(subP, 'sub_agents', 'subP'), { name: 'New', phone: '111' }));
  await assertFails(updateDoc(doc(subP, 'sub_agents', 'subP'), { role: 'admin' }));
  await assertFails(updateDoc(doc(subP, 'sub_agents', 'subP'), { uid: 'someone-else' }));
  await assertFails(updateDoc(doc(subP, 'sub_agents', 'subP'), { agencyId: 'agencyB' }));
});

test('a manager can suspend a sub-agent in their agency', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'sub_agents', 'subS'), {
      managedAgencyId: 'agencyA', status: 'active',
    });
  });
  const managerA = env.authenticatedContext('agencyA', { role: 'agency_manager' }).firestore();
  await assertSucceeds(updateDoc(doc(managerA, 'sub_agents', 'subS'), { status: 'suspended' }));
});

test('a manager can reassign a sub-agent between agencies they own', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'sub_agents', 'subM'), { managedAgencyId: 'agencyA', status: 'active' });
    await setDoc(doc(db, 'agencies', 'agencyA'), { managerId: 'agencyA' });
    await setDoc(doc(db, 'agencies', 'agencyA2'), { managerId: 'agencyA' });
  });
  const managerA = env.authenticatedContext('agencyA', { role: 'agency_manager' }).firestore();
  await assertSucceeds(updateDoc(doc(managerA, 'sub_agents', 'subM'), { managedAgencyId: 'agencyA2' }));
});

test('a manager cannot hand a sub-agent to an agency they do not own', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'sub_agents', 'subN'), { managedAgencyId: 'agencyA', status: 'active' });
    await setDoc(doc(db, 'agencies', 'agencyA'), { managerId: 'agencyA' });
    await setDoc(doc(db, 'agencies', 'agencyB'), { managerId: 'someone-else' });
  });
  const managerA = env.authenticatedContext('agencyA', { role: 'agency_manager' }).firestore();
  await assertFails(updateDoc(doc(managerA, 'sub_agents', 'subN'), { managedAgencyId: 'agencyB' }));
});

test('an admin can reassign a sub-agent to any agency', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'sub_agents', 'subAdm'), { managedAgencyId: 'agencyA' });
  });
  const admin = env.authenticatedContext('admin1', { role: 'admin' }).firestore();
  await assertSucceeds(updateDoc(doc(admin, 'sub_agents', 'subAdm'), { managedAgencyId: 'agencyZ' }));
});

test('public trip browse still works', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'trips', 't1'), { agencyId: 'agencyA', origin: 'Douala', destination: 'Yaounde' });
  });
  const anon = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(anon, 'trips', 't1')));
  assert.ok(true);
});
