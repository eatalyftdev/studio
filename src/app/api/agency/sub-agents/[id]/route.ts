export const runtime = 'nodejs';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getDb } from '@/ai/firebase';
import {
  verifyToken,
  getClientIp,
  serverRateLimit,
  rateLimitResponse,
} from '@/lib/api-auth';
import { resolveAgencyScope, canAccessAgency } from '@/lib/bus/agency-scope';
import { normalizeTicket } from '@/lib/bus/tickets';
import { mirrorSubAgent, logActivity } from '@/lib/bus/supabase-mirror';
import { logger } from '@/lib/server-logger';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const PatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phoneNumber: z.string().trim().max(32).optional(),
  stationName: z.string().trim().max(120).optional(),
  active: z.boolean().optional(),
}).refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update.' });

async function loadScopedAgent(db: FirebaseFirestore.Firestore, id: string, scopeAgencyIds: string[] | 'all') {
  const snap = await db.collection('sub_agents').doc(id).get();
  if (!snap.exists) return { error: 'NOT_FOUND' as const };
  const data = snap.data() as Record<string, unknown>;
  const agencyId = typeof data.managedAgencyId === 'string' ? data.managedAgencyId : '';
  if (scopeAgencyIds !== 'all' && !scopeAgencyIds.includes(agencyId)) {
    return { error: 'FORBIDDEN' as const };
  }
  return { snap, data, agencyId };
}

/**
 * GET /api/agency/sub-agents/[id] — sub-agent detail: profile, trailing
 * sales, trips sold on, recent activity. Scoped to the caller's agency.
 */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/agency/sub-agents/detail', 60, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const callerUid = tokenResult.decoded.uid;
  const { id } = await context.params;

  const scope = await resolveAgencyScope(callerUid);
  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  const loaded = await loadScopedAgent(db, id, scope.agencyIds);
  if ('error' in loaded) {
    return NextResponse.json(
      { success: false, error: loaded.error === 'NOT_FOUND' ? 'Sub-agent not found' : 'Forbidden' },
      { status: loaded.error === 'NOT_FOUND' ? 404 : 403 }
    );
  }

  try {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const [salesSnap, auditsSnap] = await Promise.all([
      db.collection('bus').where('subAgentId', '==', id).where('createdAt', '>=', since).limit(2000).get(),
      db.collection('audits').where('targetUid', '==', id).orderBy('timestamp', 'desc').limit(20).get().catch(() => null),
    ]);

    let tickets = 0, gross = 0, boarded = 0, wallet = 0, cash = 0;
    const trips = new Map<string, { count: number; revenue: number; from: string; to: string }>();
    salesSnap.forEach((doc) => {
      const t = normalizeTicket(doc.data() as Record<string, unknown>);
      if (t.cancelled || !t.paid) return;
      tickets += 1;
      gross += t.amountMinor;
      if (t.boarded) boarded += 1;
      if (t.channel === 'wallet') wallet += t.amountMinor;
      else if (t.channel === 'cash') cash += t.amountMinor;
      const key = t.tripId || 'unknown';
      let row = trips.get(key);
      if (!row) {
        const raw = doc.data() as Record<string, unknown>;
        row = { count: 0, revenue: 0, from: String(raw.from || ''), to: String(raw.to || '') };
        trips.set(key, row);
      }
      row.count += 1;
      row.revenue += t.amountMinor;
    });

    const logs = (auditsSnap?.docs ?? []).map((d) => {
      const a = d.data() as Record<string, unknown>;
      return { id: d.id, action: a.action ?? null, timestamp: a.timestamp ?? null };
    });

    return NextResponse.json({
      success: true,
      agent: {
        uid: id,
        name: loaded.data.name ?? '',
        email: loaded.data.email ?? '',
        phoneNumber: loaded.data.phoneNumber ?? '',
        stationName: loaded.data.stationName ?? '',
        active: (loaded.data.active ?? loaded.data.isActive ?? true) as boolean,
        agencyId: loaded.agencyId,
      },
      sales30d: { tickets, gross, boarded, wallet, cash },
      trips: Array.from(trips.entries()).map(([tripId, v]) => ({ tripId, ...v })),
      logs,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

/**
 * PATCH /api/agency/sub-agents/[id] — edit name/phone/station/active.
 * Mirrors the canonical Supabase sub_agents row + writes both audit trails.
 */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/agency/sub-agents/edit', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const callerUid = tokenResult.decoded.uid;
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid JSON body' }, { status: 400 });
  }
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 }
    );
  }

  const scope = await resolveAgencyScope(callerUid);
  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  const loaded = await loadScopedAgent(db, id, scope.agencyIds);
  if ('error' in loaded) {
    return NextResponse.json(
      { success: false, error: loaded.error === 'NOT_FOUND' ? 'Sub-agent not found' : 'Forbidden' },
      { status: loaded.error === 'NOT_FOUND' ? 404 : 403 }
    );
  }

  try {
    const before = {
      name: loaded.data.name ?? null,
      phoneNumber: loaded.data.phoneNumber ?? null,
      stationName: loaded.data.stationName ?? null,
      active: (loaded.data.active ?? loaded.data.isActive ?? true) as boolean,
    };
    const patch: Record<string, unknown> = { updatedAt: FieldValue.serverTimestamp() };
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.phoneNumber !== undefined) patch.phoneNumber = parsed.data.phoneNumber;
    if (parsed.data.stationName !== undefined) patch.stationName = parsed.data.stationName;
    if (parsed.data.active !== undefined) {
      patch.active = parsed.data.active;
      patch.isActive = parsed.data.active;
      if (!parsed.data.active) patch.suspendedAt = FieldValue.serverTimestamp();
    }
    await db.collection('sub_agents').doc(id).update(patch);
    await db.collection('audits').add({
      action: 'sub_agent_updated',
      agencyId: loaded.agencyId,
      targetUid: id,
      createdByUid: callerUid,
      before,
      after: parsed.data,
      timestamp: FieldValue.serverTimestamp(),
    });
    logActivity({
      actorId: callerUid,
      actorRole: scope.role || 'agency_manager',
      action: 'sub_agent_updated',
      entityType: 'sub_agent',
      entityId: id,
      agencyId: loaded.agencyId,
      before: before as Record<string, unknown>,
      after: parsed.data as Record<string, unknown>,
      ip,
    });
    mirrorSubAgent({
      firebaseUid: id,
      agencyId: loaded.agencyId,
      stationName: (parsed.data.stationName ?? loaded.data.stationName ?? null) as string | null,
      active: (parsed.data.active ?? before.active) as boolean,
    });
    logger.info('sub-agent: updated', { userId: callerUid, extra: { id } });
    return NextResponse.json({ success: true, uid: id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

/**
 * DELETE /api/agency/sub-agents/[id] — suspend (active=false). The Firebase
 * Auth user is NEVER deleted here (offboarding is a separate admin flow);
 * suspension immediately blocks sales + verification, and is fully audited.
 */
export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/agency/sub-agents/suspend', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const callerUid = tokenResult.decoded.uid;
  const { id } = await context.params;

  const scope = await resolveAgencyScope(callerUid);
  const db = getDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database offline' }, { status: 503 });

  const loaded = await loadScopedAgent(db, id, scope.agencyIds);
  if ('error' in loaded) {
    return NextResponse.json(
      { success: false, error: loaded.error === 'NOT_FOUND' ? 'Sub-agent not found' : 'Forbidden' },
      { status: loaded.error === 'NOT_FOUND' ? 404 : 403 }
    );
  }

  try {
    await db.collection('sub_agents').doc(id).update({
      active: false,
      isActive: false,
      suspendedAt: FieldValue.serverTimestamp(),
      suspendedBy: callerUid,
      updatedAt: FieldValue.serverTimestamp(),
    });
    await db.collection('audits').add({
      action: 'sub_agent_suspended',
      agencyId: loaded.agencyId,
      targetUid: id,
      createdByUid: callerUid,
      timestamp: FieldValue.serverTimestamp(),
    });
    logActivity({
      actorId: callerUid,
      actorRole: scope.role || 'agency_manager',
      action: 'sub_agent_suspended',
      entityType: 'sub_agent',
      entityId: id,
      agencyId: loaded.agencyId,
      before: { active: true },
      after: { active: false },
      ip,
    });
    mirrorSubAgent({ firebaseUid: id, agencyId: loaded.agencyId, active: false });
    logger.info('sub-agent: suspended', { userId: callerUid, extra: { id } });
    return NextResponse.json({ success: true, uid: id, active: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
